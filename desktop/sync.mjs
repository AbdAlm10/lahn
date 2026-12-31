// Collects what the app needs into bundle/: the exported web app and the YouTube client.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const here = path.dirname(fileURLToPath(import.meta.url));
const app = path.join(here, "..", "app");
const out = path.join(here, "bundle");
if (!fs.existsSync(path.join(app, "dist", "index.html"))) throw new Error("app/dist missing: run `npm run build` here");
fs.rmSync(out, { recursive: true, force: true });
fs.cpSync(path.join(app, "dist"), path.join(out, "web"), { recursive: true });
fs.cpSync(path.join(app, "src", "yt"), path.join(out, "yt"), { recursive: true });
