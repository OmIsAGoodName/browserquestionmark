// Aura Workspaces for Brave - Background Service Worker
// Powered by Native Chromium Tab Groups: Tabs NEVER DIE and NEVER RELOAD on switch!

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
    updates.hibernationEnabled = false; // Do NOT hibernate on switch! Workspaces are for organization.
  }
  if (data.autoHibernateMinutes === undefined) {
    updates.autoHibernateMinutes = 0; // Disabled by default so tabs never die unless user wants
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
// CORE: NON-DESTRUCTIVE WORKSPACE SWITCHING (Native Chromium Tab Groups)
// Tabs stay 100% alive in memory! No reloads, no page death!
// ==============================================================================
let isSwitching = false;
async function switchWorkspace(targetWorkspaceId) {
  if (isSwitching) return;
  isSwitching = true;

  try {
    const state = await getState();
    const targetWs = state.workspaces.find(ws => ws.id === targetWorkspaceId);
    if (!targetWs) {
      isSwitching = false;
      return;
    }

    const currentWindow = await chrome.windows.getCurrent();
    if (!currentWindow) {
      isSwitching = false;
      return;
    }

    // 1. Query all tab groups in current window
    const groups = await chrome.tabGroups.query({ windowId: currentWindow.id });
    const tabs = await chrome.tabs.query({ windowId: currentWindow.id });

    // 2. Find target group by title
    let targetGroup = groups.find(g => g.title === targetWs.name);

    if (!targetGroup) {
      // Group doesn't exist yet in this window -> create it with a new tab
      const createdTab = await chrome.tabs.create({
        url: 'chrome://newtab',
        windowId: currentWindow.id,
        active: true
      });
      const newGroupId = await chrome.tabs.group({
        tabIds: [createdTab.id]
      });
      targetGroup = await chrome.tabGroups.update(newGroupId, {
        title: targetWs.name,
        color: getChromiumColor(targetWs.color || targetWs.hexColor),
        collapsed: false
      });
    } else {
      // Group exists -> expand it
      await chrome.tabGroups.update(targetGroup.id, { collapsed: false });

      // Focus the first or last active tab in that group
      const groupTabs = tabs.filter(t => t.groupId === targetGroup.id);
      if (groupTabs.length > 0) {
        await chrome.tabs.update(groupTabs[0].id, { active: true });
      } else {
        // Empty group -> add a new tab to it
        const createdTab = await chrome.tabs.create({
          url: 'chrome://newtab',
          windowId: currentWindow.id,
          active: true
        });
        await chrome.tabs.group({ tabIds: [createdTab.id], groupId: targetGroup.id });
      }
    }

    // 3. Collapse all other workspace groups
    for (const g of groups) {
      if (g.id !== targetGroup.id) {
        await chrome.tabGroups.update(g.id, { collapsed: true }).catch(() => {});
      }
    }

    // 4. Update state in storage
    await chrome.storage.local.set({ activeWorkspaceId: targetWorkspaceId });

    // 5. Notify all extension views (Dock, SidePanel, New Tab)
    chrome.runtime.sendMessage({ action: 'STATE_CHANGED' }).catch(() => {});

  } catch (err) {
    console.error('[Aura Workspaces] Error switching workspace:', err);
  } finally {
    isSwitching = false;
  }
}

// Automatically group newly created tabs into the active workspace's group
chrome.tabs.onCreated.addListener(async (tab) => {
  if (!tab.windowId || tab.url?.startsWith('chrome-extension://')) return;

  try {
    // If tab is not yet assigned to any group:
    if (tab.groupId === chrome.tabGroups.TAB_GROUP_ID_NONE) {
      const state = await getState();
      const activeWs = state.workspaces.find(w => w.id === state.activeWorkspaceId);
      if (!activeWs) return;

      const groups = await chrome.tabGroups.query({ windowId: tab.windowId });
      let activeGroup = groups.find(g => g.title === activeWs.name);

      if (activeGroup) {
        await chrome.tabs.group({ tabIds: [tab.id], groupId: activeGroup.id }).catch(() => {});
      } else {
        // Create the group if needed
        const newGroupId = await chrome.tabs.group({ tabIds: [tab.id] });
        await chrome.tabGroups.update(newGroupId, {
          title: activeWs.name,
          color: getChromiumColor(activeWs.color || activeWs.hexColor),
          collapsed: false
        });
      }
    }
  } catch (err) {
    console.error('[Aura Workspaces] Error auto-grouping tab:', err);
  }
});

// When user clicks directly on a tab group in Brave's native tab bar to expand it:
chrome.tabGroups.onUpdated.addListener(async (group) => {
  if (group.collapsed === false) {
    try {
      const state = await getState();
      const ws = state.workspaces.find(w => w.name === group.title);
      if (ws && ws.id !== state.activeWorkspaceId) {
        await chrome.storage.local.set({ activeWorkspaceId: ws.id });

        // Collapse all other groups
        const allGroups = await chrome.tabGroups.query({ windowId: group.windowId });
        for (const g of allGroups) {
          if (g.id !== group.id) {
            chrome.tabGroups.update(g.id, { collapsed: true }).catch(() => {});
          }
        }
        chrome.runtime.sendMessage({ action: 'STATE_CHANGED' }).catch(() => {});
      }
    } catch {}
  }
});

// Hibernate / Discard Inactive Background Tabs (Manual on-demand RAM saver only)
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

// Periodic Tab Auto-Hibernation (Only if user explicitly enabled idle timer in settings)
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
      const hexColor = msg.color || '#a5b4fc';
      const newWs = {
        id: id,
        name: msg.name || 'New Workspace',
        icon: msg.icon || 'compass',
        color: getChromiumColor(hexColor),
        hexColor: hexColor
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
      const toDelete = state.workspaces.find(w => w.id === msg.workspaceId);
      const filtered = state.workspaces.filter(w => w.id !== msg.workspaceId);
      await chrome.storage.local.set({ workspaces: filtered });

      // Close the tab group associated with this workspace
      if (toDelete) {
        try {
          const currentWindow = await chrome.windows.getCurrent();
          if (currentWindow) {
            const groups = await chrome.tabGroups.query({ windowId: currentWindow.id });
            const g = groups.find(grp => grp.title === toDelete.name);
            if (g) {
              const tabs = await chrome.tabs.query({ windowId: currentWindow.id, groupId: g.id });
              const tabIds = tabs.map(t => t.id);
              if (tabIds.length > 0) await chrome.tabs.remove(tabIds);
            }
          }
        } catch {}
      }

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
