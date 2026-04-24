// server/routes/permissions.js
const express = require('express');
const db = require('../config/database');
const auth = require('../middleware/auth');
const logger = require('../utils/logger');
const { ROLES, STATUS } = require('../utils/constants');
const { getPatientByUserId } = require('../utils/helpers');

const router = express.Router();

router.get('/my', auth.verifyToken, async (req, res) => {
    try {
        if (req.user.role !== ROLES.PA) {
            return res.status(403).json({ error: 'Only patients can view permissions' });
        }

        const patient = await getPatientByUserId(req.user.id);
        if (!patient) {
            return res.status(404).json({ error: 'Patient record not found' });
        }

        const familyPermissions = await db.all(
            `SELECT 
                fr.id,
                fr.patient_id,
                fr.family_member_id as grantee_id,
                u.full_name,
                u.email,
                u.role as grantee_role,
                'ALL' as data_category,
                fr.relationship as note,
                fr.expires_at,
                CASE WHEN fr.status = 'approved' THEN 1 ELSE 0 END as is_active,
                fr.created_at
            FROM family_relationships fr
            JOIN users u ON fr.family_member_id = u.id
            WHERE fr.patient_id = ? AND fr.status = ?`,
            [patient.patient_id, STATUS.APPROVED]
        );

        const legalPermissions = await db.all(
            `SELECT 
                lr.id,
                lr.patient_id,
                NULL as grantee_id,
                lr.judge_name as full_name,
                NULL as email,
                'LS' as grantee_role,
                'ALL' as data_category,
                lr.case_number as note,
                lr.challenge_deadline as expires_at,
                CASE WHEN lr.status = 'approved' THEN 1 ELSE 0 END as is_active,
                lr.created_at
            FROM legal_requests lr
            WHERE lr.patient_id = ? AND lr.status = ?`,
            [patient.patient_id, STATUS.APPROVED]
        );

        const permissions = [...familyPermissions, ...legalPermissions];

        logger.info('Permissions', 'Permissions loaded', { patientId: patient.patient_id });

        res.json({
            success: true,
            data: permissions,
            patientId: patient.patient_id
        });

    } catch (error) {
        logger.error('Permissions', 'Failed to load', { error: error.message });
        res.status(500).json({ error: 'Failed to load permissions' });
    }
});

module.exports = router;