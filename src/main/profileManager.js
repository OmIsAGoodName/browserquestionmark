const { session } = require('electron');
const adblocker = require('./adblocker');

class ProfileManager {
  constructor() {
    this.sessions = new Map(); // profileId -> Electron session
    this.blockCallback = null;
  }

  setBlockCallback(cb) {
    this.blockCallback = cb;
  }

  getPartition(profileId) {
    return `persist:profile_${profileId}`;
  }

  getSession(profileId) {
    if (this.sessions.has(profileId)) {
      return this.sessions.get(profileId);
    }

    const partition = this.getPartition(profileId);
    const sess = session.fromPartition(partition);

    // Attach adblocker to this session
    adblocker.attachToSession(sess, (webContentsId, blockedCount) => {
      if (this.blockCallback) {
        this.blockCallback(webContentsId, blockedCount);
      }
    });

    // Handle downloads
    sess.on('will-download', (event, item, webContents) => {
      // You can notify renderer about download progress if needed
      console.log(`[Download] Starting: ${item.getFilename()} (${item.getTotalBytes()} bytes)`);
    });

    this.sessions.set(profileId, sess);
    return sess;
  }

  async clearProfileData(profileId) {
    const sess = this.getSession(profileId);
    await sess.clearStorageData();
    await sess.clearCache();
  }
}

module.exports = new ProfileManager();
