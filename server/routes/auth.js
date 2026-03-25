// server/routes/auth.js
const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../config/database');
const auth = require('../middleware/auth');

const router = express.Router();

// Register new user
router.post('/register', async (req, res) => {
    try {
        const { email, password, full_name, role, blockchain_address } = req.body;

        // Validate required fields
        if (!email || !password || !full_name || !role) {
            return res.status(400).json({ error: 'Missing required fields' });
        }

        // Check if user exists
        const existingUser = await db.get(
            'SELECT id FROM users WHERE email = ? OR blockchain_address = ?',
            [email, blockchain_address || '']
        );

        if (existingUser) {
            return res.status(400).json({ error: 'User already exists' });
        }

        // Hash password
        const salt = await bcrypt.genSalt(10);
        const password_hash = await bcrypt.hash(password, salt);

        // Insert user
        const result = await db.run(
            `INSERT INTO users (email, password_hash, full_name, role, blockchain_address) 
             VALUES (?, ?, ?, ?, ?)`,
            [email, password_hash, full_name, role, blockchain_address || null]
        );

        // Get created user
        const newUser = await db.get('SELECT * FROM users WHERE id = ?', [result.id]);

        // Generate token
        const token = auth.generateToken(newUser);

        // Create welcome notification
        await db.run(
            `INSERT INTO notifications (user_id, message) VALUES (?, ?)`,
            [result.id, `Welcome to E-Health platform, ${full_name}!`]
        );

        res.json({
            success: true,
            token,
            user: {
                id: newUser.id,
                email: newUser.email,
                full_name: newUser.full_name,
                role: newUser.role,
                blockchain_address: newUser.blockchain_address
            }
        });

    } catch (error) {
        console.error('Registration error:', error);
        res.status(500).json({ error: 'Registration failed' });
    }
});

// Login
router.post('/login', async (req, res) => {
    try {
        const { email, password } = req.body;

        // Validate
        if (!email || !password) {
            return res.status(400).json({ error: 'Email and password required' });
        }

        // Get user
        const user = await db.get('SELECT * FROM users WHERE email = ?', [email]);

        if (!user) {
            return res.status(401).json({ error: 'Invalid credentials' });
        }

        // Check password
        const validPassword = await bcrypt.compare(password, user.password_hash);

        if (!validPassword) {
            return res.status(401).json({ error: 'Invalid credentials' });
        }

        // Generate token
        const token = auth.generateToken(user);

        res.json({
            success: true,
            token,
            user: {
                id: user.id,
                email: user.email,
                full_name: user.full_name,
                role: user.role,
                blockchain_address: user.blockchain_address
            }
        });

    } catch (error) {
        console.error('Login error:', error);
        res.status(500).json({ error: 'Login failed' });
    }
});

// Get current user
router.get('/me', auth.verifyToken, async (req, res) => {
    try {
        const user = await db.get(
            'SELECT id, email, full_name, role, blockchain_address, created_at FROM users WHERE id = ?',
            [req.user.id]
        );
        res.json({ success: true, user });
    } catch (error) {
        res.status(500).json({ error: 'Failed to get user' });
    }
});

module.exports = router;