// server/routes/blockchain.js
const express = require('express');
const path = require('path');
const fs = require('fs').promises;
const { web3, contract } = require('../config/blockchain');
const auth = require('../middleware/auth');

const router = express.Router();

// Path to patient data (JSON files)
const DATA_PATH = path.join(__dirname, '../../data');
const { applyMasking } = require('../utils/masking');

// ===========================================
// VÉRIFIER LE CONSENTEMENT FAMILLE
// ===========================================
async function checkFamilyConsent(patientId, familyMemberId) {
    try {
        const db = require('../config/database');
        
        const relationship = await db.get(
            `SELECT * FROM family_relationships 
             WHERE patient_id = ? AND family_member_id = ? AND status = 'approved'`,
            [patientId, familyMemberId]
        );
        
        return !!relationship;
    } catch (error) {
        console.error('❌ Erreur vérification consentement:', error);
        return false;
    }
}

// ===========================================
// Access Request Endpoint
// ===========================================
router.post('/access-request', auth.verifyToken, async (req, res) => {
    try {
        const { patientId, category } = req.body;
        const user = req.user;

        console.log('\n' + '='.repeat(50));
        console.log('🔐 BLOCKCHAIN ACCESS REQUEST');
        console.log('='.repeat(50));
        console.log(`👤 User: ${user.email} (${user.role})`);
        console.log(`🆔 Patient: ${patientId}`);
        console.log(`📂 Category: ${getCategoryName(category)}`);

        // Vérifier le consentement pour les membres de famille
        let hasConsent = true; // Par défaut pour les autres rôles
        
        if (user.role === 'PF') {
            console.log('👪 Membre de famille - vérification du consentement...');
            hasConsent = await checkFamilyConsent(patientId, user.id);
            console.log(`   Consentement: ${hasConsent ? '✅ OUI' : '❌ NON'}`);
            
            if (!hasConsent) {
                return res.json({
                    success: true,
                    granted: false,
                    error: 'ACCESS_DENIED',
                    message: 'Vous n\'avez pas la permission d\'accéder aux données de ce patient.',
                    details: 'Le patient ne vous a pas encore accordé l\'accès.'
                });
            }
        }

        // Get blockchain accounts
        const accounts = await web3.eth.getAccounts();
        
        // Use user's blockchain address if available, otherwise first account
        const fromAddress = user.blockchain_address || accounts[0];
        console.log(`📍 From address: ${fromAddress}`);

        // Call smart contract to check access (simulation)
        console.log('📞 Calling smart contract...');
        const result = await contract.methods.requestAccess(patientId, category)
            .call({ from: fromAddress });

        const decision = parseInt(result[0]);
        const granted = result[1];

        console.log(`✅ Decision: ${getDecisionName(decision)} (${decision})`);
        console.log(`🔓 Granted: ${granted}`);

        if (!granted) {
            return res.json({
                success: true,
                granted: false,
                decision: getDecisionName(decision),
                message: 'Accès refusé par le smart contract'
            });
        }

        // Submit actual transaction to blockchain
        console.log('📝 Submitting transaction to blockchain...');
        const tx = await contract.methods.requestAccess(patientId, category)
            .send({ 
                from: fromAddress, 
                gas: 3000000 
            });

        console.log(`✅ Transaction hash: ${tx.transactionHash}`);

        // Load patient data from JSON file
        console.log(`📁 Loading patient data for ${patientId}...`);
        const patientData = await loadPatientData(patientId);
        
        if (!patientData) {
            return res.status(404).json({ 
                success: false,
                error: 'Patient non trouvé' 
            });
        }

        console.log(`✅ Patient data loaded for ${patientData.name || patientId}`);

        // Apply masking based on role, decision, and consent
        console.log('🎭 Applying data masking...');
        const maskedData = applyMasking(patientData, user.role, category, hasConsent);

        // Vérifier si le masking a retourné une erreur
        if (maskedData && maskedData.error === 'ACCESS_DENIED') {
            return res.json({
                success: true,
                granted: false,
                error: 'ACCESS_DENIED',
                message: maskedData.message || 'Accès refusé',
                details: maskedData.details
            });
        }

        console.log('='.repeat(50) + '\n');

        res.json({
            success: true,
            granted: true,
            decision: getDecisionName(decision),
            decisionCode: decision,
            data: maskedData,
            txHash: tx.transactionHash,
            role: user.role,
            message: `Accès accordé avec ${getDecisionName(decision)}`
        });

    } catch (error) {
        console.error('❌ Blockchain error:', error);
        
        if (error.message.includes('revert')) {
            return res.status(403).json({
                success: false,
                error: 'Smart contract a rejeté la requête',
                details: error.message
            });
        }
        
        res.status(500).json({ 
            success: false,
            error: error.message 
        });
    }
});

// ===========================================
// Get Access Logs
// ===========================================
router.get('/logs', auth.verifyToken, async (req, res) => {
    try {
        console.log('\n📋 Fetching blockchain logs...');
        const user = req.user;
        
        let logs = [];
        let formattedLogs = [];
        
        try {
            logs = await contract.methods.getLogs().call();
            console.log(`✅ Found ${logs.length} logs from blockchain`);
            
            formattedLogs = logs.map(log => {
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

                // Obtenir le code du rôle pour le mapping
                const roleCode = safeValue(log.role);
                
                return {
                    requester: log.requester || 'Unknown',
                    role: getRoleName(roleCode),
                    roleCode: roleCode,
                    patientId: log.patientId || 'Unknown',
                    category: getCategoryName(safeValue(log.category)),
                    categoryCode: safeValue(log.category),
                    timestamp: log.timestamp ? new Date(Number(safeValue(log.timestamp)) * 1000).toLocaleString('fr-FR') : new Date().toLocaleString('fr-FR'),
                    decision: getDecisionName(safeValue(log.decision)),
                    decisionCode: safeValue(log.decision),
                    granted: log.granted || false
                };
            });
            
        } catch (error) {
            console.log('⚠️ Could not fetch logs from blockchain, using simulated logs');
            console.log('Error:', error.message);
            
            formattedLogs = generateSimulatedLogs(user);
        }

        // Filtrer les logs pour les membres de famille
        if (user.role === 'PF') {
            const db = require('../config/database');
            
            const approvedPatients = await db.all(
                `SELECT patient_id FROM family_relationships 
                 WHERE family_member_id = ? AND status = 'approved'`,
                [user.id]
            );
            
            const approvedIds = approvedPatients.map(p => p.patient_id);
            console.log('✅ Patients approuvés:', approvedIds);
            
            formattedLogs = formattedLogs.filter(log => 
                approvedIds.includes(log.patientId) &&
                (log.requester?.toLowerCase() === user.blockchain_address?.toLowerCase() || 
                 log.role?.includes('PF'))
            );
        }

        console.log(`📊 Returning ${formattedLogs.length} logs`);

        res.json({
            success: true,
            count: formattedLogs.length,
            logs: formattedLogs
        });

    } catch (error) {
        console.error('❌ Error getting logs:', error);
        
        const simulatedLogs = generateSimulatedLogs(req.user);
        
        res.json({
            success: true,
            count: simulatedLogs.length,
            logs: simulatedLogs,
            simulated: true,
            message: 'Using simulated logs (blockchain unavailable)'
        });
    }
});

// ===========================================
// Generate Simulated Logs
// ===========================================
function generateSimulatedLogs(user) {
    const logs = [];
    const now = Date.now();
    
    if (user && user.role === 'PF') {
        const patients = ['P002', 'P003'];
        
        for (let i = 0; i < 5; i++) {
            const date = new Date(now - i * 86400000);
            const patientId = patients[Math.floor(Math.random() * patients.length)];
            
            logs.push({
                requester: user.blockchain_address || '0xFamilyAddress',
                role: 'PF (Family)',
                roleCode: 1,
                patientId: patientId,
                category: ['PID (Personal ID)', 'MD (Medical Data)', 'AFD (Admin/Financial)'][Math.floor(Math.random() * 3)],
                categoryCode: Math.floor(Math.random() * 3),
                timestamp: date.toLocaleString('fr-FR'),
                decision: ['V (Visible)', 'Pseudo (Pseudonymization)', 'Gen (Generalization)'][Math.floor(Math.random() * 3)],
                decisionCode: Math.floor(Math.random() * 3),
                granted: true
            });
        }
    } else {
        const patients = ['P001', 'P002', 'P003'];
        for (let i = 0; i < 10; i++) {
            const date = new Date(now - i * 3600000);
            logs.push({
                requester: `0x${Math.random().toString(16).substring(2, 10)}`,
                role: ['PA', 'HP', 'IN'][Math.floor(Math.random() * 3)] + ' (Role)',
                roleCode: Math.floor(Math.random() * 8),
                patientId: patients[Math.floor(Math.random() * patients.length)],
                category: ['PID (Personal ID)', 'MD (Medical Data)', 'AFD (Admin/Financial)'][Math.floor(Math.random() * 3)],
                categoryCode: Math.floor(Math.random() * 3),
                timestamp: date.toLocaleString('fr-FR'),
                decision: ['V (Visible)', 'Pseudo (Pseudonymization)', 'Gen (Generalization)'][Math.floor(Math.random() * 3)],
                decisionCode: Math.floor(Math.random() * 3),
                granted: Math.random() > 0.2
            });
        }
    }
    
    return logs.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
}

// ===========================================
// Get User's Role from Blockchain (CORRIGÉ)
// ===========================================
router.get('/my-role', auth.verifyToken, async (req, res) => {
    try {
        const user = req.user;
        const accounts = await web3.eth.getAccounts();
        const fromAddress = user.blockchain_address || accounts[0];
        
        const role = await contract.methods.getMyRole().call({ from: fromAddress });
        
        // 🔧 CORRECTION : Convertir BigInt en nombre
        let roleNumber;
        if (typeof role === 'bigint') {
            roleNumber = Number(role);
        } else if (typeof role === 'object' && role !== null && role.toString) {
            roleNumber = parseInt(role.toString());
        } else {
            roleNumber = parseInt(role);
        }
        
        console.log(`📍 Rôle récupéré: ${roleNumber} -> ${getRoleName(roleNumber)}`);
        
        res.json({
            success: true,
            role: getRoleName(roleNumber),
            roleCode: roleNumber
        });
    } catch (error) {
        console.error('Error getting role:', error);
        res.status(500).json({ error: error.message });
    }
});

// ===========================================
// Helper Functions
// ===========================================

async function loadPatientData(patientId) {
    try {
        const filePath = path.join(DATA_PATH, `patient_${patientId}.json`);
        console.log(`   📍 Loading from: ${filePath}`);
        const data = await fs.readFile(filePath, 'utf8');
        return JSON.parse(data);
    } catch (error) {
        console.error(`❌ Error loading patient ${patientId}:`, error.message);
        return null;
    }
}

function getDecisionName(decision) {
    const num = parseInt(decision);
    const decisions = [
        'V (Visible)',
        'Pseudo (Pseudonymization)',
        'Gen (Generalization)',
        'Aggr (Aggregation)',
        'Suppr (Suppression)'
    ];
    return decisions[num] || `Unknown (${num})`;
}

function getRoleName(role) {
    const num = parseInt(role);
    const roles = [
        'PA (Patient)',
        'PF (Family)',
        'HP (Doctor)',
        'HI (Hospital)',
        'IN (Insurance)',
        'RE (Researcher)',
        'TS (Tech System)',
        'LS (Legal System)'
    ];
    return roles[num] || `Role ${num}`;
}

function getCategoryName(cat) {
    const num = parseInt(cat);
    const categories = [
        'PID (Personal ID)',
        'MD (Medical Data)',
        'AFD (Admin/Financial)'
    ];
    return categories[num] || `Category ${num}`;
}

module.exports = router;