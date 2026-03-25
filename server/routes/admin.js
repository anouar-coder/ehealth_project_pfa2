// server/routes/admin.js
const express = require('express');
const db = require('../config/database');
const auth = require('../middleware/auth');

const router = express.Router();

// Get all patients (for debugging)
router.get('/patients', auth.verifyToken, async (req, res) => {
    try {
        const patients = await db.all('SELECT * FROM patients');
        res.json({ success: true, patients });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Get all users (for debugging)
router.get('/users', auth.verifyToken, async (req, res) => {
    try {
        const users = await db.all('SELECT id, email, full_name, role FROM users');
        res.json({ success: true, users });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Fix patient ID
router.post('/fix-patient-id', auth.verifyToken, async (req, res) => {
    try {
        const { userId, newPatientId } = req.body;
        
        // Vérifier que le nouveau patient ID n'est pas déjà utilisé
        const existing = await db.get('SELECT * FROM patients WHERE patient_id = ?', [newPatientId]);
        if (existing && existing.user_id !== userId) {
            return res.status(400).json({ 
                error: `Patient ID ${newPatientId} is already used by another user` 
            });
        }
        
        await db.run(
            'UPDATE patients SET patient_id = ? WHERE user_id = ?',
            [newPatientId, userId]
        );
        
        res.json({ 
            success: true, 
            message: `Patient ID updated to ${newPatientId} for user ${userId}` 
        });
        
    } catch (error) {
        console.error('Error fixing patient ID:', error);
        res.status(500).json({ error: error.message });
    }
});

// Get patients with user details
router.get('/patients-with-users', auth.verifyToken, async (req, res) => {
    try {
        const data = await db.all(`
            SELECT p.*, u.email, u.full_name as user_name, u.role 
            FROM patients p
            LEFT JOIN users u ON p.user_id = u.id
        `);
        res.json({ success: true, data });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

module.exports = router;