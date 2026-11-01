// Aura Workspaces for Brave - Background Service Worker
// Option 3: Ultra-Compact Dots (Tabs Stay Alive 100%, Zero Reloads, Zero Taskbar Windows!)

const DEFAULT_WORKSPACES = [
  { id: 'ws_general', name: 'General', icon: 'compass', color: 'blue', hexColor: '#a5b4fc' },
  { id: 'ws_work', name: 'Work & Code', icon: 'code', color: 'green', hexColor: '#86efac' },
  { id: 'ws_media', name: 'Media & Social', icon: 'tv', color: 'pink', hexColor: '#f472b6' },
  { id: 'ws_research', name: 'Research', icon: 'book', color: 'orange', hexColor: '#fed7aa' }
];

const DEFAULT_WEB_PANELS = [
  { id: 'chatgpt', name: 'ChatGPT', url: 'https://chatgpt.com', icon: 'chatgpt' },
  { id: 'gemini', name: 'Gemini', url: 'https://gemini.google.com', icon: 'gemini' },
  { id: 'claude', name: 'Claude', url: 'https://claude.ai', icon: 'claude' }
];

function getChromiumColor(hexOrName) {
  const valid = ['grey', 'blue', 'red', 'yellow', 'green', 'pink', 'purple', 'cyan', 'orange'];
  if (valid.includes(hexOrName)) return hexOrName;
  const map = {
    '#a5b4fc': 'blue',
    '#86efac': 'green',
    '#f472b6': 'pink',
    '#fed7aa': 'orange',
    '#7dd3fc': 'cyan',
    '#d8b4fe': 'purple',
    '#fca5a5': 'red'
  };
  return map[hexOrName] || 'blue';
}

// Clean up any old vault window if one was created previously
async function cleanupOldVaultWindows() {
  try {
    const data = await chrome.storage.local.get(['vaultWindowId']);
    if (data.vaultWindowId) {
      await chrome.windows.remove(data.vaultWindowId).catch(() => {});
      await chrome.storage.local.remove(['vaultWindowId']);
    }
  } catch {}
}
cleanupOldVaultWindows();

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
    'wsGroupMap'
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
  if (!data.wsGroupMap) {
    updates.wsGroupMap = {};
  }

  if (Object.keys(updates).length > 0) {
    await chrome.storage.local.set(updates);
  }

  await cleanupOldVaultWindows();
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
    'activeView',
    'wsGroupMap'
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
    activeView: data.activeView || 'workspaces',
    wsGroupMap: data.wsGroupMap || {}
  };
}

// Robust normal window finder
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
// CORE: ULTRA-COMPACT DOTS WORKSPACE SWITCHING
// Inactive workspaces are collapsed to tiny colored dots on the far left!
// ==============================================================================
let isSwitching = false;
async function switchWorkspace(targetWorkspaceId, hintWindowId) {
  if (isSwitching) return;
  isSwitching = true;

  try {
    const state = await getState();
    const activeWin = await getTargetBrowserWindow(hintWindowId);
    if (!activeWin || !activeWin.tabs) {
      isSwitching = false;
      return;
    }

    const targetWs = state.workspaces.find(ws => ws.id === targetWorkspaceId);
    if (!targetWs) {
      isSwitching = false;
      return;
    }

    // Query existing groups & tabs in current window
    const groups = await chrome.tabGroups.query({ windowId: activeWin.id });
    const tabs = await chrome.tabs.query({ windowId: activeWin.id });

    let wsGroupMap = state.wsGroupMap || {};

    // 1. Ensure a group exists for target workspace
    let targetGroupId = wsGroupMap[targetWorkspaceId];
    let targetGroup = groups.find(g => g.id === targetGroupId);

    // If target group doesn't exist yet in this window, create it
    if (!targetGroup) {
      const createdTab = await chrome.tabs.create({
        windowId: activeWin.id,
        url: 'chrome://newtab',
        active: true
      });
      targetGroupId = await chrome.tabs.group({
        tabIds: [createdTab.id]
      });
      targetGroup = await chrome.tabGroups.update(targetGroupId, {
        title: '', // Empty title = tiny compact dot!
        color: getChromiumColor(targetWs.color || targetWs.hexColor),
        collapsed: false
      });
      wsGroupMap[targetWorkspaceId] = targetGroupId;
    } else {
      // Expand target group with empty title (no text clutter!)
      await chrome.tabGroups.update(targetGroupId, {
        title: '',
        color: getChromiumColor(targetWs.color || targetWs.hexColor),
        collapsed: false
      });

      // Activate the first tab in the target group
      const targetTabs = tabs.filter(t => t.groupId === targetGroupId);
      if (targetTabs.length > 0) {
        await chrome.tabs.update(targetTabs[0].id, { active: true }).catch(() => {});
      } else {
        const createdTab = await chrome.tabs.create({
          windowId: activeWin.id,
          url: 'chrome://newtab',
          active: true
        });
        await chrome.tabs.group({ tabIds: [createdTab.id], groupId: targetGroupId });
      }
    }

    // 2. Collapse ALL other workspace groups to tiny minimal dots
    const updatedGroups = await chrome.tabGroups.query({ windowId: activeWin.id });
    for (const g of updatedGroups) {
      if (g.id !== targetGroupId) {
        await chrome.tabGroups.update(g.id, {
          title: '', // No text = tiny dot
          collapsed: true
        }).catch(() => {});
      }
    }

    // 3. Move inactive dots to the far left corner (index 0)
    for (const g of updatedGroups) {
      if (g.id !== targetGroupId) {
        await chrome.tabGroups.move(g.id, { index: 0 }).catch(() => {});
      }
    }

    // 4. Position the active workspace group right after the dots
    await chrome.tabGroups.move(targetGroupId, { index: -1 }).catch(() => {});

    // 5. Save state
    await chrome.storage.local.set({
      activeWorkspaceId: targetWorkspaceId,
      wsGroupMap: wsGroupMap
    });

    // 6. Update context menus
    updateContextMenus(state.workspaces, targetWorkspaceId);

    // 7. Notify all extension views
    chrome.runtime.sendMessage({ action: 'STATE_CHANGED' }).catch(() => {});

  } catch (err) {
    console.error('[Aura Workspaces] Error switching workspace:', err);
  } finally {
    isSwitching = false;
  }
}

// ==============================================================================
// SHIFT / MOVE TAB TO ANOTHER WORKSPACE WITHOUT KILLING OR RELOADING IT
// Moves the tab into the target workspace's group (which is collapsed)
// ==============================================================================
async function moveTabToWorkspace(tabId, targetWorkspaceId) {
  try {
    const state = await getState();
    if (state.activeWorkspaceId === targetWorkspaceId) return true;

    const activeWin = await getTargetBrowserWindow();
    if (!activeWin || !activeWin.tabs) return false;

    const targetWs = state.workspaces.find(w => w.id === targetWorkspaceId);
    if (!targetWs) return false;

    let wsGroupMap = state.wsGroupMap || {};
    let targetGroupId = wsGroupMap[targetWorkspaceId];

    const groups = await chrome.tabGroups.query({ windowId: activeWin.id });
    let targetGroup = groups.find(g => g.id === targetGroupId);

    // If target group doesn't exist yet, group tab into a new group for target workspace
    if (!targetGroup) {
      targetGroupId = await chrome.tabs.group({ tabIds: [tabId] });
      await chrome.tabGroups.update(targetGroupId, {
        title: '',
        color: getChromiumColor(targetWs.color || targetWs.hexColor),
        collapsed: true
      });
      // Move to far left as a compact dot
      await chrome.tabGroups.move(targetGroupId, { index: 0 }).catch(() => {});
      wsGroupMap[targetWorkspaceId] = targetGroupId;
      await chrome.storage.local.set({ wsGroupMap: wsGroupMap });
    } else {
      // Move tab into target group (it will automatically collapse into target's dot)
      await chrome.tabs.group({ tabIds: [tabId], groupId: targetGroupId });
      await chrome.tabGroups.update(targetGroupId, { title: '', collapsed: true });
    }

    // Check if active workspace now has 0 tabs -> open a newtab so window stays healthy
    const activeGroupId = wsGroupMap[state.activeWorkspaceId];
    if (activeGroupId) {
      const remainingTabs = await chrome.tabs.query({ windowId: activeWin.id, groupId: activeGroupId });
      if (remainingTabs.length === 0) {
        const createdTab = await chrome.tabs.create({
          windowId: activeWin.id,
          url: 'chrome://newtab',
          active: true
        });
        await chrome.tabs.group({ tabIds: [createdTab.id], groupId: activeGroupId });
      }
    }

    chrome.runtime.sendMessage({ action: 'STATE_CHANGED' }).catch(() => {});
    return true;
  } catch (err) {
    console.error('[Aura Workspaces] Error shifting tab:', err);
    return false;
  }
}

// Auto-group newly created tabs (Ctrl+T or link clicks) into active workspace
chrome.tabs.onCreated.addListener(async (tab) => {
  if (!tab.windowId || tab.url?.startsWith('chrome-extension://')) return;

  try {
    const state = await getState();
    const activeWs = state.workspaces.find(w => w.id === state.activeWorkspaceId);
    if (!activeWs) return;

    const groups = await chrome.tabGroups.query({ windowId: tab.windowId });
    const wsGroupMap = state.wsGroupMap || {};
    let activeGroupId = wsGroupMap[state.activeWorkspaceId];
    let activeGroup = groups.find(g => g.id === activeGroupId);

    if (activeGroup) {
      await chrome.tabs.group({ tabIds: [tab.id], groupId: activeGroup.id }).catch(() => {});
    } else {
      const newGroupId = await chrome.tabs.group({ tabIds: [tab.id] });
      await chrome.tabGroups.update(newGroupId, {
        title: '',
        color: getChromiumColor(activeWs.color || activeWs.hexColor),
        collapsed: false
      });
      wsGroupMap[state.activeWorkspaceId] = newGroupId;
      await chrome.storage.local.set({ wsGroupMap });
    }
  } catch {}
});

// When user clicks directly on a collapsed dot in Brave's tab bar to expand it
chrome.tabGroups.onUpdated.addListener(async (group) => {
  if (group.collapsed === false) {
    try {
      const state = await getState();
      const wsGroupMap = state.wsGroupMap || {};
      for (const wsId in wsGroupMap) {
        if (wsGroupMap[wsId] === group.id && wsId !== state.activeWorkspaceId) {
          await switchWorkspace(wsId, group.windowId);
          break;
        }
      }
    } catch {}
  }
});

// Context Menus: Right-click page or tab -> Move Tab to Workspace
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

  if (msg.action === 'MOVE_TAB_TO_WORKSPACE') {
    moveTabToWorkspace(msg.tabId, msg.targetWorkspaceId).then(success => {
      sendResponse({ success });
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
      const wsGroupMap = state.wsGroupMap || {};
      const grpId = wsGroupMap[msg.workspaceId];
      if (grpId) {
        try {
          const win = await getTargetBrowserWindow();
          if (win) {
            const tabs = await chrome.tabs.query({ windowId: win.id, groupId: grpId });
            const tabIds = tabs.map(t => t.id);
            if (tabIds.length > 0) chrome.tabs.remove(tabIds).catch(() => {});
          }
        } catch {}
        delete wsGroupMap[msg.workspaceId];
      }

      await chrome.storage.local.set({ workspaces: filtered, wsGroupMap });
      if (state.activeWorkspaceId === msg.workspaceId) {
        await switchWorkspace(filtered[0].id, senderWinId);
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
