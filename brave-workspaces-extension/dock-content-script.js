// Aura Workspaces - Injected Opera GX Style Floating Dock
(function () {
  // Prevent duplicate injections
  if (document.getElementById('aura-workspace-host')) return;

  const ICONS = {
    compass: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/></svg>`,
    code: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg>`,
    tv: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="7" width="20" height="15" rx="2" ry="2"/><polyline points="17 2 12 7 7 2"/></svg>`,
    book: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>`,
    briefcase: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="7" width="20" height="14" rx="2" ry="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/></svg>`,
    gamepad: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="6" y1="12" x2="10" y2="12"/><line x1="8" y1="10" x2="8" y2="14"/><line x1="15" y1="13" x2="15.01" y2="13"/><line x1="18" y1="11" x2="18.01" y2="11"/><rect x="2" y="6" width="20" height="12" rx="6"/></svg>`,
    zap: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>`
  };

  // Create isolated container with Shadow DOM
  const host = document.createElement('div');
  host.id = 'aura-workspace-host';
  const shadow = host.attachShadow({ mode: 'open' });

  // Stylesheet for Shadow DOM
  const style = document.createElement('style');
  style.textContent = `
    :host {
      all: initial;
      z-index: 2147483647;
      position: fixed;
      top: 0;
      left: 0;
      bottom: 0;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", sans-serif;
      pointer-events: none;
    }

    .aura-dock {
      pointer-events: auto;
      position: fixed;
      top: 0;
      left: 0;
      bottom: 0;
      width: 46px;
      background: rgba(18, 18, 24, 0.94);
      backdrop-filter: blur(14px);
      -webkit-backdrop-filter: blur(14px);
      border-right: 1px solid rgba(255, 255, 255, 0.08);
      box-shadow: 2px 0 16px rgba(0, 0, 0, 0.35);
      display: flex;
      flex-direction: column;
      align-items: center;
      padding: 12px 0 14px 0;
      box-sizing: border-box;
      user-select: none;
      transition: transform 0.25s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.2s ease;
    }

    .aura-dock.collapsed {
      transform: translateX(-40px);
      opacity: 0.25;
    }

    .aura-dock.collapsed:hover {
      transform: translateX(0);
      opacity: 1;
    }

    /* Brand Logo */
    .dock-logo {
      width: 32px;
      height: 32px;
      border-radius: 9px;
      background: rgba(165, 180, 252, 0.12);
      color: #a5b4fc;
      display: flex;
      align-items: center;
      justify-content: center;
      margin-bottom: 12px;
      cursor: pointer;
      position: relative;
      transition: all 0.15s ease;
    }
    .dock-logo:hover {
      background: rgba(165, 180, 252, 0.25);
      transform: scale(1.05);
    }

    /* Workspace Icon List */
    .ws-list {
      display: flex;
      flex-direction: column;
      gap: 9px;
      align-items: center;
      flex: 1;
      width: 100%;
    }

    .ws-btn {
      width: 36px;
      height: 36px;
      border-radius: 10px;
      background: rgba(255, 255, 255, 0.04);
      border: 1px solid rgba(255, 255, 255, 0.06);
      color: #94a3b8;
      display: flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      position: relative;
      transition: all 0.18s cubic-bezier(0.16, 1, 0.3, 1);
      padding: 0;
      outline: none;
    }

    .ws-btn:hover {
      background: rgba(255, 255, 255, 0.1);
      color: #f8fafc;
      transform: scale(1.08);
      border-color: rgba(255, 255, 255, 0.18);
    }

    .ws-btn.active {
      background: rgba(255, 255, 255, 0.14);
      border-color: var(--ws-color, #a5b4fc);
      color: #ffffff;
      box-shadow: 0 0 12px rgba(165, 180, 252, 0.25);
    }

    /* Active Indicator Line on the left edge */
    .ws-btn.active::before {
      content: '';
      position: absolute;
      left: -5px;
      top: 6px;
      bottom: 6px;
      width: 3px;
      border-radius: 0 3px 3px 0;
      background: var(--ws-color, #a5b4fc);
    }

    /* Tooltips */
    .tooltip {
      position: absolute;
      left: 52px;
      background: #181822;
      border: 1px solid rgba(255, 255, 255, 0.12);
      color: #f1f5f9;
      padding: 5px 9px;
      border-radius: 6px;
      font-size: 11px;
      font-weight: 500;
      white-space: nowrap;
      pointer-events: none;
      opacity: 0;
      transform: translateX(-4px);
      transition: all 0.15s ease;
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.4);
      z-index: 100;
    }

    .ws-btn:hover .tooltip,
    .dock-logo:hover .tooltip,
    .bottom-btn:hover .tooltip {
      opacity: 1;
      transform: translateX(0);
    }

    /* Bottom Actions */
    .dock-bottom {
      display: flex;
      flex-direction: column;
      gap: 8px;
      align-items: center;
      width: 100%;
      border-top: 1px solid rgba(255, 255, 255, 0.08);
      padding-top: 10px;
    }

    .bottom-btn {
      width: 32px;
      height: 32px;
      border-radius: 8px;
      background: transparent;
      border: 1px solid transparent;
      color: #64748b;
      display: flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      position: relative;
      transition: all 0.15s ease;
      padding: 0;
      outline: none;
    }

    .bottom-btn:hover {
      background: rgba(255, 255, 255, 0.08);
      color: #f1f5f9;
    }

    .bottom-btn.ram-btn:hover {
      color: #86efac;
      border-color: rgba(134, 239, 172, 0.3);
    }

    .bottom-btn.ai-btn:hover {
      color: #a5b4fc;
      border-color: rgba(165, 180, 252, 0.3);
    }

    /* Switch Notification Toast */
    .aura-toast {
      position: fixed;
      left: 60px;
      bottom: 24px;
      background: #1e1e2d;
      border: 1px solid rgba(255, 255, 255, 0.15);
      color: #f8fafc;
      padding: 8px 14px;
      border-radius: 8px;
      font-size: 12px;
      font-weight: 500;
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.5);
      opacity: 0;
      transform: translateY(8px);
      transition: all 0.25s cubic-bezier(0.16, 1, 0.3, 1);
      pointer-events: none;
    }
    .aura-toast.show {
      opacity: 1;
      transform: translateY(0);
    }
  `;

  shadow.appendChild(style);

  // Build the Dock DOM
  const dock = document.createElement('div');
  dock.className = 'aura-dock';

  dock.innerHTML = `
    <div class="dock-logo" id="aura-logo" title="Aura Workspaces">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
        <circle cx="12" cy="12" r="10"></circle>
        <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon>
      </svg>
      <div class="tooltip">Aura Workspaces (Alt+1..4)</div>
    </div>

    <div class="ws-list" id="aura-ws-list"></div>

    <div class="dock-bottom">
      <!-- AI Web Panels Button (ChatGPT, Gemini, Claude) -->
      <button class="bottom-btn ai-btn" id="aura-ai-btn" title="AI Panels (ChatGPT, Gemini, Claude)">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path>
        </svg>
        <div class="tooltip">AI Panels (ChatGPT, Gemini, Claude)</div>
      </button>

      <!-- Hibernate RAM Button -->
      <button class="bottom-btn ram-btn" id="aura-ram-btn" title="Hibernate RAM">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83"></path>
        </svg>
        <div class="tooltip">Hibernate RAM (Discard Idle Tabs)</div>
      </button>

      <!-- Settings Button -->
      <button class="bottom-btn" id="aura-settings-btn" title="Aura Settings">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <circle cx="12" cy="12" r="3"></circle>
          <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"></path>
        </svg>
        <div class="tooltip">Aura Settings</div>
      </button>

      <!-- Collapse / Auto-hide Toggle Button -->
      <button class="bottom-btn" id="aura-toggle-collapse" title="Toggle Dock (Show / Auto-hide)">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <polyline points="15 18 9 12 15 6"></polyline>
        </svg>
        <div class="tooltip">Auto-hide Strip</div>
      </button>
    </div>

    <div class="aura-toast" id="aura-toast"></div>
  `;

  shadow.appendChild(dock);

  // Attach to body when DOM is ready
  function attachHost() {
    if (!document.body) {
      window.requestAnimationFrame(attachHost);
      return;
    }
    document.body.appendChild(host);
  }
  attachHost();

  const wsListContainer = shadow.getElementById('aura-ws-list');
  const toastEl = shadow.getElementById('aura-toast');
  const ramBtn = shadow.getElementById('aura-ram-btn');
  const aiBtn = shadow.getElementById('aura-ai-btn');
  const settingsBtn = shadow.getElementById('aura-settings-btn');
  const toggleCollapseBtn = shadow.getElementById('aura-toggle-collapse');
  const logoEl = shadow.getElementById('aura-logo');

  function showToast(text) {
    if (!toastEl) return;
    toastEl.textContent = text;
    toastEl.classList.add('show');
    setTimeout(() => toastEl.classList.remove('show'), 2000);
  }

  // Safe runtime message wrapper that handles extension reloads gracefully
  function safeSendRuntimeMessage(msg, callback) {
    if (!chrome.runtime || !chrome.runtime.id) {
      showToast('Extension reloaded. Refreshing page...');
      setTimeout(() => { window.location.reload(); }, 600);
      return;
    }
    try {
      chrome.runtime.sendMessage(msg, (response) => {
        if (chrome.runtime.lastError) {
          const err = chrome.runtime.lastError.message || '';
          if (err.includes('Extension context invalidated') || err.includes('Could not establish connection')) {
            showToast('Extension reloaded. Refreshing page...');
            setTimeout(() => { window.location.reload(); }, 600);
          }
          return;
        }
        if (callback) callback(response);
      });
    } catch (err) {
      showToast('Extension reloaded. Refreshing page...');
      setTimeout(() => { window.location.reload(); }, 600);
    }
  }

  // Open side panel directly to workspaces
  if (logoEl) {
    logoEl.addEventListener('click', () => {
      safeSendRuntimeMessage({ action: 'OPEN_SIDE_PANEL', targetView: 'workspaces' });
    });
  }

  // Open side panel directly to AI Panels
  if (aiBtn) {
    aiBtn.addEventListener('click', () => {
      safeSendRuntimeMessage({ action: 'OPEN_SIDE_PANEL', targetView: 'ai' });
    });
  }

  // Open side panel directly to Settings
  if (settingsBtn) {
    settingsBtn.addEventListener('click', () => {
      safeSendRuntimeMessage({ action: 'OPEN_SIDE_PANEL', targetView: 'settings' });
    });
  }

  // Render Workspaces
  function renderWorkspaces(workspaces, activeWorkspaceId) {
    if (!wsListContainer) return;
    wsListContainer.innerHTML = '';

    workspaces.forEach((ws, idx) => {
      const btn = document.createElement('button');
      btn.className = `ws-btn ${ws.id === activeWorkspaceId ? 'active' : ''}`;
      btn.style.setProperty('--ws-color', ws.color || '#a5b4fc');

      const iconSvg = ICONS[ws.icon] || ICONS.compass;
      btn.innerHTML = `
        ${iconSvg}
        <div class="tooltip">${ws.name} (Alt+${idx + 1})</div>
      `;

      btn.addEventListener('click', () => {
        if (ws.id === activeWorkspaceId) return;
        showToast(`Switching to ${ws.name}...`);
        safeSendRuntimeMessage({
          action: 'SWITCH_WORKSPACE',
          workspaceId: ws.id
        });
      });

      wsListContainer.appendChild(btn);
    });
  }

  // Load Initial State
  function syncState() {
    safeSendRuntimeMessage({ action: 'GET_STATE' }, (response) => {
      if (!response) return;

      if (response.dockEnabled === false) {
        dock.style.display = 'none';
      } else {
        dock.style.display = 'flex';
      }

      if (response.dockCollapsed) {
        dock.classList.add('collapsed');
      } else {
        dock.classList.remove('collapsed');
      }

      renderWorkspaces(response.workspaces || [], response.activeWorkspaceId);
    });
  }

  // Listen for storage or message updates safely
  try {
    if (chrome.storage && chrome.storage.onChanged) {
      chrome.storage.onChanged.addListener((changes, area) => {
        if (area === 'local' && chrome.runtime?.id) {
          chrome.storage.local.get(['workspaces', 'activeWorkspaceId', 'dockCollapsed', 'dockEnabled'], (data) => {
            if (!data) return;
            if (data.dockEnabled === false) {
              dock.style.display = 'none';
            } else {
              dock.style.display = 'flex';
            }

            if (data.dockCollapsed) {
              dock.classList.add('collapsed');
            } else {
              dock.classList.remove('collapsed');
            }

            renderWorkspaces(data.workspaces || [], data.activeWorkspaceId);
          });
        }
      });
    }

    if (chrome.runtime && chrome.runtime.onMessage) {
      chrome.runtime.onMessage.addListener((msg) => {
        if (msg.action === 'STATE_CHANGED') {
          syncState();
        }
      });
    }
  } catch {}

  // RAM Hibernation button
  if (ramBtn) {
    ramBtn.addEventListener('click', () => {
      safeSendRuntimeMessage({ action: 'HIBERNATE_ALL' }, (res) => {
        const count = (res && res.count) || 0;
        showToast(count > 0 ? `Hibernated ${count} tabs to free RAM` : `All tabs already optimized!`);
      });
    });
  }

  // Toggle Collapse / Auto-hide
  if (toggleCollapseBtn) {
    toggleCollapseBtn.addEventListener('click', () => {
      const isCollapsed = dock.classList.toggle('collapsed');
      try {
        if (chrome.storage && chrome.storage.local) {
          chrome.storage.local.set({ dockCollapsed: isCollapsed });
        }
      } catch {}
      showToast(isCollapsed ? 'Dock set to Auto-hide on edge' : 'Dock pinned');
    });
  }

  syncState();
})();
