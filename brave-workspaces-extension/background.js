// Aura Workspaces for Brave - Background Service Worker

const DEFAULT_WORKSPACES = [
  { id: 'ws_general', name: 'General', icon: 'compass', color: '#a5b4fc', tabs: [] },
  { id: 'ws_work', name: 'Work & Code', icon: 'code', color: '#86efac', tabs: [] },
  { id: 'ws_media', name: 'Media & Social', icon: 'tv', color: '#f472b6', tabs: [] },
  { id: 'ws_research', name: 'Research', icon: 'book', color: '#fed7aa', tabs: [] }
];

// Initialize default storage on install
chrome.runtime.onInstalled.addListener(async () => {
  const data = await chrome.storage.local.get(['workspaces', 'activeWorkspaceId', 'hibernationEnabled']);
  if (!data.workspaces || data.workspaces.length === 0) {
    await chrome.storage.local.set({
      workspaces: DEFAULT_WORKSPACES,
      activeWorkspaceId: 'ws_general',
      hibernationEnabled: true
    });
  }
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
  const data = await chrome.storage.local.get(['workspaces', 'activeWorkspaceId', 'hibernationEnabled']);
  return {
    workspaces: data.workspaces || DEFAULT_WORKSPACES,
    activeWorkspaceId: data.activeWorkspaceId || 'ws_general',
    hibernationEnabled: data.hibernationEnabled !== false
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

// Handle IPC Messages from SidePanel and Popup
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
    if (chrome.sidePanel && chrome.sidePanel.open && sender.tab && sender.tab.windowId) {
      chrome.sidePanel.open({ windowId: sender.tab.windowId }).catch(() => {});
    }
    return true;
  }
});
