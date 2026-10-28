// Lightweight, blazing-fast Brave-style ad & tracker shield
const blockedDomains = [
  // Google Ads & DoubleClick
  'doubleclick.net', 'googlesyndication.com', 'googleadservices.com', 'adservice.google.com',
  'pagead2.googlesyndication.com', 'adclick.g.doubleclick.net', 'google-analytics.com', 'analytics.google.com',
  
  // Facebook / Meta tracking
  'pixel.facebook.com', 'an.facebook.com', 'connect.facebook.net/signals',
  
  // Ad Networks & Retargeting
  'criteo.com', 'criteo.net', 'adnxs.com', 'taboola.com', 'outbrain.com', 'adroll.com',
  'rubiconproject.com', 'pubmatic.com', 'openx.net', 'casalemedia.com', 'smartadserver.com',
  'amazon-adsystem.com', 'a-mo.gl-bulletin.com', 'bidswitch.net', 'spotxchange.com',
  'moatads.com', 'revcontent.com', 'zergnet.com', 'adblade.com', 'infolinks.com',
  'popads.net', 'popcash.net', 'exoclick.com', 'trafficjunky.com', 'juicyads.com',
  'propellerads.com', 'adsterra.com', 'clickadu.com', 'yllix.com', 'mgid.com',
  
  // Telemetry, Trackers & Heatmaps
  'hotjar.com', 'mouseflow.com', 'crazyegg.com', 'segment.io', 'segment.com',
  'mixpanel.com', 'amplitude.com', 'fullstory.com', 'clarity.ms', 'scorecardresearch.com',
  'quantserve.com', 'chartbeat.com', 'newrelic.com/nr-loader', 'branch.io', 'appsflyer.com',
  
  // Cryptominers
  'coin-hive.com', 'coinhive.com', 'crypto-loot.com', 'webminepool.com'
];

// Cosmetic CSS rules to remove blank ad placeholders and sponsored blocks
const cosmeticCSS = `
  ins.adsbygoogle,
  div[id^="google_ads_"],
  div[id*="ad-slot"],
  div[id*="ad-container"],
  div[class*="ad-container"],
  div[class*="ad-box"],
  .ad-banner,
  .advertisement,
  .sponsored-content,
  .native-ad,
  div[data-ad],
  iframe[src*="doubleclick"],
  iframe[src*="googlesyndication"],
  div[class*="promoted-tweet"],
  div[data-testid="placementTracking"] {
    display: none !important;
    visibility: hidden !important;
    height: 0 !important;
    min-height: 0 !important;
    opacity: 0 !important;
    pointer-events: none !important;
  }
`;

class Adblocker {
  constructor() {
    this.enabled = true;
    this.stats = new Map(); // webContentsId -> { blockedCount: number }
    // Precompile regexes for fast matching
    this.domainRegexes = blockedDomains.map(d => {
      const escaped = d.replace(/\./g, '\\.');
      return new RegExp(`(^|\\.)` + escaped + `($|\\/|:)`, 'i');
    });
  }

  isAdOrTracker(url) {
    if (!this.enabled) return false;
    try {
      const parsed = new URL(url);
      const host = parsed.hostname.toLowerCase();
      for (const regex of this.domainRegexes) {
        if (regex.test(host)) return true;
      }
      // Check for common ad paths & query parameters
      if (parsed.pathname.includes('/pagead/') || 
          parsed.pathname.includes('/ads/') ||
          parsed.pathname.includes('/adserver/') ||
          parsed.search.includes('utm_source=') && parsed.pathname.includes('/beacon')) {
        return true;
      }
    } catch {
      return false;
    }
    return false;
  }

  attachToSession(sess, onBlockCallback) {
    const filter = { urls: ['*://*/*'] };

    sess.webRequest.onBeforeRequest(filter, (details, callback) => {
      // Allow main frame navigations (never block page you explicitly type)
      if (details.resourceType === 'main_frame') {
        return callback({ cancel: false });
      }

      if (this.isAdOrTracker(details.url)) {
        const id = details.webContentsId;
        if (id) {
          const current = this.stats.get(id) || { blockedCount: 0 };
          current.blockedCount += 1;
          this.stats.set(id, current);

          if (onBlockCallback) {
            onBlockCallback(id, current.blockedCount);
          }
        }
        return callback({ cancel: true });
      }

      callback({ cancel: false });
    });
  }

  attachCosmeticFilters(webContents) {
    if (!this.enabled) return;
    webContents.on('dom-ready', () => {
      webContents.insertCSS(cosmeticCSS).catch(() => {});
    });
  }

  getBlockedCount(webContentsId) {
    return (this.stats.get(webContentsId) || {}).blockedCount || 0;
  }

  resetStats(webContentsId) {
    this.stats.set(webContentsId, { blockedCount: 0 });
  }

  setEnabled(val) {
    this.enabled = !!val;
  }
}

module.exports = new Adblocker();
