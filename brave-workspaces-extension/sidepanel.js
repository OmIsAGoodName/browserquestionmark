// SidePanel Script for Aura Workspaces

const icons = {
  compass: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"></circle><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"></polygon></svg>',
  code: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="16 18 22 12 16 6"></polyline><polyline points="8 6 2 12 8 18"></polyline></svg>',
  briefcase: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="7" width="20" height="14" rx="2" ry="2"></rect><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"></path></svg>',
  tv: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="7" width="20" height="15" rx="2" ry="2"></rect><polyline points="17 2 12 7 7 2"></polyline></svg>',
  gamepad: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="6" width="20" height="12" rx="2"></rect><line x1="6" y1="12" x2="10" y2="12"></line><line x1="8" y1="10" x2="8" y2="14"></line><circle cx="16" cy="12" r="1"></circle></svg>',
  book: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"></path><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"></path></svg>',
  zap: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"></polygon></svg>'
};

let currentState = {
  workspaces: [],
  activeWorkspaceId: 'ws_general',
  hibernationEnabled: true
};

const wsGridEl = document.getElementById('workspace-grid');
const tabsListEl = document.getElementById('tabs-list');
const activeWsNameEl = document.getElementById('active-ws-name');
const btnHibernate = document.getElementById('btn-hibernate');
const btnCreateTab = document.getElementById('btn-create-tab');

// Load initial state
async function loadState() {
  chrome.runtime.sendMessage({ action: 'GET_STATE' }, (state) => {
    if (state) {
      currentState = state;
      renderWorkspaces();
      renderTabs();
    }
  });
}

// Render Workspaces
function renderWorkspaces() {
  wsGridEl.innerHTML = '';
  currentState.workspaces.forEach((ws, idx) => {
    const card = document.createElement('div');
    const isActive = ws.id === currentState.activeWorkspaceId;
    card.className = `ws-card ${isActive ? 'active' : ''}`;
    card.style.setProperty('--ws-color', ws.color || '#a5b4fc');

    const iconHtml = icons[ws.icon] || icons.compass;
    const tabCount = ws.tabs ? ws.tabs.length : 0;

    card.innerHTML = `
      <div class="ws-info">
        <div class="ws-icon-box">${iconHtml}</div>
        <span class="ws-name">${ws.name}</span>
      </div>
      <div class="ws-meta">
        <span class="ws-badge">Alt+${idx + 1}</span>
        ${currentState.workspaces.length > 1 ? `<button class="ws-delete-btn" title="Delete workspace">✕</button>` : ''}
      </div>
    `;

    card.onclick = (e) => {
      if (e.target.closest('.ws-delete-btn')) return;
      if (ws.id !== currentState.activeWorkspaceId) {
        chrome.runtime.sendMessage({ action: 'SWITCH_WORKSPACE', workspaceId: ws.id }, (newState) => {
          if (newState) {
            currentState = newState;
            renderWorkspaces();
            renderTabs();
          }
        });
      }
    };

    const deleteBtn = card.querySelector('.ws-delete-btn');
    if (deleteBtn) {
      deleteBtn.onclick = (e) => {
        e.stopPropagation();
        if (confirm(`Delete workspace "${ws.name}"?`)) {
          chrome.runtime.sendMessage({ action: 'DELETE_WORKSPACE', workspaceId: ws.id }, (newState) => {
            if (newState) {
              currentState = newState;
              renderWorkspaces();
              renderTabs();
            }
          });
        }
      };
    }

    wsGridEl.appendChild(card);
  });
}

// Render active tabs in current window
async function renderTabs() {
  tabsListEl.innerHTML = '';
  const activeWs = currentState.workspaces.find(w => w.id === currentState.activeWorkspaceId);
  if (activeWs) {
    activeWsNameEl.textContent = `${activeWs.name} Tabs`;
  }

  const currentWindow = await chrome.windows.getCurrent({ populate: true });
  if (!currentWindow || !currentWindow.tabs) return;

  currentWindow.tabs.forEach(tab => {
    if (tab.url && tab.url.startsWith('chrome-extension://')) return;

    const row = document.createElement('div');
    row.className = `tab-row ${tab.active ? 'active-tab' : ''}`;
    row.innerHTML = `
      <span class="tab-title-text" title="${tab.title || tab.url}">${tab.title || 'Untitled'}</span>
      <button class="tab-close" title="Close Tab">✕</button>
    `;

    row.onclick = (e) => {
      if (e.target.closest('.tab-close')) return;
      chrome.tabs.update(tab.id, { active: true });
    };

    row.querySelector('.tab-close').onclick = (e) => {
      e.stopPropagation();
      chrome.tabs.remove(tab.id).then(renderTabs);
    };

    tabsListEl.appendChild(row);
  });
}

// Hibernate button
btnHibernate.onclick = () => {
  btnHibernate.textContent = 'Freeing RAM...';
  chrome.runtime.sendMessage({ action: 'HIBERNATE_ALL' }, (res) => {
    btnHibernate.textContent = `Saved ${res ? res.count : 0} Tabs!`;
    setTimeout(() => {
      btnHibernate.innerHTML = `
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
          <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83"></path>
        </svg>
        <span>Hibernate RAM</span>
      `;
    }, 2000);
  });
};

// Create new tab
btnCreateTab.onclick = () => {
  chrome.tabs.create({ url: 'chrome://newtab' }).then(renderTabs);
};

// Listen for tab changes
chrome.tabs.onUpdated.addListener(() => renderTabs());
chrome.tabs.onRemoved.addListener(() => renderTabs());
chrome.tabs.onActivated.addListener(() => renderTabs());
chrome.runtime.onMessage.addListener((msg) => {
  if (msg.action === 'STATE_CHANGED') {
    loadState();
  }
});

// Modal Logic
const modalAddWs = document.getElementById('modal-add-ws');
const btnOpenAddWs = document.getElementById('btn-open-add-ws');
const modalClose = document.getElementById('modal-close');
const btnCancelModal = document.getElementById('btn-cancel-modal');
const btnSaveWs = document.getElementById('btn-save-ws');
const inputWsName = document.getElementById('input-ws-name');
const selectWsIcon = document.getElementById('select-ws-icon');

let selectedColor = '#a5b4fc';
document.querySelectorAll('#color-picker-row .color-swatch').forEach(swatch => {
  swatch.onclick = () => {
    document.querySelectorAll('#color-picker-row .color-swatch').forEach(s => s.classList.remove('selected'));
    swatch.classList.add('selected');
    selectedColor = swatch.getAttribute('data-color');
  };
});

btnOpenAddWs.onclick = () => {
  inputWsName.value = '';
  modalAddWs.classList.add('open');
};

const closeModal = () => modalAddWs.classList.remove('open');
modalClose.onclick = closeModal;
btnCancelModal.onclick = closeModal;

btnSaveWs.onclick = () => {
  const name = inputWsName.value.trim() || 'New Workspace';
  const icon = selectWsIcon.value;

  chrome.runtime.sendMessage({
    action: 'CREATE_WORKSPACE',
    name,
    icon,
    color: selectedColor
  }, (newState) => {
    if (newState) {
      currentState = newState;
      renderWorkspaces();
      renderTabs();
    }
    closeModal();
  });
};

// Start
loadState();
