// Starts both production builds. Requires real providers: the mocks refuse to run with NODE_ENV=production.
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";

// A root .env (see .env.example) is passed to both apps.
if (existsSync(".env")) process.loadEnvFile(".env");

const procs = ["@app/shop", "@app/care"].map((w) => spawn(process.platform === "win32" ? "npm.cmd" : "npm", ["run", "start", "-w", w], { stdio: "inherit", shell: process.platform === "win32" }));
for (const p of procs) p.on("exit", (code) => {
  procs.forEach((q) => q.exitCode === null && q.kill());
  process.exit(code ?? 0);
});
