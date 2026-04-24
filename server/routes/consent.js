// server/routes/consent.js
const express = require('express');
const { v4: uuidv4 } = require('uuid');
const db = require('../config/database');
const auth = require('../middleware/auth');
const logger = require('../utils/logger');
const { ROLES, STATUS, CATEGORY_CODES, CATEGORY_NAMES, ACCESS_TYPES } = require('../utils/constants');
const { schemas } = require('../utils/validation');
const { validateBody } = require('../middleware/validate');
const { 
    getPatientByUserId, 
    getPatientById,
    getFamilyRelationship,
    createNotification,
    parsePagination
} = require('../utils/helpers');

const router = express.Router();

function getCategoryName(category) {
    return CATEGORY_NAMES[category] || 'Unknown';
}

function getCategoryCode(category) {
    return CATEGORY_CODES[String(category)] || null;
}

router.post('/request', auth.verifyToken, validateBody(schemas.consentRequest), async (req, res) => {
    try {
        const { patientId, category, reason } = req.validatedBody;
        const requesterId = req.user.id;
        const requesterName = req.user.full_name;

        if (req.user.role !== ROLES.PF) {
            return res.status(403).json({ error: 'Only family members can request access' });
        }

        const patient = await getPatientById(patientId);
        if (!patient) {
            return res.status(404).json({ error: 'Patient not found' });
        }

        const relationship = await getFamilyRelationship(patientId, requesterId);
        if (!relationship) {
            return res.status(403).json({ 
                error: 'You are not authorized to request access for this patient. Please ask the patient to add you as a family member first.' 
            });
        }

        const existing = await db.get(
            'SELECT * FROM consent_requests WHERE patient_id = ? AND requester_id = ? AND status = ?',
            [patientId, requesterId, STATUS.PENDING]
        );

        if (existing) {
            return res.status(400).json({ error: 'You already have a pending request for this patient' });
        }

        const categoryCode = getCategoryCode(category);
        if (!categoryCode) {
            return res.status(400).json({ error: 'Invalid data category' });
        }

        const requestUuid = uuidv4();

        await db.run(
            `INSERT INTO consent_requests (
                request_uuid, patient_id, requester_id, requester_name,
                data_category, reason, status, access_type, created_at
             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`,
            [requestUuid, patientId, requesterId, requesterName || 'Family Member',
             categoryCode, reason, STATUS.PENDING, ACCESS_TYPES.VCONST]
        );

        if (patient.user_id) {
            const categoryName = getCategoryName(category);
            await createNotification(
                patient.user_id,
                `${requesterName || 'A family member'} requested access to your ${categoryName} data. Reason: ${reason}`,
                'consent_request'
            );
        }

        logger.info('Consent', 'Request created', { requestUuid, patientId, requesterId });

        res.status(201).json({ 
            success: true, 
            message: 'Request sent to patient for approval',
            requestUuid 
        });

    } catch (error) {
        logger.error('Consent', 'Failed to create request', { error: error.message });
        res.status(500).json({ error: 'Failed to create request: ' + error.message });
    }
});

router.get('/pending/:patientId', auth.verifyToken, async (req, res) => {
    try {
        const { patientId } = req.params;

        if (req.user.role === ROLES.PA) {
            const patient = await db.get(
                'SELECT user_id FROM patients WHERE patient_id = ?',
                [patientId]
            );
            if (!patient || patient.user_id !== req.user.id) {
                return res.status(403).json({ error: 'Access denied' });
            }
        }

        const { page, limit, offset } = parsePagination(req.params);
        const requests = await db.all(
            `SELECT * FROM consent_requests 
             WHERE patient_id = ? AND status = ?
             ORDER BY created_at DESC
             LIMIT ? OFFSET ?`,
            [patientId, STATUS.PENDING, limit, offset]
        );

        const formattedRequests = requests.map(req => ({
            ...req,
            data_category: CATEGORY_CODES[req.data_category] ?? 0
        }));

        res.json(formattedRequests);

    } catch (error) {
        logger.error('Consent', 'Failed to fetch requests', { error: error.message });
        res.status(500).json({ error: 'Failed to fetch requests' });
    }
});

router.post('/respond', auth.verifyToken, validateBody(schemas.consentResponse), async (req, res) => {
    try {
        const { requestId, approve } = req.validatedBody;

        const request = await db.get('SELECT * FROM consent_requests WHERE id = ?', [requestId]);
        if (!request) {
            return res.status(404).json({ error: 'Request not found' });
        }

        const patient = await getPatientByUserId(req.user.id);
        if (!patient || patient.patient_id !== request.patient_id) {
            return res.status(403).json({ error: 'Only the patient can respond to this request' });
        }

        const newStatus = approve ? STATUS.APPROVED : STATUS.DENIED;
        await db.run(
            'UPDATE consent_requests SET status = ?, responded_at = CURRENT_TIMESTAMP WHERE id = ?',
            [newStatus, requestId]
        );

        await createNotification(
            request.requester_id,
            `Your request for patient ${request.patient_id} was ${approve ? 'approved' : 'denied'}`,
            'consent_response'
        );

        logger.info('Consent', `Request ${newStatus}`, { requestId });

        res.json({ 
            success: true, 
            message: `Request ${approve ? 'approved' : 'denied'} successfully` 
        });

    } catch (error) {
        logger.error('Consent', 'Failed to respond', { error: error.message });
        res.status(500).json({ error: 'Failed to respond to request' });
    }
});

router.get('/my-requests', auth.verifyToken, async (req, res) => {
    try {
        const { page, limit, offset } = parsePagination(req.query);

        const requests = await db.all(
            `SELECT cr.*, p.full_name as patient_name
             FROM consent_requests cr
             LEFT JOIN patients p ON cr.patient_id = p.patient_id
             WHERE cr.requester_id = ?
             ORDER BY cr.created_at DESC
             LIMIT ? OFFSET ?`,
            [req.user.id, limit, offset]
        );

        const formattedRequests = requests.map(req => ({
            ...req,
            data_category: CATEGORY_CODES[req.data_category] ?? 0
        }));

        res.json(formattedRequests);

    } catch (error) {
        logger.error('Consent', 'Failed to fetch user requests', { error: error.message });
        res.status(500).json({ error: 'Failed to fetch requests' });
    }
});

router.post('/family/add', auth.verifyToken, validateBody(schemas.familyAdd), async (req, res) => {
    try {
        const { familyMemberEmail, relationship } = req.validatedBody;

        if (req.user.role !== ROLES.PA) {
            return res.status(403).json({ error: 'Only patients can add family members' });
        }

        const patient = await getPatientByUserId(req.user.id);
        if (!patient) {
            return res.status(404).json({ error: 'Patient record not found' });
        }

        const familyMember = await db.get(
            'SELECT id FROM users WHERE email = ? AND role = ?',
            [familyMemberEmail, ROLES.PF]
        );

        if (!familyMember) {
            return res.status(404).json({ error: 'Family member not found. Make sure they are registered with role PF.' });
        }

        const existing = await getFamilyRelationship(patient.patient_id, familyMember.id);
        if (existing) {
            return res.status(400).json({ error: 'Relationship already exists' });
        }

        await db.run(
            `INSERT INTO family_relationships (patient_id, family_member_id, relationship, created_at)
             VALUES (?, ?, ?, CURRENT_TIMESTAMP)`,
            [patient.patient_id, familyMember.id, relationship]
        );

        await createNotification(
            familyMember.id, 
            `You have been added as a family member (${relationship}) for patient ${patient.patient_id}`, 
            'family_added'
        );

        logger.info('Consent', 'Family member added via consent', { patientId: patient.patient_id });

        res.status(201).json({ success: true, message: 'Family member added successfully' });

    } catch (error) {
        logger.error('Consent', 'Failed to add family member', { error: error.message });
        res.status(500).json({ error: 'Failed to add family member' });
    }
});

router.get('/family/:patientId', auth.verifyToken, async (req, res) => {
    try {
        const { patientId } = req.params;

        const family = await db.all(
            `SELECT fr.*, u.full_name, u.email
             FROM family_relationships fr
             JOIN users u ON fr.family_member_id = u.id
             WHERE fr.patient_id = ?
             ORDER BY fr.created_at DESC`,
            [patientId]
        );

        res.json(family);

    } catch (error) {
        logger.error('Consent', 'Failed to fetch family', { error: error.message });
        res.status(500).json({ error: 'Failed to fetch family members' });
    }
});

module.exports = router;