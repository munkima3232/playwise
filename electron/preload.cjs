const { contextBridge, ipcRenderer, webUtils } = require("electron");

contextBridge.exposeInMainWorld("playwise", {
  remuxToMp4: (inputPath) => ipcRenderer.invoke("remux-to-mp4", inputPath),
  getPathForFile: (file) => webUtils.getPathForFile(file),
});
