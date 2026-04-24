// server/routes/notifications.js
const express = require('express');
const db = require('../config/database');
const auth = require('../middleware/auth');
const logger = require('../utils/logger');
const { parsePagination } = require('../utils/helpers');
const { validateQuery } = require('../middleware/validate');
const { schemas } = require('../utils/validation');

const router = express.Router();

router.get('/', auth.verifyToken, validateQuery(schemas.pagination), async (req, res) => {
    try {
        const { page, limit, offset } = parsePagination(req.query);
        const { user } = req;

        const notifications = await db.all(
            `SELECT * FROM notifications 
             WHERE user_id = ? 
             ORDER BY created_at DESC 
             LIMIT ? OFFSET ?`,
            [user.id, limit, offset]
        );

        const countResult = await db.get(
            'SELECT COUNT(*) as total FROM notifications WHERE user_id = ?',
            [user.id]
        );

        res.json({
            success: true,
            data: notifications,
            pagination: {
                page,
                limit,
                total: countResult.total,
                totalPages: Math.ceil(countResult.total / limit)
            }
        });
    } catch (error) {
        logger.error('Notifications', 'Failed to fetch', { error: error.message });
        res.status(500).json({ error: 'Failed to fetch notifications' });
    }
});

router.put('/:id/read', auth.verifyToken, async (req, res) => {
    try {
        const { id } = req.params;

        const result = await db.run(
            'UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?',
            [id, req.user.id]
        );

        if (result.changes === 0) {
            return res.status(404).json({ error: 'Notification not found' });
        }

        res.json({ success: true });
    } catch (error) {
        logger.error('Notifications', 'Failed to update', { error: error.message });
        res.status(500).json({ error: 'Failed to update notification' });
    }
});

router.put('/read-all', auth.verifyToken, async (req, res) => {
    try {
        await db.run(
            'UPDATE notifications SET is_read = 1 WHERE user_id = ?',
            [req.user.id]
        );

        res.json({ success: true });
    } catch (error) {
        logger.error('Notifications', 'Failed to mark all read', { error: error.message });
        res.status(500).json({ error: 'Failed to update notifications' });
    }
});

module.exports = router;