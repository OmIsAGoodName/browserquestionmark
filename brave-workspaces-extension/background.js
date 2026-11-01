// Aura Workspaces for Brave - Background Service Worker
// Opera GX Clean Workspaces: ZERO Tab Groups Clutter, ZERO Reloads, Tabs Stay 100% Alive!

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

// In-memory mapping of workspaceId -> array of tab IDs
let workspaceTabMap = {};

// Clean up any leftover Tab Groups so the top tab bar is 100% clean
async function clearTabGroupsClutter() {
  try {
    const allTabs = await chrome.tabs.query({});
    const groupedIds = allTabs.filter(t => t.groupId && t.groupId !== -1).map(t => t.id);
    if (groupedIds.length > 0) {
      await chrome.tabs.ungroup(groupedIds).catch(() => {});
    }
  } catch {}
}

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
    updates.hibernationEnabled = false;
  }
  if (data.autoHibernateMinutes === undefined) {
    updates.autoHibernateMinutes = 0;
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

  // Clear any existing tab group headers from previous session
  await clearTabGroupsClutter();
});

// Configure Side Panel behavior
if (chrome.sidePanel && chrome.sidePanel.setPanelBehavior) {
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
}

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
    hibernationEnabled: !!data.hibernationEnabled,
    autoHibernateMinutes: data.autoHibernateMinutes !== undefined ? data.autoHibernateMinutes : 0,
    dockEnabled: data.dockEnabled !== false,
    dockCollapsed: !!data.dockCollapsed,
    webPanels: data.webPanels || DEFAULT_WEB_PANELS,
    activeWebPanelId: data.activeWebPanelId || 'chatgpt',
    activeView: data.activeView || 'workspaces'
  };
}

// ==============================================================================
// BACKGROUND VAULT WINDOW
// Keeps inactive workspace tabs alive in memory without any tab-bar clutter!
// ==============================================================================
let vaultWindowId = null;

async function getVaultWindow() {
  if (vaultWindowId) {
    try {
      const win = await chrome.windows.get(vaultWindowId);
      if (win) return win;
    } catch {
      vaultWindowId = null;
    }
  }

  const data = await chrome.storage.local.get(['vaultWindowId']);
  if (data.vaultWindowId) {
    try {
      const win = await chrome.windows.get(data.vaultWindowId);
      if (win) {
        vaultWindowId = win.id;
        return win;
      }
    } catch {}
  }

  // Create an offscreen minimized vault window with an about:blank keeper tab
  const newVault = await chrome.windows.create({
    url: 'about:blank',
    focused: false,
    state: 'minimized',
    left: 20000,
    top: 20000,
    width: 200,
    height: 200
  });

  vaultWindowId = newVault.id;
  await chrome.storage.local.set({ vaultWindowId: newVault.id });
  return newVault;
}

// Safely move multiple tabs without erroring on closed tabs
async function moveTabsSafely(tabIds, targetWindowId) {
  if (!tabIds || tabIds.length === 0) return [];
  const validIds = [];
  for (const id of tabIds) {
    try {
      const t = await chrome.tabs.get(id);
      if (t && !t.url?.startsWith('chrome-extension://')) {
        validIds.push(id);
      }
    } catch {}
  }
  if (validIds.length > 0) {
    try {
      await chrome.tabs.move(validIds, { windowId: targetWindowId, index: -1 });
    } catch (err) {
      console.warn('Error moving tabs:', err);
    }
  }
  return validIds;
}

// ==============================================================================
// CORE: CLEAN WORKSPACE SWITCHING
// Tabs NEVER reload, NEVER die, and top tab bar has ZERO groups clutter!
// ==============================================================================
let isSwitching = false;
async function switchWorkspace(targetWorkspaceId) {
  if (isSwitching) return;
  isSwitching = true;

  try {
    const state = await getState();
    if (state.activeWorkspaceId === targetWorkspaceId && workspaceTabMap[targetWorkspaceId]?.length > 0) {
      isSwitching = false;
      return;
    }

    const currentWindow = await chrome.windows.getCurrent({ populate: true });
    if (!currentWindow || !currentWindow.tabs) {
      isSwitching = false;
      return;
    }

    // Save active window ID
    await chrome.storage.local.set({ activeWindowId: currentWindow.id });

    // Ensure Vault window exists
    const vault = await getVaultWindow();

    // 1. Collect currently open tabs in active window (excluding internal extensions)
    const currentTabs = currentWindow.tabs.filter(t => t.url && !t.url.startsWith('chrome-extension://'));
    const currentTabIds = currentTabs.map(t => t.id);

    // Track tabs of the workspace we are leaving
    workspaceTabMap[state.activeWorkspaceId] = currentTabIds;

    // Save URLs to persistent storage for disaster recovery / browser restarts
    const updatedWorkspaces = state.workspaces.map(ws => {
      if (ws.id === state.activeWorkspaceId) {
        return {
          ...ws,
          tabs: currentTabs.map(t => ({ url: t.url, title: t.title, pinned: t.pinned, active: t.active }))
        };
      }
      return ws;
    });

    // 2. Prepare target workspace tabs
    const targetTabIds = workspaceTabMap[targetWorkspaceId] || [];
    let movedTargetIds = [];

    if (targetTabIds.length > 0) {
      // Move target tabs from Vault window back into the Active window
      movedTargetIds = await moveTabsSafely(targetTabIds, currentWindow.id);
    }

    // If target workspace has no tabs yet, create a fresh new tab in active window
    if (movedTargetIds.length === 0) {
      const createdTab = await chrome.tabs.create({
        windowId: currentWindow.id,
        url: 'chrome://newtab',
        active: true
      });
      movedTargetIds = [createdTab.id];
    }

    // Focus the target tab
    if (movedTargetIds.length > 0) {
      await chrome.tabs.update(movedTargetIds[0], { active: true }).catch(() => {});
    }

    // 3. Move previous workspace tabs out into the Vault window (they stay 100% alive in memory!)
    if (currentTabIds.length > 0) {
      await moveTabsSafely(currentTabIds, vault.id);
    }

    // Update in-memory map
    workspaceTabMap[targetWorkspaceId] = movedTargetIds;

    // 4. Update state in storage
    await chrome.storage.local.set({
      workspaces: updatedWorkspaces,
      activeWorkspaceId: targetWorkspaceId
    });

    // Clear any accidental tab group headers from top bar
    await clearTabGroupsClutter();

    // 5. Notify all views
    chrome.runtime.sendMessage({ action: 'STATE_CHANGED' }).catch(() => {});

  } catch (err) {
    console.error('[Aura Workspaces] Error switching workspace:', err);
  } finally {
    isSwitching = false;
  }
}

// Track new tabs created in active window
chrome.tabs.onCreated.addListener(async (tab) => {
  if (!tab.windowId || tab.url?.startsWith('chrome-extension://')) return;
  const data = await chrome.storage.local.get(['activeWindowId', 'activeWorkspaceId']);
  if (data.activeWindowId && tab.windowId === data.activeWindowId) {
    const wsId = data.activeWorkspaceId || 'ws_general';
    if (!workspaceTabMap[wsId]) workspaceTabMap[wsId] = [];
    if (!workspaceTabMap[wsId].includes(tab.id)) {
      workspaceTabMap[wsId].push(tab.id);
    }
  }
});

// Clean up closed tabs from workspace map
chrome.tabs.onRemoved.addListener((tabId) => {
  for (const wsId in workspaceTabMap) {
    workspaceTabMap[wsId] = (workspaceTabMap[wsId] || []).filter(id => id !== tabId);
  }
});

// When main browser window is closed, close the vault window too
chrome.windows.onRemoved.addListener(async (closedWinId) => {
  const data = await chrome.storage.local.get(['activeWindowId', 'vaultWindowId']);
  if (closedWinId === data.activeWindowId && data.vaultWindowId) {
    chrome.windows.remove(data.vaultWindowId).catch(() => {});
    chrome.storage.local.remove(['vaultWindowId', 'activeWindowId']);
    vaultWindowId = null;
  }
});

// On-demand RAM Hibernation
async function hibernateBackgroundTabs() {
  const currentWindow = await chrome.windows.getCurrent({ populate: true });
  if (!currentWindow || !currentWindow.tabs) return 0;

  let count = 0;
  for (const tab of currentWindow.tabs) {
    if (!tab.active && !tab.discarded && tab.id && !tab.url.startsWith('chrome://')) {
      try {
        await chrome.tabs.discard(tab.id);
        count++;
      } catch {}
    }
  }
  return count;
}

// Keyboard shortcuts (Alt+1 .. Alt+6)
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

// Handle IPC Messages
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
      const tabIdsToDelete = workspaceTabMap[msg.workspaceId] || [];
      if (tabIdsToDelete.length > 0) {
        chrome.tabs.remove(tabIdsToDelete).catch(() => {});
      }
      delete workspaceTabMap[msg.workspaceId];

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
