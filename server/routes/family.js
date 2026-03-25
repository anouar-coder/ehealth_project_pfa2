// server/routes/family.js
const express = require('express');
const db = require('../config/database');
const auth = require('../middleware/auth');

const router = express.Router();

// ===========================================
// GET MY FAMILY MEMBERS (for patient)
// ===========================================
router.get('/my', auth.verifyToken, async (req, res) => {
    try {
        console.log('📋 Fetching family members for user:', req.user.id);
        
        if (req.user.role !== 'PA') {
            return res.status(403).json({ error: 'Only patients can view family members' });
        }

        const patient = await db.get(
            'SELECT patient_id FROM patients WHERE user_id = ?',
            [req.user.id]
        );

        if (!patient) {
            console.log('❌ Patient not found for user:', req.user.id);
            return res.status(404).json({ error: 'Patient not found' });
        }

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
                fr.created_at DESC`,
            [patient.patient_id]
        );

        console.log(`✅ Found ${members.length} family members`);
        res.json({ success: true, members: members || [] });

    } catch (error) {
        console.error('Error loading family members:', error);
        res.status(500).json({ error: 'Failed to load family members' });
    }
});

// ===========================================
// GET APPROVED PATIENTS FOR FAMILY MEMBER
// ===========================================
router.get('/approved-patients', auth.verifyToken, async (req, res) => {
    try {
        console.log('📋 Fetching approved patients for family member:', req.user.id);
        
        if (req.user.role !== 'PF') {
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
             WHERE fr.family_member_id = ? AND fr.status = 'approved'
             ORDER BY fr.created_at DESC`,
            [req.user.id]
        );

        console.log(`✅ Found ${relations.length} approved patients`);

        res.json({ 
            success: true, 
            patients: relations.map(r => ({
                id: r.patient_id,
                name: r.patient_name || `Patient ${r.patient_id}`,
                relationship: r.relationship || 'Famille',
                status: r.status,
                createdAt: r.created_at
            }))
        });

    } catch (error) {
        console.error('Error loading approved patients:', error);
        res.status(500).json({ error: 'Failed to load patients' });
    }
});

// ===========================================
// ADD FAMILY MEMBER
// ===========================================
router.post('/add', auth.verifyToken, async (req, res) => {
    try {
        const { email, relationship, category, note } = req.body;

        console.log('📝 Adding family member:', { email, relationship, category });

        if (req.user.role !== 'PA') {
            return res.status(403).json({ error: 'Only patients can add family members' });
        }

        const patient = await db.get(
            'SELECT patient_id FROM patients WHERE user_id = ?',
            [req.user.id]
        );

        if (!patient) {
            return res.status(404).json({ error: 'Patient record not found' });
        }

        const familyMember = await db.get(
            'SELECT id, full_name FROM users WHERE email = ? AND role = "PF"',
            [email]
        );

        if (!familyMember) {
            return res.status(404).json({ 
                error: 'Family member not found. Make sure they are registered with role PF.' 
            });
        }

        const existing = await db.get(
            'SELECT * FROM family_relationships WHERE patient_id = ? AND family_member_id = ?',
            [patient.patient_id, familyMember.id]
        );

        if (existing) {
            return res.status(400).json({ error: 'Relationship already exists' });
        }

        await db.run(
            `INSERT INTO family_relationships 
             (patient_id, family_member_id, relationship, status, note, created_at)
             VALUES (?, ?, ?, 'pending', ?, CURRENT_TIMESTAMP)`,
            [patient.patient_id, familyMember.id, relationship, note || null]
        );

        await db.run(
            `INSERT INTO notifications (user_id, message, type) VALUES (?, ?, ?)`,
            [familyMember.id, `You have been added as a family member (${relationship}) for patient ${patient.patient_id}. Waiting for approval.`, 'family_pending']
        );

        res.json({ success: true, message: 'Family member added. Waiting for your approval.' });

    } catch (error) {
        console.error('Error adding family member:', error);
        res.status(500).json({ error: 'Failed to add family member' });
    }
});

// ===========================================
// APPROVE FAMILY MEMBER
// ===========================================
router.put('/approve/:id', auth.verifyToken, async (req, res) => {
    try {
        const { id } = req.params;

        if (req.user.role !== 'PA') {
            return res.status(403).json({ error: 'Access denied' });
        }

        const patient = await db.get(
            'SELECT patient_id FROM patients WHERE user_id = ?',
            [req.user.id]
        );

        if (!patient) {
            return res.status(404).json({ error: 'Patient not found' });
        }

        const result = await db.run(
            'UPDATE family_relationships SET status = "approved" WHERE id = ? AND patient_id = ?',
            [id, patient.patient_id]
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
            await db.run(
                `INSERT INTO notifications (user_id, message, type) VALUES (?, ?, ?)`,
                [relationship.user_id, `Your access to patient ${patient.patient_id} has been approved`, 'family_approved']
            );
        }

        res.json({ success: true, message: 'Family member approved successfully' });

    } catch (error) {
        console.error('Error approving family member:', error);
        res.status(500).json({ error: 'Failed to approve family member' });
    }
});

// ===========================================
// REVOKE FAMILY ACCESS
// ===========================================
router.delete('/revoke/:id', auth.verifyToken, async (req, res) => {
    try {
        const { id } = req.params;

        if (req.user.role !== 'PA') {
            return res.status(403).json({ error: 'Access denied' });
        }

        const patient = await db.get(
            'SELECT patient_id FROM patients WHERE user_id = ?',
            [req.user.id]
        );

        if (!patient) {
            return res.status(404).json({ error: 'Patient not found' });
        }

        const result = await db.run(
            'UPDATE family_relationships SET status = "revoked" WHERE id = ? AND patient_id = ?',
            [id, patient.patient_id]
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
            await db.run(
                `INSERT INTO notifications (user_id, message, type) VALUES (?, ?, ?)`,
                [relationship.user_id, `Your access to patient ${patient.patient_id} has been revoked`, 'family_revoked']
            );
        }

        res.json({ success: true, message: 'Access revoked successfully' });

    } catch (error) {
        console.error('Error revoking access:', error);
        res.status(500).json({ error: 'Failed to revoke access' });
    }
});

module.exports = router;