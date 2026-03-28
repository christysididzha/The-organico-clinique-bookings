// Elements
const authScreen = document.getElementById('authScreen');
const bookingScreen = document.getElementById('bookingScreen');
const tabBtns = document.querySelectorAll('.tab-btn');
const tabContents = document.querySelectorAll('.tab-content');
const loginForm = document.getElementById('loginForm');
const registerForm = document.getElementById('registerForm');
const logoutBtn = document.getElementById('logoutBtn');
const userInfo = document.getElementById('userInfo');

const statusEl = document.getElementById('status');
const serviceSelect = document.getElementById('serviceSelect');
const extrasContainer = document.getElementById('extrasContainer');
const dateInput = document.getElementById('date');
const loadSlotsBtn = document.getElementById('loadSlotsBtn');
const slotSelect = document.getElementById('slotSelect');
const bookingsList = document.getElementById('bookingsList');
const pricingList = document.getElementById('pricingList');
const messageEl = document.getElementById('message');

let currentToken = null;

// Helper API function with token
async function api(path, options = {}) {
  const headers = options.headers || {};
  if (currentToken) {
    headers['x-auth-token'] = currentToken;
  }
  const res = await fetch(path, { ...options, headers });
  if (!res.ok) {
    const json = await res.json().catch(() => ({}));
    throw new Error(json.error || 'Server error');
  }
  return res.json();
}

// Auth Tab Switching
tabBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    tabBtns.forEach((b) => b.classList.remove('active'));
    tabContents.forEach((c) => c.classList.remove('active'));
    btn.classList.add('active');
    const tabName = btn.getAttribute('data-tab');
    document.getElementById(`${tabName}Tab`).classList.add('active');
  });
});

// Login Form
loginForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const email = document.getElementById('loginEmail').value.trim();
  const password = document.getElementById('loginPassword').value.trim();
  const loginMsg = document.getElementById('loginMessage');

  try {
    const data = await api('/api/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    });

    currentToken = data.token;
    localStorage.setItem('token', currentToken);
    loginMsg.textContent = 'Login successful!';
    loginMsg.className = 'message success';
    setTimeout(() => switchToBooking(data.user), 1000);
  } catch (err) {
    loginMsg.textContent = `Login error: ${err.message}`;
    loginMsg.className = 'message error';
  }
});

// Register Form
registerForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const name = document.getElementById('registerName').value.trim();
  const email = document.getElementById('registerEmail').value.trim();
  const password = document.getElementById('registerPassword').value.trim();
  const passwordConfirm = document.getElementById('registerPasswordConfirm').value.trim();
  const registerMsg = document.getElementById('registerMessage');

  if (password !== passwordConfirm) {
    registerMsg.textContent = 'Passwords do not match';
    registerMsg.className = 'message error';
    return;
  }

  try {
    const data = await api('/api/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, name })
    });

    currentToken = data.token;
    localStorage.setItem('token', currentToken);
    registerMsg.textContent = 'Registration successful! Logging in...';
    registerMsg.className = 'message success';
    setTimeout(() => switchToBooking(data.user), 1000);
  } catch (err) {
    registerMsg.textContent = `Registration error: ${err.message}`;
    registerMsg.className = 'message error';
  }
});

// Logout
logoutBtn.addEventListener('click', async () => {
  try {
    await api('/api/logout', { method: 'POST', headers: { 'Content-Type': 'application/json' } });
  } catch (e) {}
  currentToken = null;
  localStorage.removeItem('token');
  switchToAuth();
});

// Switch to Booking Screen
function switchToBooking(user) {
  authScreen.classList.remove('active');
  bookingScreen.classList.add('active');
  userInfo.textContent = `Logged in as: ${user.name} (${user.email})`;
  document.getElementById('clientName').value = user.name;
  loadStatus();
  loadServices();
  loadBookings();
}

// Switch to Auth Screen
function switchToAuth() {
  bookingScreen.classList.remove('active');
  authScreen.classList.add('active');
  loginForm.reset();
  registerForm.reset();
  document.getElementById('loginMessage').textContent = '';
  document.getElementById('registerMessage').textContent = '';
}

// Check if already logged in
async function checkAuth() {
  const token = localStorage.getItem('token');
  if (token) {
    currentToken = token;
    try {
      const data = await api('/api/me');
      switchToBooking(data.user);
    } catch (e) {
      localStorage.removeItem('token');
      currentToken = null;
      switchToAuth();
    }
  } else {
    switchToAuth();
  }
}

// Booking functions
async function loadStatus() {
  try {
    const data = await api('/api/time');
    statusEl.innerHTML = `Current time (SA): <strong>${data.now}</strong> | Clinic is <strong>${data.isOpen ? 'OPEN' : 'CLOSED (08:00-18:00)'}</strong>`;
  } catch (err) {
    statusEl.textContent = `Unable to load status: ${err.message}`;
  }
}

async function loadServices() {
  try {
    const data = await api('/api/services');

    const categories = [...new Set(data.services.map((s) => s.category))];
    let selectHTML = '<option value="" disabled selected>Select a service</option>';
    categories.forEach((cat) => {
      selectHTML += `<optgroup label="${cat}">`;
      data.services
        .filter((s) => s.category === cat)
        .forEach((s) => {
          selectHTML += `<option value="${s.id}">${s.name} - R${s.priceZAR}</option>`;
        });
      selectHTML += `</optgroup>`;
    });
    serviceSelect.innerHTML = selectHTML;

    let pricingHTML = '';
    categories.forEach((cat) => {
      pricingHTML += `<div class="service-category"><div class="service-category-title">${cat}</div>`;
      data.services
        .filter((s) => s.category === cat)
        .forEach((s) => {
          pricingHTML += `<div class="service-item">${s.name}: R${s.priceZAR} (${s.durationMins} mins)</div>`;
        });
      pricingHTML += `</div>`;
    });
    pricingList.innerHTML = pricingHTML;

    extrasContainer.innerHTML = data.extraOptions.map((o) => `<label><input type="checkbox" value="${o.id}" /> ${o.name} +R${o.priceZAR}</label>`).join('');
  } catch (err) {
    console.error('loadServices', err);
  }
}

async function loadBookings() {
  try {
    const data = await api('/api/bookings');
    if (data.bookings && data.bookings.length) {
      bookingsList.innerHTML = data.bookings
        .map((b) => `<li>${b.localStart} | ${b.clientName} | ${b.serviceName} | R${b.priceZAR}</li>`)
        .join('');
    } else {
      bookingsList.innerHTML = '<li>No bookings yet</li>';
    }
  } catch (err) {
    bookingsList.innerHTML = `<li>Error: ${err.message}</li>`;
  }
}

async function loadSlots() {
  const date = dateInput.value;
  if (!date) {
    alert('Please pick a date.');
    return;
  }

  try {
    const data = await api(`/api/slots?date=${encodeURIComponent(date)}`);
    slotSelect.innerHTML = data.slots
      .map((slot) => `<option value="${slot.time}" ${slot.isAvailable ? '' : 'disabled'}>${slot.time}${slot.isAvailable ? '' : ' (booked)'}</option>`)
      .join('');
    if (!data.slots.some((s) => s.isAvailable)) {
      slotSelect.innerHTML = '<option value="" disabled>No slots available</option>';
    }
  } catch (err) {
    messageEl.textContent = `Could not load slots: ${err.message}`;
    messageEl.className = 'message error';
  }
}

document.getElementById('bookingForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  const payload = {
    clientName: document.getElementById('clientName').value.trim(),
    phone: document.getElementById('phone').value.trim(),
    serviceId: serviceSelect.value,
    date: dateInput.value,
    time: slotSelect.value,
    extras: Array.from(extrasContainer.querySelectorAll('input[type=checkbox]:checked')).map((cb) => cb.value)
  };

  try {
    const data = await api('/api/book', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    messageEl.innerText = `Booking confirmed: ${data.booking.serviceName} at ${data.booking.localStart} (R${data.booking.priceZAR})`;
    messageEl.className = 'message success';
    await loadBookings();
    await loadSlots();
  } catch (err) {
    messageEl.innerText = `Booking error: ${err.message}`;
    messageEl.className = 'message error';
  }
});

loadSlotsBtn.addEventListener('click', loadSlots);

// Initialize
checkAuth();
