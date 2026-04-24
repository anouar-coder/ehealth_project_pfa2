// server/routes/family.js
const express = require('express');
const db = require('../config/database');
const auth = require('../middleware/auth');
const logger = require('../utils/logger');
const { ROLES, STATUS, PAGINATION } = require('../utils/constants');
const { schemas } = require('../utils/validation');
const { validateBody, validateQuery } = require('../middleware/validate');
const { 
    getPatientByUserId, 
    getUserByEmail, 
    getFamilyRelationship,
    createNotification,
    parsePagination
} = require('../utils/helpers');

const router = express.Router();

router.get('/my', auth.verifyToken, async (req, res) => {
    try {
        if (req.user.role !== ROLES.PA) {
            return res.status(403).json({ error: 'Only patients can view family members' });
        }

        const patient = await getPatientByUserId(req.user.id);
        if (!patient) {
            return res.status(404).json({ error: 'Patient not found' });
        }

        const { page, limit, offset } = parsePagination(req.query);
        const { page: _, limit: __, offset: ___, ...paginationDefaults } = { page: 1, limit: PAGINATION.DEFAULT_LIMIT, offset: 0 };

        const members = await db.all(
            `SELECT fr.*, u.full_name, u.email
             FROM family_relationships fr
             JOIN users u ON fr.family_member_id = u.id
             WHERE fr.patient_id = ?
             ORDER BY 
                CASE fr.status 
                    WHEN 'pending' THEN 1
                    WHEN 'approved' THEN 2
                    WHEN 'revoked' THEN 3
                    ELSE 4
                END,
                fr.created_at DESC
             LIMIT ? OFFSET ?`,
            [patient.patient_id, limit, offset]
        );

        const countResult = await db.get(
            'SELECT COUNT(*) as total FROM family_relationships WHERE patient_id = ?',
            [patient.patient_id]
        );

        res.json({ 
            success: true, 
            data: members || [],
            members: members || [],
            pagination: {
                page,
                limit,
                total: countResult.total,
                totalPages: Math.ceil(countResult.total / limit)
            }
        });

    } catch (error) {
        logger.error('Family', 'Failed to load members', { error: error.message });
        res.status(500).json({ error: 'Failed to load family members' });
    }
});

router.get('/approved-patients', auth.verifyToken, async (req, res) => {
    try {
        if (req.user.role !== ROLES.PF) {
            return res.status(403).json({ error: 'Access denied - family members only' });
        }

        const relations = await db.all(
            `SELECT 
                fr.id,
                fr.patient_id,
                fr.relationship,
                fr.status,
                fr.created_at,
                p.full_name as patient_name
             FROM family_relationships fr
             JOIN patients p ON fr.patient_id = p.patient_id
             WHERE fr.family_member_id = ? AND fr.status = ?
             ORDER BY fr.created_at DESC`,
            [req.user.id, STATUS.APPROVED]
        );

        const patientsData = relations.map(r => ({
                id: r.patient_id,
                name: r.patient_name || `Patient ${r.patient_id}`,
                relationship: r.relationship || 'Family',
                status: r.status,
                createdAt: r.created_at
            }));

        res.json({ 
            success: true, 
            data: patientsData,
            patients: patientsData
        });

    } catch (error) {
        logger.error('Family', 'Failed to load patients', { error: error.message });
        res.status(500).json({ error: 'Failed to load patients' });
    }
});

router.post('/add', auth.verifyToken, validateBody(schemas.familyAddRequest), async (req, res) => {
    try {
        const { email, relationship, note } = req.validatedBody;

        if (req.user.role !== ROLES.PA) {
            return res.status(403).json({ error: 'Only patients can add family members' });
        }

        const patient = await getPatientByUserId(req.user.id);
        if (!patient) {
            return res.status(404).json({ error: 'Patient record not found' });
        }

        const familyMember = await getUserByEmail(email);
        if (!familyMember || familyMember.role !== ROLES.PF) {
            return res.status(404).json({ 
                error: 'Family member not found. Make sure they are registered with role PF.' 
            });
        }

        const existing = await getFamilyRelationship(patient.patient_id, familyMember.id);
        if (existing) {
            return res.status(400).json({ error: 'Relationship already exists' });
        }

        await db.run(
            `INSERT INTO family_relationships 
             (patient_id, family_member_id, relationship, status, note, created_at)
             VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`,
            [patient.patient_id, familyMember.id, relationship, STATUS.PENDING, note || null]
        );

        await createNotification(
            familyMember.id, 
            `You have been added as a family member (${relationship}) for patient ${patient.patient_id}. Waiting for approval.`, 
            'family_pending'
        );

        logger.info('Family', 'Member added', { patientId: patient.patient_id, familyMemberId: familyMember.id });

        res.status(201).json({ success: true, message: 'Family member added. Waiting for approval.' });

    } catch (error) {
        logger.error('Family', 'Failed to add member', { error: error.message });
        res.status(500).json({ error: 'Failed to add family member' });
    }
});

router.put('/approve/:id', auth.verifyToken, async (req, res) => {
    try {
        const { id } = req.params;

        if (req.user.role !== ROLES.PA) {
            return res.status(403).json({ error: 'Access denied' });
        }

        const patient = await getPatientByUserId(req.user.id);
        if (!patient) {
            return res.status(404).json({ error: 'Patient not found' });
        }

        const result = await db.run(
            'UPDATE family_relationships SET status = ? WHERE id = ? AND patient_id = ?',
            [STATUS.APPROVED, id, patient.patient_id]
        );

        if (result.changes === 0) {
            return res.status(404).json({ error: 'Family member not found' });
        }

        const relationship = await db.get(
            `SELECT fr.*, u.id as user_id, u.full_name 
             FROM family_relationships fr
             JOIN users u ON fr.family_member_id = u.id
             WHERE fr.id = ?`,
            [id]
        );

        if (relationship) {
            await createNotification(
                relationship.user_id, 
                `Your access to patient ${patient.patient_id} has been approved`, 
                'family_approved'
            );
        }

        logger.info('Family', 'Member approved', { id, patientId: patient.patient_id });

        res.json({ success: true, message: 'Family member approved successfully' });

    } catch (error) {
        logger.error('Family', 'Failed to approve member', { error: error.message });
        res.status(500).json({ error: 'Failed to approve family member' });
    }
});

router.delete('/revoke/:id', auth.verifyToken, async (req, res) => {
    try {
        const { id } = req.params;

        if (req.user.role !== ROLES.PA) {
            return res.status(403).json({ error: 'Access denied' });
        }

        const patient = await getPatientByUserId(req.user.id);
        if (!patient) {
            return res.status(404).json({ error: 'Patient not found' });
        }

        const result = await db.run(
            'UPDATE family_relationships SET status = ? WHERE id = ? AND patient_id = ?',
            [STATUS.REVOKED, id, patient.patient_id]
        );

        if (result.changes === 0) {
            return res.status(404).json({ error: 'Family member not found' });
        }

        const relationship = await db.get(
            `SELECT fr.*, u.id as user_id 
             FROM family_relationships fr
             JOIN users u ON fr.family_member_id = u.id
             WHERE fr.id = ?`,
            [id]
        );

        if (relationship) {
            await createNotification(
                relationship.user_id, 
                `Your access to patient ${patient.patient_id} has been revoked`, 
                'family_revoked'
            );
        }

        logger.info('Family', 'Access revoked', { id, patientId: patient.patient_id });

        res.json({ success: true, message: 'Access revoked successfully' });

    } catch (error) {
        logger.error('Family', 'Failed to revoke access', { error: error.message });
        res.status(500).json({ error: 'Failed to revoke access' });
    }
});

module.exports = router;