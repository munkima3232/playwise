const { app, BrowserWindow, ipcMain } = require("electron");
const path = require("path");
const fs = require("fs");
const { execFile } = require("child_process");

const isDev = !app.isPackaged;

// Extract a file path passed via CLI (e.g. from "Open With")
function getFileArg(argv) {
  const args = argv.slice(1);
  for (const a of args) {
    if (!a) continue;
    if (a.startsWith("-")) continue;
    if (a === ".") continue;
    // ignore the app path itself
    if (a.endsWith("electron") || a.endsWith("playwise")) continue;
    return a;
  }
  return null;
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 800,
    minHeight: 560,
    backgroundColor: "#141416",
    autoHideMenuBar: true,
    frame: false,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  const sendFileArg = () => {
    const fileArg = getFileArg(process.argv);
    if (fileArg && fs.existsSync(fileArg)) {
      win.webContents.send("open-file", fileArg);
    }
  };

  if (isDev) {
    win.loadURL("http://localhost:5173/");
  } else {
    win.loadFile(path.join(__dirname, "..", "dist", "index.html"));
  }

  win.webContents.once("did-finish-load", sendFileArg);
}

// --- Lossless MKV -> MP4 remux via system ffmpeg ---
const cacheDir = path.join(app.getPath("userData"), "remux-cache");

ipcMain.handle("remux-to-mp4", async (_event, inputPath) => {
  if (!fs.existsSync(inputPath)) {
    throw new Error("File not found: " + inputPath);
  }

  if (!fs.existsSync(cacheDir)) {
    fs.mkdirSync(cacheDir, { recursive: true });
  }

  const stat = fs.statSync(inputPath);
  const cacheKey = `${path.basename(inputPath).replace(/[#%?]/g, "_")}-${stat.size}-v2.mp4`;
  const outPath = path.join(cacheDir, cacheKey);
  const partPath = `${outPath}.part.mp4`;

  if (fs.existsSync(outPath)) {
    return outPath; // already cached
  }

  // 1. Probe the video codec to decide copy vs transcode
  const probeCodec = () =>
    new Promise((resolve) => {
      execFile(
        "ffprobe",
        [
          "-v", "error",
          "-select_streams", "v:0",
          "-show_entries", "stream=codec_name",
          "-of", "default=noprint_wrappers=1:nokey=1",
          inputPath,
        ],
        { maxBuffer: 1024 * 1024 },
        (err, stdout) => {
          if (err) return resolve("");
          resolve(String(stdout).trim().toLowerCase());
        }
      );
    });

  return probeCodec().then((codec) => {
    const needsH264 = codec === "hevc" || codec === "h265";

    return new Promise((resolve, reject) => {
      const args = needsH264
        ? [
            "-y",
            "-i", inputPath,
            "-c:v", "libx264",
            "-preset", "veryfast",
            "-crf", "20",
            "-pix_fmt", "yuv420p",
            "-c:a", "aac", "-ac", "2", "-b:a", "192k",
            "-movflags", "+faststart",
            partPath,
          ]
        : [
            "-y",
            "-i", inputPath,
            "-c:v", "copy",
            "-c:a", "aac", "-ac", "2", "-b:a", "192k",
            "-movflags", "+faststart",
            partPath,
          ];

      execFile("ffmpeg", args, { maxBuffer: 10 * 1024 * 1024 }, (err) => {
        if (err) {
          fs.rmSync(partPath, { force: true });
          reject(new Error("ffmpeg failed: " + err.message));
        } else {
          fs.renameSync(partPath, outPath);
          resolve(outPath);
        }
      });
    });
  });
});

ipcMain.on("win-minimize", (e) => {
  const win = BrowserWindow.fromWebContents(e.sender);
  win?.minimize();
});
ipcMain.on("win-maximize", (e) => {
  const win = BrowserWindow.fromWebContents(e.sender);
  if (!win) return;
  if (win.isMaximized()) win.unmaximize();
  else win.maximize();
});
ipcMain.on("win-close", (e) => {
  const win = BrowserWindow.fromWebContents(e.sender);
  win?.close();
});

ipcMain.handle("rename-file", async (_event, oldPath, newFileName) => {
  try {
    if (!oldPath || !newFileName) {
      return { ok: false, error: "Missing arguments" };
    }
    // Basic validation of newFileName
    if (typeof newFileName !== "string") {
      return { ok: false, error: "Invalid file name" };
    }
    if (newFileName.includes("/") || newFileName.includes("\0")) {
      return { ok: false, error: "Name contains invalid characters" };
    }
    if (!fs.existsSync(oldPath)) {
      return { ok: false, error: "Source file not found" };
    }
    const dir = path.dirname(oldPath);
    const newPath = path.join(dir, newFileName);
    if (newPath === oldPath) {
      return { ok: true, newPath };
    }
    if (fs.existsSync(newPath)) {
      return { ok: false, error: "A file with that name already exists" };
    }
    fs.renameSync(oldPath, newPath);
    return { ok: true, newPath };
  } catch (err) {
    return { ok: false, error: err && err.message ? err.message : String(err) };
  }
});

ipcMain.handle("delete-file", async (_event, filePath) => {
  try {
    if (!filePath || typeof filePath !== "string") {
      return { ok: false, error: "Invalid path" };
    }
    if (!path.isAbsolute(filePath)) {
      return { ok: false, error: "Full file path unknown" };
    }
    if (!fs.existsSync(filePath)) return { ok: true };
    await require("electron").shell.trashItem(filePath);
    return { ok: true };
  } catch (err) {
    if (err && err.code === "ENOENT") {
      // Already gone — treat as success so the UI can prune stale entries.
      return { ok: true };
    }
    return { ok: false, error: err && err.message ? err.message : String(err) };
  }
});

app.whenReady().then(() => {
  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
