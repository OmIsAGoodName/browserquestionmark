# ⚡ Aura Browser (Bare-Bones Chromium with Workspaces)

> **All the power of Opera GX's Workspaces & Brave's Shields, without the slop, bloat, and system slowdown.**

A minimalist, high-performance web browser powered by the true Chromium engine (Blink + V8), custom-crafted for power users who need distinct workspaces and multiple isolated profiles.

---

## 🎯 Why This Exists

| Feature | Opera GX | Brave | **Aura Browser** |
| :--- | :---: | :---: | :---: |
| **Opera GX-Style Workspaces** | ✅ Yes | ❌ No | **✅ Yes (Instant switching & smart dock)** |
| **Chromium Engine (Blink/V8)** | ✅ Yes | ✅ Yes | **✅ Yes (Direct Chromium Session Architecture)** |
| **Smart RAM Saver / Tab Hibernation** | ❌ Memory heavy | ⚠️ Partial | **✅ Built-in automatic inactive tab suspension** |
| **Multi-Profile Partitions** | ⚠️ Clunky | ✅ Yes | **✅ Isolated partition sessions (`persist:profile_...`)** |
| **Built-in Ad & Tracker Shield** | ❌ Basic | ✅ Yes | **✅ Brave-style request blocker & cosmetic filters** |
| **Crypto Wallets & Gaming News Bloat** | ❌ Full of slop | ❌ Crypto bloat | **✅ 0% Bloat, 100% Speed** |

---

## 🚀 Key Features

### 1. Opera GX Workspaces Dock
* **Vertical Sidebar Dock**: Quick switch between your workspaces (e.g., *General*, *Work & Code*, *Media & Social*, *Research*).
* **Keyboard Hotkeys**: Press `Alt + 1` through `Alt + 8` to instantly jump between workspaces.
* **Per-Workspace State**: Tabs stay preserved inside their respective workspace.
* **Custom Workspaces**: Create, color-code, and iconize custom workspaces with a single click.

### 2. Smart RAM Saver (Tab Hibernation)
Opera GX slows down PCs because it keeps multiple heavy workspace tabs alive in memory. Aura automatically detects tabs in inactive workspaces and suspends their background resource consumption after an idle threshold (configurable in Settings: 15m, 30m, 1h), instantly restoring them when clicked.

### 3. Chromium Isolated Profiles
* Completely isolated session partitions (`persist:profile_<id>`).
* Switch between **Personal**, **Work**, **School**, etc.
* Independent cookies, local storage, logins, and caches so accounts never bleed into each other.

### 4. Brave-Style Ad & Tracker Shield
* Built-in network request filtering intercepting ad networks (DoubleClick, Criteo, Google AdServices, Taboola, etc.), tracking pixels, and telemetry.
* Live shield pill in the Omnibox displaying blocked counts in real-time.
* Master toggle to pause or activate shields on demand.

### 5. Essential Omnibox & Chrome
* Fast search and direct URL navigation with configurable default search engines (Google, DuckDuckGo, Brave Search, Bing).
* Bookmarks and searchable history management.
* Developer Tools inspection (`F12`).

---

## 🛠️ Architecture & Extensibility

The codebase is intentionally modular so you can easily modify or expand it:

```
browserquestionmark/
├── package.json               # Scripts & Electron runtime configuration
├── .gitignore
├── README.md
└── src/
    ├── main/
    │   ├── main.js             # Window lifecycle, hotkeys, IPC routing
    │   ├── workspaceManager.js # Workspaces state, WebContentsView lifecycle & RAM saver
    │   ├── profileManager.js   # Isolated Chromium sessions & partition management
    │   ├── adblocker.js        # Brave-style request blocker & cosmetic filter rules
    │   └── storage.js          # Local persistent JSON data store
    ├── preload/
    │   └── preload.js          # Secure contextBridge API (`auraAPI`)
    └── renderer/
        ├── index.html          # Sleek glassmorphic browser chrome UI
        ├── newtab.html         # High-performance zero-bloat internal New Tab page
        ├── styles/
        │   └── main.css        # Cyberpunk/dark modern design system
        └── js/
            └── renderer.js     # UI event handling, dock & tab rendering
```

### Adding New Features Later
* **Want custom keyboard shortcuts?** Edit `globalShortcut.register` in `src/main/main.js`.
* **Want to add more adblock rules?** Add domain strings to `blockedDomains` in `src/main/adblocker.js`.
* **Want a custom theme or layout?** Tweak the CSS tokens in `src/renderer/styles/main.css`.
* **Want extensions support?** Electron supports loading unpacked Chrome extensions via `session.loadExtension()`.

---

## ⚡ Running the Browser

### Prerequisites
* [Node.js](https://nodejs.org) (v18 or higher)
* `npm`

### Start
```bash
npm start
```

---

## ⌨️ Shortcuts Reference
* `Ctrl + T`: Open New Tab in current workspace (works even when browsing any webpage)
* `Ctrl + Shift + T`: Reopen last closed tab
* `Ctrl + W`: Close active tab
* `Middle Click on Tab`: Close tab
* `Double Click on Title Bar / Empty Tab Bar`: Maximize / Restore window (standard Windows behavior)
* `Ctrl + Tab` / `Ctrl + Shift + Tab`: Cycle between tabs in current workspace
* `Ctrl + 1 .. 8`: Jump directly to Tab 1 to 8 in current workspace
* `Ctrl + 9`: Jump to the last tab in current workspace
* `Alt + 1 .. 8`: Jump directly to Workspace 1 to 8
* `Ctrl + L` / `Alt + D`: Focus Omnibox address bar
* `Alt + Left` / `Alt + Right`: Back / Forward navigation
* `Ctrl + R` / `F5`: Reload page (Ctrl+Shift+R for hard reload)
* `Ctrl + D`: Bookmark current page
* `Ctrl + H`: Open History modal
* `Ctrl + +` / `Ctrl + -` / `Ctrl + 0`: Zoom In / Zoom Out / Reset Zoom
* `F12` / `Ctrl + Shift + I`: Toggle Chromium Developer Tools
