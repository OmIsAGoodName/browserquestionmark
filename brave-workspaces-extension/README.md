# 🚀 Aura Workspaces for Brave Browser

> **Get Opera GX Workspaces, tab session isolation, and tab hibernation directly inside your native Brave Browser.**

---

## ⚡ Setup in 15 Seconds (No compilation needed)

### Step 1: Purge Brave's Bloat (Crypto, Wallets, Rewards, Sponsored Ads)
1. In the `brave-optimizer/` folder, double-click **`disable-brave-bloat.reg`** and click **Yes** to apply.
2. This applies the official Brave enterprise policies to:
   * Disable Brave Rewards & BAT
   * Disable Brave Crypto/Web3 Wallet
   * Disable Brave VPN prompts
   * Disable Brave News sponsored cards & telemetry
3. Restart Brave.

---

### Step 2: Load Aura Workspaces into Brave
1. Open **Brave**.
2. Go to `brave://extensions` in your address bar.
3. In the top-right corner, toggle **Developer mode** to **ON**.
4. Click **Load unpacked** (top-left).
5. Select this folder:
   ```
   C:\browserquestionmark\brave-workspaces-extension
   ```
6. **Done!** You now have Opera GX-style workspaces in Brave!

---

## 🎯 How to Use Workspaces in Brave

* **Open Side Panel**: Click the Side Panel icon in Brave's top bar or pin the Aura Workspaces extension icon.
* **Instant Switching**: Press **`Alt + 1`** through **`Alt + 6`** anywhere in Brave to jump between your workspaces.
* **Smart RAM Saver (Tab Hibernation)**: Click **"Hibernate RAM"** in the extension panel to immediately unload background tabs from memory using Chromium's native `chrome.tabs.discard()` engine.
* **Custom Workspaces**: Click **"+ Create New Workspace"** to customize names, icons, and pastel themes.
