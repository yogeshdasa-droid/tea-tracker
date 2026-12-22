const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("desktop", {
  load: () => ipcRenderer.sendSync("load-data"),
  save: (text) => ipcRenderer.sendSync("save-data", text),
  info: () => ipcRenderer.invoke("app-info"),
  checkUpdates: () => ipcRenderer.invoke("check-updates"),
  installUpdate: () => ipcRenderer.invoke("install-update"),
  onUpdate: (fn) => ipcRenderer.on("update", (_e, info) => fn(info)),
});
