// server/routes/blockchain.js
const express = require('express');
const path = require('path');
const fs = require('fs').promises;
const { web3, contract } = require('../config/blockchain');
const auth = require('../middleware/auth');
const logger = require('../utils/logger');
const { ROLES, DECISION_NAMES, CATEGORY_NAMES, ROLE_NAMES } = require('../utils/constants');
const { validateBody } = require('../middleware/validate');
const { schemas } = require('../utils/validation');
const { applyMasking } = require('../utils/masking');
const { hasApprovedFamilyConsent, parsePagination } = require('../utils/helpers');

const router = express.Router();

const DATA_PATH = path.join(__dirname, '../../data');

router.post('/access-request', auth.verifyToken, validateBody(schemas.blockchainAccessRequest), async (req, res) => {
    try {
        const { patientId, category } = req.validatedBody;
        const user = req.user;

        logger.info('Blockchain', 'Access request', { userId: user.id, patientId, category });

        let hasConsent = true;
        
        if (user.role === ROLES.PF) {
            hasConsent = await hasApprovedFamilyConsent(patientId, user.id);
            logger.info('Blockchain', 'Family consent check', { hasConsent });
            
            if (!hasConsent) {
                return res.json({
                    success: true,
                    granted: false,
                    error: 'ACCESS_DENIED',
                    message: 'You do not have permission to access this patient\'s data.',
                    details: 'The patient has not granted you access yet.'
                });
            }
        }

        const accounts = await web3.eth.getAccounts();
        const fromAddress = user.blockchain_address && user.blockchain_address.trim() !== '' 
            ? user.blockchain_address 
            : (accounts[0] || '0x0000000000000000000000000000000000000000');

        const categoryNum = parseInt(category);
        const attributeNum = 0;

        try {
            const result = await contract.methods.requestAccess(patientId, categoryNum, attributeNum)
                .call({ from: fromAddress });

            const decision = parseInt(result[0]);
            const granted = result[1];

            if (!granted) {
                return res.json({
                    success: true,
                    granted: false,
                    decision: DECISION_NAMES[decision],
                    message: 'Access denied by smart contract'
                });
            }

            const tx = await contract.methods.requestAccess(patientId, categoryNum, attributeNum)
                .send({ from: fromAddress, gas: 3000000 });
            
            logger.info('Blockchain', 'Access recorded on chain', { txHash: tx.transactionHash });
            
            const db = require('../config/database');
            await db.run(
                `INSERT INTO access_logs (requester_address, role, patient_id, category, attribute, timestamp, decision, granted) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
                [fromAddress, user.role, patientId, categoryNum, attributeNum, Date.now(), decision, granted ? 1 : 0]
            );

            const patientData = await loadPatientData(patientId);
            
            if (!patientData) {
                return res.status(404).json({ success: false, error: 'Patient not found' });
            }

            const maskedData = applyMasking(patientData, user.role, parseInt(category), hasConsent);

            if (maskedData && maskedData.error === 'ACCESS_DENIED') {
                return res.json({
                    success: true,
                    granted: false,
                    error: 'ACCESS_DENIED',
                    message: maskedData.message || 'Access denied',
                    details: maskedData.details
                });
            }

            logger.info('Blockchain', 'Access granted', { txHash: tx.transactionHash, patientId });

            res.json({
                success: true,
                granted: true,
                decision: DECISION_NAMES[decision],
                decisionCode: decision,
                data: maskedData,
                txHash: tx.transactionHash,
                role: user.role,
                message: `Access granted with ${DECISION_NAMES[decision]}`
            });

        } catch (contractError) {
            if (contractError.message.includes('revert')) {
                return res.status(403).json({
                    success: false,
                    error: 'Smart contract rejected the request',
                    details: contractError.message
                });
            }
            throw contractError;
        }

    } catch (error) {
        logger.error('Blockchain', 'Access request failed', { error: error.message });
        res.status(500).json({ success: false, error: error.message });
    }
});

router.get('/logs', auth.verifyToken, async (req, res) => {
    try {
        const user = req.user;
        const { page, limit, offset } = parsePagination(req.query);
        let formattedLogs = [];
        
        try {
            const logs = await contract.methods.getLogs().call();
            logger.info('Blockchain', 'Logs fetched from chain', { count: logs.length });
            
            formattedLogs = logs.map(log => formatLogEntry(log)).slice(offset, offset + limit);
        } catch (error) {
            logger.warn('Blockchain', 'Using database logs', { error: error.message });
            const db = require('../config/database');
            const dbLogs = await db.all(
                `SELECT * FROM access_logs ORDER BY created_at DESC LIMIT ? OFFSET ?`,
                [limit, offset]
            );
            formattedLogs = dbLogs.map(log => ({
                requester: log.requester_address,
                role: log.role,
                patientId: log.patient_id,
                category: log.category,
                attribute: log.attribute,
                timestamp: new Date(log.created_at).toISOString(),
                decision: log.decision,
                granted: log.granted === 1
            }));
        }

        if (user.role === ROLES.PF) {
            const db = require('../config/database');
            const approvedPatients = await db.all(
                `SELECT patient_id FROM family_relationships WHERE family_member_id = ? AND status = 'approved'`,
                [user.id]
            );
            const approvedIds = approvedPatients.map(p => p.patient_id);
            
            formattedLogs = formattedLogs.filter(log => {
                if (!approvedIds.includes(log.patientId)) return false;
                const requesterAddress = (log.requester || '').toLowerCase();
                const userAddress = (user.blockchain_address || '').toLowerCase();
                return userAddress === '' || requesterAddress === userAddress || log.role?.includes('PF');
            });
        }

        res.json({
            success: true,
            count: formattedLogs.length,
            data: formattedLogs,
            logs: formattedLogs
        });

    } catch (error) {
        logger.error('Blockchain', 'Failed to get logs', { error: error.message });
        const simulatedLogs = generateSimulatedLogs(req.user);
        res.json({
            success: true,
            count: simulatedLogs.length,
            data: simulatedLogs,
            logs: simulatedLogs,
            simulated: true,
            message: 'Using simulated logs (blockchain unavailable)'
        });
    }
});

router.get('/health', auth.verifyToken, async (req, res) => {
    try {
        await web3.eth.getChainId();
        const logs = await contract.methods.getLogCount().call();
        res.json({
            success: true,
            blockchain: 'connected',
            logCount: Number(logs)
        });
    } catch (error) {
        res.json({
            success: true,
            blockchain: 'disconnected',
            error: error.message,
            note: 'Using simulated logs'
        });
    }
});

router.get('/my-role', auth.verifyToken, async (req, res) => {
    try {
        const user = req.user;
        const accounts = await web3.eth.getAccounts();
        const fromAddress = user.blockchain_address || accounts[0];
        
        const role = await contract.methods.getMyRole().call({ from: fromAddress });
        
        let roleNumber;
        if (typeof role === 'bigint') {
            roleNumber = Number(role);
        } else if (typeof role === 'object' && role !== null && role.toString) {
            roleNumber = parseInt(role.toString());
        } else {
            roleNumber = parseInt(role);
        }
        
        logger.info('Blockchain', 'Role retrieved', { roleCode: roleNumber, roleName: ROLE_NAMES[roleNumber] });
        
        res.json({
            success: true,
            role: ROLE_NAMES[roleNumber],
            roleCode: roleNumber
        });
    } catch (error) {
        logger.error('Blockchain', 'Failed to get role', { error: error.message });
        res.status(500).json({ error: error.message });
    }
});

async function loadPatientData(patientId) {
    try {
        const filePath = path.join(DATA_PATH, `patient_${patientId}.json`);
        const data = await fs.readFile(filePath, 'utf8');
        return JSON.parse(data);
    } catch (error) {
        logger.warn('Blockchain', 'Patient data not found', { patientId });
        return null;
    }
}

function formatLogEntry(log) {
    const safeValue = (value) => {
        if (value === null || value === undefined) return null;
        if (typeof value === 'bigint') return Number(value);
        if (typeof value === 'object' && value !== null) {
            if (value.toString && typeof value.toString === 'function') {
                const str = value.toString();
                if (str.length < 15) return Number(str);
                return str;
            }
        }
        return value;
    };

    const roleCode = safeValue(log.role);
    const categoryCode = safeValue(log.category);
    const attributeCode = safeValue(log.attribute);
    
    return {
        requester: log.requester || 'Unknown',
        role: ROLE_NAMES[roleCode] || `Role ${roleCode}`,
        roleCode: roleCode,
        patientId: log.patientId || 'Unknown',
        category: CATEGORY_NAMES[categoryCode] || `Category ${categoryCode}`,
        categoryCode: categoryCode,
        attributeCode: attributeCode,
        timestamp: log.timestamp ? new Date(Number(safeValue(log.timestamp)) * 1000).toISOString() : new Date().toISOString(),
        decision: DECISION_NAMES[safeValue(log.decision)] || `Decision ${safeValue(log.decision)}`,
        decisionCode: safeValue(log.decision),
        granted: log.granted || false
    };
}

function generateSimulatedLogs(user) {
    const logs = [];
    const now = Date.now();
    const patients = user.role === ROLES.PF ? ['P002', 'P003'] : ['P001', 'P002', 'P003'];
    const categories = Object.values(CATEGORY_NAMES);
    const decisions = Object.values(DECISION_NAMES);
    
    for (let i = 0; i < 5; i++) {
        logs.push({
            requester: user.blockchain_address || '0xFamilyAddress',
            role: ROLE_NAMES[user.role] || user.role,
            roleCode: user.role,
            patientId: patients[Math.floor(Math.random() * patients.length)],
            category: categories[Math.floor(Math.random() * categories.length)],
            categoryCode: Math.floor(Math.random() * 3),
            timestamp: new Date(now).toISOString(),
            decision: decisions[Math.floor(Math.random() * decisions.length)],
            decisionCode: Math.floor(Math.random() * 3),
            granted: Math.random() > 0.2
        });
    }
    
    return logs.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
}

module.exports = router;