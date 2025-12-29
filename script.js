// ---------- helpers ----------
const el = (s) => document.querySelector(s);
const els = (s) => Array.from(document.querySelectorAll(s));

// AOS init (scroll reveal)
AOS.init({ duration: 700, once: true, offset: 60 });

// typed effect
new Typed('.typing', {
  strings: ['Web Developer', 'UI Enthusiast', 'React Lover', 'Creative Coder'],
  typeSpeed: 80,
  backSpeed: 40,
  loop: true
});

// year
el('#year').textContent = new Date().getFullYear();

// theme toggle (persist to localStorage)
const themeToggle = el('#theme-toggle');
const applyTheme = (t) => {
  if (t === 'light') document.body.classList.add('light');
  else document.body.classList.remove('light');
  themeToggle.textContent = t === 'light' ? '☀️' : '🌙';
  localStorage.setItem('theme', t);
};
themeToggle.addEventListener('click', () => {
  const next = document.body.classList.contains('light') ? 'dark' : 'light';
  applyTheme(next);
});
applyTheme(localStorage.getItem('theme') || 'dark');

// mobile menu
el('#menu-toggle').addEventListener('click', () => {
  const m = el('#mobile-menu');
  m.style.display = m.style.display === 'block' ? 'none' : 'block';
});

// init swiper
const swiper = new Swiper('.swiper-container', {
  slidesPerView: 1.15,
  spaceBetween: 18,
  centeredSlides: true,
  pagination: { el: '.swiper-pagination', clickable: true },
  navigation: { nextEl: '.swiper-button-next', prevEl: '.swiper-button-prev' },
  breakpoints: { 700: { slidesPerView: 2.1 }, 1100: { slidesPerView: 2.4 } }
});

// project filtering (client-side)
const projectSlides = els('.project-card');
els('.filter').forEach(btn => {
  btn.addEventListener('click', () => {
    els('.filter').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    const f = btn.dataset.filter;
    projectSlides.forEach(slide => {
      const tags = slide.dataset.tags.split(' ');
      const show = f === '*' ? true : tags.includes(f);
      slide.style.display = show ? 'block' : 'none';
    });
    swiper.update();
  });
});

// skill fill animation (on scroll)
const skills = els('.skill .fill');
const observer = new IntersectionObserver(entries => {
  entries.forEach(e => { if (e.isIntersecting) {
    e.target.style.width = getComputedStyle(e.target).getPropertyValue('--pct');
    observer.unobserve(e.target);
  }});
}, { threshold: 0.2 });
skills.forEach(s => observer.observe(s));

// ------------- CONTACT form (POST to backend) -------------
const contactForm = el('#contact-form');
const contactStatus = el('#contact-status');

contactForm.addEventListener('submit', async (ev) => {
  ev.preventDefault();
  contactStatus.textContent = 'Sending...';

  const data = Object.fromEntries(new FormData(contactForm).entries());
  try {
    const resp = await fetch('/api/contact', {
      method: 'POST',
      headers: {'Content-Type':'application/json'},
      body: JSON.stringify(data)
    });
    const body = await resp.json();
    if (resp.ok) {
      contactStatus.textContent = 'Message sent — thank you!';
      contactForm.reset();
    } else contactStatus.textContent = body.error || 'Failed to send';
  } catch (err) {
    contactStatus.textContent = 'Network error';
  }
});

// ------------- SIMPLE LOGIN & DASHBOARD FLOW -------------
const loginForm = el('#login-form');
const loginStatus = el('#login-status');
const dashboardSection = el('#dashboard');
const dashboardLink = el('#dashboard-link');
const dashboardLinkMobile = el('#dashboard-link-mobile');

function showDashboardLink(show) {
  dashboardLink.style.display = show ? 'inline-block' : 'none';
  dashboardLinkMobile.style.display = show ? 'block' : 'none';
}

async function checkAuthAndRender() {
  const token = localStorage.getItem('token');
  if (!token) return showDashboardLink(false);
  try {
    const res = await fetch('/api/verify', { headers:{ Authorization:`Bearer ${token}` }});
    if (res.ok) {
      showDashboardLink(true);
    } else { localStorage.removeItem('token'); showDashboardLink(false); }
  } catch { showDashboardLink(false); }
}
checkAuthAndRender();

loginForm.addEventListener('submit', async e => {
  e.preventDefault();
  loginStatus.textContent = 'Signing in...';
  const creds = Object.fromEntries(new FormData(loginForm).entries());
  try {
    const r = await fetch('/api/login', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(creds) });
    const j = await r.json();
    if (r.ok && j.token) {
      localStorage.setItem('token', j.token);
      loginStatus.textContent = 'Signed in';
      showDashboardLink(true);
      // load messages
      loadMessages();
      // show dashboard
      document.location.hash = '#dashboard';
      renderDashboard();
    } else loginStatus.textContent = j.error || 'Invalid';
  } catch (err) { loginStatus.textContent = 'Network error'; }
});

async function loadMessages() {
  const token = localStorage.getItem('token');
  if (!token) return;
  const res = await fetch('/api/messages', { headers: { Authorization: `Bearer ${token}` }});
  if (!res.ok) return;
  const j = await res.json();
  const container = el('#messages-list');
  if (!j.length) container.innerHTML = '<p class="muted">No messages yet</p>';
  else container.innerHTML = j.map(m => `
    <div class="message">
      <strong>${m.name}</strong> <span class="muted">• ${m.email}</span>
      <p>${m.message}</p>
      <small class="muted">${new Date(m.createdAt).toLocaleString()}</small>
    </div>`).join('');
}

function renderDashboard() {
  dashboardSection.style.display = 'block';
  document.getElementById('dashboard-content').scrollIntoView();
  loadMessages();
  el('#logout-btn').addEventListener('click', () => {
    localStorage.removeItem('token');
    dashboardSection.style.display = 'none';
    showDashboardLink(false);
    document.location.hash = '#home';
  });
}

// route change
window.addEventListener('hashchange', () => {
  if (location.hash === '#dashboard') {
    const token = localStorage.getItem('token');
    if (token) renderDashboard();
    else { alert('Please login first'); location.hash = '#contact'; }
  }
});
