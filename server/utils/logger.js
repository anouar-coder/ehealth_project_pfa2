// server/utils/logger.js

const LOG_LEVELS = {
    DEBUG: 0,
    INFO: 1,
    WARN: 2,
    ERROR: 3,
};

const currentLevel = process.env.LOG_LEVEL ? LOG_LEVELS[process.env.LOG_LEVEL.toUpperCase()] : LOG_LEVELS.INFO;

function formatMessage(level, context, message, data = null) {
    const timestamp = new Date().toISOString();
    const logObject = {
        timestamp,
        level,
        context,
        message,
    };
    if (data) logObject.data = data;
    return logObject;
}

function log(level, context, message, data = null) {
    if (LOG_LEVELS[level] < currentLevel) return;
    
    const formatted = formatMessage(level, context, message, data);
    const output = JSON.stringify(formatted);
    
    switch (level) {
        case 'DEBUG':
        case 'INFO':
            console.log(output);
            break;
        case 'WARN':
            console.warn(output);
            break;
        case 'ERROR':
            console.error(output);
            break;
    }
}

const logger = {
    debug: (context, message, data) => log('DEBUG', context, message, data),
    info: (context, message, data) => log('INFO', context, message, data),
    warn: (context, message, data) => log('WARN', context, message, data),
    error: (context, message, data) => log('ERROR', context, message, data),
};

module.exports = logger;