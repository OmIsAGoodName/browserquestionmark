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

  // Instantly purge extra duplicate groups and enforce the 4 workspace groups
  try {
    const win = await getTargetBrowserWindow();
    if (win) {
      await ensureFixedWorkspaceGroups(win.id);
    }
  } catch {}
});

// Startup cleaner: auto-purges any duplicate groups whenever extension restarts
setTimeout(async () => {
  try {
    const win = await getTargetBrowserWindow();
    if (win) {
      await ensureFixedWorkspaceGroups(win.id);
    }
  } catch {}
}, 300);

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
// CORE: STRICTLY FIXED GROUPS (EXACTLY 1 GROUP PER WORKSPACE, NEVER MORE!)
// Automatically reconciles and merges duplicate dot groups into the 4 workspaces
// ==============================================================================
let isSwitching = false;

async function ensureFixedWorkspaceGroups(windowId) {
  const state = await getState();
  const win = await chrome.windows.get(windowId, { populate: true }).catch(() => null);
  if (!win || win.type !== 'normal') return null;

  const existingGroups = await chrome.tabGroups.query({ windowId }).catch(() => []);
  let wsGroupMap = state.wsGroupMap || {};
  const validGroupIds = new Set(existingGroups.map(g => g.id));

  // 1. Invalidate mappings that no longer point to an existing group in this window
  for (const wsId in wsGroupMap) {
    if (!validGroupIds.has(wsGroupMap[wsId])) {
      delete wsGroupMap[wsId];
    }
  }

  // Find groups that are currently not bound to any workspace
  const assignedGroupIds = new Set(Object.values(wsGroupMap));
  let unassignedGroups = existingGroups.filter(g => !assignedGroupIds.has(g.id));

  // 2. Assign existing unassigned groups to workspaces missing a group
  for (const ws of state.workspaces) {
    if (!wsGroupMap[ws.id]) {
      const targetColor = getChromiumColor(ws.color || ws.hexColor);
      const colorMatchIdx = unassignedGroups.findIndex(g => g.color === targetColor);
      if (colorMatchIdx !== -1) {
        wsGroupMap[ws.id] = unassignedGroups[colorMatchIdx].id;
        unassignedGroups.splice(colorMatchIdx, 1);
      } else if (unassignedGroups.length > 0) {
        wsGroupMap[ws.id] = unassignedGroups[0].id;
        unassignedGroups.splice(0, 1);
      }
    }
  }

  // 3. For any workspace that STILL lacks a group, create 1 tab and group it
  for (const ws of state.workspaces) {
    if (!wsGroupMap[ws.id]) {
      const createdTab = await chrome.tabs.create({
        windowId,
        url: 'chrome://newtab',
        active: false
      });
      const newGrpId = await chrome.tabs.group({ tabIds: [createdTab.id] });
      wsGroupMap[ws.id] = newGrpId;
    }

    // Ensure correct color & empty title (pure compact dot)
    await chrome.tabGroups.update(wsGroupMap[ws.id], {
      title: '',
      color: getChromiumColor(ws.color || ws.hexColor)
    }).catch(() => {});
  }

  // 4. INSTANTLY PURGE ALL EXTRA DUPLICATE GROUPS!
  // Move their tabs into the active workspace's group (empty groups are destroyed automatically by Chromium)
  const activeGroupId = wsGroupMap[state.activeWorkspaceId] || wsGroupMap[state.workspaces[0].id];
  for (const extraGroup of unassignedGroups) {
    try {
      const extraTabs = await chrome.tabs.query({ windowId, groupId: extraGroup.id });
      if (extraTabs.length > 0 && activeGroupId) {
        const tabIds = extraTabs.map(t => t.id);
        await chrome.tabs.group({ tabIds, groupId: activeGroupId }).catch(() => {});
      }
    } catch {}
  }

  // 5. Persist the clean 1:1 mapping
  await chrome.storage.local.set({ wsGroupMap });
  return wsGroupMap;
}

// Workspace switcher: collapses inactive workspaces to dots, expands active workspace
async function switchWorkspace(targetWorkspaceId, hintWindowId) {
  if (isSwitching) return;
  isSwitching = true;

  try {
    const activeWin = await getTargetBrowserWindow(hintWindowId);
    if (!activeWin || !activeWin.tabs) {
      isSwitching = false;
      return;
    }

    // Strictly ensure exactly 1 group per workspace (purges duplicate dots)
    const wsGroupMap = await ensureFixedWorkspaceGroups(activeWin.id);
    if (!wsGroupMap) {
      isSwitching = false;
      return;
    }

    const state = await getState();
    const targetWs = state.workspaces.find(ws => ws.id === targetWorkspaceId);
    if (!targetWs) {
      isSwitching = false;
      return;
    }

    const targetGroupId = wsGroupMap[targetWorkspaceId];
    if (!targetGroupId) {
      isSwitching = false;
      return;
    }

    // 1. Expand the target workspace group (clean dot, no text clutter)
    await chrome.tabGroups.update(targetGroupId, {
      title: '',
      color: getChromiumColor(targetWs.color || targetWs.hexColor),
      collapsed: false
    }).catch(() => {});

    // Activate the first tab in the target group
    const targetTabs = await chrome.tabs.query({ windowId: activeWin.id, groupId: targetGroupId });
    if (targetTabs.length > 0) {
      await chrome.tabs.update(targetTabs[0].id, { active: true }).catch(() => {});
    } else {
      const createdTab = await chrome.tabs.create({
        windowId: activeWin.id,
        url: 'chrome://newtab',
        active: true
      });
      await chrome.tabs.group({ tabIds: [createdTab.id], groupId: targetGroupId }).catch(() => {});
    }

    // 2. Collapse ALL other workspace groups to tiny minimal dots
    for (const ws of state.workspaces) {
      const grpId = wsGroupMap[ws.id];
      if (grpId && grpId !== targetGroupId) {
        await chrome.tabGroups.update(grpId, {
          title: '',
          color: getChromiumColor(ws.color || ws.hexColor),
          collapsed: true
        }).catch(() => {});
      }
    }

    // 3. Move inactive dots to the far left corner (index 0)
    for (const ws of state.workspaces) {
      const grpId = wsGroupMap[ws.id];
      if (grpId && grpId !== targetGroupId) {
        await chrome.tabGroups.move(grpId, { index: 0 }).catch(() => {});
      }
    }

    // 4. Position the active workspace to the right of the dots
    await chrome.tabGroups.move(targetGroupId, { index: -1 }).catch(() => {});

    // 5. Save state
    await chrome.storage.local.set({
      activeWorkspaceId: targetWorkspaceId
    });

    // 6. Update context menus
    updateContextMenus(state.workspaces, targetWorkspaceId);

    // 7. Notify all extension views
    chrome.runtime.sendMessage({ action: 'STATE_CHANGED' }).catch(() => {});

  } catch (err) {
    console.error('[Aura Workspaces] Error switching workspace:', err);
  } finally {
    setTimeout(() => {
      isSwitching = false;
    }, 200);
  }
}

// ==============================================================================
// SHIFT / MOVE TAB TO ANOTHER WORKSPACE WITHOUT KILLING OR RELOADING IT
// Reuses the target workspace's existing group!
// ==============================================================================
async function moveTabToWorkspace(tabId, targetWorkspaceId) {
  try {
    const state = await getState();
    if (state.activeWorkspaceId === targetWorkspaceId) return true;

    const activeWin = await getTargetBrowserWindow();
    if (!activeWin || !activeWin.tabs) return false;

    const wsGroupMap = await ensureFixedWorkspaceGroups(activeWin.id);
    if (!wsGroupMap) return false;

    const targetGroupId = wsGroupMap[targetWorkspaceId];
    const activeGroupId = wsGroupMap[state.activeWorkspaceId];
    if (!targetGroupId) return false;

    // Check if active workspace only has this 1 tab -> keep active workspace healthy with a newtab
    if (activeGroupId) {
      const currentActiveTabs = await chrome.tabs.query({ windowId: activeWin.id, groupId: activeGroupId });
      if (currentActiveTabs.length <= 1) {
        const createdTab = await chrome.tabs.create({
          windowId: activeWin.id,
          url: 'chrome://newtab',
          active: true
        });
        await chrome.tabs.group({ tabIds: [createdTab.id], groupId: activeGroupId }).catch(() => {});
      }
    }

    // Move tab into target group (collapsed dot)
    await chrome.tabs.group({ tabIds: [tabId], groupId: targetGroupId });
    await chrome.tabGroups.update(targetGroupId, { title: '', collapsed: true });

    chrome.runtime.sendMessage({ action: 'STATE_CHANGED' }).catch(() => {});
    return true;
  } catch (err) {
    console.error('[Aura Workspaces] Error shifting tab:', err);
    return false;
  }
}

// Auto-group newly created tabs (Ctrl+T, link clicks) into active workspace
chrome.tabs.onCreated.addListener(async (tab) => {
  if (isSwitching) return;
  if (!tab.windowId || tab.url?.startsWith('chrome-extension://')) return;

  try {
    const state = await getState();
    const wsGroupMap = state.wsGroupMap || {};
    const activeGroupId = wsGroupMap[state.activeWorkspaceId];

    if (activeGroupId) {
      // Add tab into existing active workspace group. NEVER create a new group!
      await chrome.tabs.group({ tabIds: [tab.id], groupId: activeGroupId }).catch(() => {});
    }
  } catch {}
});

// When user clicks directly on a collapsed dot in Brave's tab bar to expand it
chrome.tabGroups.onUpdated.addListener(async (group) => {
  if (isSwitching) return;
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

// If the last tab of a workspace group is closed, keep the workspace alive with a newtab
chrome.tabs.onRemoved.addListener(async (tabId, removeInfo) => {
  if (removeInfo.isWindowClosing) return;
  try {
    const state = await getState();
    const wsGroupMap = state.wsGroupMap || {};
    for (const wsId of Object.keys(wsGroupMap)) {
      const grpId = wsGroupMap[wsId];
      if (grpId) {
        const tabsInGrp = await chrome.tabs.query({ windowId: removeInfo.windowId, groupId: grpId }).catch(() => []);
        if (tabsInGrp.length === 0) {
          const newTab = await chrome.tabs.create({
            windowId: removeInfo.windowId,
            url: 'chrome://newtab',
            active: (wsId === state.activeWorkspaceId)
          });
          await chrome.tabs.group({ tabIds: [newTab.id], groupId: grpId }).catch(() => {});
        }
      }
    }
  } catch {}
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
