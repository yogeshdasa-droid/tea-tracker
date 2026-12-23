"use strict";
const { app, BrowserWindow, ipcMain, shell, Menu, Tray, Notification, nativeImage } = require("electron");
const { autoUpdater } = require("electron-updater");
const fs = require("fs"), path = require("path"), crypto = require("crypto"), QRCode = require("qrcode");
const TeaStore = require("./store.js"), phone = require("./phone-server.js"), backup = require("./backup.js");

let win;
const inData = (name) => path.join(app.getPath("userData"), name);
const tell = (what, info) => { if (win && !win.isDestroyed()) win.webContents.send(what, info); };
function writeSafely(file, text) { // write next to it, then swap, so a crash never leaves half a file
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file + ".tmp", text, "utf8");
  fs.renameSync(file + ".tmp", file);
}

// ---------- counts, diary, mixes, own teas: %APPDATA%\Tea Tracker\my-teas.json ----------
let store, rev = Date.now(), restored = "";
const backups = () => inData("backups"), today = () => new Date().toLocaleDateString("sv");
function readPatiently(file) { // another program (a virus scanner, a sync tool) can hold the file for a moment
  for (let i = 0; ; i++) try { return fs.readFileSync(file, "utf8"); } catch (err) { if (err.code === "ENOENT" || i >= 15) throw err; Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 200); }
}
function loadStore() {
  const file = inData("my-teas.json");
  try {
    const raw = JSON.parse(readPatiently(file));
    if (!raw || typeof raw !== "object") throw new SyntaxError("not our data");
    if (!raw.settings && !fs.existsSync(inData("my-teas.version-1.json"))) fs.copyFileSync(file, inData("my-teas.version-1.json"));
    store = TeaStore.clean(raw);
  } catch (err) {
    if (err.code !== "ENOENT") { try { fs.copyFileSync(file, file + ".damaged-" + Date.now()); } catch {} } // keep what is there, and go on with the newest daily copy
    const last = err.code !== "ENOENT" && backup.newest(backups()); restored = last ? last.day : "";
    store = last ? TeaStore.clean(last.data) : TeaStore.empty();
    if (last && err instanceof SyntaxError) try { writeSafely(file, JSON.stringify(store)); } catch {}
  }
}
function backupToday() { // how it was at the start of the day
  if (!Object.keys(store.teas).length && !Object.keys(store.diary).length) return;
  try { backup.daily(backups(), JSON.stringify(store), today()); } catch {}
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

// ---------- keep running next to the clock ----------
let tray = null, quitting = false;
const ownSettings = () => { let s = {}; try { s = JSON.parse(fs.readFileSync(inData("window.json"), "utf8")) || {}; } catch {} return { keepRunning: s.keepRunning !== false, told: !!s.told }; };
const saveOwn = (change) => { try { writeSafely(inData("window.json"), JSON.stringify({ ...ownSettings(), ...change })); } catch {} };
function showWindow() {
  if (!win || win.isDestroyed()) return createWindow();
  if (win.isMinimized()) win.restore();
  win.show(); win.focus();
}
function setTray() {
  if (!ownSettings().keepRunning) { if (tray) tray.destroy(); tray = null; return; }
  if (!tray) {
    tray = new Tray(nativeImage.createFromPath(path.join(__dirname, "build", "icon.png")).resize({ width: 32, height: 32, quality: "best" }));
    tray.setToolTip("Tea Tracker"); tray.on("click", showWindow);
  }
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: "Open Tea Tracker", click: showWindow },
    ...(updateState.state === "ready" ? [{ label: "Restart to update", click: () => autoUpdater.quitAndInstall(true, true) }] : []),
    { type: "separator" }, { label: "Quit", click: () => app.quit() },
  ]));
}
function closing(e) { // the X hides the window; Quit, updates and Windows shutting down really close it
  if (quitting || !tray) return;
  e.preventDefault(); win.hide();
  if (!ownSettings().told) { saveOwn({ told: true }); if (Notification.isSupported()) new Notification({ title: "Tea Tracker is still running", body: "The timer and your phone keep working. Right-click the cup next to the clock to quit.", icon: path.join(__dirname, "build", "icon.png") }).show(); }
}
ipcMain.handle("keep-running", (_e, on) => { saveOwn({ keepRunning: !!on }); setTray(); return appInfo(); });
ipcMain.handle("open-backups", () => { fs.mkdirSync(backups(), { recursive: true }); return shell.openPath(backups()); });
ipcMain.on("show", showWindow);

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
function sendUpdate(state, info = {}) { updateState = { state, ...info }; tell("update", updateState); if (tray) setTray(); }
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
const appInfo = () => ({ version: app.getVersion(), packaged: app.isPackaged, update: updateState, keepRunning: ownSettings().keepRunning, lastBackup: backup.list(backups())[0] || "", restored });
ipcMain.handle("app-info", appInfo);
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
  win.on("close", closing);
  win.on("query-session-end", () => { quitting = true; }); win.on("session-end", () => { quitting = true; });
  win.webContents.setWindowOpenHandler(({ url }) => { openOutside(url); return { action: "deny" }; });
  win.webContents.on("will-navigate", (e) => e.preventDefault());
  win.loadFile("index.html");
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on("second-instance", showWindow);
  app.on("before-quit", () => { quitting = true; });
  app.on("window-all-closed", () => app.quit());
  app.whenReady().then(async () => {
    app.setAppUserModelId("com.yogeshdasa.teatracker");
    Menu.setApplicationMenu(null);
    loadStore(); backupToday(); setInterval(backupToday, 3600 * 1000);
    if (phoneSettings().on) phoneBusy = phoneOn();
    createWindow();
    setTray();
    setupUpdates();
  });
}
