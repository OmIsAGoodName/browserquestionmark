// UI Renderer for Aura Browser

let currentState = {
  workspaces: [],
  activeWorkspaceId: null,
  tabs: [],
  activeTabId: null,
  currentTab: null,
  profiles: [],
  activeProfileId: 'default',
  settings: {}
};

// SVG Icon definitions
const icons = {
  compass: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"></polygon></svg>',
  code: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="16 18 22 12 16 6"></polyline><polyline points="8 6 2 12 8 18"></polyline></svg>',
  briefcase: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="7" width="20" height="14" rx="2" ry="2"></rect><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"></path></svg>',
  tv: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="7" width="20" height="15" rx="2" ry="2"></rect><polyline points="17 2 12 7 7 2"></polyline></svg>',
  gamepad: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="6" y1="12" x2="10" y2="12"></line><line x1="8" y1="10" x2="8" y2="14"></line><line x1="15" y1="13" x2="15.01" y2="13"></line><line x1="18" y1="11" x2="18.01" y2="11"></line><rect x="2" y="6" width="20" height="12" rx="2"></rect></svg>',
  book: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"></path><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"></path></svg>',
  zap: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"></polygon></svg>',
  folder: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"></path></svg>'
};

// DOM References
const workspaceListEl = document.getElementById('workspace-list');
const tabsStripEl = document.getElementById('tabs-strip');
const omniboxInput = document.getElementById('omnibox-input');
const btnBack = document.getElementById('btn-back');
const btnForward = document.getElementById('btn-forward');
const btnReload = document.getElementById('btn-reload');
const btnHome = document.getElementById('btn-home');
const btnNewTab = document.getElementById('btn-new-tab');
const shieldPill = document.getElementById('shield-pill');
const shieldBlockedCount = document.getElementById('shield-blocked-count');
const shieldPopover = document.getElementById('shield-popover');
const popoverShieldCount = document.getElementById('popover-shield-count');
const shieldMasterToggle = document.getElementById('shield-master-toggle');
const btnStar = document.getElementById('btn-star');

// Window Controls
const elMin = document.getElementById('win-min');
if (elMin) elMin.onclick = () => window.auraAPI.minimize();
const elMax = document.getElementById('win-max');
if (elMax) elMax.onclick = () => window.auraAPI.maximize();
const elClose = document.getElementById('win-close');
if (elClose) elClose.onclick = () => window.auraAPI.closeWindow();

// Title bar double-click to maximize / restore (standard Windows title bar behavior)
const tabsRowEl = document.querySelector('.tabs-row');
if (tabsRowEl) {
  tabsRowEl.addEventListener('dblclick', (e) => {
    if (e.target.closest('.tab-item') || e.target.closest('button')) return;
    window.auraAPI.maximize();
  });
}

// Navigation Controls
btnBack.onclick = () => window.auraAPI.goBack();
btnForward.onclick = () => window.auraAPI.goForward();
btnReload.onclick = () => {
  if (currentState.currentTab && currentState.currentTab.isLoading) {
    window.auraAPI.stopTab();
  } else {
    window.auraAPI.reloadTab();
  }
};
btnHome.onclick = () => window.auraAPI.navigate('aura://newtab');
if (btnNewTab) btnNewTab.onclick = () => window.auraAPI.createTab('aura://newtab');
document.getElementById('btn-devtools').onclick = () => window.auraAPI.toggleDevTools();

// Omnibox submit
let isOmniboxFocused = false;
omniboxInput.addEventListener('focus', () => {
  isOmniboxFocused = true;
  omniboxInput.select();
});

omniboxInput.addEventListener('blur', () => {
  isOmniboxFocused = false;
  if (currentState.currentTab) {
    omniboxInput.value = currentState.currentTab.url || '';
  }
});

omniboxInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    e.preventDefault();
    const query = omniboxInput.value.trim();
    if (query) {
      window.auraAPI.navigate(query);
      omniboxInput.blur();
    }
  } else if (e.key === 'Escape') {
    omniboxInput.blur();
  }
});

// Render Workspaces (Opera GX Dock)
function renderWorkspaces(workspaces, activeId) {
  workspaceListEl.innerHTML = '';
  workspaces.forEach((ws, idx) => {
    const btn = document.createElement('button');
    btn.className = `ws-btn ${ws.id === activeId ? 'active' : ''}`;
    btn.title = `${ws.name} (Alt+${idx + 1})`;
    btn.style.setProperty('--ws-color', ws.color || '#a5b4fc');

    const iconHtml = icons[ws.icon] || icons.compass;
    btn.innerHTML = `${iconHtml}`;

    btn.onclick = () => {
      window.auraAPI.switchWorkspace(ws.id);
    };

    // Right-click context to delete
    btn.oncontextmenu = (e) => {
      e.preventDefault();
      if (workspaces.length > 1) {
        if (confirm(`Delete workspace "${ws.name}"? All its tabs will be closed.`)) {
          window.auraAPI.deleteWorkspace(ws.id);
        }
      }
    };

    workspaceListEl.appendChild(btn);
  });
}

// Render Tabs Strip
function renderTabs(tabs, activeTabId, activeWs) {
  tabsStripEl.innerHTML = '';
  const wsColor = (activeWs && activeWs.color) || '#a5b4fc';

  tabs.forEach(tab => {
    const tabEl = document.createElement('div');
    tabEl.className = `tab-item ${tab.id === activeTabId ? 'active' : ''} ${tab.isSuspended ? 'suspended' : ''}`;
    tabEl.style.setProperty('--ws-color', wsColor);

    // Favicon
    let iconContent = '';
    if (tab.favicon) {
      iconContent = `<img src="${tab.favicon}" alt="" onerror="this.style.display='none'">`;
    } else {
      iconContent = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"></circle><line x1="2" y1="12" x2="22" y2="12"></line><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"></path></svg>`;
    }

    // Audio indicator
    let audioHtml = '';
    if (tab.isAudioPlaying) {
      audioHtml = `<span class="tab-speaker" title="${tab.isMuted ? 'Unmute' : 'Mute'}">🔊</span>`;
    }

    tabEl.innerHTML = `
      <div class="tab-favicon">${iconContent}</div>
      <div class="tab-title">${tab.title || 'New Tab'}</div>
      ${audioHtml}
      <button class="tab-close-btn" title="Close tab">✕</button>
    `;

    // Click to switch tab
    tabEl.onclick = (e) => {
      if (e.target.closest('.tab-close-btn') || e.target.closest('.tab-speaker')) return;
      window.auraAPI.switchTab(tab.id);
    };

    // Close button
    const closeBtn = tabEl.querySelector('.tab-close-btn');
    closeBtn.onclick = (e) => {
      e.stopPropagation();
      window.auraAPI.closeTab(tab.id);
    };

    // Speaker toggle mute
    const speaker = tabEl.querySelector('.tab-speaker');
    if (speaker) {
      speaker.onclick = (e) => {
        e.stopPropagation();
        window.auraAPI.toggleMute();
      };
    }

    // Middle mouse click to close tab
    tabEl.onauxclick = (e) => {
      if (e.button === 1) {
        e.preventDefault();
        e.stopPropagation();
        window.auraAPI.closeTab(tab.id);
      }
    };

    tabEl.onmousedown = (e) => {
      if (e.button === 1) {
        e.preventDefault();
      }
    };

    tabsStripEl.appendChild(tabEl);
  });

  // Double click empty space in tab strip to maximize/restore window (standard Windows title bar behavior)
  tabsStripEl.ondblclick = (e) => {
    if (e.target === tabsStripEl) {
      window.auraAPI.maximize();
    }
  };

  // Prominent (+) button to add new tab right beside tabs
  const addTabBtn = document.createElement('button');
  addTabBtn.className = 'new-tab-btn-inline';
  addTabBtn.id = 'inline-btn-new-tab';
  addTabBtn.title = 'New Tab (Ctrl+T)';
  addTabBtn.innerHTML = `
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
      <line x1="12" y1="5" x2="12" y2="19"></line>
      <line x1="5" y1="12" x2="19" y2="12"></line>
    </svg>
  `;
  addTabBtn.onclick = () => window.auraAPI.createTab('aura://newtab');
  tabsStripEl.appendChild(addTabBtn);
}

// Update Chrome Navigation Bar
function updateNavBar(currentTab) {
  if (!currentTab) {
    btnBack.disabled = true;
    btnForward.disabled = true;
    if (!isOmniboxFocused) omniboxInput.value = '';
    shieldBlockedCount.textContent = '0';
    return;
  }

  btnBack.disabled = !currentTab.canGoBack;
  btnForward.disabled = !currentTab.canGoForward;

  if (!isOmniboxFocused) {
    omniboxInput.value = currentTab.url || '';
  }

  // Reload / Stop icon
  if (currentTab.isLoading) {
    btnReload.innerHTML = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>`;
    btnReload.title = 'Stop loading';
  } else {
    btnReload.innerHTML = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="23 4 23 10 17 10"></polyline><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"></path></svg>`;
    btnReload.title = 'Reload (Ctrl+R)';
  }

  // Blocked trackers count
  const count = currentTab.blockedTrackers || 0;
  shieldBlockedCount.textContent = count;
  popoverShieldCount.textContent = count;
}

// Update Profile Button
function updateProfileButton(profiles, activeProfileId) {
  const activeProfile = profiles.find(p => p.id === activeProfileId) || profiles[0] || { name: 'Personal', color: '#6366f1' };
  const btn = document.getElementById('btn-profile-switcher');
  const letter = document.getElementById('profile-avatar-letter');

  btn.style.borderColor = activeProfile.color || '#6366f1';
  letter.textContent = (activeProfile.name || 'P')[0].toUpperCase();
  btn.title = `Profile: ${activeProfile.name} (Click to switch)`;
}

// State update handler
window.auraAPI.onStateUpdate((state) => {
  currentState = state;
  const activeWs = state.workspaces.find(w => w.id === state.activeWorkspaceId);

  renderWorkspaces(state.workspaces, state.activeWorkspaceId);
  renderTabs(state.tabs, state.activeTabId, activeWs);
  updateNavBar(state.currentTab);
  updateProfileButton(state.profiles, state.activeProfileId);
});

// Real-time blocked trackers handler
window.auraAPI.onBlockedTrackers(({ blockedCount }) => {
  shieldBlockedCount.textContent = blockedCount;
  popoverShieldCount.textContent = blockedCount;
});

// SHIELDS POPOVER TOGGLE
shieldPill.onclick = (e) => {
  e.stopPropagation();
  shieldPopover.classList.toggle('open');
};

shieldMasterToggle.onchange = () => {
  window.auraAPI.toggleShields();
};

document.addEventListener('click', (e) => {
  if (!shieldPopover.contains(e.target) && e.target !== shieldPill) {
    shieldPopover.classList.remove('open');
  }
});

// BOOKMARK STAR
btnStar.onclick = async () => {
  if (currentState.currentTab && currentState.currentTab.url) {
    await window.auraAPI.addBookmark({
      title: currentState.currentTab.title || currentState.currentTab.url,
      url: currentState.currentTab.url
    });
    btnStar.classList.add('bookmarked');
    setTimeout(() => btnStar.classList.remove('bookmarked'), 1200);
  }
};

// MODAL CONTROLS (OPEN/CLOSE)
function openModal(id) {
  document.getElementById(id).classList.add('open');
}

function closeModal(id) {
  document.getElementById(id).classList.remove('open');
}

document.querySelectorAll('[data-close]').forEach(btn => {
  btn.onclick = () => closeModal(btn.getAttribute('data-close'));
});

// WORKSPACE CREATION MODAL
let selectedWsColor = '#a5b4fc';
document.querySelectorAll('#ws-color-swatches .color-swatch').forEach(swatch => {
  swatch.onclick = () => {
    document.querySelectorAll('#ws-color-swatches .color-swatch').forEach(s => s.classList.remove('selected'));
    swatch.classList.add('selected');
    selectedWsColor = swatch.getAttribute('data-color');
  };
});

document.getElementById('btn-add-workspace').onclick = () => {
  const profileSelect = document.getElementById('select-ws-profile');
  profileSelect.innerHTML = '';
  (currentState.profiles || []).forEach(p => {
    const opt = document.createElement('option');
    opt.value = p.id;
    opt.textContent = p.name;
    profileSelect.appendChild(opt);
  });
  document.getElementById('input-ws-name').value = '';
  openModal('modal-workspace');
};

document.getElementById('btn-save-workspace').onclick = async () => {
  const name = document.getElementById('input-ws-name').value.trim() || 'New Workspace';
  const icon = document.getElementById('select-ws-icon').value;
  const profileId = document.getElementById('select-ws-profile').value;

  await window.auraAPI.createWorkspace({
    name,
    icon,
    color: selectedWsColor,
    profileId
  });
  closeModal('modal-workspace');
};

// PROFILE SWITCHER MODAL
document.getElementById('btn-profile-switcher').onclick = () => {
  const listEl = document.getElementById('profiles-list-container');
  listEl.innerHTML = '';

  (currentState.profiles || []).forEach(prof => {
    const row = document.createElement('div');
    row.style.cssText = 'display:flex; align-items:center; justify-content:space-between; padding:10px; background:rgba(255,255,255,0.04); border-radius:8px;';

    const isActive = prof.id === currentState.activeProfileId;
    row.innerHTML = `
      <div style="display:flex; align-items:center; gap:10px;">
        <div style="width:12px; height:12px; border-radius:50%; background:${prof.color || '#6366f1'};"></div>
        <span style="font-weight:500; font-size:14px; color:${isActive ? '#fff' : 'var(--text-muted)'};">${prof.name} ${isActive ? '• Active' : ''}</span>
      </div>
      <button class="btn-secondary" style="font-size:12px; padding:4px 10px;">${isActive ? 'Selected' : 'Switch'}</button>
    `;

    row.querySelector('button').onclick = async () => {
      await window.auraAPI.switchProfile(prof.id);
      closeModal('modal-profile');
    };

    listEl.appendChild(row);
  });

  openModal('modal-profile');
};

document.getElementById('btn-add-profile').onclick = async () => {
  const nameInput = document.getElementById('input-profile-name');
  const name = nameInput.value.trim();
  if (name) {
    await window.auraAPI.createProfile({ name, color: '#3b82f6' });
    nameInput.value = '';
    closeModal('modal-profile');
  }
};

// SETTINGS MODAL
document.getElementById('btn-settings').onclick = async () => {
  const settings = await window.auraAPI.getSettings();
  document.getElementById('setting-search-engine').value = settings.searchEngine || 'https://www.google.com/search?q=';
  document.getElementById('setting-hibernation').value = settings.hibernationMinutes !== undefined ? settings.hibernationMinutes : 15;
  document.getElementById('setting-adblock-toggle').checked = settings.adblockEnabled !== false;
  openModal('modal-settings');
};

document.getElementById('setting-search-engine').onchange = (e) => {
  window.auraAPI.updateSettings({ searchEngine: e.target.value });
};

document.getElementById('setting-hibernation').onchange = (e) => {
  const minutes = parseInt(e.target.value, 10);
  window.auraAPI.updateSettings({
    hibernationMinutes: minutes,
    hibernationEnabled: minutes > 0
  });
};

document.getElementById('setting-adblock-toggle').onchange = (e) => {
  window.auraAPI.updateSettings({ adblockEnabled: e.target.checked });
};

// BOOKMARKS MODAL
document.getElementById('btn-bookmarks-modal').onclick = async () => {
  const listEl = document.getElementById('bookmarks-list');
  listEl.innerHTML = '';
  const bookmarks = await window.auraAPI.getBookmarks();

  if (bookmarks.length === 0) {
    listEl.innerHTML = '<div style="color:var(--text-dim); font-size:13px; text-align:center; padding:20px;">No bookmarks saved yet.</div>';
  } else {
    bookmarks.forEach(bm => {
      const item = document.createElement('div');
      item.style.cssText = 'display:flex; align-items:center; justify-content:space-between; padding:8px 12px; background:rgba(255,255,255,0.04); border-radius:8px; cursor:pointer;';
      item.innerHTML = `
        <div style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap; flex:1;">
          <div style="font-size:13px; font-weight:500; color:#fff;">${bm.title}</div>
          <div style="font-size:11px; color:var(--text-dim);">${bm.url}</div>
        </div>
        <button style="background:transparent; border:none; color:var(--text-dim); cursor:pointer; font-size:14px; margin-left:8px;">✕</button>
      `;

      item.onclick = (e) => {
        if (e.target.tagName === 'BUTTON') return;
        window.auraAPI.navigate(bm.url);
        closeModal('modal-bookmarks');
      };

      item.querySelector('button').onclick = async (e) => {
        e.stopPropagation();
        await window.auraAPI.removeBookmark(bm.id);
        item.remove();
      };

      listEl.appendChild(item);
    });
  }

  openModal('modal-bookmarks');
};

// HISTORY MODAL
document.getElementById('btn-history-modal').onclick = async () => {
  const listEl = document.getElementById('history-list');
  listEl.innerHTML = '';
  const history = await window.auraAPI.getHistory();

  if (history.length === 0) {
    listEl.innerHTML = '<div style="color:var(--text-dim); font-size:13px; text-align:center; padding:20px;">No history records found.</div>';
  } else {
    history.forEach(h => {
      const item = document.createElement('div');
      item.style.cssText = 'padding:8px 12px; background:rgba(255,255,255,0.04); border-radius:8px; cursor:pointer;';
      const timeStr = new Date(h.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      item.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center;">
          <div style="font-size:13px; font-weight:500; color:#fff; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; flex:1;">${h.title}</div>
          <span style="font-size:11px; color:var(--text-dim); margin-left:8px;">${timeStr}</span>
        </div>
        <div style="font-size:11px; color:var(--text-dim); overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${h.url}</div>
      `;

      item.onclick = () => {
        window.auraAPI.navigate(h.url);
        closeModal('modal-history');
      };

      listEl.appendChild(item);
    });
  }

  openModal('modal-history');
};

document.getElementById('btn-clear-history').onclick = async () => {
  if (confirm('Clear all browsing history?')) {
    await window.auraAPI.clearHistory();
    document.getElementById('history-list').innerHTML = '<div style="color:var(--text-dim); font-size:13px; text-align:center; padding:20px;">History cleared.</div>';
  }
};

// Global Keyboard Shortcuts (Renderer Window)
window.addEventListener('keydown', (e) => {
  const isCtrl = e.ctrlKey || e.metaKey;
  const isShift = e.shiftKey;
  const isAlt = e.altKey;
  const key = (e.key || '').toLowerCase();

  // Ctrl + T: New Tab
  if (isCtrl && !isShift && !isAlt && key === 't') {
    e.preventDefault();
    window.auraAPI.createTab('aura://newtab');
    return;
  }

  // Ctrl + Shift + T: Reopen last closed tab
  if (isCtrl && isShift && !isAlt && key === 't') {
    e.preventDefault();
    window.auraAPI.reopenClosedTab();
    return;
  }

  // Ctrl + W: Close Active Tab
  if (isCtrl && !isShift && !isAlt && key === 'w') {
    e.preventDefault();
    if (currentState.activeTabId) {
      window.auraAPI.closeTab(currentState.activeTabId);
    }
    return;
  }

  // Ctrl + R or F5: Reload
  if ((isCtrl && !isShift && key === 'r') || e.key === 'F5') {
    e.preventDefault();
    window.auraAPI.reloadTab();
    return;
  }

  // Ctrl + L or Alt + D: Focus omnibox
  if ((isCtrl && key === 'l') || (isAlt && key === 'd')) {
    e.preventDefault();
    omniboxInput.focus();
    omniboxInput.select();
    return;
  }

  // Alt + 1 .. 8: Switch Workspace
  if (isAlt && !isCtrl && e.key >= '1' && e.key <= '8') {
    e.preventDefault();
    const idx = parseInt(e.key, 10) - 1;
    if (currentState.workspaces[idx]) {
      window.auraAPI.switchWorkspace(currentState.workspaces[idx].id);
    }
    return;
  }

  // Ctrl + Tab / Ctrl + Shift + Tab: Cycle tabs
  if (isCtrl && (key === 'tab' || e.key === 'PageDown' || e.key === 'PageUp')) {
    e.preventDefault();
    window.auraAPI.cycleTab(isShift || e.key === 'PageUp');
    return;
  }

  // Ctrl + 1 .. 8: Switch to tab 1 .. 8
  if (isCtrl && !isAlt && e.key >= '1' && e.key <= '8') {
    e.preventDefault();
    const idx = parseInt(e.key, 10) - 1;
    if (currentState.tabs[idx]) {
      window.auraAPI.switchTab(currentState.tabs[idx].id);
    }
    return;
  }

  // Ctrl + 9: Switch to last tab
  if (isCtrl && !isAlt && e.key === '9') {
    e.preventDefault();
    if (currentState.tabs.length > 0) {
      window.auraAPI.switchTab(currentState.tabs[currentState.tabs.length - 1].id);
    }
    return;
  }

  // Ctrl + H: History
  if (isCtrl && !isShift && key === 'h') {
    e.preventDefault();
    openModal('modal-history');
    return;
  }

  // Ctrl + D: Bookmark
  if (isCtrl && !isShift && key === 'd') {
    e.preventDefault();
    btnStar.click();
    return;
  }

  // Escape: Close all modals & popovers
  if (e.key === 'Escape') {
    document.querySelectorAll('.modal-overlay.open').forEach(m => m.classList.remove('open'));
    shieldPopover.classList.remove('open');
    omniboxInput.blur();
    return;
  }
});

// Main process triggered shortcut events
if (window.auraAPI.onFocusOmnibox) {
  window.auraAPI.onFocusOmnibox(() => {
    omniboxInput.focus();
    omniboxInput.select();
  });
}

if (window.auraAPI.onOpenModal) {
  window.auraAPI.onOpenModal((modalId) => {
    openModal(modalId);
  });
}

if (window.auraAPI.onTriggerBookmark) {
  window.auraAPI.onTriggerBookmark(() => {
    btnStar.click();
  });
}
