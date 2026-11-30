// Invoked by the pinned Core API 0.5 fixture after its native Luma commits.
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { readFile, unlink, writeFile } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";
import { pathToFileURL } from "node:url";

const project = "/api/project/v1/";
const requestId = () => randomUUID().replaceAll("-", "");

async function openClient(origin, credentials, LivingIrClient) {
  const sdk = new LivingIrClient(origin);
  await sdk.login(credentials.username, credentials.password);
  await sdk.projectSession();
  return sdk;
}

async function rawProject(origin, credentials) {
  const login = await fetch(origin + "/auth/login", {
    method: "POST",
    headers: { Origin: origin, "Content-Type": "application/json" },
    body: JSON.stringify(credentials),
  });
  assert.equal(login.status, 200, "test owner login");
  await login.arrayBuffer();
  const cookie = login.headers.getSetCookie().map(header => header.split(";", 1)[0]);
  const csrf = cookie.find(pair => pair.startsWith("__Host-living_ir_csrf="));
  assert.ok(csrf, "test owner CSRF cookie");
  return async (path, body, incarnation) => {
    const response = await fetch(origin + path, {
      method: "POST",
      headers: {
        Origin: origin,
        Cookie: cookie.join("; "),
        "Content-Type": "application/json",
        "X-LivingIR-CSRF": csrf.slice(csrf.indexOf("=") + 1),
        "X-LivingIR-Incarnation": incarnation,
      },
      body: JSON.stringify(body),
    });
    const value = response.headers.get("content-type")?.startsWith("application/json")
      ? await response.json()
      : (await response.text(), null);
    return { status: response.status, value };
  };
}

function identity(state) {
  const model = state.model;
  return {
    document: model.document_id,
    revision: model.revision,
    definition: model.definition_hash,
    features: model.extrudes.map(feature => feature.id),
  };
}

async function nativeMesh(sdk, revision) {
  await sdk.rebuild({ revision });
  for (let attempt = 0; attempt < 300; attempt++) {
    const state = await sdk.state();
    assert.equal(state.model.revision, revision);
    assert.ok(!["Failed", "Cancelled", "Empty"].includes(state.phase), "Core mesh build failed");
    if (state.phase === "Ready" && state.mesh_revision === revision
      && state.mesh_generation === state.generation) {
      assert.ok(state.triangles > 0 && state.vertices > 0);
      const mesh = await sdk.mesh(state.mesh_generation);
      const bytes = await new Response(mesh.stream).arrayBuffer();
      const packet = Buffer.from(bytes);
      assert.equal(packet.toString("ascii", 0, 8), "LIRVIEW1");
      assert.equal(packet.readUInt32LE(8), 1);
      const header = packet.readUInt32LE(12);
      assert.equal(header, 80);
      assert.equal(packet.readBigUInt64LE(16), BigInt(state.mesh_generation));
      assert.equal(packet.readBigUInt64LE(24), BigInt(revision));
      assert.equal(packet.readUInt32LE(32), state.vertices);
      assert.equal(packet.readUInt32LE(36), state.triangles);
      assert.equal(packet.readUInt32LE(72), packet.length - header);
      assert.equal(packet.length - header, state.vertices * 24 + state.triangles * 12);
      return { revision, triangles: state.triangles, vertices: state.vertices, bytes: packet.length,
        generation: state.mesh_generation,
        geometry_sha256: createHash("sha256").update(packet.subarray(header)).digest("hex") };
    }
    await sleep(100);
  }
  throw new Error("Timed out waiting for the committed revision's Core mesh");
}

export async function renderInChromium(playwright, origin, session, model, generation, software = true) {
  const { chromium } = await import(pathToFileURL(playwright).href);
  const browser = await chromium.launch({ executablePath: process.env.LUMA_PLATFORM_CHROMIUM, args: software
    ? ["--enable-unsafe-webgpu", "--use-angle=swiftshader", "--enable-unsafe-swiftshader",
      "--enable-features=Vulkan", "--use-vulkan=swiftshader"]
    : ["--enable-unsafe-webgpu"] });
  try {
    const context = await browser.newContext({ ignoreHTTPSErrors: true });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", error => errors.push(error.name));
    if (session.cookies) {
      await context.addCookies(session.cookies);
    } else {
      await page.goto(origin + "/login");
      const status = await page.evaluate(async owner => (await fetch("/auth/login", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(owner),
      })).status, session.credentials);
      assert.equal(status, 200);
    }
    await page.goto(origin);
    await page.getByRole("button", { name: "WebGPU", exact: true }).click({ timeout: 30_000 });
    const webgpu = page.locator(
      `[data-core-renderer="webgpu"][data-core-profile="mesh"][data-core-generation="${generation}"]`);
    const fallback = page.locator('output[role="status"]').filter({ hasText: "WebGPU → WebGL2" });
    await (software ? webgpu : webgpu.or(fallback)).waitFor({ timeout: 30_000 });
    const rendered = await webgpu.isVisible();
    assert.equal(await page.getByTestId("revision").textContent(), String(model.revision));
    assert.equal(await page.getByTestId("definition-hash").textContent(), model.definition);
    if (rendered) await page.getByRole("button", { name: "WebGL2", exact: true }).click();
    await page.locator('[data-core-renderer="webgl2"] canvas').waitFor();
    assert.deepEqual(errors, []);
    const renderer = rendered ? (software ? "WebGPU SwiftShader" : "WebGPU") : "WebGL2";
    return {
      report: { browser: browser.version(), renderer, fallback: "WebGL2",
        revision: model.revision, definition: model.definition },
      cookies: await context.cookies(origin),
    };
  } finally {
    await browser.close();
  }
}

async function waitForTunnel(input, origin, cookies, model, generation) {
  const output = input + ".result";
  await writeFile(input, JSON.stringify({ origin, cookies, model, generation }), { mode: 0o600, flag: "wx" });
  try {
    for (let attempt = 0; attempt < 360; attempt++) {
      const result = await readFile(output, "utf8").catch(error => {
        if (error.code !== "ENOENT") throw error;
        return null;
      });
      if (result !== null) {
        const report = JSON.parse(result);
        assert.equal(report.revision, model.revision);
        assert.equal(report.definition, model.definition);
        assert.ok(["WebGPU", "WebGL2"].includes(report.renderer));
        assert.equal(report.fallback, "WebGL2");
        return report;
      }
      await sleep(500);
    }
    throw new Error("Timed out waiting for the Windows SSH tunnel renderer");
  } finally {
    await unlink(input);
    await unlink(output).catch(error => {
      if (error.code !== "ENOENT") throw error;
    });
  }
}

export async function testPlatformHttp({ credentials, proxy, restart, sdk, policy, LivingIrClient,
  CommandPolicy, allowed, extrusion, extrusionReceipt, lastReceipt }) {
  const accepted = await sdk.state();
  const model = identity(accepted);
  assert.equal(model.document, lastReceipt.document_id);
  assert.equal(model.revision, lastReceipt.committed_revision);
  assert.equal(model.definition, lastReceipt.definition_hash);
  assert.ok(model.features.includes(extrusionReceipt.selection.selected_extrude));
  const incarnation = accepted.project_incarnation;
  const command = {
    document_id: model.document, revision: model.revision, epoch: accepted.assembly_epoch,
    parameter: "width", decimal: "122",
  };
  const post = await rawProject(proxy.origin, credentials);
  const commandPath = project + "command";
  const stale = await policy.prepare({ operation: "literal_mm", parameter: "width", decimal: "122" });
  const before = proxy.commandCount();
  await assert.rejects(policy.prepare({ operation: "render_video" }));
  assert.equal(proxy.commandCount(), before, "unsupported operation submitted a command");
  const revision = await post(commandPath, { ...command, revision: model.revision - 1, request_id: requestId() }, incarnation);
  const epoch = await post(commandPath, { ...command, epoch: accepted.assembly_epoch + 1, request_id: requestId() }, incarnation);
  assert.equal(revision.status, 409, "stale revision");
  assert.equal(epoch.status, 409, "wrong epoch");
  const source = "use units\nwidth = units.mm(122)\n";
  const unknownPath = await post("/api/luma/run", { source }, incarnation);
  assert.ok([403, 404, 405].includes(unknownPath.status), "arbitrary source endpoint");
  const sourceCommand = await post(commandPath, { ...command, request_id: requestId(),
    kind: "luma_execute", command: { source } }, incarnation);
  assert.equal(sourceCommand.status, 400, "durable command must reject Luma source");
  assert.deepEqual(identity(await sdk.state()), model, "rejected requests changed the model");

  const mesh = await nativeMesh(sdk, model.revision);
  const expected = { revision: model.revision, epoch: accepted.assembly_epoch };
  const save = await post(project + "save", expected, incarnation);
  assert.equal(save.status, 200, "Save");
  assert.equal(save.value.saved_revision, model.revision);
  const open = await post(project + "open", expected, incarnation);
  assert.equal(open.status, 200, "Open");
  assert.notEqual(open.value.project_incarnation, incarnation);
  assert.deepEqual(identity(open.value), model);
  const oldIncarnation = await post(commandPath, { ...command, request_id: requestId() }, incarnation);
  assert.equal(oldIncarnation.status, 409, "stale incarnation");
  assert.equal(oldIncarnation.value.code, "StaleIncarnation");
  await sdk.projectSession();
  const beforeStale = proxy.commandCount();
  await assert.rejects(policy.submit(stale, stale.sha256, () => {
    throw new Error("stale approval was consumed");
  }));
  assert.equal(proxy.commandCount(), beforeStale, "stale operator approval reached Core");
  assert.deepEqual(identity(await sdk.state()), model);

  await restart();
  const reopened = await openClient(proxy.origin, credentials, LivingIrClient);
  const durable = await reopened.state();
  assert.deepEqual(identity(durable), model, "checkpoint identity after process restart");
  const newPolicy = new CommandPolicy(reopened, {
    actor: credentials.username, document: model.document, allowed: new Set(allowed),
  });
  const nativeReceipt = await newPolicy.receipt(extrusion, durable.project_incarnation);
  assert.deepEqual(nativeReceipt, extrusionReceipt, "original extrusion receipt after restart");
  const rebuilt = await nativeMesh(reopened, model.revision);
  assert.deepEqual(rebuilt, { ...mesh, generation: rebuilt.generation }, "native geometry after restart");
  const playwright = process.env.LUMA_PLATFORM_PLAYWRIGHT;
  const handoff = process.env.LUMA_PLATFORM_WINDOWS_HANDOFF;
  assert.ok(!handoff || playwright, "Windows tunnel requires the authenticated Linux browser fixture");
  const rendered = playwright
    ? await renderInChromium(playwright, proxy.origin, { credentials }, model, rebuilt.generation)
    : null;
  const windows = handoff ? await waitForTunnel(handoff, proxy.origin, rendered.cookies, model, rebuilt.generation) : null;
  return {
    model, save_revision: save.value.saved_revision, open_rotated_incarnation: true,
    process_restart: true, receipt_checkpoint: nativeReceipt.checkpoint_hash,
    receipt_revision: nativeReceipt.committed_revision, native_mesh_fallback: rebuilt, view: rendered?.report ?? null, windows,
    rejections: { revision: revision.status, epoch: epoch.status, incarnation: oldIncarnation.status,
      unsupported: true, arbitrary_http_source: [unknownPath.status, sourceCommand.status] },
  };
}
