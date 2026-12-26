//! Typed Luma proposals for the native multi-part Studio endpoints.
use crate::{host, runtime};
use luma_host_api::{
    CallSite, Descriptor, Dispatch, Effect, Error, Mode, Registry, ResultType, Type, Value,
};
use serde::Deserialize;
use serde_json::{json, Value as Json};
use std::sync::Mutex;

const PREFIX: &str = "/api/project/v1/multi-part";
const MAX_REQUEST: usize = 64 * 1024;

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Input {
    pub source: host::WireSourceBundle,
    pub context: Context,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Context {
    project_id: String,
    document_id: String,
    stock_id: String,
    feature_id: String,
    project_revision: u64,
    document_revision: u64,
    source_definition_hash: String,
    recipe: Json,
    approval: Option<Approval>,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Approval {
    feature_id: String,
    layout_hash: String,
    request_id: String,
}

fn lowercase_hex(value: &str, len: usize) -> bool {
    value.len() == len
        && value
            .bytes()
            .all(|c| matches!(c, b'0'..=b'9' | b'a'..=b'f'))
}

fn uuid(value: &str) -> bool {
    let parts: Vec<_> = value.split('-').collect();
    parts.len() == 5
        && parts
            .into_iter()
            .zip([8, 4, 4, 4, 12])
            .all(|(part, size)| lowercase_hex(part, size))
        && value != "00000000-0000-0000-0000-000000000000"
}

#[derive(Clone, Copy)]
enum Operation {
    Preview,
    Commit,
}

struct StudioHost {
    registry: Registry,
    operation: Mutex<Option<Operation>>,
}

impl StudioHost {
    fn new() -> Result<Self, Error> {
        let modules = luma_cad_contract::SEALED_MODULES
            .iter()
            .map(|name| (*name).into());
        let descriptors = [
            ("preview", Effect::ViewIntent),
            ("commit", Effect::BuildPlan),
        ]
        .map(|(name, effect)| Descriptor {
            module: "studio".into(),
            name: name.into(),
            operation: format!("studio.{name}"),
            major: 1,
            parameters: vec![],
            result: ResultType::Exact(Type::Unit),
            effect,
            modes: [Mode::Command].into(),
        });
        Ok(Self {
            registry: Registry::new(modules, descriptors)?,
            operation: Mutex::new(None),
        })
    }
}

impl Dispatch for StudioHost {
    fn registry(&self) -> &Registry {
        &self.registry
    }

    fn call(
        &self,
        descriptor: &Descriptor,
        mode: Mode,
        _: &CallSite,
        args: &[Value],
    ) -> Result<Value, Error> {
        descriptor.check_mode(mode)?;
        if self.registry.get(&descriptor.module, &descriptor.name) != Some(descriptor)
            || !args.is_empty()
        {
            return Err(Error::new(
                "InvalidStudioCommand",
                "Expected a registered Studio command with no arguments",
            ));
        }
        let mut operation = self
            .operation
            .lock()
            .map_err(|_| Error::new("StudioUnavailable", "Studio command host is unavailable"))?;
        if operation.is_some() {
            return Err(Error::new(
                "InvalidStudioCommand",
                "Run one Studio operation per admitted command",
            ));
        }
        *operation = Some(match descriptor.name.as_str() {
            "preview" => Operation::Preview,
            "commit" => Operation::Commit,
            _ => {
                return Err(Error::new(
                    "InvalidStudioCommand",
                    "Unknown Studio operation",
                ))
            }
        });
        Ok(Value::Unit)
    }
}

#[derive(Debug)]
pub enum StudioError {
    Execution(runtime::Failure),
    Command(Error),
}

pub fn prepare(bundle: &host::SourceBundle, context: Context) -> Result<Json, StudioError> {
    let invalid = |message| StudioError::Command(Error::new("InvalidStudioContext", message));
    let host = StudioHost::new().map_err(StudioError::Command)?;
    host::run_with_host(bundle, Mode::Command, &host, 100_000).map_err(StudioError::Execution)?;
    let operation = host
        .operation
        .into_inner()
        .ok()
        .flatten()
        .ok_or_else(|| invalid("Expected studio.preview() or studio.commit()"))?;
    if [
        &context.project_id,
        &context.document_id,
        &context.stock_id,
        &context.feature_id,
    ]
    .into_iter()
    .any(|id| !uuid(id))
        || context.stock_id == context.feature_id
        || !(1..=9_007_199_254_740_991).contains(&context.project_revision)
        || !(1..=context.project_revision).contains(&context.document_revision)
        || !lowercase_hex(&context.source_definition_hash, 64)
        || !matches!(
            context.recipe["schema"].as_str(),
            Some("living.lattice.graded-layout/v1" | "living.lattice.hole-graded-layout/v1")
        )
    {
        return Err(invalid(
            "Expected a pinned Part, native stock and graded Studio recipe",
        ));
    }
    let layout_hash =
        match (&operation, &context.approval) {
            (Operation::Preview, None) => "",
            (Operation::Commit, Some(approval))
                if approval.feature_id == context.feature_id
                    && lowercase_hex(&approval.layout_hash, 64)
                    && lowercase_hex(&approval.request_id, 32) =>
            {
                &approval.layout_hash
            }
            _ => return Err(invalid(
                "Commit requires the matching preview feature, layout hash and explicit request ID",
            )),
        };
    let command = json!({
        "document_id": context.document_id,
        "feature_id": context.feature_id,
        "base": context.stock_id,
        "source_revision": context.document_revision,
        "source_definition_hash": context.source_definition_hash,
        "intent": {"recipe": context.recipe, "layout_hash": layout_hash, "region": null, "shell_m": 0.0, "protected": []},
    });
    let mut body = json!({
        "project_id": context.project_id,
        "document_id": context.document_id,
        "expected_project_revision": context.project_revision,
        "expected_document_revision": context.document_revision,
    });
    let route = match operation {
        Operation::Preview => {
            body["command"] = command;
            "studio-lattice-preview"
        }
        Operation::Commit => {
            let approval = context.approval.as_ref().expect("checked commit approval");
            body["request_id"] = json!(approval.request_id);
            body["action"] = json!({"studio_lattice": command});
            "edit"
        }
    };
    if body.to_string().len() > MAX_REQUEST {
        return Err(invalid("The native Studio request exceeds 64 KiB"));
    }
    Ok(json!({
        "source_digest": bundle.source_digest(),
        "method": "POST",
        "path": format!("{PREFIX}/{route}"),
        "body": body,
    }))
}
