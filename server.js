const express = require('express');
const path = require('path');
const bodyParser = require('body-parser');
const cors = require('cors');
const dayjs = require('dayjs');
const utc = require('dayjs/plugin/utc');
const timezone = require('dayjs/plugin/timezone');
const fs = require('fs');
const crypto = require('crypto');

// Optional notification packages
let nodemailer = null;
let twilio = null;
try {
  nodemailer = require('nodemailer');
} catch (e) {
  console.warn('Nodemailer not installed. Email notifications disabled.');
}
try {
  twilio = require('twilio');
} catch (e) {
  console.warn('Twilio not installed. SMS notifications disabled.');
}

dayjs.extend(utc);
dayjs.extend(timezone);

const PORT = process.env.PORT || 3000;
const TZ = 'Africa/Johannesburg';
const USERS_FILE = path.join(__dirname, 'users.json');
const SESSIONS_FILE = path.join(__dirname, 'sessions.json');

// Notification config
const CLINIC_EMAIL = 'theorganicoclinique@gmail.com';
const CLINIC_PHONE = '27766630035';
const NOTIFICATION_PHONE = CLINIC_PHONE; // Where to send SMS

// Email transporter (using Gmail - requires app password)
let emailTransporter = null;
if (nodemailer) {
  emailTransporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
      user: CLINIC_EMAIL,
      pass: process.env.GMAIL_APP_PASSWORD || 'your-app-password-here'
    }
  });
}

// Twilio config (optional - enable with credentials)
const twilioAccountSid = process.env.TWILIO_ACCOUNT_SID;
const twilioAuthToken = process.env.TWILIO_AUTH_TOKEN;
const twilioPhoneNumber = process.env.TWILIO_PHONE_NUMBER;
let twilioClient = null;
if (twilio && twilioAccountSid && twilioAuthToken) {
  twilioClient = twilio(twilioAccountSid, twilioAuthToken);
}

// Send notifications
async function sendNotifications(booking, user) {
  // Send email
  if (emailTransporter) {
    try {
      await emailTransporter.sendMail({
        from: CLINIC_EMAIL,
        to: CLINIC_EMAIL,
        subject: `New Booking: ${user.name} - ${booking.serviceName}`,
        html: `
          <h2>New Appointment Booking</h2>
          <p><strong>Client:</strong> ${booking.clientName}</p>
          <p><strong>Email:</strong> ${user.email}</p>
          <p><strong>Phone:</strong> ${booking.phone}</p>
          <p><strong>Service:</strong> ${booking.serviceName}</p>
          <p><strong>Date & Time:</strong> ${booking.localStart}</p>
          <p><strong>Duration:</strong> ${booking.durationMins} mins</p>
          <p><strong>Price:</strong> R${booking.priceZAR}</p>
          <hr />
          <p><em>Extras:</em> ${booking.extras && booking.extras.length ? booking.extras.map(e => e.name).join(', ') : 'None'}</p>
        `
      });
      console.log(`Email sent for booking ${booking.id}`);
    } catch (err) {
      console.error('Email send error:', err.message);
    }
  } else {
    console.log(`[MOCK] Email would be sent to ${CLINIC_EMAIL} for booking ${booking.id}`);
  }

  // Send SMS (if Twilio configured)
  if (twilioClient && NOTIFICATION_PHONE) {
    try {
      await twilioClient.messages.create({
        body: `New booking: ${user.name} for ${booking.serviceName} on ${booking.localStart}`,
        from: twilioPhoneNumber,
        to: `+${NOTIFICATION_PHONE}`
      });
      console.log(`SMS sent for booking ${booking.id}`);
    } catch (err) {
      console.error('SMS send error:', err.message);
    }
  } else {
    console.log(`[MOCK] SMS would be sent to ${NOTIFICATION_PHONE} for booking ${booking.id}`);
  }
}

const app = express();
app.use(cors());
app.use(bodyParser.json());
app.use(express.static(path.join(__dirname, 'public')));

// ------- Auth functions -------
function hashPassword(password) {
  return crypto.createHash('sha256').update(password).digest('hex');
}

function loadUsers() {
  try {
    if (fs.existsSync(USERS_FILE)) {
      return JSON.parse(fs.readFileSync(USERS_FILE, 'utf8'));
    }
  } catch (e) {
    console.error('Error reading users file:', e);
  }
  return [];
}

function saveUsers(users) {
  fs.writeFileSync(USERS_FILE, JSON.stringify(users, null, 2));
}

function loadSessions() {
  try {
    if (fs.existsSync(SESSIONS_FILE)) {
      return JSON.parse(fs.readFileSync(SESSIONS_FILE, 'utf8'));
    }
  } catch (e) {
    console.error('Error reading sessions file:', e);
  }
  return {};
}

function saveSessions(sessions) {
  fs.writeFileSync(SESSIONS_FILE, JSON.stringify(sessions, null, 2));
}

function generateToken() {
  return crypto.randomBytes(32).toString('hex');
}

function authenticateRequest(req, res, next) {
  const token = req.headers['x-auth-token'] || req.query.token;
  if (!token) {
    return res.status(401).json({ error: 'No auth token' });
  }
  const sessions = loadSessions();
  if (!sessions[token]) {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
  req.userId = sessions[token].userId;
  next();
}

const services = [
  { id: 'algae_peel', name: 'Algae Peel Facial', category: 'Facials Service', durationMins: 60, priceZAR: 600 },
  { id: 'hydrafacial', name: 'HydraFacial', category: 'Facials Service', durationMins: 60, priceZAR: 900 },
  { id: 'microneedling', name: 'Microneedling', category: 'Facials Service', durationMins: 60, priceZAR: 800 },
  { id: 'dermaplaning', name: 'Dermaplaning', category: 'Facials Service', durationMins: 45, priceZAR: 500 },
  { id: 'carbon_laser', name: 'Carbon Laser', category: 'Facials Service', durationMins: 45, priceZAR: 500 },
  { id: 'chemical_peel', name: 'Chemical Peel', category: 'Facials Service', durationMins: 45, priceZAR: 450 },
  { id: 'skinfinity', name: 'Skinfinity', category: 'Facials Service', durationMins: 45, priceZAR: 400 },
  { id: 'hands_facial', name: 'Hands Facial', category: 'Facials Service', durationMins: 30, priceZAR: 350 },
  { id: 'back_facial', name: 'Back Facial', category: 'Facials Service', durationMins: 45, priceZAR: 450 },
  { id: 'foot_facial', name: 'Foot Facial', category: 'Facials Service', durationMins: 30, priceZAR: 350 },
  { id: 'g5_full_body', name: 'G5 Full Body Massage', category: 'G5 Massage Service', durationMins: 60, priceZAR: 500 },
  { id: 'g5_back', name: 'G5 Back Massage', category: 'G5 Massage Service', durationMins: 45, priceZAR: 250 }
];

const extraOptions = [
  { id: 'hot_stone', name: 'Add Hot Stone', priceZAR: 100 }
];

let bookings = [];

function isBusinessHours(dt) {
  const hour = dt.hour();
  return hour >= 8 && hour < 18;
}

function isNightClosed(dt) {
  const hour = dt.hour();
  return hour < 8 || hour >= 18;
}

app.get('/api/time', (req, res) => {
  const now = dayjs().tz(TZ);
  res.json({ timezone: TZ, now: now.format(), isOpen: isBusinessHours(now) });
});

// ------- Auth endpoints -------
app.post('/api/register', (req, res) => {
  const { email, password, name } = req.body;
  if (!email || !password || !name) {
    return res.status(400).json({ error: 'Missing email, password, or name' });
  }

  const users = loadUsers();
  if (users.find((u) => u.email === email)) {
    return res.status(400).json({ error: 'Email already registered' });
  }

  const newUser = {
    id: `user_${Date.now()}`,
    email,
    password: hashPassword(password),
    name,
    createdAt: dayjs().tz(TZ).format()
  };

  users.push(newUser);
  saveUsers(users);

  const token = generateToken();
  const sessions = loadSessions();
  sessions[token] = { userId: newUser.id, email, name, createdAt: dayjs().tz(TZ).format() };
  saveSessions(sessions);

  res.json({ success: true, token, user: { id: newUser.id, email, name } });
});

app.post('/api/login', (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    return res.status(400).json({ error: 'Missing email or password' });
  }

  const users = loadUsers();
  const user = users.find((u) => u.email === email && u.password === hashPassword(password));
  if (!user) {
    return res.status(401).json({ error: 'Invalid email or password' });
  }

  const token = generateToken();
  const sessions = loadSessions();
  sessions[token] = { userId: user.id, email: user.email, name: user.name, createdAt: dayjs().tz(TZ).format() };
  saveSessions(sessions);

  res.json({ success: true, token, user: { id: user.id, email: user.email, name: user.name } });
});

app.post('/api/logout', (req, res) => {
  const token = req.headers['x-auth-token'];
  if (token) {
    const sessions = loadSessions();
    delete sessions[token];
    saveSessions(sessions);
  }
  res.json({ success: true });
});

app.get('/api/me', authenticateRequest, (req, res) => {
  const sessions = loadSessions();
  const token = req.headers['x-auth-token'];
  const session = sessions[token];
  res.json({ user: session });
});

app.get('/api/services', (req, res) => {
  res.json({ services, extraOptions });
});

app.get('/api/slots', (req, res) => {
  const date = req.query.date;
  if (!date) return res.status(400).json({ error: 'Missing date query parameter (YYYY-MM-DD)' });

  const base = dayjs.tz(date, 'YYYY-MM-DD', TZ);
  if (!base.isValid()) return res.status(400).json({ error: 'Invalid date format. Use YYYY-MM-DD' });

  const slots = [];
  for (let h = 8; h < 18; h++) {
    for (let m of [0, 30]) {
      const slot = base.hour(h).minute(m).second(0);
      if (slot.isBefore(dayjs().tz(TZ))) continue;
      if (isNightClosed(slot)) continue;
      const isBooked = bookings.some((b) => dayjs(b.start).isSame(slot));
      slots.push({ time: slot.format('HH:mm'), iso: slot.toISOString(), isAvailable: !isBooked });
    }
  }

  res.json({ date: base.format('YYYY-MM-DD'), slots });
});

app.get('/api/bookings', authenticateRequest, (req, res) => {
  res.json({ bookings: bookings.filter((b) => b.userId === req.userId) });
});

app.post('/api/book', authenticateRequest, async (req, res) => {
  const { clientName, phone, serviceId, date, time, extras } = req.body;
  if (!clientName || !phone || !serviceId || !date || !time) {
    return res.status(400).json({ error: 'Missing required fields' });
  }

  const service = services.find((s) => s.id === serviceId);
  if (!service) return res.status(400).json({ error: 'Unknown service' });

  const start = dayjs.tz(`${date} ${time}`, 'YYYY-MM-DD HH:mm', TZ);
  if (!start.isValid()) return res.status(400).json({ error: 'Invalid date/time' });
  if (isNightClosed(start)) return res.status(400).json({ error: 'Clinic is closed at night. Pick 08:00-18:00.' });

  const conflict = bookings.some((b) => {
    const existingStart = dayjs(b.start);
    const existingEnd = existingStart.add(b.durationMins, 'minute');
    const newEnd = start.add(service.durationMins, 'minute');
    return start.isBefore(existingEnd) && newEnd.isAfter(existingStart);
  });
  if (conflict) return res.status(400).json({ error: 'Slot conflict with existing booking' });

  const selectedExtras = (extras || []).map((id) => extraOptions.find((x) => x.id === id)).filter(Boolean);
  const extraTotal = selectedExtras.reduce((sum, x) => sum + x.priceZAR, 0);

  const booking = {
    id: `bk_${Date.now()}`,
    userId: req.userId,
    clientName,
    phone,
    serviceId,
    serviceName: service.name,
    durationMins: service.durationMins,
    start: start.toISOString(),
    localStart: start.format('YYYY-MM-DD HH:mm'),
    priceZAR: service.priceZAR + extraTotal,
    extras: selectedExtras,
    createdAt: dayjs().tz(TZ).format()
  };

  bookings.push(booking);

  // Send notifications
  const sessions = loadSessions();
  const token = req.headers['x-auth-token'];
  const session = sessions[token];
  if (session) {
    await sendNotifications(booking, { email: session.email, name: session.name });
  }

  res.json({ success: true, booking });
});

app.listen(PORT, () => {
  console.log(`Clinic app listening on http://localhost:${PORT}, timezone ${TZ}`);
});
