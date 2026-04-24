// server/routes/legal.js
const express = require('express');
const { v4: uuidv4 } = require('uuid');
const db = require('../config/database');
const auth = require('../middleware/auth');
const logger = require('../utils/logger');
const { ROLES, STATUS } = require('../utils/constants');
const { schemas } = require('../utils/validation');
const { validateBody } = require('../middleware/validate');
const { getPatientByUserId, getPatientById, createNotification, parsePagination } = require('../utils/helpers');

const router = express.Router();

router.get('/my-requests', auth.verifyToken, async (req, res) => {
    try {
        if (req.user.role !== ROLES.LS) {
            return res.status(403).json({ error: 'Access denied' });
        }

        const { page, limit, offset } = parsePagination(req.query);

        const requests = await db.all(
            `SELECT * FROM legal_requests ORDER BY created_at DESC LIMIT ? OFFSET ?`,
            [limit, offset]
        );

        const countResult = await db.get('SELECT COUNT(*) as total FROM legal_requests');

        logger.info('Legal', 'Requests fetched', { count: requests.length });

        res.json({ 
            success: true, 
            data: requests || [],
            pagination: {
                page,
                limit,
                total: countResult.total,
                totalPages: Math.ceil(countResult.total / limit)
            }
        });

    } catch (error) {
        logger.error('Legal', 'Failed to load requests', { error: error.message });
        res.status(500).json({ error: 'Failed to load legal requests' });
    }
});

router.post('/request', auth.verifyToken, validateBody(schemas.legalRequest), async (req, res) => {
    try {
        const { patientId, caseNumber, judgeName, courtName, category, reason } = req.validatedBody;

        if (req.user.role !== ROLES.LS) {
            return res.status(403).json({ error: 'Only legal system can submit requests' });
        }

        const patient = await getPatientById(patientId);
        if (!patient) {
            return res.status(404).json({ error: 'Patient not found' });
        }

        const requestUuid = uuidv4();
        const challengeDeadline = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

        await db.run(
            `INSERT INTO legal_requests (request_uuid, patient_id, judge_name, court_name, case_number, category, reason, challenge_deadline)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [requestUuid, patientId, judgeName, courtName, caseNumber, category || 0, reason, challengeDeadline.toISOString()]
        );

        if (patient.user_id) {
            await createNotification(
                patient.user_id, 
                `New court order #${caseNumber}. You have 7 days to challenge.`, 
                'court_order'
            );
        }

        logger.info('Legal', 'Court order submitted', { requestUuid, patientId, caseNumber });

        res.status(201).json({ success: true, message: 'Court order submitted. Patient has 7 days to challenge.' });

    } catch (error) {
        logger.error('Legal', 'Failed to submit request', { error: error.message });
        res.status(500).json({ error: 'Failed to submit court order' });
    }
});

router.get('/my', auth.verifyToken, async (req, res) => {
    try {
        if (req.user.role !== ROLES.PA) {
            return res.status(403).json({ error: 'Access denied' });
        }

        const patient = await getPatientByUserId(req.user.id);
        if (!patient) {
            return res.status(404).json({ error: 'Patient not found' });
        }

        const { page, limit, offset } = parsePagination(req.query);

        const requests = await db.all(
            `SELECT * FROM legal_requests WHERE patient_id = ? ORDER BY created_at DESC LIMIT ? OFFSET ?`,
            [patient.patient_id, limit, offset]
        );

        const countResult = await db.get(
            'SELECT COUNT(*) as total FROM legal_requests WHERE patient_id = ?',
            [patient.patient_id]
        );

        res.json({ 
            success: true, 
            data: requests || [],
            pagination: {
                page,
                limit,
                total: countResult.total,
                totalPages: Math.ceil(countResult.total / limit)
            }
        });

    } catch (error) {
        logger.error('Legal', 'Failed to load requests', { error: error.message });
        res.status(500).json({ error: 'Failed to load legal requests' });
    }
});

router.get('/patient-requests', auth.verifyToken, async (req, res) => {
    try {
        if (req.user.role !== ROLES.PA && req.user.role !== ROLES.LS) {
            return res.status(403).json({ error: 'Access denied' });
        }

        let patientId = req.query.patientId;

        // If PA, get their own patient ID
        if (req.user.role === ROLES.PA) {
            const patient = await getPatientByUserId(req.user.id);
            if (!patient) {
                return res.status(404).json({ error: 'Patient not found' });
            }
            patientId = patient.patient_id;
        }

        const requests = await db.all(
            `SELECT * FROM legal_requests WHERE patient_id = ? ORDER BY created_at DESC`,
            [patientId]
        );

        res.json({ success: true, data: requests || [] });

    } catch (error) {
        logger.error('Legal', 'Failed to load requests', { error: error.message });
        res.status(500).json({ error: 'Failed to load legal requests' });
    }
});

router.post('/respond/:id', auth.verifyToken, async (req, res) => {
    try {
        const { id } = req.params;
        const { action } = req.body;

        if (req.user.role !== ROLES.PA) {
            return res.status(403).json({ error: 'Access denied' });
        }

        const patient = await getPatientByUserId(req.user.id);
        if (!patient) {
            return res.status(404).json({ error: 'Patient not found' });
        }

        const request = await db.get(
            'SELECT * FROM legal_requests WHERE id = ? AND patient_id = ?',
            [id, patient.patient_id]
        );

        if (!request) {
            return res.status(404).json({ error: 'Request not found' });
        }

        const newStatus = action === 'approve' ? STATUS.APPROVED : STATUS.DENIED;

        await db.run(
            'UPDATE legal_requests SET status = ?, responded_at = CURRENT_TIMESTAMP WHERE id = ?',
            [newStatus, id]
        );

        logger.info('Legal', `Request ${newStatus}`, { requestId: id });

        res.json({ success: true, message: `Request ${action === 'approve' ? 'approved' : 'denied'} successfully` });

    } catch (error) {
        logger.error('Legal', 'Failed to respond', { error: error.message });
        res.status(500).json({ error: 'Failed to respond to request' });
    }
});

module.exports = router;