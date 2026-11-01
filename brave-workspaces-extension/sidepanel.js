// Aura Workspaces & AI Panels - SidePanel Script

const icons = {
  compass: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"></circle><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"></polygon></svg>',
  code: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="16 18 22 12 16 6"></polyline><polyline points="8 6 2 12 8 18"></polyline></svg>',
  briefcase: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="7" width="20" height="14" rx="2" ry="2"></rect><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"></path></svg>',
  tv: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="7" width="20" height="15" rx="2" ry="2"></rect><polyline points="17 2 12 7 7 2"></polyline></svg>',
  gamepad: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="6" width="20" height="12" rx="2"></rect><line x1="6" y1="12" x2="10" y2="12"></line><line x1="8" y1="10" x2="8" y2="14"></line><circle cx="16" cy="12" r="1"></circle></svg>',
  book: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"></path><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"></path></svg>',
  zap: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"></polygon></svg>',
  globe: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"></circle><line x1="2" y1="12" x2="22" y2="12"></line><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"></path></svg>'
};

let currentState = {
  workspaces: [],
  activeWorkspaceId: 'ws_general',
  hibernationEnabled: true,
  autoHibernateMinutes: 30,
  dockEnabled: true,
  dockCollapsed: false,
  webPanels: [],
  activeWebPanelId: 'chatgpt',
  activeView: 'workspaces'
};

// Cached iframes map: panelId -> iframe element
const cachedIframes = new Map();

// Elements
const navTabs = document.querySelectorAll('.nav-tab');
const viewContents = document.querySelectorAll('.view-content');
const btnClosePanel = document.getElementById('btn-close-panel');
const btnHibernate = document.getElementById('btn-hibernate');

// Workspaces elements
const wsGridEl = document.getElementById('workspace-grid');
const tabsListEl = document.getElementById('tabs-list');
const activeWsNameEl = document.getElementById('active-ws-name');
const btnCreateTab = document.getElementById('btn-create-tab');
const btnOpenAddWs = document.getElementById('btn-open-add-ws');
const modalAddWs = document.getElementById('modal-add-ws');
const modalClose = document.getElementById('modal-close');
const btnCancelModal = document.getElementById('btn-cancel-modal');
const btnSaveWs = document.getElementById('btn-save-ws');
const inputWsName = document.getElementById('input-ws-name');
const selectWsIcon = document.getElementById('select-ws-icon');

// AI Panels elements
const aiPillSelector = document.getElementById('ai-pill-selector');
const aiFramesContainer = document.getElementById('ai-frames-container');
const btnAiReload = document.getElementById('btn-ai-reload');
const btnAiPopout = document.getElementById('btn-ai-popout');

// Settings elements
const settingDockEnabled = document.getElementById('setting-dock-enabled');
const settingDockCollapsed = document.getElementById('setting-dock-collapsed');
const settingAutoHibernate = document.getElementById('setting-auto-hibernate');
const settingHibernateOnSwitch = document.getElementById('setting-hibernate-on-switch');
const settingDefaultAi = document.getElementById('setting-default-ai');
const inputCustomPanelName = document.getElementById('input-custom-panel-name');
const inputCustomPanelUrl = document.getElementById('input-custom-panel-url');
const btnAddCustomPanel = document.getElementById('btn-add-custom-panel');
const customPanelsList = document.getElementById('custom-panels-list');
const btnResetDefaults = document.getElementById('btn-reset-defaults');

// ==============================================================================
// 1. DEDICATED CLOSE BUTTON
// ==============================================================================
if (btnClosePanel) {
  btnClosePanel.onclick = () => {
    window.close();
  };
}

// ==============================================================================
// 2. VIEW NAVIGATION SWITCHING
// ==============================================================================
function switchView(viewName) {
  currentState.activeView = viewName;
  navTabs.forEach(tab => {
    tab.classList.toggle('active', tab.getAttribute('data-view') === viewName);
  });
  viewContents.forEach(view => {
    view.classList.toggle('active', view.id === `view-${viewName}`);
  });

  chrome.storage.local.set({ activeView: viewName });

  if (viewName === 'ai') {
    activateWebPanel(currentState.activeWebPanelId || 'chatgpt');
  } else if (viewName === 'settings') {
    syncSettingsUI();
  } else if (viewName === 'workspaces') {
    renderTabs();
  }
}

navTabs.forEach(tab => {
  tab.onclick = () => {
    const viewName = tab.getAttribute('data-view');
    switchView(viewName);
  };
});

// ==============================================================================
// 3. LOAD STATE
// ==============================================================================
async function loadState() {
  chrome.runtime.sendMessage({ action: 'GET_STATE' }, (state) => {
    if (state) {
      currentState = state;
      renderWorkspaces();
      renderTabs();
      renderAiToolbar();
      syncSettingsUI();
      if (currentState.activeView) {
        switchView(currentState.activeView);
      }
    }
  });
}

// ==============================================================================
// 4. WORKSPACES RENDERING
// ==============================================================================
function renderWorkspaces() {
  if (!wsGridEl) return;
  wsGridEl.innerHTML = '';
  currentState.workspaces.forEach((ws, idx) => {
    const card = document.createElement('div');
    const isActive = ws.id === currentState.activeWorkspaceId;
    card.className = `ws-card ${isActive ? 'active' : ''}`;
    card.style.setProperty('--ws-color', ws.color || '#a5b4fc');

    const iconHtml = icons[ws.icon] || icons.compass;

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

// Render active tabs in current window (active workspace tabs)
async function renderTabs() {
  if (!tabsListEl) return;
  tabsListEl.innerHTML = '';
  const activeWs = currentState.workspaces.find(w => w.id === currentState.activeWorkspaceId);
  if (activeWs && activeWsNameEl) {
    activeWsNameEl.textContent = `${activeWs.name} Tabs`;
  }

  let currentWindow = null;
  try {
    currentWindow = await chrome.windows.getLastFocused({ populate: true, windowTypes: ['normal'] });
  } catch {}
  if (!currentWindow || !currentWindow.tabs) {
    try {
      const allWins = await chrome.windows.getAll({ populate: true, windowTypes: ['normal'] });
      currentWindow = allWins[0];
    } catch {}
  }
  // Filter tabs: only show tabs belonging to active workspace (exclude other workspace groups)
  const otherGroupIds = new Set();
  if (currentState.wsGroupMap) {
    for (const [wsId, gId] of Object.entries(currentState.wsGroupMap)) {
      if (wsId !== currentState.activeWorkspaceId && gId) {
        otherGroupIds.add(gId);
      }
    }
  }

  const wsTabs = currentWindow.tabs.filter(tab => {
    if (!tab.url || tab.url.startsWith('chrome-extension://')) return false;
    if (tab.groupId && otherGroupIds.has(tab.groupId)) return false;
    return true;
  });

  if (wsTabs.length === 0) {
    const emptyNotice = document.createElement('div');
    emptyNotice.style.fontSize = '11px';
    emptyNotice.style.color = 'var(--text-dim)';
    emptyNotice.style.padding = '8px 4px';
    emptyNotice.textContent = 'No open tabs in this workspace.';
    tabsListEl.appendChild(emptyNotice);
    return;
  }

  wsTabs.forEach(tab => {
    const row = document.createElement('div');
    row.className = `tab-row ${tab.active ? 'active-tab' : ''}`;
    row.innerHTML = `
      <span class="tab-title-text" title="${tab.title || tab.url}">${tab.title || 'Untitled'}</span>
      <div class="tab-actions">
        <button class="tab-move-btn" title="Move to another workspace">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="15 3 21 3 21 9"></polyline>
            <path d="M10 14L21 3"></path>
            <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path>
          </svg>
        </button>
        <button class="tab-close" title="Close Tab">✕</button>
      </div>
    `;

    row.onclick = (e) => {
      if (e.target.closest('.tab-close') || e.target.closest('.tab-move-btn') || e.target.closest('.tab-move-menu')) return;
      chrome.tabs.update(tab.id, { active: true });
    };

    row.querySelector('.tab-close').onclick = (e) => {
      e.stopPropagation();
      chrome.tabs.remove(tab.id).then(renderTabs);
    };

    const moveBtn = row.querySelector('.tab-move-btn');
    moveBtn.onclick = (e) => {
      e.stopPropagation();
      document.querySelectorAll('.tab-move-menu').forEach(m => m.remove());

      const menu = document.createElement('div');
      menu.className = 'tab-move-menu';

      const otherWorkspaces = currentState.workspaces.filter(w => w.id !== currentState.activeWorkspaceId);
      if (otherWorkspaces.length === 0) {
        menu.innerHTML = `<div style="padding:4px 8px;font-size:10px;color:var(--text-dim);">No other workspaces</div>`;
      } else {
        otherWorkspaces.forEach(ws => {
          const item = document.createElement('div');
          item.className = 'tab-move-item';
          item.innerHTML = `
            <span style="display:inline-block;width:6px;height:6px;border-radius:50%;background:${ws.color || '#a5b4fc'};"></span>
            <span>Move to ${ws.name}</span>
          `;
          item.onclick = (ie) => {
            ie.stopPropagation();
            menu.remove();
            chrome.runtime.sendMessage({
              action: 'MOVE_TAB_TO_WORKSPACE',
              tabId: tab.id,
              targetWorkspaceId: ws.id
            }, () => {
              renderTabs();
            });
          };
          menu.appendChild(item);
        });
      }

      moveBtn.parentElement.appendChild(menu);

      const onDocClick = (de) => {
        if (!menu.contains(de.target)) {
          menu.remove();
          document.removeEventListener('click', onDocClick);
        }
      };
      setTimeout(() => document.addEventListener('click', onDocClick), 10);
    };

    tabsListEl.appendChild(row);
  });
}

// ==============================================================================
// 5. AI WEB PANELS (ChatGPT, Gemini, Claude, Custom)
// ==============================================================================
function renderAiToolbar() {
  if (!aiPillSelector) return;
  aiPillSelector.innerHTML = '';
  const panels = currentState.webPanels || [];

  panels.forEach(panel => {
    const pill = document.createElement('button');
    const isActive = panel.id === (currentState.activeWebPanelId || 'chatgpt');
    pill.className = `ai-pill ${isActive ? 'active' : ''}`;
    pill.setAttribute('data-id', panel.id);
    pill.innerHTML = `<span>${panel.name}</span>`;

    pill.onclick = () => {
      activateWebPanel(panel.id);
    };

    aiPillSelector.appendChild(pill);
  });
}

function activateWebPanel(panelId) {
  currentState.activeWebPanelId = panelId;
  chrome.storage.local.set({ activeWebPanelId: panelId });

  // Update pills
  document.querySelectorAll('.ai-pill').forEach(pill => {
    pill.classList.toggle('active', pill.getAttribute('data-id') === panelId);
  });

  const panel = (currentState.webPanels || []).find(p => p.id === panelId);
  if (!panel || !aiFramesContainer) return;

  // Hide all cached iframes
  cachedIframes.forEach((frame) => {
    frame.classList.remove('active');
  });

  // Check if iframe already exists in cache
  let frame = cachedIframes.get(panelId);
  if (!frame) {
    frame = document.createElement('iframe');
    frame.className = 'ai-panel-frame';
    frame.id = `frame-${panelId}`;
    frame.src = panel.url;
    frame.allow = "clipboard-read; clipboard-write; microphone; camera; display-capture";
    frame.sandbox = "allow-scripts allow-same-origin allow-forms allow-popups allow-modals allow-downloads";
    aiFramesContainer.appendChild(frame);
    cachedIframes.set(panelId, frame);
  }

  frame.classList.add('active');
}

// AI Action: Reload current panel
if (btnAiReload) {
  btnAiReload.onclick = () => {
    const currentId = currentState.activeWebPanelId;
    const frame = cachedIframes.get(currentId);
    if (frame) {
      frame.src = frame.src;
    }
  };
}

// AI Action: Pop out / Open in new tab
if (btnAiPopout) {
  btnAiPopout.onclick = () => {
    const panel = (currentState.webPanels || []).find(p => p.id === currentState.activeWebPanelId);
    if (panel && panel.url) {
      chrome.tabs.create({ url: panel.url });
    }
  };
}

// ==============================================================================
// 6. SETTINGS VIEW
// ==============================================================================
function syncSettingsUI() {
  if (settingDockEnabled) settingDockEnabled.checked = currentState.dockEnabled !== false;
  if (settingDockCollapsed) settingDockCollapsed.checked = !!currentState.dockCollapsed;
  if (settingAutoHibernate) settingAutoHibernate.value = String(currentState.autoHibernateMinutes !== undefined ? currentState.autoHibernateMinutes : 30);
  if (settingHibernateOnSwitch) settingHibernateOnSwitch.checked = currentState.hibernationEnabled !== false;
  if (settingDefaultAi) settingDefaultAi.value = currentState.activeWebPanelId || 'chatgpt';

  // Render custom web panels in settings
  if (!customPanelsList) return;
  customPanelsList.innerHTML = '';
  const panels = currentState.webPanels || [];
  panels.forEach(p => {
    const row = document.createElement('div');
    row.className = 'custom-panel-row';
    const isBuiltIn = ['chatgpt', 'gemini', 'claude'].includes(p.id);
    row.innerHTML = `
      <span><strong>${p.name}</strong> (${p.url})</span>
      ${!isBuiltIn ? `<button class="tab-close" data-id="${p.id}" title="Remove panel">✕</button>` : '<span style="font-size:10px;color:var(--text-dim);">Default</span>'}
    `;

    const delBtn = row.querySelector('.tab-close');
    if (delBtn) {
      delBtn.onclick = () => {
        chrome.runtime.sendMessage({ action: 'REMOVE_WEB_PANEL', panelId: p.id }, (newState) => {
          if (newState) {
            currentState = newState;
            renderAiToolbar();
            syncSettingsUI();
          }
        });
      };
    }
    customPanelsList.appendChild(row);
  });
}

// Settings changes listeners
if (settingDockEnabled) {
  settingDockEnabled.onchange = () => {
    chrome.runtime.sendMessage({
      action: 'SAVE_SETTINGS',
      settings: { dockEnabled: settingDockEnabled.checked }
    }, (st) => { if (st) currentState = st; });
  };
}

if (settingDockCollapsed) {
  settingDockCollapsed.onchange = () => {
    chrome.runtime.sendMessage({
      action: 'SAVE_SETTINGS',
      settings: { dockCollapsed: settingDockCollapsed.checked }
    }, (st) => { if (st) currentState = st; });
  };
}

if (settingAutoHibernate) {
  settingAutoHibernate.onchange = () => {
    const val = parseInt(settingAutoHibernate.value, 10);
    chrome.runtime.sendMessage({
      action: 'SAVE_SETTINGS',
      settings: { autoHibernateMinutes: val }
    }, (st) => { if (st) currentState = st; });
  };
}

if (settingHibernateOnSwitch) {
  settingHibernateOnSwitch.onchange = () => {
    chrome.runtime.sendMessage({
      action: 'SAVE_SETTINGS',
      settings: { hibernationEnabled: settingHibernateOnSwitch.checked }
    }, (st) => { if (st) currentState = st; });
  };
}

if (settingDefaultAi) {
  settingDefaultAi.onchange = () => {
    chrome.runtime.sendMessage({
      action: 'SAVE_SETTINGS',
      settings: { activeWebPanelId: settingDefaultAi.value }
    }, (st) => {
      if (st) {
        currentState = st;
        renderAiToolbar();
      }
    });
  };
}

// Add custom panel
if (btnAddCustomPanel) {
  btnAddCustomPanel.onclick = () => {
    const name = inputCustomPanelName ? inputCustomPanelName.value.trim() : '';
    let url = inputCustomPanelUrl ? inputCustomPanelUrl.value.trim() : '';
    if (!name || !url) {
      alert('Please enter both a name and a URL.');
      return;
    }
    if (!url.startsWith('http://') && !url.startsWith('https://')) {
      url = 'https://' + url;
    }

    chrome.runtime.sendMessage({
      action: 'ADD_WEB_PANEL',
      name,
      url
    }, (newState) => {
      if (newState) {
        currentState = newState;
        if (inputCustomPanelName) inputCustomPanelName.value = '';
        if (inputCustomPanelUrl) inputCustomPanelUrl.value = '';
        renderAiToolbar();
        syncSettingsUI();
      }
    });
  };
}

// Reset defaults
if (btnResetDefaults) {
  btnResetDefaults.onclick = () => {
    if (confirm('Restore all Aura settings and default workspaces?')) {
      chrome.storage.local.clear().then(() => {
        chrome.runtime.sendMessage({ action: 'GET_STATE' }, () => {
          location.reload();
        });
      });
    }
  };
}

// ==============================================================================
// 7. RAM HIBERNATION
// ==============================================================================
if (btnHibernate) {
  btnHibernate.onclick = () => {
    btnHibernate.textContent = 'Freeing RAM...';
    chrome.runtime.sendMessage({ action: 'HIBERNATE_ALL' }, (res) => {
      btnHibernate.textContent = `Saved ${res ? res.count : 0} Tabs!`;
      setTimeout(() => {
        btnHibernate.innerHTML = `
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
            <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83"></path>
          </svg>
          <span>Hibernate</span>
        `;
      }, 2000);
    });
  };
}

// Create new tab in active workspace
if (btnCreateTab) {
  btnCreateTab.onclick = async () => {
    let win = null;
    try {
      win = await chrome.windows.getLastFocused({ windowTypes: ['normal'] });
    } catch {}
    chrome.tabs.create({ url: 'chrome://newtab', windowId: win?.id }).then(renderTabs);
  };
}

// ==============================================================================
// 8. ADD WORKSPACE MODAL
// ==============================================================================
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

// Listen for tab & state changes
chrome.tabs.onUpdated.addListener(() => renderTabs());
chrome.tabs.onRemoved.addListener(() => renderTabs());
chrome.tabs.onActivated.addListener(() => renderTabs());

chrome.runtime.onMessage.addListener((msg) => {
  if (msg.action === 'STATE_CHANGED') {
    loadState();
  }
  if (msg.action === 'SWITCH_VIEW_DIRECT') {
    if (msg.view) {
      switchView(msg.view);
    }
    if (msg.panelId) {
      activateWebPanel(msg.panelId);
    }
  }
});

// Initial boot
loadState();
