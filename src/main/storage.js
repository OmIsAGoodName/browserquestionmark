const fs = require('fs');
const path = require('path');
const { app } = require('electron');

class Storage {
  constructor() {
    this.userDataPath = app.getPath('userData');
    this.filePath = path.join(this.userDataPath, 'aura_data.json');
    this.data = this.load();
  }

  getDefaultData() {
    return {
      settings: {
        searchEngine: 'https://www.google.com/search?q=',
        searchEngineName: 'Google',
        theme: 'dark',
        adblockEnabled: true,
        shieldsLevel: 'standard', // 'standard' | 'aggressive'
        hibernationEnabled: true,
        hibernationMinutes: 15,
        restoreLastSession: true
      },
      profiles: [
        { id: 'default', name: 'Personal', color: '#6366f1', icon: 'user' },
        { id: 'work', name: 'Work', color: '#10b981', icon: 'briefcase' }
      ],
      activeProfileId: 'default',
      workspaces: [
        { id: 'ws_general', name: 'General', icon: 'compass', color: '#6366f1', profileId: 'default' },
        { id: 'ws_work', name: 'Work & Code', icon: 'code', color: '#10b981', profileId: 'work' },
        { id: 'ws_media', name: 'Media & Social', icon: 'tv', color: '#ec4899', profileId: 'default' },
        { id: 'ws_research', name: 'Research', icon: 'book', color: '#f59e0b', profileId: 'default' }
      ],
      activeWorkspaceId: 'ws_general',
      bookmarks: [
        { id: 'b_github', title: 'GitHub', url: 'https://github.com' },
        { id: 'b_youtube', title: 'YouTube', url: 'https://youtube.com' },
        { id: 'b_reddit', title: 'Reddit', url: 'https://reddit.com' },
        { id: 'b_duckduckgo', title: 'DuckDuckGo', url: 'https://duckduckgo.com' }
      ],
      history: []
    };
  }

  load() {
    try {
      if (fs.existsSync(this.filePath)) {
        const raw = fs.readFileSync(this.filePath, 'utf-8');
        const parsed = JSON.parse(raw);
        return { ...this.getDefaultData(), ...parsed };
      }
    } catch (err) {
      console.error('[Storage] Error reading storage file, falling back to defaults:', err);
    }
    const defaults = this.getDefaultData();
    this.save(defaults);
    return defaults;
  }

  save(dataToSave = this.data) {
    try {
      if (!fs.existsSync(this.userDataPath)) {
        fs.mkdirSync(this.userDataPath, { recursive: true });
      }
      fs.writeFileSync(this.filePath, JSON.stringify(dataToSave, null, 2), 'utf-8');
      this.data = dataToSave;
    } catch (err) {
      console.error('[Storage] Error saving storage file:', err);
    }
  }

  get(key) {
    return this.data[key];
  }

  set(key, value) {
    this.data[key] = value;
    this.save();
  }

  addHistory(entry) {
    // entry: { url, title, timestamp }
    if (!entry.url || entry.url.startsWith('aura://') || entry.url.startsWith('about:')) return;
    this.data.history.unshift({
      id: 'h_' + Date.now() + Math.random().toString(36).substring(2, 6),
      url: entry.url,
      title: entry.title || entry.url,
      timestamp: Date.now()
    });
    // Keep last 500 history entries
    if (this.data.history.length > 500) {
      this.data.history = this.data.history.slice(0, 500);
    }
    this.save();
  }
}

module.exports = new Storage();
