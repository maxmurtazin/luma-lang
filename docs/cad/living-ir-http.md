# Living IR HTTP adapter

Use the existing SketchHost recipe syntax to propose a fixed XY rectangle and
one positive normal extrusion in an existing Living IR single-document
research project. The local Luma command evaluates the SourceBundle through
the Rust checker and interpreter, then emits one JSON proposal.

```sh
cargo test --locked
cargo run --locked -- cad living-ir examples/cad/living-ir-rectangle.json --mode recipe > recipe.json
```

The bundle uses `sketch.create`, four `sketch.point` and `sketch.fix` pairs,
four `sketch.line` edges, `sketch.profile`, `brep.extrude` and `cad.output`.
The admission and exact source digest use the existing SourceBundle v1 and
LCAN/1 routines. The adapter uses the evaluated SI values from the SketchHost.
Luma quantities currently use binary64.

For an existing HTTP project, the Core operator's `command-context` action
combines a SourceBundle and the pinned project state. Use
`luma cad living-ir-command command-input.json --mode command` with an
ordinary `project.part`, `project.parameter` and `param.set` source such as
[the width example](../../examples/cad/plate-width-command.json). The Part
argument must be the configured HTTP document UUID. The command adapter
admits one changed parameter with an integral millimeter value. It emits
a literal string and the original revision, epoch, incarnation and
definition pin. For an exact fractional mm edit, use the operator's JSON
intent with the authored decimal string.

Compile the proposal with the matching Core integration and use its operator
CLI to prepare, inspect, and confirm each of the three commits. The Core CLI
requires the preceding prepared envelope and verifies its native receipt
before preparing each dependent step. To resize before extrusion, keep the
source sketch topology and UUIDs, compile a revised bundle, and pass its
proposal with the preceding rectangle envelope to Core's `resize` step.
Keep the envelopes if the run stops
partway through. A failed or unknown step leaves earlier accepted steps in
the project. For an ambiguous outcome, look up the original receipt before
continuing.

Source sketch, profile, point and segment UUIDs are preserved in the JSON
proposal. The HTTP sketch API allocates its own sketch and element UUIDs.
The extrude command uses the exact Luma extrusion UUID and the native sketch
digest. This adapter does not write Luma ownership or LCAN metadata into
Canonical HIR. The operator envelope retains the Luma source digest for local
provenance. Existing direct SQLite integrations use their own contracts.

[Core SDK and operator instructions](https://github.com/maxmurtazin/living-ir-core/blob/main/docs/api/API-05-LUMA-MCP.md)

## Graded Studio lattice

For a multi-part project, use `studio.preview()` and `studio.commit()`
in command mode. The [preview SourceBundle](../../examples/cad/living-ir-studio-preview.json)
and [commit SourceBundle](../../examples/cad/living-ir-studio-commit.json)
each contain one typed operation. The host accepts a portable
`living.lattice.graded-layout/v1` recipe for the active native Box or
Z cylinder. For a plate with four native through-holes, use
`living.lattice.hole-graded-layout/v1` and set `stock_id` to the last Hole
in the chain. Native Core validates the recipe, checks stock geometry
and verifies both project and document revisions.

The input to the CLI has two JSON fields. Put the versioned SourceBundle in
`source`. In `context`, set:

- `project_id`, `document_id` and `stock_id` to the project, Part and its
  active native stock UUIDs. Use a fresh UUID for `feature_id`.
- `project_revision`, `document_revision` and `source_definition_hash`
  to the pinned project and Part state.
- `recipe` to the exported Studio recipe JSON object. The recipe may include
  `gradient.radius_scale` for the two endpoint radius multipliers.
- `approval` to null for preview. For commit, use the same context and
  supply `approval` with the preview's `feature_id` and `layout_hash`
  and a fresh 32-character hexadecimal `request_id`. Keep that ID and
  request body for receipt recovery.

```sh
luma cad living-ir-studio preview-input.json --mode command
luma cad living-ir-studio commit-input.json --mode command
```

The versioned result carries `method`, `path`, `body` and the admitted
`source_digest`. Submit the result body to the indicated native endpoint
with the same authenticated project lease and incarnation used to read the
Part. Preview produces a phase grid without a write. After reviewing it,
prepare and submit the separate commit proposal. Luma prepares requests
locally, and the authenticated Core client performs the transaction.
[Native Studio request and receipt contract](https://github.com/maxmurtazin/living-ir-core/blob/main/docs/lattice/LATTICE-STUDIO-COMMIT.md).
