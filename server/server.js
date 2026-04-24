const express = require('express');
const cors = require('cors');
const path = require('path');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;
const logger = require('./utils/logger');
const { apiLimiter, authLimiter } = require('./middleware/rateLimiter');

// ── IMPORT ROUTES ────────────────────────────────────────────────────────────
const authRoutes          = require('./routes/auth');
const notificationsRoutes = require('./routes/notifications');
const blockchainRoutes    = require('./routes/blockchain');
const consentRoutes       = require('./routes/consent');
const permissionsRoutes   = require('./routes/permissions');
const legalRoutes         = require('./routes/legal');
const familyRoutes        = require('./routes/family');
const patientRoutes       = require('./routes/patients');
const adminRoutes         = require('./routes/admin');

// ── MIDDLEWARE ───────────────────────────────────────────────────────────────
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(apiLimiter);

// Serve static files from /client
app.use(express.static(path.join(__dirname, '../client')));

// ── API ROUTES ───────────────────────────────────────────────────────────────
app.use('/api/auth',          authRoutes);
app.use('/api/notifications', notificationsRoutes);
app.use('/api/blockchain',    blockchainRoutes);
app.use('/api/consent',       consentRoutes);
app.use('/api/permissions',   permissionsRoutes);
app.use('/api/legal',         legalRoutes);
app.use('/api/family',        familyRoutes);
app.use('/api/patients',      patientRoutes);
app.use('/api/admin',         adminRoutes);

// ── TEST ROUTE ───────────────────────────────────────────────────────────────
app.get('/api/test', (req, res) => {
    res.json({
        success: true,
        message: '✅ Server is working!',
        timestamp: new Date().toISOString()
    });
});

// ── LOGIN / ROOT ─────────────────────────────────────────────────────────────
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, '../client/login.html'));
});

// ── ROLE-SPECIFIC DASHBOARD ROUTES ──────────────────────────────────────────
app.get('/patient-dashboard', (req, res) => {
    res.sendFile(path.join(__dirname, '../client/patient-dashboard.html'));
});

app.get('/doctor-dashboard', (req, res) => {
    res.sendFile(path.join(__dirname, '../client/doctor-dashboard.html'));
});

app.get('/hospital-dashboard', (req, res) => {
    res.sendFile(path.join(__dirname, '../client/hospital-dashboard.html'));
});

app.get('/insurance-dashboard', (req, res) => {
    res.sendFile(path.join(__dirname, '../client/insurance-dashboard.html'));
});

app.get('/researcher-dashboard', (req, res) => {
    res.sendFile(path.join(__dirname, '../client/researcher-dashboard.html'));
});

app.get('/tech-dashboard', (req, res) => {
    res.sendFile(path.join(__dirname, '../client/tech-dashboard.html'));
});

app.get('/legal-dashboard', (req, res) => {
    res.sendFile(path.join(__dirname, '../client/legal-dashboard.html'));
});

app.get('/family-dashboard', (req, res) => {
    res.sendFile(path.join(__dirname, '../client/family-dashboard.html'));
});

// ── 404 HANDLER ──────────────────────────────────────────────────────────────
app.use((req, res) => {
    res.status(404).json({ error: 'Route not found' });
});

// ── GLOBAL ERROR HANDLER ─────────────────────────────────────────────────────
app.use((err, req, res, next) => {
    console.error('❌ Unhandled error:', err);
    res.status(500).json({ error: 'Internal server error' });
});

// ── START SERVER ─────────────────────────────────────────────────────────────
app.listen(PORT, () => {
    console.log('\n' + '='.repeat(60));
    console.log('🚀 SERVER STARTED SUCCESSFULLY');
    console.log('='.repeat(60));
    console.log(`📍 URL:              http://localhost:${PORT}`);
    console.log(`📍 Test API:         http://localhost:${PORT}/api/test`);
    console.log('─'.repeat(60));
    console.log('📄 DASHBOARD ROUTES:');
    console.log(`   /patient-dashboard    → PA (Patient)`);
    console.log(`   /doctor-dashboard     → HP (Doctor)`);
    console.log(`   /hospital-dashboard   → HI (Hospital)`);
    console.log(`   /insurance-dashboard  → IN (Insurance)`);
    console.log(`   /researcher-dashboard → RE (Researcher)`);
    console.log(`   /tech-dashboard       → TS (Tech System)`);
    console.log(`   /legal-dashboard      → LS (Legal System)`);
    console.log(`   /family-dashboard     → PF (Family Member)`);
    console.log('─'.repeat(60));
    console.log('🔗 API ROUTES:');
    console.log(`   /api/auth             → Authentication`);
    console.log(`   /api/blockchain       → Blockchain access`);
    console.log(`   /api/consent          → Consent management`);
    console.log(`   /api/permissions      → Permission management`);
    console.log(`   /api/legal            → Legal requests`);
    console.log(`   /api/family           → Family management`);
    console.log(`   /api/patients         → Patient data`);
    console.log(`   /api/admin            → Admin utilities`);
    console.log(`   /api/notifications    → Notifications`);
    console.log('='.repeat(60) + '\n');
});