// server/config/database.js
const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const fs = require('fs');

// Ensure database directory exists
const dbDir = path.join(__dirname, '../database');
if (!fs.existsSync(dbDir)) {
    fs.mkdirSync(dbDir, { recursive: true });
}

const dbPath = path.join(dbDir, 'ehealth.db');
const db = new sqlite3.Database(dbPath);

// Promisify database operations
const dbAsync = {
    get: (sql, params = []) => {
        return new Promise((resolve, reject) => {
            db.get(sql, params, (err, result) => {
                if (err) reject(err);
                else resolve(result);
            });
        });
    },
    run: (sql, params = []) => {
        return new Promise((resolve, reject) => {
            db.run(sql, params, function(err) {
                if (err) reject(err);
                else resolve({ id: this.lastID, changes: this.changes });
            });
        });
    },
    all: (sql, params = []) => {
        return new Promise((resolve, reject) => {
            db.all(sql, params, (err, rows) => {
                if (err) reject(err);
                else resolve(rows);
            });
        });
    }
};

// Initialize database tables
db.serialize(() => {
    // Users table with all 8 stakeholder roles
    db.run(`CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        email TEXT UNIQUE NOT NULL,
        password_hash TEXT NOT NULL,
        full_name TEXT NOT NULL,
        role TEXT CHECK(role IN ('PA','PF','HP','HI','IN','RE','TS','LS')) NOT NULL,
        blockchain_address TEXT UNIQUE,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`);

    // Patients table
    db.run(`CREATE TABLE IF NOT EXISTS patients (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        patient_id TEXT UNIQUE NOT NULL,
        user_id INTEGER UNIQUE,
        full_name TEXT NOT NULL,
        date_of_birth TEXT,
        email TEXT,
        phone TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id)
    )`);

    // Notifications table
    db.run(`CREATE TABLE IF NOT EXISTS notifications (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        message TEXT NOT NULL,
        type TEXT DEFAULT 'info',
        is_read INTEGER DEFAULT 0,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id)
    )`);

    // Family relationships table
    db.run(`CREATE TABLE IF NOT EXISTS family_relationships (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        patient_id TEXT NOT NULL,
        family_member_id INTEGER NOT NULL,
        relationship TEXT,
        status TEXT DEFAULT 'pending',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (family_member_id) REFERENCES users(id),
        UNIQUE(patient_id, family_member_id)
    )`);

// Consent requests table for VConst
    db.run(`CREATE TABLE IF NOT EXISTS consent_requests (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        request_uuid TEXT UNIQUE NOT NULL,
        patient_id TEXT NOT NULL,
        requester_id INTEGER NOT NULL,
        requester_name TEXT NOT NULL,
        data_category TEXT NOT NULL,
        reason TEXT,
        status TEXT DEFAULT 'pending',
        access_type TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        responded_at DATETIME,
        FOREIGN KEY (requester_id) REFERENCES users(id)
    )`);

    // Family relationships table
    db.run(`CREATE TABLE IF NOT EXISTS family_relationships (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        patient_id TEXT NOT NULL,
        family_member_id INTEGER NOT NULL,
        relationship TEXT,
        status TEXT DEFAULT 'pending',
        note TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (family_member_id) REFERENCES users(id),
        UNIQUE(patient_id, family_member_id)
    )`);

    // Legal requests table for VConf
    db.run(`CREATE TABLE IF NOT EXISTS legal_requests (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        request_uuid TEXT UNIQUE NOT NULL,
        case_number TEXT NOT NULL,
        patient_id TEXT NOT NULL,
        judge_name TEXT NOT NULL,
        court_name TEXT NOT NULL,
        reason TEXT,
        status TEXT DEFAULT 'pending',
        challenge_deadline DATETIME,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        responded_at DATETIME
    )`);

    console.log('✅ Database tables created');
});

module.exports = dbAsync;