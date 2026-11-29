"""Verify the PL-LUMA-01 provider and wire contract before composing or testing."""
import argparse
import json
from pathlib import Path
import subprocess

from validate import ROOT, fingerprint, load_json, read, require, verify_inputs


PROFILE = ROOT / "conformance/cad/pl-luma-01-linux-v1.json"
MODULES = {
    "core": "living-ir-core",
    "view": "living-ir-view",
    "brep": "living-brep-core",
}


def git(repo, *args):
    return subprocess.check_output(["git", "-C", str(repo), *args])


def verify_platform(platform, source, providers):
    baseline = source["commit"]
    lock = load_json(git(platform, "show", f"{baseline}:platform.lock.json"))
    require(lock["schema_version"] == "living-ir.platform.lock/v1", "Unsupported Platform lock")
    commits = {row["path"]: row["commit"] for row in lock["modules"]}
    require(len(commits) == len(lock["modules"]), "Duplicate Platform module path")
    expected = {MODULES[name]: row["commit"] for name, row in providers.items()}
    expected["luma-lang"] = source["luma"]
    for module, commit in expected.items():
        path = f"modules/{module}"
        want = f"160000 commit {commit}\t{path}"
        require(git(platform, "ls-tree", baseline, "--", path).decode().strip() == want,
                f"Platform Gitlink mismatch: {path}")
        require(commits.get(path) == commit, f"Platform lock mismatch: {path}")


def verify(profile, platform, checkouts):
    require(profile["protocol"] == "luma.cad.platform-profile/1"
            and profile["profile"] == "pl-luma-01-linux",
            "Unsupported Platform profile")
    providers = profile["providers"]
    require(set(providers) == set(MODULES) == set(checkouts), "Incomplete provider set")
    verify_platform(platform, profile["platform"], providers)
    for name, repo in checkouts.items():
        pin = providers[name]
        expected = pin["commit"]
        require(git(repo, "rev-parse", "HEAD").decode().strip() == expected
                and not git(repo, "status", "--porcelain", "--untracked-files=no"),
                f"Expected clean tracked {name} source at {expected}")
        fields = {key: value for key, value in pin.items() if key != "build_fingerprint"}
        require(fingerprint("luma.cad.build.provider", fields) == pin["build_fingerprint"],
                f"Provider fingerprint mismatch: {name}")
        verify_inputs(pin["inputs"], lambda path: (repo / path).read_bytes())
    adapter = profile["adapter"]
    fields = {key: value for key, value in adapter.items() if key != "build_fingerprint"}
    fields["providers"] = {name: providers[name]["build_fingerprint"] for name in MODULES}
    require(fingerprint("luma.cad.build.adapter", fields) == adapter["build_fingerprint"],
            "Adapter fingerprint mismatch")
    verify_inputs(adapter["inputs"], lambda path: (ROOT / path).read_bytes())
    return fingerprint("luma.cad.platform-profile", profile)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--platform", type=Path, required=True, help="repository containing the Platform baseline")
    for name in MODULES:
        parser.add_argument(f"--{name}", type=Path, required=True)
    options = parser.parse_args()
    try:
        digest = verify(read(PROFILE), options.platform, {name: getattr(options, name) for name in MODULES})
    except (OSError, KeyError, ValueError, subprocess.CalledProcessError) as error:
        parser.exit(1, f"PL-LUMA-01: {error}\n")
    print(json.dumps({"profile": "pl-luma-01-linux", "fingerprint": digest, "pins": "matched"}))


if __name__ == "__main__":
    main()
