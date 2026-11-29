# PL-LUMA-01 · Linux-first Platform profile

This profile uses the local Core API 0.5 operator and stdio MCP, with a password-authenticated SQLite checkpoint and the Platform View mesh renderer. The Luma interpreter runs locally and emits either a fixed-rectangle recipe or a bounded literal edit. Core owns prepare policy, revision and epoch checks, incarnation, the durable command and receipt, and the model served to View.

[Versioned provider and input manifest](../../conformance/cad/pl-luma-01-linux-v1.json) · [Core operator and MCP](living-ir-http.md)

## Audit and compatibility

The Platform baseline is PR #7 at `d48016f04a1cb7800de054b4640786e5a651e4d6`. The candidate advances Core to `37e8391124689e99c917839c7bf16e42df44aa57`. The verifier checks the baseline and the candidate against mode-`160000` Gitlinks and Platform lock entries, clean tracked provider checkouts, checked-in input hashes and LCAN/1 provider and adapter fingerprints. The candidate Luma Gitlink must match the checkout running the test. The historical CAD manifests retain their original provider identities and qualification.

[Core Draft PR #153](https://github.com/maxmurtazin/living-ir-core/pull/153)

| Stage | Audited surfaces and disposition on the Platform pins |
| --- | --- |
| CAD-0 | Wire v1, LCAN/1, historical lock and 24-operation registry validators. The language suite independently executes all 32 conformance cases (15 accepted, 15 static diagnostics, 2 runtime diagnostics). |
| CAD-1 | The historical direct SQLite plate adapter fails its source anchor at the native Core mutation guard. The supported Platform route is `luma cad living-ir-command … --mode command`, the Core operator, and the existing durable command API. An integral-mm override pins the document, definition, revision, epoch and incarnation. |
| CAD-2 | The tested HTTP recipe evaluates a fixed XY rectangle and extrusion, and preserves the Luma extrusion feature ID. The operator verifies each preceding native receipt before preparing the next step. The B-Rep publication adapter, embedded and standalone 2D, sketch holes and union remain outside this profile. |
| CAD-3 | Voxel and field publication retain historical evidence. Platform-pin integration is NOT_RUN. |
| CAD-4 | Stationary Box studies and archived queries retain historical evidence. Platform-pin integration is NOT_RUN. |
| CAD-5 | Catalog resolution and the native assembly BOM have their historical profiles. Platform-pin integration is NOT_RUN. |
| CAD-6 | Studio presentation, stills and video retain historical profiles. Platform-pin integration is NOT_RUN. |

The HTTP command fixture exercises Luma compilation, authenticated Core commands, exact receipt recovery after a pre-header disconnect, recipe and sketch identity, and MCP read/prepare/receipt. New checks submit stale revision, wrong epoch and stale incarnation with distinct request IDs. The fixture also rejects an unsupported operation before submission and rejects Luma source at both an undefined HTTP route and the typed command endpoint. Save, Open and restart preserve document UUID, definition hash, revision and feature IDs. The native mesh check compares geometry bytes independently of the transport generation. The React test matches the accepted revision and definition and exercises the real WebGPU mesh path and selection of WebGL2.

Core #153 documents `/api/project/v1/multi-part/occurrence-brep` and `/api/project/v1/multi-part/part-brep`. The runner checks OpenAPI 3.1 validity, route parity and the captured Luma/MCP traffic. Core's B-Rep pilot smoke supplies live responses for the publication routes.

## Reproduce on a Linux build host

Use a Platform checkout containing the baseline in its history, with the candidate Gitlinks and lock staged or committed. Use disposable provider checkouts at the manifest commits. The full path requires Rust 1.100.0 with the WASM target, the View lock's wasm-bindgen CLI, Node 24, npm, Bun, Python with `jsonschema`, `referencing`, PyYAML and `openapi-spec-validator`, OpenSSL, nginx, and Chromium from Playwright.

Build the browser assets in a second Core checkout so the Core under test stays clean. Use a new absolute target directory or a build cache you own. This example assumes the selected Rust toolchain and binaries are on the test shell's PATH.

```sh
export CARGO_BUILD_JOBS=2
export CARGO_TARGET_DIR="$RUN/target"
git clone --no-hardlinks "$CORE" "$RUN/core-frontend"
git -C "$RUN/core-frontend" switch --detach "$(git -C "$CORE" rev-parse HEAD)"
(
  cd "$VIEW"
  cargo +1.100.0 build -j2 --release --locked -p living-view-web --target wasm32-unknown-unknown
  wasm-bindgen --target web --out-dir packages/react-view/src/wasm \
    "$CARGO_TARGET_DIR/wasm32-unknown-unknown/release/living_view_web.wasm"
  node scripts/stage-core-display-viewport.mjs "$RUN/core-frontend"
)
npm ci --prefix "$RUN/core-frontend/frontend/e3a"
npm run build --prefix "$RUN/core-frontend/frontend/e3a"
export LUMA_PLATFORM_FRONTEND="$RUN/core-frontend/frontend/e3a/dist"
export LUMA_PLATFORM_PLAYWRIGHT="$RUN/core-frontend/frontend/e3a/node_modules/playwright/index.mjs"
bash tools/cad/run-platform-profile.sh "$PLATFORM" "$CORE" "$VIEW" "$BREP" "$RUN/report"
```

The runner writes the live summary to `http.json`, SHA-256 hashes to `SHA256SUMS`, and the strict OpenAPI result to `openapi.log`. Follow Core's API README for the B-Rep smoke and additional capture. The test overlay temporarily extends two Core fixtures and is reverted by the runner. The gateway, proxy and SQLite state are disposable and bind to loopback. A distribution nginx build that defaults to an absolute PID path can be run with `LIVING_IR_TEST_NGINX` pointing to a private wrapper that inserts `-g 'pid logs/nginx.pid;'`. Set `LIVING_IR_TEST_PTY` to the optional test dependency described in the Core API 0.5 guide to exercise the trusted operator terminal.

For a Windows tunnel run, set `LUMA_PLATFORM_WINDOWS_HANDOFF="$RUN/windows-handoff.json"` in the Linux test shell and run the Windows client while the Linux fixture is active. Use a private Linux run directory. The client reads the disposable browser session through SSH and keeps the cookies in memory. The Linux fixture deletes the handoff file. Set `LUMA_PLATFORM_CHROMIUM` to an existing absolute Chromium executable path if the local Playwright installation expects a different cached browser.

```powershell
node tools/cad/test-platform-tunnel.mjs max@192.168.88.45 /absolute/linux/run/windows-handoff.json C:/path/to/playwright/index.mjs
```

To revert a proposed Platform adoption, revert the Platform commit that changes the Luma Gitlink and lock together. To rerun the historical fixtures, use the original `luma-cad.lock.json` pins and their documented commands.
