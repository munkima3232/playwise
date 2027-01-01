const { contextBridge, ipcRenderer, webUtils } = require("electron");

contextBridge.exposeInMainWorld("playwise", {
  remuxToMp4: (inputPath) => ipcRenderer.invoke("remux-to-mp4", inputPath),
  getPathForFile: (file) => webUtils.getPathForFile(file),
  minimize: () => ipcRenderer.send("win-minimize"),
  maximize: () => ipcRenderer.send("win-maximize"),
  close: () => ipcRenderer.send("win-close"),
  onOpenFile: (cb) => ipcRenderer.on("open-file", (_e, path) => cb(path)),
  renameFile: (oldPath, newFileName) => ipcRenderer.invoke("rename-file", oldPath, newFileName),
  deleteFile: (filePath) => ipcRenderer.invoke("delete-file", filePath),
});
