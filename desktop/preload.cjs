const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("sadaDesktop", { openInBrowser: () => ipcRenderer.invoke("open-in-browser") });
