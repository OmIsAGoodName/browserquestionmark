// Aura Workspaces - Dashboard Script (newtab.js)

const ICONS = {
  compass: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/></svg>`,
  code: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg>`,
  tv: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="7" width="20" height="15" rx="2" ry="2"/><polyline points="17 2 12 7 7 2"/></svg>`,
  book: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>`,
  briefcase: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="7" width="20" height="14" rx="2" ry="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/></svg>`,
  gamepad: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="6" y1="12" x2="10" y2="12"/><line x1="8" y1="10" x2="8" y2="14"/><line x1="15" y1="13" x2="15.01" y2="13"/><line x1="18" y1="11" x2="18.01" y2="11"/><rect x="2" y="6" width="20" height="12" rx="6"/></svg>`,
  zap: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>`
};

const DEFAULT_SPEED_DIALS = [
  { name: 'Google', url: 'https://www.google.com', color: '#a5b4fc', letter: 'G' },
  { name: 'YouTube', url: 'https://www.youtube.com', color: '#f87171', letter: 'Y' },
  { name: 'GitHub', url: 'https://www.github.com', color: '#c084fc', letter: 'GH' },
  { name: 'Reddit', url: 'https://www.reddit.com', color: '#fb923c', letter: 'R' },
  { name: 'Twitter / X', url: 'https://www.x.com', color: '#94a3b8', letter: 'X' },
  { name: 'Discord', url: 'https://discord.com/app', color: '#818cf8', letter: 'D' },
  { name: 'ChatGPT', url: 'https://chatgpt.com', color: '#34d399', letter: 'AI' },
  { name: 'Twitch', url: 'https://www.twitch.tv', color: '#c084fc', letter: 'T' }
];

const ENGINES = [
  { name: 'Google', url: 'https://www.google.com/search?q=' },
  { name: 'Brave Search', url: 'https://search.brave.com/search?q=' },
  { name: 'DuckDuckGo', url: 'https://duckduckgo.com/?q=' }
];
let currentEngineIndex = 0;

// DOM Elements
const dockWsList = document.getElementById('dock-ws-list');
const dockLogo = document.getElementById('dock-logo');
const dockRamBtn = document.getElementById('dock-ram-btn');
const toastEl = document.getElementById('toast');
const clockEl = document.getElementById('digital-clock');
const dateEl = document.getElementById('date-string');
const searchForm = document.getElementById('search-form');
const searchInput = document.getElementById('search-input');
const engineBtn = document.getElementById('search-engine-btn');
const engineLabel = document.getElementById('engine-label');
const speedDialGrid = document.getElementById('speed-dial-grid');
const wsPillDot = document.getElementById('ws-pill-dot');
const wsPillName = document.getElementById('ws-pill-name');

function showToast(text) {
  if (!toastEl) return;
  toastEl.textContent = text;
  toastEl.classList.add('show');
  setTimeout(() => toastEl.classList.remove('show'), 2000);
}

// 1. Clock & Date
function updateClock() {
  const now = new Date();
  const hours = String(now.getHours()).padStart(2, '0');
  const minutes = String(now.getMinutes()).padStart(2, '0');
  if (clockEl) clockEl.textContent = `${hours}:${minutes}`;

  const options = { weekday: 'long', month: 'long', day: 'numeric' };
  if (dateEl) dateEl.textContent = now.toLocaleDateString(undefined, options);
}
setInterval(updateClock, 1000);
updateClock();

// 2. Render Left Dock Workspaces
function renderWorkspaces(workspaces, activeId) {
  if (!dockWsList) return;
  dockWsList.innerHTML = '';

  const activeWs = workspaces.find(w => w.id === activeId) || workspaces[0];
  if (activeWs) {
    if (wsPillName) wsPillName.textContent = activeWs.name;
    if (wsPillDot) {
      wsPillDot.style.background = activeWs.color || '#a5b4fc';
      wsPillDot.style.boxShadow = `0 0 8px ${activeWs.color || '#a5b4fc'}`;
    }
  }

  workspaces.forEach((ws, idx) => {
    const btn = document.createElement('button');
    btn.className = `ws-btn ${ws.id === activeId ? 'active' : ''}`;
    btn.style.setProperty('--ws-color', ws.color || '#a5b4fc');

    const iconSvg = ICONS[ws.icon] || ICONS.compass;
    btn.innerHTML = `
      ${iconSvg}
      <div class="tooltip">${ws.name} (Alt+${idx + 1})</div>
    `;

    btn.addEventListener('click', () => {
      if (ws.id === activeId) return;
      showToast(`Switching to ${ws.name}...`);
      chrome.runtime.sendMessage({
        action: 'SWITCH_WORKSPACE',
        workspaceId: ws.id
      });
    });

    dockWsList.appendChild(btn);
  });
}

function syncState() {
  chrome.runtime.sendMessage({ action: 'GET_STATE' }, (state) => {
    if (chrome.runtime.lastError || !state) return;
    renderWorkspaces(state.workspaces || [], state.activeWorkspaceId);
  });
}

// Storage Listener
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local') {
    syncState();
  }
});

chrome.runtime.onMessage.addListener((msg) => {
  if (msg.action === 'STATE_CHANGED') {
    syncState();
  }
});

// 3. Speed Dial Shortcuts
function renderSpeedDial() {
  if (!speedDialGrid) return;
  speedDialGrid.innerHTML = '';

  DEFAULT_SPEED_DIALS.forEach(dial => {
    const card = document.createElement('a');
    card.className = 'dial-card';
    card.href = dial.url;
    card.innerHTML = `
      <div class="dial-icon" style="background: ${dial.color}20; color: ${dial.color};">
        ${dial.letter}
      </div>
      <div class="dial-name">${dial.name}</div>
    `;
    speedDialGrid.appendChild(card);
  });
}
renderSpeedDial();

// 4. Search Handler
if (searchForm) {
  searchForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const query = (searchInput.value || '').trim();
    if (!query) return;

    // Direct URL navigation if query looks like a domain/URL
    if (/^(https?:\/\/|[a-zA-Z0-9-]+\.[a-zA-Z]{2,})(\/.*)?$/.test(query)) {
      const url = query.startsWith('http://') || query.startsWith('https://') ? query : `https://${query}`;
      window.location.href = url;
    } else {
      const engine = ENGINES[currentEngineIndex];
      window.location.href = engine.url + encodeURIComponent(query);
    }
  });
}

// Search engine switcher
if (engineBtn) {
  engineBtn.addEventListener('click', () => {
    currentEngineIndex = (currentEngineIndex + 1) % ENGINES.length;
    const engine = ENGINES[currentEngineIndex];
    if (engineLabel) engineLabel.textContent = engine.name;
    showToast(`Search engine: ${engine.name}`);
  });
}

// 5. Dock Buttons
if (dockRamBtn) {
  dockRamBtn.addEventListener('click', () => {
    chrome.runtime.sendMessage({ action: 'HIBERNATE_ALL' }, (res) => {
      const count = (res && res.count) || 0;
      showToast(count > 0 ? `Hibernated ${count} tabs to free RAM` : `All tabs already optimized!`);
    });
  });
}

if (dockLogo) {
  dockLogo.addEventListener('click', () => {
    chrome.runtime.sendMessage({ action: 'OPEN_SIDE_PANEL', targetView: 'workspaces' });
  });
}

const dockAiBtn = document.getElementById('dock-ai-btn');
if (dockAiBtn) {
  dockAiBtn.addEventListener('click', () => {
    chrome.runtime.sendMessage({ action: 'OPEN_SIDE_PANEL', targetView: 'ai' });
  });
}

const dockSettingsBtn = document.getElementById('dock-settings-btn');
if (dockSettingsBtn) {
  dockSettingsBtn.addEventListener('click', () => {
    chrome.runtime.sendMessage({ action: 'OPEN_SIDE_PANEL', targetView: 'settings' });
  });
}

// Automatically remove any foreign/Brave footer or iframe injected into the document
function removeInjectedFooters() {
  const foreignElements = document.querySelectorAll('body > *:not(.aura-left-dock):not(.dashboard-main):not(script), iframe');
  foreignElements.forEach(el => {
    try {
      el.remove();
    } catch {}
  });
}

const footerObserver = new MutationObserver(removeInjectedFooters);
footerObserver.observe(document.documentElement, { childList: true, subtree: true });
removeInjectedFooters();

syncState();
