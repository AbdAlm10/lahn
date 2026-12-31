// صدى in the browser, on this device:  npm run web
//   PORT=4747   another port
//   HOST=0.0.0.0 KEY=secret   also reachable from a phone on the same Wi-Fi
import path from "node:path";
import os from "node:os";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import ffmpeg from "ffmpeg-static";
import * as yt from "./bundle/yt/yt.js";
import { createEngine } from "./engine.js";
import { serveLocal } from "./local.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const host = process.env.HOST || "127.0.0.1";
const port = Number(process.env.PORT || 4747);
const shared = host !== "127.0.0.1";
const windows = process.platform === "win32";

const handle = createEngine({
  yt, ffmpeg,
  webDir: path.join(here, "bundle", "web"),
  // Shared on the network: files belong on the phone that asked, not on this computer.
  saveDir: shared ? "" : path.join(os.homedir(), "Downloads", "صدى"),
  key: process.env.KEY || "",
  reveal: (file) => (windows ? spawn("explorer.exe", [`/select,"${file}"`], { windowsVerbatimArguments: true }) : spawn("xdg-open", [path.dirname(file)])),
});

const open = (url) => {
  if (process.env.NO_OPEN) return;
  const [cmd, args] = windows ? ["cmd", ["/c", "start", "", url]] : process.platform === "darwin" ? ["open", [url]] : ["xdg-open", [url]];
  spawn(cmd, args, { stdio: "ignore", detached: true }).on("error", () => {}).unref();
};

try {
  const { url } = await serveLocal(handle, { host, port });
  console.log(`صدى: ${url}`);
  open(url);
} catch (e) {
  if (e.code !== "EADDRINUSE") throw e;
  console.log("صدى مفتوح أصلًا، أو المنفذ مشغول.");
  open(`http://localhost:${port}`);
}
