// صدى for Windows. The page is served from memory under sada://app/, by the engine in
// this same process: nothing listens on the network.
import { app, BrowserWindow, protocol, shell, ipcMain, Menu } from "electron";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import * as yt from "./bundle/yt/yt.js";
import { createEngine } from "./engine.js";
import { serveLocal } from "./local.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const ORIGIN = "sada://app";

protocol.registerSchemesAsPrivileged([
  { scheme: "sada", privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, codeCache: true } },
]);
app.setName("صدى");
app.setPath("userData", path.join(app.getPath("appData"), "Sada"));
app.setAppUserModelId("app.sada");

let win;
let local; // the browser version, started only when asked for
let handle;

const boundsFile = () => path.join(app.getPath("userData"), "window.json");
function readBounds() {
  try {
    return JSON.parse(fs.readFileSync(boundsFile(), "utf8"));
  } catch {
    return { width: 1360, height: 860 };
  }
}

function createWindow() {
  const { maximized, ...bounds } = readBounds();
  win = new BrowserWindow({
    ...bounds, minWidth: 420, minHeight: 600, show: false,
    title: "صدى", backgroundColor: "#08080a", icon: path.join(here, "icon.png"),
    titleBarStyle: "hidden",
    titleBarOverlay: { color: "#00000000", symbolColor: "#ece9e4", height: 44 },
    webPreferences: { preload: path.join(here, "preload.cjs"), autoplayPolicy: "no-user-gesture-required", backgroundThrottling: false },
  });
  if (maximized) win.maximize();
  win.once("ready-to-show", () => win.show());
  win.on("close", () => {
    try {
      fs.writeFileSync(boundsFile(), JSON.stringify({ ...win.getNormalBounds(), maximized: win.isMaximized() }));
    } catch {}
  });
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith("https://")) shell.openExternal(url);
    return { action: "deny" };
  });
  win.webContents.on("will-navigate", (e, url) => {
    if (!url.startsWith(`${ORIGIN}/`)) e.preventDefault();
  });
  win.loadURL(`${ORIGIN}/`);
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on("second-instance", () => {
    if (win?.isMinimized()) win.restore();
    win?.focus();
  });
  app.on("window-all-closed", () => app.quit());

  app.whenReady().then(async () => {
    Menu.setApplicationMenu(app.isPackaged ? null : Menu.getApplicationMenu());
    handle = createEngine({
      yt,
      webDir: path.join(here, "bundle", "web"),
      ffmpeg: app.isPackaged ? path.join(process.resourcesPath, "ffmpeg.exe") : (await import("ffmpeg-static")).default,
      saveDir: path.join(app.getPath("downloads"), "صدى"),
      reveal: (file) => shell.showItemInFolder(file),
    });
    protocol.handle("sada", (req) => (new URL(req.url).host === "app" ? handle(req) : new Response(null, { status: 404 })));
    ipcMain.handle("open-in-browser", async () => {
      local ??= await serveLocal(handle).catch(() => serveLocal(handle, { port: 0 }));
      await shell.openExternal(local.url);
      return local.url;
    });
    createWindow();
  });
}
