const { session, app } = require('electron');
const adblocker = require('./adblocker');

const CHROME_VERSION = process.versions.chrome || '134.0.0.0';
const MAJOR_VERSION = CHROME_VERSION.split('.')[0];
const CHROME_USER_AGENT = `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${CHROME_VERSION} Safari/537.36`;

if (app) {
  app.userAgentFallback = CHROME_USER_AGENT;
}

class ProfileManager {
  constructor() {
    this.sessions = new Map(); // profileId -> Electron session
    this.blockCallback = null;
  }

  getChromeUserAgent() {
    return CHROME_USER_AGENT;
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

    // Set standard legitimate Chrome User Agent
    sess.setUserAgent(CHROME_USER_AGENT);

    // Inject legitimate Client Hints headers so Google and Cloudflare treat this as standard Google Chrome
    sess.webRequest.onBeforeSendHeaders((details, callback) => {
      details.requestHeaders['User-Agent'] = CHROME_USER_AGENT;
      details.requestHeaders['Sec-Ch-Ua'] = `"Chromium";v="${MAJOR_VERSION}", "Not:A-Brand";v="24", "Google Chrome";v="${MAJOR_VERSION}"`;
      details.requestHeaders['Sec-Ch-Ua-Mobile'] = '?0';
      details.requestHeaders['Sec-Ch-Ua-Platform'] = '"Windows"';
      callback({ requestHeaders: details.requestHeaders });
    });

    // Attach adblocker to this session
    adblocker.attachToSession(sess, (webContentsId, blockedCount) => {
      if (this.blockCallback) {
        this.blockCallback(webContentsId, blockedCount);
      }
    });

    // Handle downloads
    sess.on('will-download', (event, item, webContents) => {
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
