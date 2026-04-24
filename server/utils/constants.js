// server/utils/constants.js

const ROLES = {
    PA: 'PA', // Patient
    PF: 'PF', // Family Member
    HP: 'HP', // Doctor
    HI: 'HI', // Hospital
    IN: 'IN', // Insurance
    RE: 'RE', // Researcher
    TS: 'TS', // Tech System
    LS: 'LS', // Legal System
};

const ROLE_NAMES = {
    0: 'Patient',
    1: 'Family Member',
    2: 'Doctor',
    3: 'Hospital',
    4: 'Insurance',
    5: 'Researcher',
    6: 'Tech System',
    7: 'Legal System',
    [ROLES.PA]: 'Patient',
    [ROLES.PF]: 'Family Member',
    [ROLES.HP]: 'Doctor',
    [ROLES.HI]: 'Hospital',
    [ROLES.IN]: 'Insurance',
    [ROLES.RE]: 'Researcher',
    [ROLES.TS]: 'Tech System',
    [ROLES.LS]: 'Legal System',
};

const CATEGORIES = {
    PID: 0, // Personal ID
    MD: 1,  // Medical Data
    AFD: 2, // Admin/Financial
};

const CATEGORY_NAMES = {
    [CATEGORIES.PID]: 'Personal ID',
    [CATEGORIES.MD]: 'Medical Data',
    [CATEGORIES.AFD]: 'Admin/Financial',
};

const CATEGORY_CODES = {
    'PID': CATEGORIES.PID,
    'MD': CATEGORIES.MD,
    'AFD': CATEGORIES.AFD,
};

const DECISIONS = {
    V: 0,       // Visible
    VCONST: 1,   // Family Consent (VConst)
    VCONF: 2,    // Legal Consent (VConf)
    PSEUDO: 3,   // Pseudonymization
    GEN: 4,      // Generalization
    AGGR: 5,     // Aggregation
    SUPPR: 6,    // Suppression
};

const DECISION_NAMES = {
    0: 'V (Visible)',
    1: 'VConst (Family Consent)',
    2: 'VConf (Legal Consent)',
    3: 'Pseudo (Pseudonymization)',
    4: 'Gen (Generalization)',
    5: 'Aggr (Aggregation)',
    6: 'Suppr (Suppression)',
    [DECISIONS.V]: 'V (Visible)',
    [DECISIONS.VCONST]: 'VConst (Family Consent)',
    [DECISIONS.VCONF]: 'VConf (Legal Consent)',
    [DECISIONS.PSEUDO]: 'Pseudo (Pseudonymization)',
    [DECISIONS.GEN]: 'Gen (Generalization)',
    [DECISIONS.AGGR]: 'Aggr (Aggregation)',
    [DECISIONS.SUPPR]: 'Suppr (Suppression)',
};

const STATUS = {
    PENDING: 'pending',
    APPROVED: 'approved',
    DENIED: 'denied',
    REVOKED: 'revoked',
};

const ACCESS_TYPES = {
    VCONST: 'VConst', // Family Consent
    VCONF: 'VConf',  // Legal Consent
};

const PAGINATION = {
    DEFAULT_PAGE: 1,
    DEFAULT_LIMIT: 50,
    MAX_LIMIT: 100,
};

const HTTP_STATUS = {
    OK: 200,
    CREATED: 201,
    BAD_REQUEST: 400,
    UNAUTHORIZED: 401,
    FORBIDDEN: 403,
    NOT_FOUND: 404,
    TOO_MANY_REQUESTS: 429,
    INTERNAL_ERROR: 500,
};

module.exports = {
    ROLES,
    ROLE_NAMES,
    CATEGORIES,
    CATEGORY_NAMES,
    CATEGORY_CODES,
    DECISIONS,
    DECISION_NAMES,
    STATUS,
    ACCESS_TYPES,
    PAGINATION,
    HTTP_STATUS,
};