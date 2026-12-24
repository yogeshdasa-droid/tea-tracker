const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("desktop", {
  load: () => ipcRenderer.sendSync("load-data"),
  save: (patch) => ipcRenderer.sendSync("save-data", patch),
  onStore: (fn) => ipcRenderer.on("store", (_e, store) => fn(store)),
  onSaving: (fn) => ipcRenderer.on("saving", (_e, ok) => fn(ok)),
  safetyCopy: () => ipcRenderer.invoke("safety-copy"),
  phone: (what) => ipcRenderer.invoke("phone", what),
  qr: (text) => ipcRenderer.invoke("qr", text),
  teaReady: () => ipcRenderer.send("tea-ready"),
  info: () => ipcRenderer.invoke("app-info"),
  checkUpdates: () => ipcRenderer.invoke("check-updates"),
  keepRunning: (on) => ipcRenderer.invoke("keep-running", on),
  openBackups: () => ipcRenderer.invoke("open-backups"),
  show: () => ipcRenderer.send("show"),
  installUpdate: () => ipcRenderer.invoke("install-update"),
  onUpdate: (fn) => ipcRenderer.on("update", (_e, info) => fn(info)),
});
