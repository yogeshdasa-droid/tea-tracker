"use strict";
const { app, BrowserWindow, ipcMain, shell, Menu, Tray, Notification, nativeImage, screen, session } = require("electron");
const { autoUpdater } = require("electron-updater");
const fs = require("fs"), path = require("path"), crypto = require("crypto"), QRCode = require("qrcode");
const phone = require("./phone-server.js"), backup = require("./backup.js"), { openData, writeSafely } = require("./data-file.js");

/* Only the installed app touches the real data. "npm start" has its own folder, and the tests bring theirs. */
const testData = process.env.TEA_TRACKER_DATA;
if (testData) app.setPath("userData", path.resolve(testData));
else if (!app.isPackaged) app.setPath("userData", path.join(app.getPath("appData"), "Tea Tracker (development)"));

/** @type {import("electron").BrowserWindow | undefined} */
let win;
const inData = (name) => path.join(app.getPath("userData"), name);
const tell = (what, info) => { if (win && !win.isDestroyed()) win.webContents.send(what, info); };

// ---------- counts, diary, mixes, own teas: %APPDATA%\Tea Tracker\my-teas.json ----------
const backups = () => inData("backups"), today = () => new Date().toLocaleDateString("sv");
const data = openData({ file: inData("my-teas.json"), backups: backups(), onChange: (store) => tell("store", store), onSaving: (ok) => tell("saving", ok) });
const backupToday = () => data.dailyCopy(today()); // how it was at the start of the day
ipcMain.on("load-data", (e) => { e.returnValue = data.store; });
ipcMain.on("save-data", (e, patch) => { try { e.returnValue = data.apply(patch).saved; } catch { e.returnValue = false; } });
ipcMain.handle("safety-copy", () => data.safetyCopy());

// ---------- keep running next to the clock ----------
let tray = null, quitting = false;
const ownSettings = () => { let s = {}; try { s = JSON.parse(fs.readFileSync(inData("window.json"), "utf8")) || {}; } catch {} return { keepRunning: s.keepRunning !== false, told: !!s.told, place: s.place || null }; };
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
  keepPlace();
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
    server = await phone.start({ root: __dirname, port: p.port, key: p.key, getStore: () => data.store, getRev: () => data.rev, apply: (patch) => { const { changed, saved } = data.apply(patch); if (changed) tell("store", data.store); if (!saved) throw new Error("not on the disk yet"); } });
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
let phoneBusy = /** @type {Promise<any>} */ (Promise.resolve());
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
  if (!app.isPackaged || testData) return; // updates only work in the installed app
  autoUpdater.on("checking-for-update", () => sendUpdate("checking"));
  autoUpdater.on("update-available", (i) => sendUpdate("downloading", { version: i.version }));
  autoUpdater.on("update-not-available", () => sendUpdate("none"));
  autoUpdater.on("update-downloaded", (i) => sendUpdate("ready", { version: i.version }));
  autoUpdater.on("error", () => sendUpdate("error"));
  check();
  setInterval(() => { if (!["ready", "downloading"].includes(updateState.state)) check(); }, 4 * 3600 * 1000);
}
const appInfo = () => ({ version: app.getVersion(), packaged: app.isPackaged, update: updateState, keepRunning: ownSettings().keepRunning, lastBackup: backup.list(backups())[0] || "", restored: data.restored, saving: !data.waiting });
ipcMain.handle("app-info", appInfo);
ipcMain.handle("check-updates", () => { if (app.isPackaged && !["ready", "downloading", "checking"].includes(updateState.state)) check(); });
ipcMain.handle("install-update", () => { if (updateState.state === "ready") autoUpdater.quitAndInstall(true, true); });
ipcMain.on("tea-ready", () => { if (win && !win.isDestroyed() && !win.isFocused()) win.flashFrame(true); });

// ---------- window ----------
/* The window comes back where it was, unless that screen is gone. */
function lastPlace() {
  const p = ownSettings().place, room = screen.getPrimaryDisplay().workArea, usual = { width: Math.min(1480, room.width - 40), height: Math.min(960, room.height - 40) };
  if (!p || ![p.x, p.y, p.width, p.height].every(Number.isInteger) || p.width < 420 || p.height < 500) return { bounds: usual, max: false };
  const seen = screen.getAllDisplays().some(({ workArea: a }) => p.x < a.x + a.width - 100 && p.x + p.width > a.x + 100 && p.y >= a.y - 10 && p.y < a.y + a.height - 60);
  return { bounds: seen ? { x: p.x, y: p.y, width: p.width, height: p.height } : usual, max: !!p.max };
}
function keepPlace() { if (win && !win.isDestroyed()) saveOwn({ place: { ...win.getNormalBounds(), max: win.isMaximized() } }); }
/* Without a menu bar the usual zoom keys do nothing, so they are here. */
function zoomKeys(e, key) {
  if (key.type !== "keyDown" || !key.control || key.alt) return;
  const now = win.webContents.getZoomLevel(), to = ["+", "="].includes(key.key) ? now + .5 : key.key === "-" ? now - .5 : key.key === "0" ? 0 : null;
  if (to === null) return;
  e.preventDefault(); win.webContents.setZoomLevel(Math.min(4, Math.max(-2, to)));
}
const openOutside = (url) => { if (/^https:\/\//i.test(url)) shell.openExternal(url); };
function createWindow() {
  const { bounds, max } = lastPlace();
  win = new BrowserWindow({
    ...bounds, minWidth: 420, minHeight: 500, show: false, title: "Tea Tracker",
    icon: path.join(__dirname, "build", "icon.png"),
    webPreferences: { preload: path.join(__dirname, "preload.js"), contextIsolation: true, sandbox: true, backgroundThrottling: false }, // the brewing timer must be on time when minimised
  });
  win.once("ready-to-show", () => { if (max) win.maximize(); win.show(); });
  win.on("focus", () => win.flashFrame(false));
  win.on("close", closing);
  win.on("query-session-end", () => { quitting = true; }); win.on("session-end", () => { quitting = true; });
  win.webContents.on("before-input-event", zoomKeys);
  win.webContents.setWindowOpenHandler(({ url }) => { openOutside(url); return { action: "deny" }; });
  win.webContents.on("will-navigate", (e) => e.preventDefault());
  win.loadFile(path.join(__dirname, "index.html"));
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on("second-instance", showWindow);
  app.on("before-quit", () => { quitting = true; });
  app.on("will-quit", () => data.flush());
  app.on("window-all-closed", () => app.quit());
  app.whenReady().then(async () => {
    app.setAppUserModelId("com.yogeshdasa.teatracker");
    Menu.setApplicationMenu(null);
    const wanted = ["notifications", "clipboard-sanitized-write"]; // the app needs nothing else, so nothing else is given
    session.defaultSession.setPermissionRequestHandler((_c, what, answer) => answer(wanted.includes(what)));
    session.defaultSession.setPermissionCheckHandler((_c, what) => wanted.includes(what));
    data.load(); backupToday(); setInterval(backupToday, 3600 * 1000);
    if (phoneSettings().on) phoneBusy = phoneOn();
    createWindow();
    setTray();
    setupUpdates();
  });
}
