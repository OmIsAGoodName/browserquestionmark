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

// Clean up any leftover Tab Groups so the top tab bar is 100% clean
async function clearTabGroupsClutter() {
  try {
    const allTabs = await chrome.tabs.query({});
    const groupedIds = allTabs.filter(t => t.groupId && t.groupId !== -1).map(t => t.id);
    if (groupedIds.length > 0) {
      await chrome.tabs.ungroup(groupedIds).catch(() => {});
    }
  } catch (err) {
    console.warn('Tab group cleanup warning:', err);
  }
}

// Clean immediately on script boot
clearTabGroupsClutter();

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
    'activeView',
    'tabWorkspaceMap'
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
  if (!data.tabWorkspaceMap) {
    updates.tabWorkspaceMap = {};
  }

  if (Object.keys(updates).length > 0) {
    await chrome.storage.local.set(updates);
  }

  await clearTabGroupsClutter();
  const state = await getState();
  updateContextMenus(state.workspaces, state.activeWorkspaceId);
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

// Robust target browser window finder (works across service worker, sidepanel, and commands)
async function getTargetBrowserWindow(hintWindowId) {
  if (hintWindowId) {
    try {
      const win = await chrome.windows.get(hintWindowId, { populate: true });
      if (win && win.type === 'normal') return win;
    } catch {}
  }
  try {
    const win = await chrome.windows.getLastFocused({ populate: true, windowTypes: ['normal'] });
    if (win) return win;
  } catch {}
  try {
    const allWins = await chrome.windows.getAll({ populate: true, windowTypes: ['normal'] });
    if (allWins && allWins.length > 0) return allWins[0];
  } catch {}
  return null;
}

// ==============================================================================
// BACKGROUND VAULT WINDOW
// Keeps inactive workspace tabs alive in memory without any tab-bar clutter!
// ==============================================================================
let vaultWindowId = null;

async function getVaultWindow(activeWinId) {
  if (vaultWindowId && vaultWindowId !== activeWinId) {
    try {
      const win = await chrome.windows.get(vaultWindowId, { populate: true });
      if (win) return win;
    } catch {
      vaultWindowId = null;
    }
  }

  const data = await chrome.storage.local.get(['vaultWindowId']);
  if (data.vaultWindowId && data.vaultWindowId !== activeWinId) {
    try {
      const win = await chrome.windows.get(data.vaultWindowId, { populate: true });
      if (win) {
        vaultWindowId = win.id;
        return win;
      }
    } catch {}
  }

  // Create an offscreen minimized vault window with an about:blank keeper tab
  let newVault;
  try {
    newVault = await chrome.windows.create({
      url: 'about:blank',
      focused: false,
      state: 'minimized'
    });
  } catch (err) {
    console.warn('Fallback vault window creation:', err);
    newVault = await chrome.windows.create({
      url: 'about:blank',
      focused: false,
      width: 100,
      height: 100
    });
  }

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
async function switchWorkspace(targetWorkspaceId, hintWindowId) {
  if (isSwitching) return;
  isSwitching = true;

  try {
    const state = await getState();
    const activeWin = await getTargetBrowserWindow(hintWindowId);
    if (!activeWin || !activeWin.tabs) {
      console.error('[Aura] Could not find active normal browser window');
      isSwitching = false;
      return;
    }

    if (state.activeWorkspaceId === targetWorkspaceId) {
      isSwitching = false;
      return;
    }

    // Save active window ID
    await chrome.storage.local.set({ activeWindowId: activeWin.id });

    // Get current tabWorkspaceMap from persistent storage
    const storageData = await chrome.storage.local.get(['tabWorkspaceMap']);
    let tabWorkspaceMap = storageData.tabWorkspaceMap || {};

    // Ensure Vault window exists
    const vault = await getVaultWindow(activeWin.id);

    // 1. Identify currently open tabs in active window (excluding internal extensions)
    const currentTabs = activeWin.tabs.filter(t => t.url && !t.url.startsWith('chrome-extension://'));
    const currentTabIds = currentTabs.map(t => t.id);

    // Attribute all currently open tabs to the workspace we are leaving
    for (const t of currentTabs) {
      tabWorkspaceMap[t.id] = state.activeWorkspaceId;
    }

    // 2. Query all tabs in Vault window to find target workspace's tabs
    let vaultTabs = [];
    try {
      const vWin = await chrome.windows.get(vault.id, { populate: true });
      vaultTabs = vWin.tabs || [];
    } catch {}

    const targetTabsInVault = vaultTabs.filter(t => tabWorkspaceMap[t.id] === targetWorkspaceId);
    const targetTabIds = targetTabsInVault.map(t => t.id);

    let movedTargetIds = [];
    if (targetTabIds.length > 0) {
      // Move target tabs from Vault window back into the Active window
      movedTargetIds = await moveTabsSafely(targetTabIds, activeWin.id);
    }

    // If target workspace has no tabs yet, create a fresh new tab in active window
    if (movedTargetIds.length === 0) {
      const createdTab = await chrome.tabs.create({
        windowId: activeWin.id,
        url: 'chrome://newtab',
        active: true
      });
      movedTargetIds = [createdTab.id];
      tabWorkspaceMap[createdTab.id] = targetWorkspaceId;
    }

    // Focus the target tab
    if (movedTargetIds.length > 0) {
      await chrome.tabs.update(movedTargetIds[0], { active: true }).catch(() => {});
    }

    // 3. Move previous workspace tabs out into the Vault window (they stay 100% alive in memory!)
    if (currentTabIds.length > 0) {
      await moveTabsSafely(currentTabIds, vault.id);
    }

    // 4. Update state and tabWorkspaceMap in storage
    await chrome.storage.local.set({
      activeWorkspaceId: targetWorkspaceId,
      tabWorkspaceMap: tabWorkspaceMap
    });

    // 5. Clean any accidental tab group headers from top bar
    await clearTabGroupsClutter();

    // 6. Update context menus
    updateContextMenus(state.workspaces, targetWorkspaceId);

    // 7. Notify all views (Dock, SidePanel, New Tab)
    chrome.runtime.sendMessage({ action: 'STATE_CHANGED' }).catch(() => {});

  } catch (err) {
    console.error('[Aura Workspaces] Error switching workspace:', err);
  } finally {
    isSwitching = false;
  }
}

// ==============================================================================
// SHIFT / MOVE TAB TO ANOTHER WORKSPACE (WITHOUT KILLING OR RELOADING IT)
// ==============================================================================
async function moveTabToWorkspace(tabId, targetWorkspaceId) {
  try {
    const state = await getState();
    if (state.activeWorkspaceId === targetWorkspaceId) return true;

    const activeWin = await getTargetBrowserWindow();
    if (!activeWin || !activeWin.tabs) return false;

    // Check if the tab being moved is currently in the active window
    const tabsInWin = activeWin.tabs.filter(t => t.url && !t.url.startsWith('chrome-extension://'));
    const isOnlyTab = tabsInWin.length <= 1 && tabsInWin.some(t => t.id === tabId);

    // If it's the only tab in the window, create a new tab first so window never closes!
    if (isOnlyTab) {
      const newTab = await chrome.tabs.create({
        windowId: activeWin.id,
        url: 'chrome://newtab',
        active: true
      });
      const storageData = await chrome.storage.local.get(['tabWorkspaceMap']);
      const map = storageData.tabWorkspaceMap || {};
      map[newTab.id] = state.activeWorkspaceId;
      await chrome.storage.local.set({ tabWorkspaceMap: map });
    }

    // Ensure Vault exists
    const vault = await getVaultWindow(activeWin.id);

    // Move the tab into the vault window without killing it!
    await chrome.tabs.move(tabId, { windowId: vault.id, index: -1 });

    // Update tab's workspace attribution in storage
    const storageData = await chrome.storage.local.get(['tabWorkspaceMap']);
    const map = storageData.tabWorkspaceMap || {};
    map[tabId] = targetWorkspaceId;
    await chrome.storage.local.set({ tabWorkspaceMap: map });

    // Broadcast state changed so side panel tabs update
    chrome.runtime.sendMessage({ action: 'STATE_CHANGED' }).catch(() => {});
    return true;
  } catch (err) {
    console.error('[Aura Workspaces] Error shifting tab to workspace:', err);
    return false;
  }
}

// Right-Click Context Menu to Move Tab to Any Workspace
function updateContextMenus(workspaces, activeWorkspaceId) {
  if (!chrome.contextMenus) return;
  try {
    chrome.contextMenus.removeAll(() => {
      chrome.contextMenus.create({
        id: 'move_tab_parent',
        title: 'Move Tab to Workspace',
        contexts: ['page', 'action']
      });

      workspaces.forEach(ws => {
        chrome.contextMenus.create({
          id: `move_to_${ws.id}`,
          parentId: 'move_tab_parent',
          title: `${ws.name}${ws.id === activeWorkspaceId ? ' (Current)' : ''}`,
          contexts: ['page', 'action']
        });
      });
    });
  } catch (err) {
    console.warn('Context menu error:', err);
  }
}

// Handle Context Menu item click
if (chrome.contextMenus && chrome.contextMenus.onClicked) {
  chrome.contextMenus.onClicked.addListener(async (info, tab) => {
    if (info.menuItemId.startsWith('move_to_') && tab) {
      const targetWsId = info.menuItemId.replace('move_to_', '');
      const state = await getState();
      if (targetWsId !== state.activeWorkspaceId) {
        await moveTabToWorkspace(tab.id, targetWsId);
      }
    }
  });
}

// Track new tabs created in active window
chrome.tabs.onCreated.addListener(async (tab) => {
  if (!tab.windowId || tab.url?.startsWith('chrome-extension://')) return;
  const data = await chrome.storage.local.get(['activeWindowId', 'activeWorkspaceId', 'tabWorkspaceMap']);
  if (data.activeWindowId && tab.windowId === data.activeWindowId) {
    const wsId = data.activeWorkspaceId || 'ws_general';
    const map = data.tabWorkspaceMap || {};
    map[tab.id] = wsId;
    chrome.storage.local.set({ tabWorkspaceMap: map });
  }
});

// Clean up closed tabs from workspace map
chrome.tabs.onRemoved.addListener(async (tabId) => {
  const data = await chrome.storage.local.get(['tabWorkspaceMap']);
  if (data.tabWorkspaceMap && data.tabWorkspaceMap[tabId]) {
    delete data.tabWorkspaceMap[tabId];
    chrome.storage.local.set({ tabWorkspaceMap: data.tabWorkspaceMap });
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
  const currentWindow = await getTargetBrowserWindow();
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
  const senderWinId = (sender && sender.tab && sender.tab.windowId) || null;

  if (msg.action === 'GET_STATE') {
    getState().then(sendResponse);
    return true;
  }

  if (msg.action === 'SWITCH_WORKSPACE') {
    switchWorkspace(msg.workspaceId, senderWinId).then(() => {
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
      await switchWorkspace(id, senderWinId);
      sendResponse(await getState());
    });
    return true;
  }

  if (msg.action === 'DELETE_WORKSPACE') {
    getState().then(async (state) => {
      if (state.workspaces.length <= 1) return sendResponse(state);
      const filtered = state.workspaces.filter(w => w.id !== msg.workspaceId);

      // Clean up tabWorkspaceMap
      const storageData = await chrome.storage.local.get(['tabWorkspaceMap']);
      const tabWorkspaceMap = storageData.tabWorkspaceMap || {};
      const tabIdsToDelete = [];
      for (const tid in tabWorkspaceMap) {
        if (tabWorkspaceMap[tid] === msg.workspaceId) {
          tabIdsToDelete.push(parseInt(tid, 10));
          delete tabWorkspaceMap[tid];
        }
      }
      if (tabIdsToDelete.length > 0) {
        chrome.tabs.remove(tabIdsToDelete).catch(() => {});
      }

      await chrome.storage.local.set({ workspaces: filtered, tabWorkspaceMap: tabWorkspaceMap });
      if (state.activeWorkspaceId === msg.workspaceId) {
        await switchWorkspace(filtered[0].id, senderWinId);
      }
      sendResponse(await getState());
    });
    return true;
  }

  if (msg.action === 'MOVE_TAB_TO_WORKSPACE') {
    moveTabToWorkspace(msg.tabId, msg.targetWorkspaceId).then(success => {
      sendResponse({ success });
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
      const win = await getTargetBrowserWindow(senderWinId);
      if (chrome.sidePanel && chrome.sidePanel.open && win) {
        await chrome.sidePanel.open({ windowId: win.id }).catch(() => {});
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
