const { app, BrowserWindow, ipcMain, globalShortcut } = require('electron');
const path = require('path');
const storage = require('./storage');
const workspaceManager = require('./workspaceManager');
const profileManager = require('./profileManager');
const adblocker = require('./adblocker');

// High performance Chromium flags
app.commandLine.appendSwitch('enable-gpu-rasterization');
app.commandLine.appendSwitch('enable-zero-copy');

let mainWindow = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 800,
    minHeight: 500,
    titleBarStyle: 'hidden',
    titleBarOverlay: {
      color: '#16171d',
      symbolColor: '#9ca3af',
      height: 42
    },
    backgroundColor: '#121317',
    title: 'Aura Browser',
    webPreferences: {
      preload: path.join(__dirname, '../preload/preload.js'),
      sandbox: false,
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'));

  // Forward block notifications to renderer
  profileManager.setBlockCallback((webContentsId, blockedCount) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('shields:blocked-count', { webContentsId, blockedCount });
    }
  });

  // Initialize workspace manager
  workspaceManager.init(mainWindow, (state) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('browser:state-update', state);
    }
  });

  mainWindow.on('resize', () => {
    workspaceManager.updateLayout();
  });

  mainWindow.on('maximize', () => {
    setTimeout(() => workspaceManager.updateLayout(), 50);
  });

  mainWindow.on('unmaximize', () => {
    setTimeout(() => workspaceManager.updateLayout(), 50);
  });

  mainWindow.webContents.on('did-finish-load', () => {
    workspaceManager.notifyState();
    workspaceManager.updateLayout();
  });
}

// IPC Handlers: Workspaces
ipcMain.handle('workspace:switch', (e, id) => {
  workspaceManager.switchWorkspace(id);
});

ipcMain.handle('workspace:create', (e, data) => {
  return workspaceManager.createWorkspace(data);
});

ipcMain.handle('workspace:update', (e, id, data) => {
  workspaceManager.updateWorkspace(id, data);
});

ipcMain.handle('workspace:delete', (e, id) => {
  workspaceManager.deleteWorkspace(id);
});

// IPC Handlers: Tabs
ipcMain.handle('tab:create', (e, url) => {
  workspaceManager.createTab(workspaceManager.activeWorkspaceId, url || 'aura://newtab', true);
});

ipcMain.handle('tab:switch', (e, tabId) => {
  workspaceManager.switchTab(tabId);
});

ipcMain.handle('tab:close', (e, tabId) => {
  workspaceManager.closeTab(tabId);
});

ipcMain.handle('tab:reopenClosed', () => {
  workspaceManager.reopenLastClosedTab();
});

ipcMain.handle('tab:cycle', (e, reverse) => {
  workspaceManager.cycleTab(reverse);
});

ipcMain.handle('tab:reload', () => {
  const tab = workspaceManager.getActiveTab();
  if (tab && tab.view && !tab.view.webContents.isDestroyed()) {
    tab.view.webContents.reload();
  }
});

ipcMain.handle('tab:stop', () => {
  const tab = workspaceManager.getActiveTab();
  if (tab && tab.view && !tab.view.webContents.isDestroyed()) {
    tab.view.webContents.stop();
  }
});

ipcMain.handle('tab:goBack', () => {
  const tab = workspaceManager.getActiveTab();
  if (tab && tab.view && !tab.view.webContents.isDestroyed()) {
    const wc = tab.view.webContents;
    if (wc.navigationHistory && wc.navigationHistory.canGoBack()) {
      wc.navigationHistory.goBack();
    } else if (wc.canGoBack && wc.canGoBack()) {
      wc.goBack();
    }
  }
});

ipcMain.handle('tab:goForward', () => {
  const tab = workspaceManager.getActiveTab();
  if (tab && tab.view && !tab.view.webContents.isDestroyed()) {
    const wc = tab.view.webContents;
    if (wc.navigationHistory && wc.navigationHistory.canGoForward()) {
      wc.navigationHistory.goForward();
    } else if (wc.canGoForward && wc.canGoForward()) {
      wc.goForward();
    }
  }
});

ipcMain.handle('tab:toggleMute', () => {
  const tab = workspaceManager.getActiveTab();
  if (tab && tab.view) {
    const isMuted = !tab.view.webContents.isAudioMuted();
    tab.view.webContents.setAudioMuted(isMuted);
    tab.isMuted = isMuted;
    workspaceManager.notifyState();
  }
});

ipcMain.handle('tab:duplicate', (e, tabId) => {
  const tab = workspaceManager.tabs.get(tabId);
  if (tab) {
    workspaceManager.createTab(tab.workspaceId, tab.url, true);
  }
});

// Navigation
ipcMain.handle('nav:navigate', (e, query) => {
  const tab = workspaceManager.getActiveTab();
  if (tab) {
    workspaceManager.navigateTab(tab.id, query);
  }
});

// Profiles
ipcMain.handle('profile:switch', (e, profileId) => {
  workspaceManager.activeProfileId = profileId;
  storage.set('activeProfileId', profileId);
  // Also associate active workspace with profile
  workspaceManager.updateWorkspace(workspaceManager.activeWorkspaceId, { profileId });
});

ipcMain.handle('profile:create', (e, data) => {
  const profiles = storage.get('profiles') || [];
  const id = 'prof_' + Date.now();
  const newProfile = {
    id: id,
    name: data.name || 'New Profile',
    color: data.color || '#3b82f6',
    icon: data.icon || 'user'
  };
  profiles.push(newProfile);
  storage.set('profiles', profiles);
  workspaceManager.notifyState();
  return newProfile;
});

ipcMain.handle('profile:delete', (e, profileId) => {
  let profiles = storage.get('profiles') || [];
  if (profiles.length <= 1) return;
  profiles = profiles.filter(p => p.id !== profileId);
  storage.set('profiles', profiles);
  if (workspaceManager.activeProfileId === profileId) {
    workspaceManager.activeProfileId = profiles[0].id;
    storage.set('activeProfileId', profiles[0].id);
  }
  workspaceManager.notifyState();
});

// Shields
ipcMain.handle('shields:toggle', () => {
  const enabled = !adblocker.enabled;
  adblocker.setEnabled(enabled);
  const settings = storage.get('settings') || {};
  settings.adblockEnabled = enabled;
  storage.set('settings', settings);
  workspaceManager.notifyState();
  return enabled;
});

// Bookmarks
ipcMain.handle('bookmarks:get', () => {
  return storage.get('bookmarks') || [];
});

ipcMain.handle('bookmarks:add', (e, bm) => {
  const bookmarks = storage.get('bookmarks') || [];
  const newBm = {
    id: 'bm_' + Date.now(),
    title: bm.title || bm.url,
    url: bm.url
  };
  bookmarks.push(newBm);
  storage.set('bookmarks', bookmarks);
  return bookmarks;
});

ipcMain.handle('bookmarks:remove', (e, id) => {
  let bookmarks = storage.get('bookmarks') || [];
  bookmarks = bookmarks.filter(b => b.id !== id);
  storage.set('bookmarks', bookmarks);
  return bookmarks;
});

// History
ipcMain.handle('history:get', () => {
  return storage.get('history') || [];
});

ipcMain.handle('history:clear', () => {
  storage.set('history', []);
  return [];
});

// Settings
ipcMain.handle('settings:get', () => {
  return storage.get('settings') || {};
});

ipcMain.handle('settings:update', (e, newSettings) => {
  const settings = { ...(storage.get('settings') || {}), ...newSettings };
  storage.set('settings', settings);
  if (typeof newSettings.adblockEnabled === 'boolean') {
    adblocker.setEnabled(newSettings.adblockEnabled);
  }
  workspaceManager.notifyState();
  return settings;
});

// Window controls
ipcMain.on('window:minimize', () => {
  if (mainWindow) mainWindow.minimize();
});

ipcMain.on('window:maximize', () => {
  if (mainWindow) {
    if (mainWindow.isMaximized()) mainWindow.unmaximize();
    else mainWindow.maximize();
  }
});

ipcMain.on('window:close', () => {
  if (mainWindow) mainWindow.close();
});

ipcMain.on('window:devtools', () => {
  const tab = workspaceManager.getActiveTab();
  if (tab && tab.view) {
    tab.view.webContents.toggleDevTools();
  }
});

ipcMain.handle('window:setModalState', (e, isOpen) => {
  workspaceManager.setModalState(isOpen);
});

// Global Shortcuts
app.whenReady().then(() => {
  createWindow();

  // Register shortcuts for instant workspace switching Alt+1 .. Alt+8
  for (let i = 1; i <= 8; i++) {
    globalShortcut.register(`Alt+${i}`, () => {
      const ws = workspaceManager.workspaces[i - 1];
      if (ws) {
        workspaceManager.switchWorkspace(ws.id);
      }
    });
  }

  // Ctrl+T new tab
  globalShortcut.register('CommandOrControl+T', () => {
    workspaceManager.createTab(workspaceManager.activeWorkspaceId, 'aura://newtab', true);
  });

  // Ctrl+W close tab
  globalShortcut.register('CommandOrControl+W', () => {
    const activeTab = workspaceManager.getActiveTab();
    if (activeTab) {
      workspaceManager.closeTab(activeTab.id);
    }
  });

  // F12 DevTools
  globalShortcut.register('F12', () => {
    const tab = workspaceManager.getActiveTab();
    if (tab && tab.view) {
      tab.view.webContents.toggleDevTools();
    }
  });

  if (process.argv.includes('--test')) {
    console.log('[Aura Test] Electron browser initialized successfully.');
    setTimeout(() => {
      console.log('[Aura Test] Clean exit.');
      app.quit();
    }, 1500);
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
