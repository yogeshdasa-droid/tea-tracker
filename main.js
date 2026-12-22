"use strict";
const { app, BrowserWindow, ipcMain, shell, Menu } = require("electron");
const { autoUpdater } = require("electron-updater");
const fs = require("fs"), path = require("path"), crypto = require("crypto"), QRCode = require("qrcode");
const TeaStore = require("./store.js"), phone = require("./phone-server.js");

let win;
const inData = (name) => path.join(app.getPath("userData"), name);
const tell = (what, info) => { if (win && !win.isDestroyed()) win.webContents.send(what, info); };
function writeSafely(file, text) { // write next to it, then swap, so a crash never leaves half a file
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file + ".tmp", text, "utf8");
  fs.renameSync(file + ".tmp", file);
}

// ---------- counts, diary, mixes, own teas: %APPDATA%\Tea Tracker\my-teas.json ----------
let store, rev = Date.now();
function loadStore() {
  const file = inData("my-teas.json");
  try {
    const raw = JSON.parse(fs.readFileSync(file, "utf8"));
    if (!raw.settings && !fs.existsSync(inData("my-teas.version-1.json"))) fs.copyFileSync(file, inData("my-teas.version-1.json"));
    store = TeaStore.clean(raw);
  } catch (err) {
    if (err.code !== "ENOENT") { try { fs.copyFileSync(file, file + ".damaged-" + Date.now()); } catch {} } // keep a copy, start empty
    store = TeaStore.empty();
  }
}
function apply(patch) {
  const next = structuredClone(store);
  if (!TeaStore.merge(next, TeaStore.clean(patch))) return false;
  writeSafely(inData("my-teas.json"), JSON.stringify(next));
  store = next; rev++;
  return true;
}
ipcMain.on("load-data", (e) => { e.returnValue = store; });
ipcMain.on("save-data", (e, patch) => { try { apply(patch); e.returnValue = true; } catch { e.returnValue = false; } });

// ---------- phone on the home Wi-Fi ----------
let server = null, phoneError = "";
const phoneSettings = () => {
  try { const p = JSON.parse(fs.readFileSync(inData("phone.json"), "utf8")); if (/^[a-f0-9]{32}$/.test(p.key) && p.port > 1023 && p.port < 65536) return p; } catch {}
  return { on: false, port: 8327, key: crypto.randomBytes(16).toString("hex") };
};
async function phoneOn() {
  const p = phoneSettings(); phoneError = "";
  if (server) return;
  try {
    server = await phone.start({ root: __dirname, port: p.port, key: p.key, getStore: () => store, getRev: () => rev, apply: (patch) => { if (apply(patch)) tell("store", store); } });
    writeSafely(inData("phone.json"), JSON.stringify({ ...p, on: true }));
  } catch (e) { phoneError = e.code === "EADDRINUSE" ? "Another program is using the same connection (port " + p.port + ")." : "Could not start: " + e.message; }
}
function phoneOff(newKey) {
  if (server) { server.close(); server.closeAllConnections(); server = null; }
  const p = phoneSettings(); writeSafely(inData("phone.json"), JSON.stringify({ ...p, on: false, key: newKey ? crypto.randomBytes(16).toString("hex") : p.key }));
}
async function phoneInfo() {
  if (!server) return { on: false, error: phoneError };
  const p = phoneSettings(), links = phone.addresses().map((ip) => `http://${ip}:${p.port}/#k=${p.key}`);
  return { on: true, links: await Promise.all(links.map(async (url) => ({ url, qr: await QRCode.toDataURL(url, { margin: 2, width: 260 }) }))) };
}
let phoneBusy = Promise.resolve();
ipcMain.handle("phone", (_e, what) => (phoneBusy = phoneBusy.catch(() => {}).then(async () => {
  if (what === "on") await phoneOn();
  if (what === "off") phoneOff(false);
  if (what === "new-key") { phoneOff(true); await phoneOn(); }
  return phoneInfo();
})));
ipcMain.handle("qr", (_e, text) => QRCode.toDataURL(String(text).slice(0, 1200), { margin: 2, width: 300, errorCorrectionLevel: "L" }));

// ---------- updates (from GitHub Releases) ----------
let updateState = { state: "idle" };
function sendUpdate(state, info = {}) { updateState = { state, ...info }; tell("update", updateState); }
const check = () => autoUpdater.checkForUpdates().catch(() => {});
function setupUpdates() {
  if (!app.isPackaged) return; // updates only work in the installed app
  autoUpdater.on("checking-for-update", () => sendUpdate("checking"));
  autoUpdater.on("update-available", (i) => sendUpdate("downloading", { version: i.version }));
  autoUpdater.on("update-not-available", () => sendUpdate("none"));
  autoUpdater.on("update-downloaded", (i) => sendUpdate("ready", { version: i.version }));
  autoUpdater.on("error", () => sendUpdate("error"));
  check();
  setInterval(() => { if (!["ready", "downloading"].includes(updateState.state)) check(); }, 4 * 3600 * 1000);
}
ipcMain.handle("app-info", () => ({ version: app.getVersion(), packaged: app.isPackaged, update: updateState }));
ipcMain.handle("check-updates", () => { if (app.isPackaged && !["ready", "downloading", "checking"].includes(updateState.state)) check(); });
ipcMain.handle("install-update", () => { if (updateState.state === "ready") autoUpdater.quitAndInstall(true, true); });
ipcMain.on("tea-ready", () => { if (win && !win.isDestroyed() && !win.isFocused()) win.flashFrame(true); });

// ---------- window ----------
const openOutside = (url) => { if (/^https:\/\//i.test(url)) shell.openExternal(url); };
function createWindow() {
  win = new BrowserWindow({
    width: 1280, height: 900, minWidth: 420, minHeight: 500, show: false, title: "Tea Tracker",
    icon: path.join(__dirname, "build", "icon.png"),
    webPreferences: { preload: path.join(__dirname, "preload.js"), contextIsolation: true, sandbox: true, backgroundThrottling: false }, // the brewing timer must be on time when minimised
  });
  win.once("ready-to-show", () => win.show());
  win.on("focus", () => win.flashFrame(false));
  win.webContents.setWindowOpenHandler(({ url }) => { openOutside(url); return { action: "deny" }; });
  win.webContents.on("will-navigate", (e) => e.preventDefault());
  win.loadFile("index.html");
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on("second-instance", () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.on("window-all-closed", () => app.quit());
  app.whenReady().then(async () => {
    app.setAppUserModelId("com.yogeshdasa.teatracker");
    Menu.setApplicationMenu(null);
    loadStore();
    if (phoneSettings().on) phoneBusy = phoneOn();
    createWindow();
    setupUpdates();
  });
}
