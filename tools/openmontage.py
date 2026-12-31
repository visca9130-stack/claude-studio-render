"""Runs OpenMontage's own steps on the private project.

  prepare <episode>   check the artifacts, build or check the HyperFrames workspace, write job.json
  review <video>      OpenMontage's mandatory final review of the finished video
"""
import json
import os
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
TEMP = Path(os.environ["RUNNER_TEMP"])
JOB = TEMP / "plan" / "job.json"
sys.path.insert(0, str(ROOT / "openmontage"))

from schemas.artifacts import validate_artifact  # noqa: E402
from tools.video.hyperframes_compose import HyperFramesCompose  # noqa: E402
from tools.video.video_compose import VideoCompose  # noqa: E402


class PinnedHyperFrames(HyperFramesCompose):
    """OpenMontage calls `npx hyperframes`, which takes whatever is newest. Use the locked version."""

    def _run_hf(self, args, *, cwd, timeout, check):
        cli = ROOT / "engine/node_modules/.bin/hyperframes"
        return subprocess.run([str(cli), *args], cwd=cwd, capture_output=True, text=True, timeout=max(timeout, 1800))


def errors(x):
    if isinstance(x, dict):
        if x.get("severity") == "error":
            yield {k: x.get(k) for k in ("code", "message", "time", "selector", "text")}
        x = x.values()
    for y in x if not isinstance(x, (str, int, float, type(None))) else ():
        yield from errors(y)


def must(result):
    if not result.success:
        found = json.dumps(list(errors(result.data))[:20], indent=1, default=str)
        if found != "[]":
            sys.exit(f"{result.error}\nerrors only:\n{found}")
        sys.exit(f"{result.error}\n{json.dumps(result.data, indent=1, default=str)[-6000:]}")
    return result


def prepare(episode):
    os.chdir(ROOT / "content")  # asset paths are written as projects/<episode>/...
    project = Path("projects") / episode
    load = lambda name: json.loads((project / "artifacts" / f"{name}.json").read_text(encoding="utf-8"))
    edit, assets = load("edit_decisions"), load("asset_manifest")
    validate_artifact("edit_decisions", edit)
    validate_artifact("asset_manifest", assets)
    if edit["render_runtime"] != "hyperframes":
        sys.exit("only render_runtime 'hyperframes' can be rendered here")
    for a in assets["assets"]:
        if not Path(a["path"]).is_file():
            sys.exit(f"missing asset {a['id']}")

    hf, workspace = PinnedHyperFrames(), project / "hyperframes"
    meta = edit.get("metadata", {})
    at = {"workspace_path": str(workspace)}
    if edit.get("composition_mode") == "atelier":
        must(hf.execute({"operation": "check", **at}))
    else:
        playbook = None
        if meta.get("playbook"):
            from styles.playbook_loader import load_playbook
            playbook = load_playbook(meta["playbook"])
        must(hf.execute({"operation": "scaffold_workspace", **at, "edit_decisions": edit, "asset_manifest": assets,
                         "playbook": playbook, "profile": meta.get("profile")}))
        must(hf.execute({"operation": "lint", **at}))
        must(hf.execute({"operation": "validate", **at}))

    html = (workspace / "index.html").read_text(encoding="utf-8")
    root = next(t for t in re.findall(r"<[^>]+>", html) if "data-composition-id" in t and "data-width" in t)
    size = {k: int(re.search(rf'data-{k}="(\d+)"', root)[1]) for k in ("width", "height")}
    fps = hf._resolve_dimensions(meta.get("profile"), meta.get("fps", 30))[2]
    JOB.parent.mkdir(parents=True, exist_ok=True)
    JOB.write_text(json.dumps({**size, "fps": fps, "workspace": str(workspace.resolve()), "edit": edit}))


def review(video):
    job = json.loads(JOB.read_text())
    result = VideoCompose()._run_final_review(Path(video), job["edit"])
    print(json.dumps(result, indent=1, default=str))
    if result["status"] == "fail":
        sys.exit("final review failed")


{"prepare": prepare, "review": review}[sys.argv[1]](sys.argv[2])
