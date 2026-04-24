// server/middleware/validate.js
const { validate } = require('../utils/validation');

function validateBody(schema) {
    return (req, res, next) => {
        const result = validate(schema, req.body);
        if (!result.success) {
            return res.status(400).json(result.error);
        }
        req.validatedBody = result.data;
        next();
    };
}

function validateQuery(schema) {
    return (req, res, next) => {
        const result = validate(schema, req.query);
        if (!result.success) {
            return res.status(400).json(result.error);
        }
        req.validatedQuery = result.data;
        next();
    };
}

module.exports = { validateBody, validateQuery };