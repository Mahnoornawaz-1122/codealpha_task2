async function api(url, options = {}) {
  const opts = Object.assign({ credentials: 'include' }, options);
  opts.headers = Object.assign({ 'Content-Type': 'application/json' }, options.headers || {});
  const res = await fetch(url, opts);
  let data = {};
  try { data = await res.json(); } catch (e) {}
  if (!res.ok) throw new Error(data.error || 'Something went wrong');
  return data;
}

function showToast(msg) {
  let t = document.getElementById('toast');
  if (!t) {
    t = document.createElement('div');
    t.id = 'toast';
    t.className = 'toast';
    document.body.appendChild(t);
  }
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(window.__toastTimer);
  window.__toastTimer = setTimeout(() => t.classList.remove('show'), 2500);
}

function timeAgo(iso) {
  const diff = (Date.now() - new Date(iso).getTime()) / 1000;
  if (diff < 60) return 'just now';
  if (diff < 3600) return Math.floor(diff / 60) + 'm ago';
  if (diff < 86400) return Math.floor(diff / 3600) + 'h ago';
  if (diff < 86400 * 30) return Math.floor(diff / 86400) + 'd ago';
  return new Date(iso).toLocaleDateString();
}

function initials(name) {
  return (name || '?').trim().charAt(0).toUpperCase();
}

function avatarHtml(user, size) {
  const cls = size === 'small' ? 'avatar small' : 'avatar';
  if (user && user.avatar) {
    return `<div class="${cls}" style="background-image:url('${escapeHtml(user.avatar)}')"></div>`;
  }
  return `<div class="${cls}">${initials(user ? user.username : '')}</div>`;
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str || '';
  return div.innerHTML;
}

// Require login on protected pages; redirect to home if not logged in.
// Also builds the navbar with correct links (shows Admin link only for admins).
async function guardPage(activePage) {
  try {
    const { user } = await api('/api/me');
    if (!user) { window.location.href = '/'; return null; }
    renderNavbar(user, activePage);
    return user;
  } catch (e) {
    window.location.href = '/';
    return null;
  }
}

function renderNavbar(user, activePage) {
  const nav = document.getElementById('navbar');
  if (!nav) return;
  const isAdmin = user.role === 'admin';
  nav.innerHTML = `
    <div class="brand"><span class="dot"></span> MiniSocial</div>
    <div class="nav-links">
      ${isAdmin ? `<a href="/admin.html" class="${activePage === 'admin' ? 'active' : ''} admin-tag">Admin Panel</a>` : `
        <a href="/feed.html" class="${activePage === 'feed' ? 'active' : ''}">Feed</a>
        <a href="/people.html" class="${activePage === 'people' ? 'active' : ''}">People</a>
        <a href="/profile.html?id=${user.id}" class="${activePage === 'profile' ? 'active' : ''}">My Profile</a>
      `}
      <button class="nav-btn" onclick="logout()">Logout</button>
    </div>
  `;
}

async function logout() {
  await api('/api/logout', { method: 'POST' });
  window.location.href = '/';
}
