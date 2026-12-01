require('dotenv').config();
const express = require('express');
const Database = require('better-sqlite3');
const session = require('express-session');
const path = require('path');
const cors = require('cors');

const app = express();
const db = new Database('registrations.db');

db.exec(`
  CREATE TABLE IF NOT EXISTS registrations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    full_name TEXT NOT NULL,
    phone TEXT NOT NULL,
    email TEXT,
    age INTEGER,
    group_name TEXT,
    reg_type TEXT,
    amount_paid INTEGER DEFAULT 0,
    total_due INTEGER DEFAULT 2100,
    status TEXT DEFAULT 'registered',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )
`);

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static('public'));
app.use(session({
  secret: process.env.SESSION_SECRET || 'secret',
  resave: false,
  saveUninitialized: false,
  cookie: { maxAge: 24 * 60 * 60 * 1000 }
}));

function formatPhone(phone) {
  phone = phone.replace(/\D/g, '');
  if (phone.startsWith('0')) phone = '254' + phone.slice(1);
  if (phone.startsWith('+254')) phone = phone.slice(1);
  if (!phone.startsWith('254')) phone = '254' + phone;
  return phone;
}

// Register
app.post('/api/register', (req, res) => {
  try {
    const { full_name, phone, email, age, group, reg_type, amount } = req.body;

    if (!full_name || !phone) {
      return res.status(400).json({ error: 'Name and phone are required' });
    }

    const formattedPhone = formatPhone(phone);
    const payAmount = parseInt(amount) || 0;
    const ageNum = parseInt(age) || null;

    const result = db.prepare(`
      INSERT INTO registrations (full_name, phone, email, age, group_name, reg_type, amount_paid, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'registered')
    `).run(
      full_name,
      formattedPhone,
      email || null,
      ageNum,
      group || null,
      reg_type || 'adult',
      payAmount
    );

    res.json({
      success: true,
      message: 'Registration successful!',
      registrationId: result.lastInsertRowid
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error. Please try again.' });
  }
});

// Check status by phone
app.get('/api/status/:phone', (req, res) => {
  const phone = formatPhone(req.params.phone);
  const rows = db.prepare(`
    SELECT id, full_name, phone, age, group_name, amount_paid, total_due, status, created_at
    FROM registrations WHERE phone = ? ORDER BY id DESC
  `).all(phone);
  res.json(rows);
});

// Admin routes
function requireAdmin(req, res, next) {
  if (req.session.isAdmin) return next();
  res.status(401).json({ error: 'Unauthorized' });
}

app.post('/api/admin/login', (req, res) => {
  if (req.body.password === process.env.ADMIN_PASSWORD) {
    req.session.isAdmin = true;
    res.json({ success: true });
  } else {
    res.status(401).json({ error: 'Wrong password' });
  }
});

app.get('/api/admin/registrations', requireAdmin, (req, res) => {
  const rows = db.prepare(`SELECT * FROM registrations ORDER BY created_at DESC`).all();
  res.json(rows);
});

app.post('/api/admin/logout', (req, res) => {
  req.session.destroy();
  res.json({ success: true });
});

// Pages
app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));
app.get('/status', (req, res) => res.sendFile(path.join(__dirname, 'public', 'status.html')));
app.get('/admin', (req, res) => res.sendFile(path.join(__dirname, 'public', 'admin.html')));

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});