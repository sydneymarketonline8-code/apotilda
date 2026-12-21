/**
 * Temporary public link to the site running on this machine (D52).
 *
 *   npm run share                     # localhost.run over SSH, then cloudflared
 *   npm run share -- --cloudflared    # cloudflared only
 *   npm run share -- --localtunnel    # localtunnel only
 *
 * The link lives only as long as this process: Ctrl-C ends it, and so does
 * closing the terminal, losing the network or letting the laptop sleep. Nothing
 * is deployed and nothing on Vercel or Railway is touched — visitors reach the
 * development servers and the local demo database on this machine.
 *
 * The default client is **localhost.run**, reached with the `ssh` that Windows,
 * macOS and Linux already ship: no binary to download, no account. cloudflared
 * gives a tidier hostname but, run through `npx`, first downloads a binary from
 * GitHub, which some networks refuse; localtunnel needs its own control server,
 * which some networks also refuse. Hence three clients and a fallback.
 *
 * Both apps are started twice on purpose. A tunnel hands out its hostname only
 * once something answers on the port, while the apps need that hostname at
 * startup — canonical links, cookies and the Server Action origin check (D50)
 * are all derived from it. So: start the apps, open the tunnel, then restart the
 * apps with the hostname the visitor will use.
 */
import { spawn, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";

if (existsSync(".env")) process.loadEnvFile(".env");

const PORT = 3100;
const win = process.platform === "win32";
const FIRST_TRY_MS = 45_000;
const LAST_TRY_MS = 90_000;

/** Children by role, so the apps can be restarted without disturbing the tunnel. */
const kids = { tunnel: null, shop: null, care: null };
let shuttingDown = false;
let onTrial = null;

/** Ends a child and everything it started; on Windows `kill()` reaches only the shell. */
function kill(c) {
  if (!c || c.exitCode !== null) return;
  if (win && c.pid) spawnSync("taskkill", ["/pid", String(c.pid), "/T", "/F"], { stdio: "ignore" });
  else c.kill();
}

function stopAll(code = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  for (const c of Object.values(kids)) kill(c);
  setTimeout(() => process.exit(code), 500);
}
for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => stopAll(0));

function run(role, name, command, args, env) {
  const c = spawn(command, args, { stdio: ["ignore", "pipe", "pipe"], shell: win, env: { ...process.env, ...env } });
  const prefix = (chunk) =>
    chunk
      .toString()
      .split(/\r?\n/)
      .filter(Boolean)
      .map((l) => `[${name}] ${l}`)
      .join("\n") + "\n";
  c.stdout.on("data", (x) => process.stdout.write(prefix(x)));
  c.stderr.on("data", (x) => process.stderr.write(prefix(x)));
  c.on("exit", (code) => {
    if (c === onTrial || c !== kids[role]) return; // failed a client trial, or replaced by a restart
    console.log(`[${name}] exited with ${code}`);
    stopAll(code ?? 0);
  });
  kids[role] = c;
  return c;
}

const startApps = (env) => {
  run("shop", "shop", win ? "npm.cmd" : "npm", ["run", "dev", "-w", "@app/shop"], env);
  run("care", "care", win ? "npm.cmd" : "npm", ["run", "dev", "-w", "@app/care"], env);
};

async function waitForShop(ms = 180_000) {
  const until = Date.now() + ms;
  while (Date.now() < until) {
    const ok = await fetch(`http://localhost:${PORT}/robots.txt`)
      .then((r) => r.ok)
      .catch(() => false);
    if (ok) return true;
    await new Promise((r) => setTimeout(r, 2000));
  }
  throw new Error(`the shop did not answer on port ${PORT}`);
}

const CLIENTS = {
  /** No download: the ssh client that ships with the operating system. */
  lhr: () => ({
    label: "localhost.run (ssh)",
    command: "ssh",
    args: ["-T", "-o", "StrictHostKeyChecking=accept-new", "-o", "ConnectTimeout=20", "-o", "ServerAliveInterval=30", "-o", "ExitOnForwardFailure=yes", "-R", `80:localhost:${PORT}`, "nokey@localhost.run"],
    pattern: /https:\/\/[a-z0-9][a-z0-9.-]*\.lhr\.life/i,
  }),
  cloudflared: () => {
    const args = ["tunnel", "--url", `http://localhost:${PORT}`, "--no-autoupdate"];
    const onPath = spawnSync(win ? "where" : "which", ["cloudflared"], { shell: win }).status === 0;
    return {
      label: onPath ? "cloudflared" : "cloudflared (via npx, downloads a binary on first run)",
      command: onPath ? "cloudflared" : "npx",
      args: onPath ? args : ["--yes", "cloudflared", ...args],
      pattern: /https:\/\/[a-z0-9-]+\.trycloudflare\.com/i,
    };
  },
  localtunnel: () => ({
    label: "localtunnel",
    command: "npx",
    args: ["--yes", "localtunnel", "--port", String(PORT)],
    pattern: /https:\/\/[a-z0-9-]+\.loca\.lt/i,
  }),
};

/** Runs one client and resolves with its public URL, or rejects when it fails its trial. */
function tryClient(make, waitMs) {
  const client = make();
  console.log(`tunnel client: ${client.label}`);
  return new Promise((resolve, reject) => {
    const c = run("tunnel", "tunnel", client.command, client.args);
    onTrial = c;
    const give = (fn, value) => {
      clearTimeout(timer);
      onTrial = null;
      fn(value);
    };
    const timer = setTimeout(() => {
      kill(c);
      give(reject, new Error(`${client.label} reported no URL within ${Math.round(waitMs / 1000)} s`));
    }, waitMs);
    c.on("exit", (code) => code !== 0 && give(reject, new Error(`${client.label} exited with ${code}`)));
    const watch = (chunk) => {
      const m = client.pattern.exec(chunk.toString());
      if (m) give(resolve, m[0]);
    };
    c.stdout.on("data", watch);
    c.stderr.on("data", watch);
  });
}

async function openTunnel() {
  const only = ["localtunnel", "cloudflared", "lhr"].find((k) => process.argv.includes(`--${k === "lhr" ? "localhost-run" : k}`));
  if (only) return tryClient(CLIENTS[only], LAST_TRY_MS);
  try {
    return await tryClient(CLIENTS.lhr, FIRST_TRY_MS);
  } catch (e) {
    console.log(`share: ${e.message} — trying cloudflared`);
    return tryClient(CLIENTS.cloudflared, LAST_TRY_MS);
  }
}

// 1. the apps, so the tunnel has something to answer with
startApps({ CARE_INTERNAL_URL: "http://localhost:3101", SHOP_INTERNAL_URL: `http://localhost:${PORT}` });
await waitForShop().catch((e) => {
  console.error(`share: ${e.message}`);
  stopAll(1);
});

// 2. the tunnel
const url = await openTunnel().catch((e) => {
  console.error(`share: ${e.message}. No tunnel client worked here.`);
  stopAll(1);
  return null;
});
if (!url) process.exit(1);

// 3. the apps again, this time knowing the address visitors use
const host = url.replace(/^https:\/\//, "");
console.log(`share: restarting both apps on ${host}`);
kill(kids.shop);
kill(kids.care);
startApps({ SHOP_URL: url, CARE_URL: url, DOMAIN: host, CARE_INTERNAL_URL: "http://localhost:3101", SHOP_INTERNAL_URL: `http://localhost:${PORT}` });
await waitForShop(120_000).catch(() => console.log("share: the shop is still compiling; the link works as soon as it answers"));

console.log("");
console.log(`  Shareable link:  ${url}`);
if (host.endsWith(".lhr.life")) console.log("  Free localhost.run tunnels are bandwidth-limited and the hostname rotates after a while.");
if (host.endsWith(".loca.lt")) console.log("  First-time visitors are asked for a password: this machine's public IP.");
console.log("");
console.log("  It serves the apps on this machine with the local demo database.");
console.log("  The first request to each page compiles it, so it can take a few seconds.");
console.log("  Ctrl-C ends the link; so does sleep, a lost network or closing this window.");
console.log("");
