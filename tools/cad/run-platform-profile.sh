#!/usr/bin/env bash
set -euo pipefail
umask 077

if [[ $# != 5 ]]; then
  echo "usage: bash $0 PLATFORM DISPOSABLE_CORE VIEW BREP NEW_REPORT_DIR" >&2
  exit 2
fi

luma=$(cd -- "$(dirname -- "$0")/../.." && pwd -P)
platform=$(realpath -- "$1")
core=$(realpath -- "$2")
view=$(realpath -- "$3")
brep=$(realpath -- "$4")
mkdir -- "$5"
report=$(realpath -- "$5")
export CARGO_BUILD_JOBS=2
export CARGO_TARGET_DIR
CARGO_TARGET_DIR=$(realpath -m -- "${CARGO_TARGET_DIR:-"$report/target"}")
export LIVING_IR_API05_TEST=1
export LIVING_IR_TEST_LUMA="$CARGO_TARGET_DIR/debug/luma"
export LIVING_IR_TEST_LUMA_BUNDLE="$luma/examples/cad/living-ir-rectangle.json"
export LUMA_PLATFORM_HTTP_TEST="$luma/tools/cad/test-platform-http.mjs"

cd "$luma"
python3 -B tools/cad/check-platform-profile.py \
  --platform "$platform" --core "$core" --view "$view" --brep "$brep" | tee "$report/pins.json"
cargo +1.100.0 test --locked -j2 > "$report/luma-tests.log" 2>&1
cargo +1.100.0 build --locked -j2 > "$report/luma-build.log" 2>&1
node tools/validate-conformance.cjs > "$report/conformance.log" 2>&1
LUMA_BIN="$LIVING_IR_TEST_LUMA" node tools/test-examples.cjs > "$report/examples.log" 2>&1
python3 -B tools/cad/validate.py > "$report/cad-contracts.log" 2>&1

cd "$core"
{
  cargo +1.100.0 build --locked -j2 -p living-cad-viewer --bin living-rust-service \
    --features trusted-checkpoint,username-password
  npm ci --prefix sdk/typescript
  npm run build --prefix sdk/typescript
  npm ci --prefix integrations/api-0.5
  npm run typecheck --prefix integrations/api-0.5
  npm run build --prefix integrations/api-0.5
  npm test --prefix integrations/api-0.5
  bun install --cwd server/col1a --frozen-lockfile
} > "$report/core-build.log" 2>&1

patch="$luma/tools/cad/pl-luma-01-core-test.patch"
git apply --check "$patch"
git apply "$patch"
trap 'git apply --reverse "$patch"' EXIT
node scripts/api-0.4/run-local-tls.mjs "$report/http.json" > "$report/http.log" 2>&1
git apply --reverse "$patch"
trap - EXIT

sha256sum "$LIVING_IR_TEST_LUMA" "$CARGO_TARGET_DIR/debug/living-rust-service" \
  "$report/pins.json" "$report/http.json" > "$report/SHA256SUMS"
# Validate the captured traffic and also report global OpenAPI/route parity.
python3 -B scripts/api-0.2/check-contracts.py --validate-openapi --fixtures "$report/http.json.http.json" \
  2>&1 | tee "$report/openapi.log"
