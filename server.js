require('dotenv').config();
const express = require('express');
const cors = require('cors');
const jwt = require('jsonwebtoken');
const nodemailer = require('nodemailer');
const { Low, JSONFile } = require('lowdb');
const { nanoid } = require('nanoid');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 5000;
const JWT_SECRET = process.env.JWT_SECRET || 'devsecret';
const OWNER_EMAIL = process.env.OWNER_EMAIL || 'youremail@example.com';

// small JSON DB
const file = path.join(__dirname, 'db.json');
const adapter = new JSONFile(file);
const db = new Low(adapter);

// init DB
(async () => {
  await db.read();
  db.data ||= { messages: [], users: [] };
  // create a default owner user (email + password) if none
  if (!db.data.users.find(u => u.role === 'owner')) {
    db.data.users.push({
      id: nanoid(),
      email: process.env.OWNER_LOGIN_EMAIL || 'owner@example.com',
      password: process.env.OWNER_LOGIN_PASS || 'password123',
      role: 'owner'
    });
    await db.write();
    console.log('Default owner created ->', process.env.OWNER_LOGIN_EMAIL || 'owner@example.com');
  }
})();

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '..', 'frontend'))); // serve frontend for GH Pages test or local

// MAIL transporter (use env vars)
function createTransporter() {
  const host = process.env.SMTP_HOST;
  if (!host) return null;
  return nodemailer.createTransport({
    host: host,
    port: parseInt(process.env.SMTP_PORT || '587'),
    secure: process.env.SMTP_SECURE === 'true', // true for 465
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS
    }
  });
}

// contact endpoint
app.post('/api/contact', async (req, res) => {
  const { name, email, subject, message } = req.body || {};
  if (!name || !email || !message) return res.status(400).json({ error: 'Missing fields' });

  await db.read();
  const record = { id: nanoid(), name, email, subject, message, createdAt: new Date().toISOString() };
  db.data.messages.unshift(record);
  await db.write();

  // send mail to owner if configured
  const transporter = createTransporter();
  if (transporter) {
    try {
      await transporter.sendMail({
        from: process.env.SMTP_FROM || `"Portfolio" <${process.env.SMTP_USER}>`,
        to: OWNER_EMAIL,
        subject: `New contact: ${subject || 'Message from portfolio'}`,
        text: `${name} <${email}>\n\n${message}`
      });
    } catch (err) {
      console.error('Send mail failed', err);
    }
  }

  res.json({ success: true, id: record.id });
});

// login (returns JWT)
app.post('/api/login', async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) return res.status(400).json({ error: 'Missing credentials' });

  await db.read();
  const user = db.data.users.find(u => u.email === email && u.password === password);
  if (!user) return res.status(401).json({ error: 'Invalid credentials' });

  const token = jwt.sign({ id: user.id, role: user.role, email: user.email }, JWT_SECRET, { expiresIn: '12h' });
  res.json({ token });
});

// verify token
app.get('/api/verify', (req, res) => {
  const auth = req.headers.authorization || '';
  const token = auth.replace('Bearer ', '');
  if (!token) return res.status(401).json({ error: 'Missing token' });
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    return res.json({ ok: true, payload });
  } catch (err) {
    return res.status(401).json({ error: 'Invalid token' });
  }
});

// messages (protected)
app.get('/api/messages', async (req, res) => {
  const auth = req.headers.authorization || '';
  const token = auth.replace('Bearer ', '');
  if (!token) return res.status(401).json({ error: 'Missing token' });
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    if (payload.role !== 'owner') return res.status(403).json({ error: 'Forbidden' });
    await db.read();
    res.json(db.data.messages);
  } catch (err) {
    return res.status(401).json({ error: 'Invalid token' });
  }
});

// fallback: serve frontend
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'frontend', 'index.html'));
});

app.listen(PORT, () => console.log(`API listening on ${PORT}`));
