// server/utils/helpers.js
const db = require('../config/database');
const { ROLES, STATUS } = require('./constants');

async function getPatientByUserId(userId) {
    return db.get('SELECT patient_id FROM patients WHERE user_id = ?', [userId]);
}

async function getPatientById(patientId) {
    return db.get('SELECT * FROM patients WHERE patient_id = ?', [patientId]);
}

async function getUserById(userId) {
    return db.get('SELECT id, email, full_name, role, blockchain_address, created_at FROM users WHERE id = ?', [userId]);
}

async function getUserByEmail(email) {
    return db.get('SELECT * FROM users WHERE email = ?', [email]);
}

async function getFamilyRelationship(patientId, familyMemberId) {
    return db.get(
        'SELECT * FROM family_relationships WHERE patient_id = ? AND family_member_id = ?',
        [patientId, familyMemberId]
    );
}

async function hasApprovedFamilyConsent(patientId, familyMemberId) {
    const relationship = await db.get(
        `SELECT id FROM family_relationships 
         WHERE patient_id = ? AND family_member_id = ? AND status = ?`,
        [patientId, familyMemberId, STATUS.APPROVED]
    );
    return !!relationship;
}

async function createNotification(userId, message, type = 'info') {
    return db.run(
        `INSERT INTO notifications (user_id, message, type, created_at) VALUES (?, ?, ?, CURRENT_TIMESTAMP)`,
        [userId, message, type]
    );
}

function parsePagination(query) {
    const page = Math.max(1, parseInt(query.page) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(query.limit) || 50));
    const offset = (page - 1) * limit;
    return { page, limit, offset };
}

function createError(type, message, details = null) {
    const error = { type, message };
    if (details) error.details = details;
    return error;
}

const Errors = {
    VALIDATION: 'VALIDATION_ERROR',
    NOT_FOUND: 'NOT_FOUND',
    UNAUTHORIZED: 'UNAUTHORIZED',
    FORBIDDEN: 'FORBIDDEN',
    DUPLICATE: 'DUPLICATE',
    INTERNAL: 'INTERNAL_ERROR',
};

module.exports = {
    getPatientByUserId,
    getPatientById,
    getUserById,
    getUserByEmail,
    getFamilyRelationship,
    hasApprovedFamilyConsent,
    createNotification,
    parsePagination,
    createError,
    Errors,
};