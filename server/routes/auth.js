// server/routes/auth.js
const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../config/database');
const auth = require('../middleware/auth');
const logger = require('../utils/logger');
const { schemas } = require('../utils/validation');
const { validateBody } = require('../middleware/validate');
const { authLimiter } = require('../middleware/rateLimiter');
const { createNotification, getUserByEmail, Errors } = require('../utils/helpers');

const router = express.Router();

router.post('/register', authLimiter, validateBody(schemas.register), async (req, res) => {
    try {
        const { email, password, full_name, role, blockchain_address } = req.validatedBody;

        const existingUser = await getUserByEmail(email);
        if (existingUser) {
            return res.status(400).json({ error: 'User already exists' });
        }

        const salt = await bcrypt.genSalt(10);
        const password_hash = await bcrypt.hash(password, salt);

        const result = await db.run(
            `INSERT INTO users (email, password_hash, full_name, role, blockchain_address) 
             VALUES (?, ?, ?, ?, ?)`,
            [email, password_hash, full_name, role, blockchain_address || null]
        );

        const newUser = await db.get('SELECT * FROM users WHERE id = ?', [result.id]);
        const token = auth.generateToken(newUser);

        await createNotification(result.id, `Welcome to E-Health platform, ${full_name}!`);

        logger.info('Auth', 'User registered', { userId: newUser.id, role });

        res.status(201).json({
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
        logger.error('Auth', 'Registration failed', { error: error.message });
        res.status(500).json({ error: 'Registration failed' });
    }
});

router.post('/login', authLimiter, validateBody(schemas.login), async (req, res) => {
    try {
        const { email, password } = req.validatedBody;

        const user = await getUserByEmail(email);
        if (!user) {
            logger.warn('Auth', 'Login failed - user not found', { email });
            return res.status(401).json({ error: 'Invalid credentials' });
        }

        const validPassword = await bcrypt.compare(password, user.password_hash);
        if (!validPassword) {
            logger.warn('Auth', 'Login failed - invalid password', { email });
            return res.status(401).json({ error: 'Invalid credentials' });
        }

        const token = auth.generateToken(user);
        logger.info('Auth', 'User logged in', { userId: user.id });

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
        logger.error('Auth', 'Login failed', { error: error.message });
        res.status(500).json({ error: 'Login failed' });
    }
});

router.get('/me', auth.verifyToken, async (req, res) => {
    try {
        const user = await db.get(
            'SELECT id, email, full_name, role, blockchain_address, created_at FROM users WHERE id = ?',
            [req.user.id]
        );
        res.json({ success: true, user });
    } catch (error) {
        logger.error('Auth', 'Failed to get user', { error: error.message });
        res.status(500).json({ error: 'Failed to get user' });
    }
});

module.exports = router;