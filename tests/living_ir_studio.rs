use luma::host::SourceBundle;
use luma::studio::{prepare, Context};
use serde_json::{json, Value};

const FEATURE: &str = "00000000-0000-4000-8000-000000000004";

fn bundle(source: &str) -> SourceBundle {
    SourceBundle {
        entry: "command.luma".into(),
        files: [("command.luma".into(), source.into())].into(),
    }
}

fn context(approval: Value) -> Context {
    context_with_recipe(
        approval,
        json!({
            "schema": "living.lattice.graded-layout/v1",
            "gradient": {"start_stretch":0.55,"end_stretch":1.7,"radius_scale":{"start":0.6,"end":1.8}},
        }),
    )
}

fn context_with_recipe(approval: Value, recipe: Value) -> Context {
    serde_json::from_value(json!({
        "project_id": "00000000-0000-4000-8000-000000000001",
        "document_id": "00000000-0000-4000-8000-000000000002",
        "stock_id": "00000000-0000-4000-8000-000000000003",
        "feature_id": FEATURE,
        "project_revision": 5,
        "document_revision": 2,
        "source_definition_hash": "1".repeat(64),
        "recipe": recipe,
        "approval": approval,
    }))
    .unwrap()
}

#[test]
fn studio_preview_and_commit_share_the_pinned_native_command() {
    let preview = prepare(
        &bundle("use studio\nstudio.preview()\n"),
        context(Value::Null),
    )
    .unwrap();
    let hash = "2".repeat(64);
    let request_id = "3".repeat(32);
    let commit = prepare(
        &bundle("use studio\nstudio.commit()\n"),
        context(json!({
            "feature_id": FEATURE, "layout_hash": hash, "request_id": request_id
        })),
    )
    .unwrap();
    assert_eq!(
        preview["path"],
        "/api/project/v1/multi-part/studio-lattice-preview"
    );
    assert_eq!(commit["path"], "/api/project/v1/multi-part/edit");
    assert_eq!(commit["body"]["request_id"], request_id);
    let mut command = preview["body"]["command"].clone();
    assert_eq!(command["intent"]["layout_hash"], "");
    assert_eq!(
        command["intent"]["recipe"]["gradient"]["radius_scale"],
        json!({"start": 0.6, "end": 1.8})
    );
    command["intent"]["layout_hash"] = json!(hash);
    assert_eq!(commit["body"]["action"]["studio_lattice"], command);
    assert_eq!(
        preview["body"]["expected_project_revision"],
        commit["body"]["expected_project_revision"]
    );
}

#[test]
fn studio_rejects_unapproved_commit_and_mixed_effects() {
    let commit = bundle("use studio\nstudio.commit()\n");
    assert!(prepare(&commit, context(Value::Null)).is_err());
    assert!(prepare(&commit, context(json!({
        "feature_id":"00000000-0000-4000-8000-000000000099", "layout_hash":"2".repeat(64), "request_id":"3".repeat(32)
    }))).is_err());
    let both = bundle("use studio\nstudio.preview()\nstudio.commit()\n");
    assert!(prepare(&both, context(Value::Null)).is_err());
}

#[test]
fn studio_passes_native_radial_recipe_to_preview_and_commit() {
    let recipe = json!({
        "schema": "living.lattice.hole-graded-layout/v1",
        "case": {"schema": "living.lattice.case/v1"},
        "holes": [
            "00000000-0000-4000-8000-000000000011",
            "00000000-0000-4000-8000-000000000012",
            "00000000-0000-4000-8000-000000000013",
            "00000000-0000-4000-8000-000000000003",
        ],
        "protection_m":0.001,"near_radius_m":0.0015,"far_radius_m":0.0007,"transition_m":0.005
    });
    let preview = prepare(
        &bundle("use studio\nstudio.preview()\n"),
        context_with_recipe(Value::Null, recipe.clone()),
    )
    .unwrap();
    let mut command = preview["body"]["command"].clone();
    assert_eq!(command["intent"]["recipe"], recipe);
    let digest = "2".repeat(64);
    let commit = prepare(
        &bundle("use studio\nstudio.commit()\n"),
        context_with_recipe(
            json!({"feature_id": FEATURE, "layout_hash": digest, "request_id": "3".repeat(32)}),
            recipe,
        ),
    )
    .unwrap();
    command["intent"]["layout_hash"] = json!(digest);
    assert_eq!(commit["body"]["action"]["studio_lattice"], command);
}
