// index.js
require('dotenv').config();
const express = require('express');
const mysql = require('mysql2/promise');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const studentContext = require('./middleware/studentContext');


// --- App + middleware ---
const app = express();
app.use(cors());
app.use(express.json());

// --- Load .env config ---
const DB_HOST = process.env.DB_HOST;
const DB_USER = process.env.DB_USER;
const DB_PASSWORD = process.env.DB_PASSWORD;
const DB_NAME = process.env.DB_NAME;
const DB_PORT = process.env.DB_PORT || 3306;
const PORT = process.env.PORT || 4000;

// --- MySQL connection pool ---
let pool;

async function createMySQLPool() {
  try {
    pool = mysql.createPool({
      host: DB_HOST,
      user: DB_USER,
      password: DB_PASSWORD,
      database: DB_NAME,
      port: DB_PORT,
      waitForConnections: true,
      connectionLimit: 5,
      queueLimit: 0
    });

    // Test connection
    await pool.query('SELECT 1');
    console.log('✅ MySQL connection pool created');
    app.set('db', pool);
  } catch (err) {
    console.error('❌ Could not create MySQL pool:', err.message || err);
    throw err;
  }
}

// --- Health endpoints ---
app.get('/', (req, res) => res.send('🚀 MySQL + Express API is ready'));
app.get('/api/ping', (req, res) =>
  res.json({ ok: true, time: new Date().toISOString() })
);

// --- Load API routes ---
const apiRoutesPath = path.join(__dirname, 'api_routes.js');
if (!fs.existsSync(apiRoutesPath)) {
  console.warn(`⚠️ api_routes.js not found at ${apiRoutesPath}`);
}

// --- Start server ---
async function start() {
  try {
    await createMySQLPool();

    // Register routes (they will use MySQL pool)
    try {
      const apiRoutes = require('./api_routes');
      apiRoutes(app, pool);
      console.log('✅ API routes registered');
    } catch (e) {
      console.error('❌ Could not register api_routes:', e.message || e);
    }

    app.listen(PORT, () => {
      console.log(`🚀 Server running at http://localhost:${PORT}`);
    });
  } catch (err) {
    console.error('❌ Server startup failed:', err.message || err);
    process.exit(1);
  }
}

start();

// --- Graceful shutdown ---
async function closePoolAndExit() {
  try {
    console.log('\nShutting down, closing MySQL pool...');
    if (pool) {
      await pool.end();
      console.log('✅ MySQL pool closed');
    }
    process.exit(0);
  } catch (err) {
    console.error('❌ Error closing MySQL pool:', err.message || err);
    process.exit(1);
  }
}

process.on('SIGINT', closePoolAndExit);
process.on('SIGTERM', closePoolAndExit);

// Export app (optional)
module.exports = app;
