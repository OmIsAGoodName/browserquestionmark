// Aura Workspaces for Brave - Background Service Worker

const DEFAULT_WORKSPACES = [
  { id: 'ws_general', name: 'General', icon: 'compass', color: '#a5b4fc', tabs: [] },
  { id: 'ws_work', name: 'Work & Code', icon: 'code', color: '#86efac', tabs: [] },
  { id: 'ws_media', name: 'Media & Social', icon: 'tv', color: '#f472b6', tabs: [] },
  { id: 'ws_research', name: 'Research', icon: 'book', color: '#fed7aa', tabs: [] }
];

const DEFAULT_WEB_PANELS = [
  { id: 'chatgpt', name: 'ChatGPT', url: 'https://chatgpt.com', icon: 'chatgpt' },
  { id: 'gemini', name: 'Gemini', url: 'https://gemini.google.com', icon: 'gemini' },
  { id: 'claude', name: 'Claude', url: 'https://claude.ai', icon: 'claude' }
];

// Initialize default storage on install or update
chrome.runtime.onInstalled.addListener(async () => {
  const data = await chrome.storage.local.get([
    'workspaces',
    'activeWorkspaceId',
    'hibernationEnabled',
    'autoHibernateMinutes',
    'dockEnabled',
    'dockCollapsed',
    'webPanels',
    'activeWebPanelId',
    'activeView'
  ]);

  const updates = {};
  if (!data.workspaces || data.workspaces.length === 0) {
    updates.workspaces = DEFAULT_WORKSPACES;
    updates.activeWorkspaceId = 'ws_general';
  }
  if (data.hibernationEnabled === undefined) {
    updates.hibernationEnabled = true;
  }
  if (data.autoHibernateMinutes === undefined) {
    updates.autoHibernateMinutes = 30; // 30 minutes default
  }
  if (data.dockEnabled === undefined) {
    updates.dockEnabled = true;
  }
  if (data.dockCollapsed === undefined) {
    updates.dockCollapsed = false;
  }
  if (!data.webPanels || data.webPanels.length === 0) {
    updates.webPanels = DEFAULT_WEB_PANELS;
  }
  if (!data.activeWebPanelId) {
    updates.activeWebPanelId = 'chatgpt';
  }
  if (!data.activeView) {
    updates.activeView = 'workspaces';
  }

  if (Object.keys(updates).length > 0) {
    await chrome.storage.local.set(updates);
  }

  // Set up periodic auto-hibernation alarm
  chrome.alarms.create('auto_hibernate_check', { periodInMinutes: 5 });
});

// Configure Side Panel behavior
if (chrome.sidePanel && chrome.sidePanel.setPanelBehavior) {
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch((err) => {
    console.error('Failed to set openPanelOnActionClick:', err);
  });
}

// Fallback to open side panel when action is clicked
chrome.action.onClicked.addListener(async (tab) => {
  if (chrome.sidePanel && chrome.sidePanel.open && tab.windowId) {
    await chrome.sidePanel.open({ windowId: tab.windowId }).catch(() => {});
  }
});

// Helper: Get current state
async function getState() {
  const data = await chrome.storage.local.get([
    'workspaces',
    'activeWorkspaceId',
    'hibernationEnabled',
    'autoHibernateMinutes',
    'dockEnabled',
    'dockCollapsed',
    'webPanels',
    'activeWebPanelId',
    'activeView'
  ]);
  return {
    workspaces: data.workspaces || DEFAULT_WORKSPACES,
    activeWorkspaceId: data.activeWorkspaceId || 'ws_general',
    hibernationEnabled: data.hibernationEnabled !== false,
    autoHibernateMinutes: data.autoHibernateMinutes !== undefined ? data.autoHibernateMinutes : 30,
    dockEnabled: data.dockEnabled !== false,
    dockCollapsed: !!data.dockCollapsed,
    webPanels: data.webPanels || DEFAULT_WEB_PANELS,
    activeWebPanelId: data.activeWebPanelId || 'chatgpt',
    activeView: data.activeView || 'workspaces'
  };
}

// Core: Switch Workspace
let isSwitching = false;
async function switchWorkspace(targetWorkspaceId) {
  if (isSwitching) return;
  isSwitching = true;

  try {
    const state = await getState();
    if (state.activeWorkspaceId === targetWorkspaceId) {
      isSwitching = false;
      return;
    }

    const currentWindow = await chrome.windows.getCurrent({ populate: true });
    if (!currentWindow || !currentWindow.tabs) {
      isSwitching = false;
      return;
    }

    // 1. Save current workspace tabs
    const currentTabs = currentWindow.tabs.map(t => ({
      url: t.url,
      title: t.title,
      pinned: t.pinned,
      active: t.active
    })).filter(t => t.url && !t.url.startsWith('chrome-extension://'));

    const updatedWorkspaces = state.workspaces.map(ws => {
      if (ws.id === state.activeWorkspaceId) {
        return { ...ws, tabs: currentTabs.length > 0 ? currentTabs : [{ url: 'chrome://newtab', title: 'New Tab', active: true }] };
      }
      return ws;
    });

    const targetWs = updatedWorkspaces.find(ws => ws.id === targetWorkspaceId);
    if (!targetWs) {
      isSwitching = false;
      return;
    }

    // 2. Prepare target tabs to open
    const tabsToOpen = (targetWs.tabs && targetWs.tabs.length > 0)
      ? targetWs.tabs
      : [{ url: 'chrome://newtab', title: 'New Tab', active: true }];

    const oldTabIds = currentWindow.tabs.map(t => t.id);

    // 3. Create target workspace tabs
    const newTabPromises = tabsToOpen.map(async (tabData, idx) => {
      const isInitialActive = tabData.active || idx === 0;
      const createdTab = await chrome.tabs.create({
        windowId: currentWindow.id,
        url: tabData.url,
        pinned: !!tabData.pinned,
        active: isInitialActive
      });

      // Discard background tabs to save memory
      if (!isInitialActive && state.hibernationEnabled && createdTab.id && !tabData.url.startsWith('chrome://')) {
        setTimeout(() => {
          chrome.tabs.discard(createdTab.id).catch(() => {});
        }, 800);
      }

      return createdTab;
    });

    await Promise.all(newTabPromises);

    // 4. Remove previous workspace tabs
    if (oldTabIds.length > 0) {
      await chrome.tabs.remove(oldTabIds).catch(() => {});
    }

    // 5. Update state
    await chrome.storage.local.set({
      workspaces: updatedWorkspaces,
      activeWorkspaceId: targetWorkspaceId
    });

    // Notify UI
    chrome.runtime.sendMessage({ action: 'STATE_CHANGED' }).catch(() => {});

  } catch (err) {
    console.error('[Aura Workspaces] Error switching workspace:', err);
  } finally {
    isSwitching = false;
  }
}

// Hibernate / Discard Inactive Background Tabs
async function hibernateBackgroundTabs() {
  const currentWindow = await chrome.windows.getCurrent({ populate: true });
  if (!currentWindow || !currentWindow.tabs) return 0;

  let discardedCount = 0;
  for (const tab of currentWindow.tabs) {
    if (!tab.active && !tab.discarded && tab.id && !tab.url.startsWith('chrome://')) {
      try {
        await chrome.tabs.discard(tab.id);
        discardedCount++;
      } catch {}
    }
  }
  return discardedCount;
}

// Periodic Tab Auto-Hibernation
chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name === 'auto_hibernate_check') {
    const { autoHibernateMinutes } = await chrome.storage.local.get(['autoHibernateMinutes']);
    if (autoHibernateMinutes && autoHibernateMinutes > 0) {
      const thresholdMs = autoHibernateMinutes * 60 * 1000;
      const now = Date.now();
      const tabs = await chrome.tabs.query({ active: false, discarded: false });
      for (const tab of tabs) {
        if (tab.id && tab.url && !tab.url.startsWith('chrome://') && tab.lastAccessed) {
          if (now - tab.lastAccessed > thresholdMs) {
            try {
              await chrome.tabs.discard(tab.id);
            } catch {}
          }
        }
      }
    }
  }
});

// Handle Keyboard Shortcuts (Alt+1 .. Alt+6)
chrome.commands.onCommand.addListener(async (command) => {
  const state = await getState();
  const match = command.match(/^switch-workspace-(\d+)$/);
  if (match) {
    const idx = parseInt(match[1], 10) - 1;
    if (state.workspaces[idx]) {
      await switchWorkspace(state.workspaces[idx].id);
    }
  }
});

// Handle IPC Messages from SidePanel, Options, and Content Scripts
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.action === 'GET_STATE') {
    getState().then(sendResponse);
    return true;
  }

  if (msg.action === 'SWITCH_WORKSPACE') {
    switchWorkspace(msg.workspaceId).then(() => {
      getState().then(sendResponse);
    });
    return true;
  }

  if (msg.action === 'CREATE_WORKSPACE') {
    getState().then(async (state) => {
      const id = 'ws_' + Date.now();
      const newWs = {
        id: id,
        name: msg.name || 'New Workspace',
        icon: msg.icon || 'compass',
        color: msg.color || '#a5b4fc',
        tabs: []
      };
      state.workspaces.push(newWs);
      await chrome.storage.local.set({ workspaces: state.workspaces });
      await switchWorkspace(id);
      sendResponse(await getState());
    });
    return true;
  }

  if (msg.action === 'DELETE_WORKSPACE') {
    getState().then(async (state) => {
      if (state.workspaces.length <= 1) return sendResponse(state);
      const filtered = state.workspaces.filter(w => w.id !== msg.workspaceId);
      await chrome.storage.local.set({ workspaces: filtered });
      if (state.activeWorkspaceId === msg.workspaceId) {
        await switchWorkspace(filtered[0].id);
      }
      sendResponse(await getState());
    });
    return true;
  }

  if (msg.action === 'HIBERNATE_ALL') {
    hibernateBackgroundTabs().then(count => {
      sendResponse({ count });
    });
    return true;
  }

  if (msg.action === 'OPEN_SIDE_PANEL') {
    (async () => {
      if (msg.targetView) {
        await chrome.storage.local.set({ activeView: msg.targetView });
      }
      if (msg.targetWebPanel) {
        await chrome.storage.local.set({ activeWebPanelId: msg.targetWebPanel });
      }
      const windowId = (sender.tab && sender.tab.windowId) || (await chrome.windows.getCurrent()).id;
      if (chrome.sidePanel && chrome.sidePanel.open && windowId) {
        await chrome.sidePanel.open({ windowId }).catch(() => {});
      }
      // Broadcast view change to already open side panel
      chrome.runtime.sendMessage({
        action: 'SWITCH_VIEW_DIRECT',
        view: msg.targetView,
        panelId: msg.targetWebPanel
      }).catch(() => {});
      sendResponse({ success: true });
    })();
    return true;
  }

  if (msg.action === 'SAVE_SETTINGS') {
    chrome.storage.local.set(msg.settings).then(async () => {
      const state = await getState();
      chrome.runtime.sendMessage({ action: 'STATE_CHANGED' }).catch(() => {});
      sendResponse(state);
    });
    return true;
  }

  if (msg.action === 'ADD_WEB_PANEL') {
    getState().then(async (state) => {
      const id = 'wp_' + Date.now();
      const panels = state.webPanels || [];
      panels.push({
        id,
        name: msg.name || 'Web Panel',
        url: msg.url,
        icon: msg.icon || 'globe'
      });
      await chrome.storage.local.set({ webPanels: panels, activeWebPanelId: id });
      chrome.runtime.sendMessage({ action: 'STATE_CHANGED' }).catch(() => {});
      sendResponse(await getState());
    });
    return true;
  }

  if (msg.action === 'REMOVE_WEB_PANEL') {
    getState().then(async (state) => {
      const panels = (state.webPanels || []).filter(p => p.id !== msg.panelId);
      let activeId = state.activeWebPanelId;
      if (activeId === msg.panelId) {
        activeId = panels[0] ? panels[0].id : 'chatgpt';
      }
      await chrome.storage.local.set({ webPanels: panels, activeWebPanelId: activeId });
      chrome.runtime.sendMessage({ action: 'STATE_CHANGED' }).catch(() => {});
      sendResponse(await getState());
    });
    return true;
  }
});
