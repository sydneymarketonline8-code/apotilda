// Starts both apps in development mode. Open http://localhost:3100 (the shop proxies the care paths).
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";

// A root .env (see .env.example) is passed to both apps.
if (existsSync(".env")) process.loadEnvFile(".env");

const procs = [
  ["shop", ["run", "dev", "-w", "@app/shop"]],
  ["care", ["run", "dev", "-w", "@app/care"]],
].map(([name, args]) => {
  const p = spawn(process.platform === "win32" ? "npm.cmd" : "npm", args, { stdio: ["ignore", "pipe", "pipe"], shell: process.platform === "win32" });
  const prefix = (chunk) => chunk.toString().split(/\r?\n/).filter(Boolean).map((l) => `[${name}] ${l}`).join("\n") + "\n";
  p.stdout.on("data", (c) => process.stdout.write(prefix(c)));
  p.stderr.on("data", (c) => process.stderr.write(prefix(c)));
  p.on("exit", (code) => {
    console.log(`[${name}] exited with ${code}`);
    for (const q of procs) if (q !== p && q.exitCode === null) q.kill();
    process.exit(code ?? 0);
  });
  return p;
});

for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => procs.forEach((p) => p.kill()));
console.log("Shop: http://localhost:3100  (customer account, checkout and /team run through the same host)");
