import { spawn } from "child_process";
import fs from "fs";
import path from "path";

const root = "C:\\Users\\Bliad\\Documents\\GitHub\\Jastiper-Tracker";
const botDir = path.join(root, "telegram-bot");

const out = fs.openSync(path.join(botDir, "telegram-bot.log"), "a");
const err = fs.openSync(path.join(botDir, "telegram-bot.err.log"), "a");

const child = spawn(
  process.execPath,
  [path.join(botDir, "node_modules", "tsx", "dist", "cli.mjs"), path.join(botDir, "src", "index.ts")],
  { cwd: botDir, stdio: ["ignore", out, err] }
);

child.on("exit", (code, signal) => {
  fs.appendFileSync(path.join(botDir, "telegram-bot.log"), `\n[launcher] bot exit code=${code} signal=${signal}\n`);
  process.exit(code ?? 0);
});
