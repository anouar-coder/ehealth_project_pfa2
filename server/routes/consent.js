// server/routes/consent.js
const express = require('express');
const { v4: uuidv4 } = require('uuid');
const db = require('../config/database');
const auth = require('../middleware/auth');

const router = express.Router();

// Helper functions
function getCategoryName(category) {
    const names = ['Personal ID', 'Medical Data', 'Financial Data'];
    return names[category] || 'Unknown';
}

function getCategoryString(category) {
    const map = ['PID', 'MD', 'AFD'];
    return map[category] || null;
}

function getAccessTypeName(type) {
    return type === 'VConst' ? 'Family Access' : 'Legal Access';
}

// ===========================================
// FAMILY MEMBER REQUESTS ACCESS (VConst)
// ===========================================
router.post('/request', auth.verifyToken, async (req, res) => {
    try {
        const { patientId, category, reason } = req.body;
        const requesterId = req.user.id;
        const requesterName = req.user.full_name;

        console.log('📝 Consent request received:', { 
            patientId, 
            category, 
            reason, 
            requesterId, 
            requesterName 
        });

        // Validate input
        if (!patientId || category === undefined || !reason) {
            console.log('❌ Missing required fields');
            return res.status(400).json({ error: 'Missing required fields' });
        }

        // Check if user is a family member
        if (req.user.role !== 'PF') {
            console.log('❌ User is not a family member. Role:', req.user.role);
            return res.status(403).json({ error: 'Only family members can request access' });
        }

        // Check if patient exists
        const patient = await db.get(
            'SELECT * FROM patients WHERE patient_id = ?',
            [patientId]
        );

        if (!patient) {
            console.log('❌ Patient not found:', patientId);
            return res.status(404).json({ error: 'Patient not found' });
        }

        // Check if relationship exists
        const relationship = await db.get(
            'SELECT * FROM family_relationships WHERE patient_id = ? AND family_member_id = ?',
            [patientId, requesterId]
        );

        console.log('📊 Relationship found:', relationship);

        if (!relationship) {
            console.log('❌ No relationship found');
            return res.status(403).json({ 
                error: 'You are not authorized to request access for this patient. Please ask the patient to add you as a family member first.' 
            });
        }

        // Check if request already exists
        const existing = await db.get(
            'SELECT * FROM consent_requests WHERE patient_id = ? AND requester_id = ? AND status = "pending"',
            [patientId, requesterId]
        );

        if (existing) {
            console.log('❌ Pending request already exists');
            return res.status(400).json({ error: 'You already have a pending request for this patient' });
        }

        // Convert category number to string for database
        const categoryString = getCategoryString(category);
        
        if (!categoryString) {
            console.log('❌ Invalid category:', category);
            return res.status(400).json({ error: 'Invalid data category' });
        }

        const requestUuid = uuidv4();

        // Create consent request - with all required fields
        await db.run(
            `INSERT INTO consent_requests (
                request_uuid, 
                patient_id, 
                requester_id, 
                requester_name,
                data_category, 
                reason, 
                status, 
                access_type,
                created_at
             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`,
            [
                requestUuid, 
                patientId, 
                requesterId, 
                requesterName || 'Family Member',
                categoryString, 
                reason, 
                'pending', 
                'VConst'
            ]
        );

        console.log('✅ Consent request created:', requestUuid);
        console.log('   Category:', category, '→', categoryString);

        // Create notification for patient
        if (patient.user_id) {
            const categoryName = getCategoryName(category);
            await db.run(
                `INSERT INTO notifications (user_id, message, type, created_at) 
                 VALUES (?, ?, ?, CURRENT_TIMESTAMP)`,
                [
                    patient.user_id,
                    `${requesterName || 'A family member'} requested access to your ${categoryName} data. Reason: ${reason}`,
                    'consent_request'
                ]
            );
            console.log('📨 Notification sent to patient');
        }

        res.json({ 
            success: true, 
            message: 'Request sent to patient for approval',
            requestUuid 
        });

    } catch (error) {
        console.error('❌ Error creating consent request:', error);
        res.status(500).json({ error: 'Failed to create request: ' + error.message });
    }
});

// ===========================================
// GET PENDING REQUESTS FOR A PATIENT
// ===========================================
router.get('/pending/:patientId', auth.verifyToken, async (req, res) => {
    try {
        const { patientId } = req.params;

        // Verify that the requester is the patient
        if (req.user.role === 'PA') {
            const patient = await db.get(
                'SELECT user_id FROM patients WHERE patient_id = ?',
                [patientId]
            );
            if (!patient || patient.user_id !== req.user.id) {
                return res.status(403).json({ error: 'Access denied' });
            }
        }

        const requests = await db.all(
            `SELECT * FROM consent_requests 
             WHERE patient_id = ? AND status = 'pending'
             ORDER BY created_at DESC`,
            [patientId]
        );

        // Convert category strings back to numbers for frontend
        const categoryMap = { 'PID': 0, 'MD': 1, 'AFD': 2 };
        
        const formattedRequests = requests.map(req => ({
            ...req,
            data_category: categoryMap[req.data_category] || 0
        }));

        res.json(formattedRequests);

    } catch (error) {
        console.error('Error fetching pending requests:', error);
        res.status(500).json({ error: 'Failed to fetch requests' });
    }
});

// ===========================================
// PATIENT RESPONDS TO REQUEST
// ===========================================
router.post('/respond', auth.verifyToken, async (req, res) => {
    try {
        const { requestId, approve } = req.body;

        // Get request details
        const request = await db.get(
            'SELECT * FROM consent_requests WHERE id = ?',
            [requestId]
        );

        if (!request) {
            return res.status(404).json({ error: 'Request not found' });
        }

        // Verify that the user is the patient
        const patient = await db.get(
            'SELECT user_id FROM patients WHERE patient_id = ?',
            [request.patient_id]
        );

        if (!patient || patient.user_id !== req.user.id) {
            return res.status(403).json({ error: 'Only the patient can respond to this request' });
        }

        // Update status
        await db.run(
            'UPDATE consent_requests SET status = ?, responded_at = CURRENT_TIMESTAMP WHERE id = ?',
            [approve ? 'approved' : 'denied', requestId]
        );

        // Notify requester
        await db.run(
            `INSERT INTO notifications (user_id, message, type, created_at) VALUES (?, ?, ?, CURRENT_TIMESTAMP)`,
            [
                request.requester_id,
                `Your request for patient ${request.patient_id} was ${approve ? 'approved ✅' : 'denied ❌'}`,
                'consent_response'
            ]
        );

        res.json({ 
            success: true, 
            message: `Request ${approve ? 'approved' : 'denied'} successfully` 
        });

    } catch (error) {
        console.error('Error responding to request:', error);
        res.status(500).json({ error: 'Failed to respond to request' });
    }
});

// ===========================================
// GET USER'S REQUESTS (FOR FAMILY MEMBERS)
// ===========================================
router.get('/my-requests', auth.verifyToken, async (req, res) => {
    try {
        const requests = await db.all(
            `SELECT cr.*, p.full_name as patient_name
             FROM consent_requests cr
             LEFT JOIN patients p ON cr.patient_id = p.patient_id
             WHERE cr.requester_id = ?
             ORDER BY cr.created_at DESC`,
            [req.user.id]
        );

        // Convert category strings back to numbers for frontend
        const categoryMap = { 'PID': 0, 'MD': 1, 'AFD': 2 };
        
        const formattedRequests = requests.map(req => ({
            ...req,
            data_category: categoryMap[req.data_category] || 0
        }));

        res.json(formattedRequests);

    } catch (error) {
        console.error('Error fetching user requests:', error);
        res.status(500).json({ error: 'Failed to fetch requests' });
    }
});

// ===========================================
// ADD FAMILY RELATIONSHIP
// ===========================================
router.post('/family/add', auth.verifyToken, async (req, res) => {
    try {
        const { familyMemberEmail, relationship } = req.body;

        if (req.user.role !== 'PA') {
            return res.status(403).json({ error: 'Only patients can add family members' });
        }

        // Get patient ID
        const patient = await db.get(
            'SELECT patient_id FROM patients WHERE user_id = ?',
            [req.user.id]
        );

        if (!patient) {
            return res.status(404).json({ error: 'Patient record not found' });
        }

        // Find family member by email
        const familyMember = await db.get(
            'SELECT id FROM users WHERE email = ? AND role = "PF"',
            [familyMemberEmail]
        );

        if (!familyMember) {
            return res.status(404).json({ error: 'Family member not found. Make sure they are registered with role PF.' });
        }

        // Check if relationship already exists
        const existing = await db.get(
            'SELECT * FROM family_relationships WHERE patient_id = ? AND family_member_id = ?',
            [patient.patient_id, familyMember.id]
        );

        if (existing) {
            return res.status(400).json({ error: 'Relationship already exists' });
        }

        // Add relationship
        await db.run(
            `INSERT INTO family_relationships (patient_id, family_member_id, relationship, created_at)
             VALUES (?, ?, ?, CURRENT_TIMESTAMP)`,
            [patient.patient_id, familyMember.id, relationship]
        );

        // Notify family member
        await db.run(
            `INSERT INTO notifications (user_id, message, type, created_at) VALUES (?, ?, ?, CURRENT_TIMESTAMP)`,
            [familyMember.id, `You have been added as a family member (${relationship}) for patient ${patient.patient_id}`, 'family_added']
        );

        res.json({ success: true, message: 'Family member added successfully' });

    } catch (error) {
        console.error('Error adding family member:', error);
        res.status(500).json({ error: 'Failed to add family member' });
    }
});

// ===========================================
// GET PATIENT'S FAMILY MEMBERS
// ===========================================
router.get('/family/:patientId', auth.verifyToken, async (req, res) => {
    try {
        const { patientId } = req.params;

        const family = await db.all(
            `SELECT fr.*, u.full_name, u.email
             FROM family_relationships fr
             JOIN users u ON fr.family_member_id = u.id
             WHERE fr.patient_id = ?
             ORDER BY fr.created_at DESC`,
            [patientId]
        );

        res.json(family);

    } catch (error) {
        console.error('Error fetching family members:', error);
        res.status(500).json({ error: 'Failed to fetch family members' });
    }
});

// ===========================================
// DEBUG: Check relationship
// ===========================================
router.get('/debug/relationship/:patientId/:familyMemberId', auth.verifyToken, async (req, res) => {
    try {
        const { patientId, familyMemberId } = req.params;
        
        const relationship = await db.get(
            'SELECT * FROM family_relationships WHERE patient_id = ? AND family_member_id = ?',
            [patientId, familyMemberId]
        );
        
        const patient = await db.get(
            'SELECT * FROM patients WHERE patient_id = ?',
            [patientId]
        );
        
        const familyMember = await db.get(
            'SELECT * FROM users WHERE id = ?',
            [familyMemberId]
        );
        
        res.json({
            relationship,
            patient,
            familyMember
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

module.exports = router;