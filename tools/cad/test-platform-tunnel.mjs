// Windows client for the disposable Linux browser gate. Test cookies stay in memory.
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { renderInChromium } from "./test-platform-http.mjs";

const [host, handoff, playwright] = process.argv.slice(2);
assert.match(host ?? "", /^[A-Za-z0-9][A-Za-z0-9_.-]*@[A-Za-z0-9][A-Za-z0-9.-]*$/);
assert.match(handoff ?? "", /^\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_-]+\.json$/);
assert.ok(playwright, "Playwright index.mjs path required");
const ssh = process.platform === "win32" ? "ssh.exe" : "ssh";
const options = ["-T", "-o", "BatchMode=yes", "-o", "StrictHostKeyChecking=yes",
  "-o", "ForwardAgent=no", "-o", "ConnectTimeout=8", "-o", "ExitOnForwardFailure=yes"];

let fixture;
for (let attempt = 0; attempt < 60; attempt++) {
  const read = spawnSync(ssh, [...options, host, `test -s '${handoff}' && cat -- '${handoff}'`],
    { encoding: "utf8", timeout: 10_000, windowsHide: true });
  if (read.status === 0) {
    fixture = JSON.parse(read.stdout);
    break;
  }
  if (read.status !== 1) throw new Error("SSH failed while waiting for the browser fixture");
  await sleep(1_000);
}
assert.ok(fixture, "Browser fixture did not become ready");
const remoteOrigin = new URL(fixture.origin);
assert.equal(remoteOrigin.hostname, "127.0.0.1");
assert.equal(remoteOrigin.protocol, "https:");
assert.ok(remoteOrigin.port);

const { port } = remoteOrigin;
const forward = spawn(ssh, [...options, "-L", `127.0.0.1:${port}:127.0.0.1:${port}`, host,
  "printf 'ready\\n'; cat >/dev/null"], { stdio: ["pipe", "pipe", "ignore"], windowsHide: true });
const closed = once(forward, "close");
closed.catch(() => {});
try {
  const ready = await Promise.race([
    once(forward.stdout, "data").then(([chunk]) => chunk.toString().trim()),
    closed.then(() => "closed"),
    sleep(12_000, "timeout", { ref: false }),
  ]);
  assert.equal(ready, "ready", "SSH forwarding failed");
  const { report } = await renderInChromium(resolve(playwright), remoteOrigin.origin,
    { cookies: fixture.cookies }, fixture.model, fixture.generation, false);
  const result = JSON.stringify({ ...report, transport: "SSH loopback" });
  const write = spawnSync(ssh, [...options, host,
    `umask 077; test -f '${handoff}' && cat > '${handoff}.tmp' && mv -- '${handoff}.tmp' '${handoff}.result'`],
  { input: result, stdio: ["pipe", "ignore", "ignore"], timeout: 10_000, windowsHide: true });
  assert.equal(write.status, 0, "SSH report delivery failed");
  console.log(result);
} finally {
  forward.kill();
  await closed.catch(() => {});
}
