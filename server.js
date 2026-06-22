// server.js
// Main server for Saloni's private companion app.
// Run with: npm install && npm start
// Then open http://<your-computer's-LAN-IP>:3000 from her phone (same WiFi).

require('dotenv').config();

const path = require('path');
const express = require('express');
const session = require('express-session');
const bcrypt = require('bcryptjs');
const multer = require('multer');

const db = require('./db');
const { getGreeting } = require('./greetings');
const { getAIReply } = require('./claude');
const { transcribeAudio, synthesizeSpeech } = require('./voice');

const app = express();
const PORT = process.env.PORT || 3000;

// ---- Basic sanity checks on required secrets ----
const REQUIRED_ENV = ['LOGIN_PASSWORD', 'SESSION_SECRET', 'ANTHROPIC_API_KEY', 'OPENAI_API_KEY'];
const missing = REQUIRED_ENV.filter((k) => !process.env[k]);
if (missing.length) {
  console.error(
    `\nMissing required settings in your .env file: ${missing.join(', ')}\n` +
      `Copy .env.example to .env and fill these in before starting the server.\n`
  );
  process.exit(1);
}

// Pre-hash the password once at startup so login checks are constant-time-ish
// and the plaintext password never sits around longer than necessary.
const PASSWORD_HASH = bcrypt.hashSync(process.env.LOGIN_PASSWORD, 10);

app.use(express.json({ limit: '2mb' }));
app.use(
  session({
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: 'lax',
      maxAge: 1000 * 60 * 60 * 24 * 30, // 30 days - stay logged in on her phone
    },
  })
);

// ---- Auth middleware ----
function requireLogin(req, res, next) {
  if (req.session && req.session.loggedIn) return next();
  return res.status(401).json({ error: 'Not logged in' });
}

// ---- Static files (login page is public; app page requires login to load data) ----
app.use(express.static(path.join(__dirname, 'public'), { index: false }));

app.get('/', (req, res) => {
  if (req.session && req.session.loggedIn) {
    return res.sendFile(path.join(__dirname, 'public', 'index.html'));
  }
  return res.sendFile(path.join(__dirname, 'public', 'login.html'));
});

// ---- Login / logout ----
app.post('/api/login', (req, res) => {
  const { password } = req.body || {};
  if (!password) return res.status(400).json({ error: 'Password required' });

  const ok = bcrypt.compareSync(password, PASSWORD_HASH);
  if (!ok) {
    return res.status(401).json({ error: 'Incorrect password' });
  }

  req.session.loggedIn = true;
  res.json({ success: true });
});

app.post('/api/logout', (req, res) => {
  req.session.destroy(() => res.json({ success: true }));
});

app.get('/api/session', (req, res) => {
  res.json({ loggedIn: !!(req.session && req.session.loggedIn) });
});

// ---- Helper: today's date as a local YYYY-MM-DD string ----
function todayKey(date) {
  // Uses the server's LOCAL date/time (not UTC) so "first login of the day"
  // and time-of-day greetings line up with Saloni's actual clock.
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

// ---- Greeting endpoint: called once when the chat screen loads ----
// Determines if this is Saloni's first login today, and if so, returns
// the correct time-based greeting per the required tree. Otherwise returns null.
app.get('/api/greeting', requireLogin, (req, res) => {
  const now = new Date();
  const today = todayKey(now);
  const lastGreetedDate = db.getState('last_greeted_date');
  const hasCollegeToday = db.getState('has_college_' + today); // 'true' | 'false' | null

  if (lastGreetedDate === today) {
    // Already greeted today - no greeting, just a normal chat continuation.
    return res.json({ isFirstLoginToday: false });
  }

  const hour = now.getHours();
  const minute = now.getMinutes();
  let collegeFlag = null;
  if (hasCollegeToday === 'true') collegeFlag = true;
  if (hasCollegeToday === 'false') collegeFlag = false;

  const greeting = getGreeting(hour, minute, collegeFlag);

  // Mark as greeted for today, and store the greeting in history.
  db.setState('last_greeted_date', today);
  db.addMessage('assistant', greeting.text);

  res.json({
    isFirstLoginToday: true,
    text: greeting.text,
    asksCollege: greeting.asksCollege,
  });
});

// ---- Chat history endpoint ----
app.get('/api/history', requireLogin, (req, res) => {
  res.json({ messages: db.getAllMessages() });
});

// ---- Main chat endpoint (text in, text out) ----
app.post('/api/chat', requireLogin, async (req, res) => {
  try {
    const { message } = req.body || {};
    if (!message || typeof message !== 'string' || !message.trim()) {
      return res.status(400).json({ error: 'Message is required' });
    }

    const today = todayKey(new Date());

    // Detect college / no-college statements so future greetings respect the tree.
    detectAndStoreCollegeStatus(message, today);

    db.addMessage('user', message);

    const recent = db.getRecentMessages(40);
    // Exclude the message we just added from "history" since we pass it separately.
    const history = recent.slice(0, -1);

    const reply = await getAIReply(process.env.ANTHROPIC_API_KEY, history, message);
    db.addMessage('assistant', reply);

    res.json({ reply });
  } catch (err) {
    console.error('Chat error:', err);
    res.status(500).json({ error: 'Something went wrong generating a reply.' });
  }
});

// Very lightweight detector for "I have college" / "no college" type statements,
// so the greeting tree on subsequent check-ins that day can branch correctly.
function detectAndStoreCollegeStatus(message, today) {
  const text = message.toLowerCase();
  const mentionsCollege = /\bcollege\b/.test(text);
  if (!mentionsCollege) return;

  const negationPattern = /(no|not|don't have|dont have|isn't|isnt|no college|holiday|off today)/;
  const hasNegation = negationPattern.test(text);

  // crude but effective heuristic: "no college" / "don't have college" => false,
  // any other sentence mentioning college => true.
  if (hasNegation) {
    db.setState('has_college_' + today, 'false');
  } else {
    db.setState('has_college_' + today, 'true');
  }
}

// ---- Voice endpoints ----
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 15 * 1024 * 1024 } });

// Speech-to-text: phone uploads recorded audio, we return transcribed text.
app.post('/api/voice/transcribe', requireLogin, upload.single('audio'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'No audio file uploaded' });
    const text = await transcribeAudio(process.env.OPENAI_API_KEY, req.file.buffer, req.file.originalname || 'audio.webm');
    res.json({ text });
  } catch (err) {
    console.error('Transcription error:', err);
    res.status(500).json({ error: 'Could not transcribe audio.' });
  }
});

// Text-to-speech: given text, return mp3 audio bytes.
app.post('/api/voice/speak', requireLogin, async (req, res) => {
  try {
    const { text } = req.body || {};
    if (!text) return res.status(400).json({ error: 'Text is required' });
    const audioBuffer = await synthesizeSpeech(process.env.OPENAI_API_KEY, text);
    res.set('Content-Type', 'audio/mpeg');
    res.send(audioBuffer);
  } catch (err) {
    console.error('TTS error:', err);
    res.status(500).json({ error: 'Could not generate speech.' });
  }
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`\nSaloni's companion app is running.`);
  console.log(`On this computer: http://localhost:${PORT}`);
  console.log(`On her phone (same WiFi): http://<this-computer's-LAN-IP>:${PORT}`);
  console.log(`Run "ipconfig" (Windows) or "ifconfig"/"ip a" (Mac/Linux) to find the LAN IP.\n`);
});
