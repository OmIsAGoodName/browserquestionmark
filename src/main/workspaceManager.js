const { WebContentsView } = require('electron');
const path = require('path');
const storage = require('./storage');
const profileManager = require('./profileManager');
const adblocker = require('./adblocker');

class WorkspaceManager {
  constructor() {
    this.mainWindow = null;
    this.workspaces = storage.get('workspaces') || [];
    this.activeWorkspaceId = storage.get('activeWorkspaceId') || (this.workspaces[0] ? this.workspaces[0].id : 'ws_general');
    this.profiles = storage.get('profiles') || [];
    this.activeProfileId = storage.get('activeProfileId') || 'default';
    this.tabs = new Map(); // tabId -> Tab object
    this.workspaceTabs = new Map(); // workspaceId -> Array of tabId
    this.activeTabs = new Map(); // workspaceId -> activeTabId
    this.currentAttachedView = null;
    this.uiNotify = null;
    this.hibernationTimer = null;
  }

  init(mainWindow, uiNotifyCallback) {
    this.mainWindow = mainWindow;
    this.uiNotify = uiNotifyCallback;

    // Initialize tabs per workspace
    this.workspaces.forEach(ws => {
      this.workspaceTabs.set(ws.id, []);
    });

    // Start memory saver check every 60 seconds
    this.startHibernationMonitor();

    // Create default tab for initial active workspace
    const initialWorkspace = this.getActiveWorkspace();
    if (initialWorkspace) {
      this.createTab(initialWorkspace.id, 'aura://newtab', true);
    }
  }

  getLayoutBounds() {
    if (!this.mainWindow) return { x: 56, y: 88, width: 800, height: 600 };
    const bounds = this.mainWindow.getContentBounds();
    return {
      x: 56,
      y: 88,
      width: Math.max(100, bounds.width - 56),
      height: Math.max(100, bounds.height - 88)
    };
  }

  updateLayout() {
    if (!this.mainWindow || !this.currentAttachedView) return;
    const bounds = this.getLayoutBounds();
    try {
      this.currentAttachedView.setBounds(bounds);
    } catch (err) {
      console.error('[WorkspaceManager] Error setting view bounds:', err);
    }
  }

  getNewTabUrl() {
    const newtabPath = path.join(__dirname, '../renderer/newtab.html');
    return `file://${newtabPath.replace(/\\/g, '/')}`;
  }

  getActiveWorkspace() {
    return this.workspaces.find(ws => ws.id === this.activeWorkspaceId) || this.workspaces[0];
  }

  getActiveTab() {
    const activeTabId = this.activeTabs.get(this.activeWorkspaceId);
    return activeTabId ? this.tabs.get(activeTabId) : null;
  }

  createTab(workspaceId, url = 'aura://newtab', makeActive = true) {
    const ws = this.workspaces.find(w => w.id === workspaceId);
    if (!ws) return null;

    const tabId = 'tab_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6);
    const profileId = ws.profileId || this.activeProfileId || 'default';
    const partition = profileManager.getPartition(profileId);

    // Create modern WebContentsView
    const view = new WebContentsView({
      webPreferences: {
        partition: partition,
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        spellcheck: true
      }
    });

    const tab = {
      id: tabId,
      workspaceId: workspaceId,
      profileId: profileId,
      url: url,
      displayUrl: url === 'aura://newtab' ? '' : url,
      title: 'New Tab',
      favicon: null,
      isLoading: false,
      canGoBack: false,
      canGoForward: false,
      isMuted: false,
      isAudioPlaying: false,
      isSuspended: false,
      lastAccessed: Date.now(),
      view: view
    };

    this.tabs.set(tabId, tab);
    const tabList = this.workspaceTabs.get(workspaceId) || [];
    tabList.push(tabId);
    this.workspaceTabs.set(workspaceId, tabList);

    // WebContents event handlers
    const wc = view.webContents;

    // Attach cosmetic adblock filters
    adblocker.attachCosmeticFilters(wc);

    wc.on('did-start-loading', () => {
      tab.isLoading = true;
      this.notifyState();
    });

    wc.on('did-stop-loading', () => {
      tab.isLoading = false;
      tab.canGoBack = wc.navigationHistory ? wc.navigationHistory.canGoBack() : (wc.canGoBack ? wc.canGoBack() : false);
      tab.canGoForward = wc.navigationHistory ? wc.navigationHistory.canGoForward() : (wc.canGoForward ? wc.canGoForward() : false);
      const currentUrl = wc.getURL();
      tab.url = currentUrl;
      tab.displayUrl = currentUrl.startsWith('file:') && currentUrl.includes('newtab.html') ? '' : currentUrl;
      this.notifyState();
    });

    wc.on('page-title-updated', (e, title) => {
      tab.title = title || 'Untitled';
      if (!tab.url.startsWith('file:') && !tab.url.startsWith('aura:')) {
        storage.addHistory({ url: tab.url, title: tab.title });
      }
      this.notifyState();
    });

    wc.on('page-favicon-updated', (e, favicons) => {
      if (favicons && favicons.length > 0) {
        tab.favicon = favicons[0];
        this.notifyState();
      }
    });

    wc.on('did-navigate', (e, navUrl) => {
      tab.url = navUrl;
      tab.displayUrl = navUrl.startsWith('file:') && navUrl.includes('newtab.html') ? '' : navUrl;
      tab.lastAccessed = Date.now();
      adblocker.resetStats(wc.id);
      this.notifyState();
    });

    wc.on('media-started-playing', () => {
      tab.isAudioPlaying = true;
      this.notifyState();
    });

    wc.on('media-paused', () => {
      tab.isAudioPlaying = false;
      this.notifyState();
    });

    // Intercept window.open / target="_blank" to stay within tabs
    wc.setWindowOpenHandler(({ url: targetUrl }) => {
      this.createTab(workspaceId, targetUrl, true);
      return { action: 'deny' };
    });

    // Load initial URL
    this.navigateTab(tabId, url);

    if (makeActive) {
      this.switchTab(tabId);
    } else {
      this.notifyState();
    }

    return tab;
  }

  navigateTab(tabId, target) {
    const tab = this.tabs.get(tabId);
    if (!tab || !tab.view) return;

    tab.lastAccessed = Date.now();
    tab.isSuspended = false;

    let destUrl = target.trim();
    if (!destUrl || destUrl === 'aura://newtab' || destUrl === 'about:blank') {
      destUrl = this.getNewTabUrl();
    } else if (destUrl.startsWith('http://') || destUrl.startsWith('https://') || destUrl.startsWith('file://')) {
      // standard URL
    } else if (destUrl.includes('.') && !destUrl.includes(' ') && !destUrl.includes(':')) {
      destUrl = 'https://' + destUrl;
    } else {
      const searchEngine = (storage.get('settings') || {}).searchEngine || 'https://www.google.com/search?q=';
      destUrl = searchEngine + encodeURIComponent(destUrl);
    }

    tab.view.webContents.loadURL(destUrl).catch(err => {
      console.warn(`[WorkspaceManager] Failed to load ${destUrl}:`, err.message);
    });
  }

  switchTab(tabId) {
    const tab = this.tabs.get(tabId);
    if (!tab) return;

    const wsId = tab.workspaceId;
    this.activeTabs.set(wsId, tabId);
    tab.lastAccessed = Date.now();

    // If tab was hibernating/suspended, restore it
    if (tab.isSuspended) {
      this.restoreTab(tabId);
    }

    // If this workspace is currently active on screen, update attached view
    if (this.activeWorkspaceId === wsId && this.mainWindow) {
      if (this.currentAttachedView && this.currentAttachedView !== tab.view) {
        try {
          this.mainWindow.contentView.removeChildView(this.currentAttachedView);
        } catch {}
      }

      this.currentAttachedView = tab.view;
      try {
        this.mainWindow.contentView.addChildView(tab.view);
        tab.view.setBounds(this.getLayoutBounds());
      } catch (err) {
        console.error('[WorkspaceManager] Error adding child view:', err);
      }
    }

    this.notifyState();
  }

  closeTab(tabId) {
    const tab = this.tabs.get(tabId);
    if (!tab) return;

    const wsId = tab.workspaceId;
    const tabList = this.workspaceTabs.get(wsId) || [];
    const index = tabList.indexOf(tabId);

    // Remove from active view if currently attached
    if (this.currentAttachedView === tab.view) {
      try {
        this.mainWindow.contentView.removeChildView(tab.view);
      } catch {}
      this.currentAttachedView = null;
    }

    // Destroy webContents
    if (tab.view && !tab.view.webContents.isDestroyed()) {
      try {
        tab.view.webContents.close();
      } catch {}
    }

    // Remove from data structures
    this.tabs.delete(tabId);
    const newTabList = tabList.filter(id => id !== tabId);
    this.workspaceTabs.set(wsId, newTabList);

    // If closed tab was active, switch to adjacent or create new tab
    if (this.activeTabs.get(wsId) === tabId) {
      if (newTabList.length > 0) {
        const nextIndex = Math.min(index, newTabList.length - 1);
        this.switchTab(newTabList[nextIndex]);
      } else {
        // Workspace has 0 tabs, create fresh new tab
        this.createTab(wsId, 'aura://newtab', true);
      }
    } else {
      this.notifyState();
    }
  }

  switchWorkspace(workspaceId) {
    const ws = this.workspaces.find(w => w.id === workspaceId);
    if (!ws) return;

    if (this.activeWorkspaceId === workspaceId) return;

    // Detach current attached view
    if (this.currentAttachedView && this.mainWindow) {
      try {
        this.mainWindow.contentView.removeChildView(this.currentAttachedView);
      } catch {}
      this.currentAttachedView = null;
    }

    this.activeWorkspaceId = workspaceId;
    storage.set('activeWorkspaceId', workspaceId);

    // Check if workspace has tabs
    let activeTabId = this.activeTabs.get(workspaceId);
    const tabList = this.workspaceTabs.get(workspaceId) || [];

    if (!activeTabId || !this.tabs.has(activeTabId)) {
      if (tabList.length > 0) {
        activeTabId = tabList[0];
      } else {
        // Create initial tab in this workspace
        const newTab = this.createTab(workspaceId, 'aura://newtab', true);
        activeTabId = newTab.id;
      }
    }

    this.switchTab(activeTabId);
  }

  createWorkspace({ name, icon, color, profileId }) {
    const id = 'ws_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6);
    const ws = {
      id: id,
      name: name || 'New Workspace',
      icon: icon || 'folder',
      color: color || '#6366f1',
      profileId: profileId || this.activeProfileId || 'default'
    };
    this.workspaces.push(ws);
    this.workspaceTabs.set(id, []);
    storage.set('workspaces', this.workspaces);

    // Switch to newly created workspace
    this.switchWorkspace(id);
    return ws;
  }

  updateWorkspace(id, data) {
    const ws = this.workspaces.find(w => w.id === id);
    if (!ws) return;
    Object.assign(ws, data);
    storage.set('workspaces', this.workspaces);
    this.notifyState();
  }

  deleteWorkspace(id) {
    if (this.workspaces.length <= 1) return; // Keep at least one workspace

    // Close all tabs in this workspace
    const tabList = [...(this.workspaceTabs.get(id) || [])];
    tabList.forEach(tabId => this.closeTab(tabId));
    this.workspaceTabs.delete(id);
    this.activeTabs.delete(id);

    // Remove workspace
    this.workspaces = this.workspaces.filter(w => w.id !== id);
    storage.set('workspaces', this.workspaces);

    if (this.activeWorkspaceId === id) {
      this.switchWorkspace(this.workspaces[0].id);
    } else {
      this.notifyState();
    }
  }

  // Smart RAM Saver / Hibernation
  startHibernationMonitor() {
    if (this.hibernationTimer) clearInterval(this.hibernationTimer);
    this.hibernationTimer = setInterval(() => {
      const settings = storage.get('settings') || {};
      if (!settings.hibernationEnabled) return;

      const maxIdleMs = (settings.hibernationMinutes || 15) * 60 * 1000;
      const now = Date.now();
      const currentActiveTab = this.getActiveTab();

      this.tabs.forEach((tab, tabId) => {
        // Never suspend currently focused active tab or playing audio
        if (tab === currentActiveTab || tab.isAudioPlaying || tab.isSuspended) return;

        if (now - tab.lastAccessed > maxIdleMs) {
          this.suspendTab(tabId);
        }
      });
    }, 60000);
  }

  suspendTab(tabId) {
    const tab = this.tabs.get(tabId);
    if (!tab || tab.isSuspended || tab.isAudioPlaying) return;

    console.log(`[RAM Saver] Suspending idle tab: ${tab.title} (${tab.url})`);
    tab.isSuspended = true;
    if (tab.view && !tab.view.webContents.isDestroyed()) {
      tab.savedUrl = tab.url;
      // Load lightweight blank to free memory
      tab.view.webContents.loadURL('about:blank').catch(() => {});
    }
    this.notifyState();
  }

  restoreTab(tabId) {
    const tab = this.tabs.get(tabId);
    if (!tab || !tab.isSuspended) return;

    console.log(`[RAM Saver] Waking suspended tab: ${tab.title}`);
    tab.isSuspended = false;
    const restoreUrl = tab.savedUrl || tab.url || this.getNewTabUrl();
    if (tab.view && !tab.view.webContents.isDestroyed()) {
      tab.view.webContents.loadURL(restoreUrl).catch(() => {});
    }
  }

  notifyState() {
    if (!this.uiNotify) return;

    const activeWs = this.getActiveWorkspace();
    const activeTabId = activeWs ? this.activeTabs.get(activeWs.id) : null;
    const currentTab = activeTabId ? this.tabs.get(activeTabId) : null;
    const tabList = (activeWs && this.workspaceTabs.get(activeWs.id)) || [];

    const activeTabsData = tabList.map(tId => {
      const t = this.tabs.get(tId);
      if (!t) return null;
      return {
        id: t.id,
        title: t.title,
        url: t.displayUrl,
        favicon: t.favicon,
        isLoading: t.isLoading,
        isMuted: t.isMuted,
        isAudioPlaying: t.isAudioPlaying,
        isSuspended: t.isSuspended
      };
    }).filter(Boolean);

    let blockedCount = 0;
    if (currentTab && currentTab.view && !currentTab.view.webContents.isDestroyed()) {
      blockedCount = adblocker.getBlockedCount(currentTab.view.webContents.id);
    }

    const state = {
      workspaces: this.workspaces,
      activeWorkspaceId: this.activeWorkspaceId,
      tabs: activeTabsData,
      activeTabId: activeTabId,
      currentTab: currentTab ? {
        id: currentTab.id,
        url: currentTab.displayUrl,
        title: currentTab.title,
        isLoading: currentTab.isLoading,
        canGoBack: currentTab.canGoBack,
        canGoForward: currentTab.canGoForward,
        isMuted: currentTab.isMuted,
        isAudioPlaying: currentTab.isAudioPlaying,
        blockedTrackers: blockedCount
      } : null,
      profiles: storage.get('profiles') || [],
      activeProfileId: this.activeProfileId,
      settings: storage.get('settings') || {}
    };

    this.uiNotify(state);
  }
}

module.exports = new WorkspaceManager();
