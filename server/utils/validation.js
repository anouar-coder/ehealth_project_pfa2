// server/utils/validation.js
const { z } = require('zod');
const { ROLES, CATEGORIES } = require('./constants');

const emailSchema = z.string().email('Invalid email format');
const passwordSchema = z.string().min(8, 'Password must be at least 8 characters');
const uuidSchema = z.string().uuid('Invalid UUID format');

const schemas = {
    register: z.object({
        email: emailSchema,
        password: passwordSchema,
        full_name: z.string().min(2, 'Name must be at least 2 characters'),
        role: z.enum(Object.values(ROLES), 'Invalid role'),
        blockchain_address: z.string().optional(),
    }),

    login: z.object({
        email: emailSchema,
        password: z.string().min(1, 'Password is required'),
    }),

    consentRequest: z.object({
        patientId: z.string().min(1, 'Patient ID is required'),
        category: z.enum(['0', '1', '2'], 'Invalid category'),
        reason: z.string().min(5, 'Reason must be at least 5 characters'),
    }),

    consentResponse: z.object({
        requestId: z.number().int().positive('Invalid request ID'),
        approve: z.boolean(),
    }),

    familyAdd: z.object({
        familyMemberEmail: emailSchema,
        relationship: z.string().min(2, 'Relationship is required'),
    }),

    familyAddRequest: z.object({
        email: emailSchema,
        relationship: z.string().min(2, 'Relationship is required'),
        note: z.string().optional(),
    }),

    legalRequest: z.object({
        patientId: z.string().min(1, 'Patient ID is required'),
        caseNumber: z.string().min(1, 'Case number is required'),
        judgeName: z.string().min(1, 'Judge name is required'),
        courtName: z.string().min(1, 'Court name is required'),
        category: z.any().optional(),
        reason: z.string().min(1, 'Reason is required'),
    }),

    blockchainAccessRequest: z.object({
        patientId: z.string().min(1, 'Patient ID is required'),
        category: z.coerce.number().int().min(0).max(2),
    }),

    pagination: z.object({
        page: z.coerce.number().int().positive().optional(),
        limit: z.coerce.number().int().positive().max(100).optional(),
    }),
};

function validate(schema, data) {
    try {
        return { success: true, data: schema.parse(data) };
    } catch (error) {
        return {
            success: false,
            error: {
                type: 'VALIDATION_ERROR',
                message: 'Validation failed',
                details: error.errors.map(e => ({
                    field: e.path.join('.'),
                    message: e.message,
                })),
            },
        };
    }
}

module.exports = {
    schemas,
    validate,
};