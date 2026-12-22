"use strict";
const { app, BrowserWindow, ipcMain, shell, Menu } = require("electron");
const { autoUpdater } = require("electron-updater");
const fs = require("fs"), path = require("path");

let win;
// ---------- your counts, ratings and notes: %APPDATA%\Tea Tracker\my-teas.json ----------
const dataFile = () => path.join(app.getPath("userData"), "my-teas.json");
ipcMain.on("load-data", (e) => {
  let text = null;
  try {
    text = fs.readFileSync(dataFile(), "utf8");
    JSON.parse(text);
  } catch (err) {
    if (err.code !== "ENOENT") { // damaged file: keep a copy, start empty
      try { fs.copyFileSync(dataFile(), dataFile() + ".damaged-" + Date.now()); } catch {}
    }
    text = null;
  }
  e.returnValue = text;
});
ipcMain.on("save-data", (e, text) => {
  try {
    JSON.parse(text);
    fs.mkdirSync(path.dirname(dataFile()), { recursive: true });
    fs.writeFileSync(dataFile() + ".tmp", text, "utf8"); // write next to it, then swap, so a crash never leaves half a file
    fs.renameSync(dataFile() + ".tmp", dataFile());
    e.returnValue = true;
  } catch { e.returnValue = false; }
});

// ---------- updates (from GitHub Releases) ----------
let updateState = { state: "idle" };
function sendUpdate(state, info = {}) {
  updateState = { state, ...info };
  if (win && !win.isDestroyed()) win.webContents.send("update", updateState);
}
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

// ---------- window ----------
const openOutside = (url) => { if (/^https:\/\//i.test(url)) shell.openExternal(url); };
function createWindow() {
  win = new BrowserWindow({
    width: 1280, height: 900, minWidth: 420, minHeight: 500, show: false, title: "Tea Tracker",
    icon: path.join(__dirname, "build", "icon.png"),
    webPreferences: { preload: path.join(__dirname, "preload.js"), contextIsolation: true, sandbox: true },
  });
  win.once("ready-to-show", () => win.show());
  win.webContents.setWindowOpenHandler(({ url }) => { openOutside(url); return { action: "deny" }; });
  win.webContents.on("will-navigate", (e) => e.preventDefault());
  win.loadFile("index.html");
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on("second-instance", () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.on("window-all-closed", () => app.quit());
  app.whenReady().then(() => {
    app.setAppUserModelId("com.yogeshdasa.teatracker");
    Menu.setApplicationMenu(null);
    createWindow();
    setupUpdates();
  });
}
