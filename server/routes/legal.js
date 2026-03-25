// server/routes/legal.js
const express = require('express');
const { v4: uuidv4 } = require('uuid');
const db = require('../config/database');
const auth = require('../middleware/auth');

const router = express.Router();

// ===========================================
// GET MY LEGAL REQUESTS (for legal user)
// ===========================================
router.get('/my-requests', auth.verifyToken, async (req, res) => {
    try {
        if (req.user.role !== 'LS') {
            return res.status(403).json({ error: 'Access denied' });
        }

        const requests = await db.all(
            `SELECT * FROM legal_requests ORDER BY created_at DESC`,
            []
        );

        res.json({ success: true, requests: requests || [] });

    } catch (error) {
        console.error('Error loading legal requests:', error);
        res.status(500).json({ success: false, error: 'Failed to load legal requests' });
    }
});

// ===========================================
// SUBMIT COURT ORDER
// ===========================================
router.post('/request', auth.verifyToken, async (req, res) => {
    try {
        const { patientId, caseNumber, judgeName, courtName, category, reason } = req.body;

        if (req.user.role !== 'LS') {
            return res.status(403).json({ error: 'Only legal system can submit requests' });
        }

        const patient = await db.get('SELECT * FROM patients WHERE patient_id = ?', [patientId]);
        if (!patient) {
            return res.status(404).json({ error: 'Patient not found' });
        }

        const requestUuid = uuidv4();
        const challengeDeadline = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

        await db.run(
            `INSERT INTO legal_requests (request_uuid, patient_id, judge_name, court_name, case_number, reason, challenge_deadline)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [requestUuid, patientId, judgeName, courtName, caseNumber, reason, challengeDeadline.toISOString()]
        );

        if (patient.user_id) {
            await db.run(
                `INSERT INTO notifications (user_id, message, type) VALUES (?, ?, ?)`,
                [patient.user_id, `⚖️ New court order #${caseNumber}. You have 7 days to challenge.`, 'court_order']
            );
        }

        res.json({ success: true, message: 'Court order submitted. Patient has 7 days to challenge.' });

    } catch (error) {
        console.error('Error submitting court order:', error);
        res.status(500).json({ error: 'Failed to submit court order' });
    }
});

// ===========================================
// GET MY LEGAL REQUESTS (for patient)
// ===========================================
router.get('/my', auth.verifyToken, async (req, res) => {
    try {
        if (req.user.role !== 'PA') {
            return res.status(403).json({ error: 'Access denied' });
        }

        const patient = await db.get('SELECT patient_id FROM patients WHERE user_id = ?', [req.user.id]);
        if (!patient) {
            return res.status(404).json({ error: 'Patient not found' });
        }

        const requests = await db.all(
            `SELECT * FROM legal_requests WHERE patient_id = ? ORDER BY created_at DESC`,
            [patient.patient_id]
        );

        res.json({ success: true, requests: requests || [] });

    } catch (error) {
        console.error('Error loading legal requests:', error);
        res.status(500).json({ success: false, error: 'Failed to load legal requests' });
    }
});

module.exports = router;