const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('auraAPI', {
  // Workspaces
  switchWorkspace: (workspaceId) => ipcRenderer.invoke('workspace:switch', workspaceId),
  createWorkspace: (data) => ipcRenderer.invoke('workspace:create', data),
  updateWorkspace: (id, data) => ipcRenderer.invoke('workspace:update', id, data),
  deleteWorkspace: (id) => ipcRenderer.invoke('workspace:delete', id),

  // Tabs
  createTab: (url) => ipcRenderer.invoke('tab:create', url),
  switchTab: (tabId) => ipcRenderer.invoke('tab:switch', tabId),
  closeTab: (tabId) => ipcRenderer.invoke('tab:close', tabId),
  reopenClosedTab: () => ipcRenderer.invoke('tab:reopenClosed'),
  cycleTab: (reverse) => ipcRenderer.invoke('tab:cycle', reverse),
  reloadTab: () => ipcRenderer.invoke('tab:reload'),
  stopTab: () => ipcRenderer.invoke('tab:stop'),
  goBack: () => ipcRenderer.invoke('tab:goBack'),
  goForward: () => ipcRenderer.invoke('tab:goForward'),
  toggleMute: () => ipcRenderer.invoke('tab:toggleMute'),
  duplicateTab: (tabId) => ipcRenderer.invoke('tab:duplicate', tabId),

  // Navigation
  navigate: (query) => ipcRenderer.invoke('nav:navigate', query),

  // Profiles
  switchProfile: (profileId) => ipcRenderer.invoke('profile:switch', profileId),
  createProfile: (data) => ipcRenderer.invoke('profile:create', data),
  deleteProfile: (profileId) => ipcRenderer.invoke('profile:delete', profileId),

  // Shields / Adblock
  toggleShields: () => ipcRenderer.invoke('shields:toggle'),

  // Bookmarks
  getBookmarks: () => ipcRenderer.invoke('bookmarks:get'),
  addBookmark: (bookmark) => ipcRenderer.invoke('bookmarks:add', bookmark),
  removeBookmark: (id) => ipcRenderer.invoke('bookmarks:remove', id),

  // History
  getHistory: () => ipcRenderer.invoke('history:get'),
  clearHistory: () => ipcRenderer.invoke('history:clear'),

  // Settings
  getSettings: () => ipcRenderer.invoke('settings:get'),
  updateSettings: (settings) => ipcRenderer.invoke('settings:update', settings),

  // Window controls
  minimize: () => ipcRenderer.send('window:minimize'),
  maximize: () => ipcRenderer.send('window:maximize'),
  closeWindow: () => ipcRenderer.send('window:close'),
  toggleDevTools: () => ipcRenderer.send('window:devtools'),
  setModalState: (isOpen) => ipcRenderer.invoke('window:setModalState', isOpen),

  // Listeners
  onStateUpdate: (callback) => {
    const handler = (event, state) => callback(state);
    ipcRenderer.on('browser:state-update', handler);
    return () => ipcRenderer.removeListener('browser:state-update', handler);
  },
  onBlockedTrackers: (callback) => {
    const handler = (event, data) => callback(data);
    ipcRenderer.on('shields:blocked-count', handler);
    return () => ipcRenderer.removeListener('shields:blocked-count', handler);
  },
  onFocusOmnibox: (callback) => {
    const handler = () => callback();
    ipcRenderer.on('browser:focus-omnibox', handler);
    return () => ipcRenderer.removeListener('browser:focus-omnibox', handler);
  },
  onOpenModal: (callback) => {
    const handler = (event, modalId) => callback(modalId);
    ipcRenderer.on('browser:open-modal', handler);
    return () => ipcRenderer.removeListener('browser:open-modal', handler);
  },
  onTriggerBookmark: (callback) => {
    const handler = () => callback();
    ipcRenderer.on('browser:trigger-bookmark', handler);
    return () => ipcRenderer.removeListener('browser:trigger-bookmark', handler);
  }
});
