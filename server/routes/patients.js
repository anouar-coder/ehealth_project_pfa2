// server/routes/patients.js
const express = require('express');
const db = require('../config/database');
const auth = require('../middleware/auth');
const logger = require('../utils/logger');
const { ROLES } = require('../utils/constants');
const { getPatientByUserId } = require('../utils/helpers');

const router = express.Router();

router.get('/my-id', auth.verifyToken, async (req, res) => {
    try {
        if (req.user.role !== ROLES.PA) {
            return res.status(403).json({ error: 'Access denied - patients only' });
        }

        const patient = await getPatientByUserId(req.user.id);
        if (!patient) {
            return res.status(404).json({ error: 'Patient not found' });
        }

        logger.info('Patients', 'Patient ID fetched', { userId: req.user.id });

        res.json({
            success: true,
            patientId: patient.patient_id
        });

    } catch (error) {
        logger.error('Patients', 'Failed to get patient ID', { error: error.message });
        res.status(500).json({ error: 'Failed to get patient ID' });
    }
});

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
        logger.error('Patients', 'Failed to get patient', { error: error.message });
        res.status(500).json({ error: 'Failed to get patient' });
    }
});

module.exports = router;