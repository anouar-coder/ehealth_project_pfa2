// server/routes/patients.js
const express = require('express');
const db = require('../config/database');
const auth = require('../middleware/auth');

const router = express.Router();

// Get my patient ID
router.get('/my-id', auth.verifyToken, async (req, res) => {
    try {
        console.log('🔍 Fetching patient ID for user:', req.user.id);
        
        if (req.user.role !== 'PA') {
            return res.status(403).json({ error: 'Access denied - patients only' });
        }

        const patient = await db.get(
            'SELECT patient_id FROM patients WHERE user_id = ?',
            [req.user.id]
        );

        if (!patient) {
            return res.status(404).json({ error: 'Patient not found' });
        }

        console.log('✅ Found patient:', patient.patient_id);
        res.json({
            success: true,
            patientId: patient.patient_id
        });

    } catch (error) {
        console.error('Error getting patient ID:', error);
        res.status(500).json({ error: 'Failed to get patient ID' });
    }
});

// Get patient details by ID
router.get('/:patientId', auth.verifyToken, async (req, res) => {
    try {
        const { patientId } = req.params;
        
        const patient = await db.get(
            'SELECT * FROM patients WHERE patient_id = ?',
            [patientId]
        );

        if (!patient) {
            return res.status(404).json({ error: 'Patient not found' });
        }

        res.json({
            success: true,
            patient
        });

    } catch (error) {
        console.error('Error getting patient:', error);
        res.status(500).json({ error: 'Failed to get patient' });
    }
});

module.exports = router;