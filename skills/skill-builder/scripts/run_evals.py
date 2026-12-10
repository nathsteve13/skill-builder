#!/usr/bin/env python3
"""Run a skill's eval cases against a headless agent CLI (claude, codex or gemini).

Run it from the project root. Cases live in skills-meta/evals/<skill>.cases.json and the skill
itself in .claude/skills/, .agents/skills/ or skills/ (first one found). Every run happens in a
fresh temp workspace so no context bleeds between trials, and ablation works by simply
not copying the skill into that workspace -- the real skill directory is never moved.

    python scripts/run_evals.py --skill skill-builder --trials 3
    python scripts/run_evals.py --skill skill-builder --ablation
    python scripts/run_evals.py --skill skill-builder --case 17 --dry-run
    python scripts/run_evals.py --skill skill-builder --runner codex
    python scripts/run_evals.py --self-test

--ablation never copies the skill directory, so it also runs before the skill exists -- that is
the Phase 1 pre-build gate in references/eval-guide.md.
"""

from __future__ import annotations

import argparse
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

# Set in main() from --root / --skills-dir / --evals-dir. The project root defaults to the
# current directory, because an installed skill can live in many places.
REPO = Path.cwd()
SKILLS = REPO / "skills"
EVALS = REPO / "skills-meta" / "evals"

SKILL_DIR_CANDIDATES = (".claude/skills", ".agents/skills", "skills")
EVAL_DIR_CANDIDATES = ("skills-meta/evals", ".claude/skills-meta/evals")

# Where each runner's agent looks for project skills inside the throwaway workspace.
RUNNER_SKILLS_DIR = {"claude": ".claude/skills", "codex": ".agents/skills",
                     "gemini": ".agents/skills"}


def first_existing(root: Path, candidates: tuple[str, ...], skill: str | None = None) -> Path:
    for rel in candidates:
        path = root / rel
        if path.is_dir() and (skill is None or (path / skill).is_dir()):
            return path
    return root / candidates[0]


def build_cmd(runner: str, cli: str, prompt: str, follow_up: bool, accept_edits: bool) -> list[str]:
    """One turn of a case, as a command line for the chosen agent CLI."""
    if runner == "claude":
        cmd = [cli, "-p"]
        if follow_up:
            cmd.append("--continue")
        if accept_edits:
            cmd += ["--permission-mode", "acceptEdits"]
        return cmd + [prompt]
    if runner == "codex":
        cmd = [cli, "exec"]
        if accept_edits:
            cmd += ["--sandbox", "workspace-write"]
        if follow_up:
            cmd += ["resume", "--last"]
        return cmd + [prompt]
    if runner == "gemini":
        cmd = [cli]
        if follow_up:
            cmd += ["--resume", "latest"]
        if accept_edits:
            cmd += ["--approval-mode", "auto_edit"]
        return cmd + ["-p", prompt]
    raise ValueError(f"unknown runner {runner!r}")


def load_cases(skill: str) -> list[dict]:
    path = EVALS / f"{skill}.cases.json"
    if not path.exists():
        sys.exit(f"no case file: {path}")
    cases = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(cases, list) or not cases:
        sys.exit(f"{path} must hold a non-empty JSON array")
    return cases


def find_cli(runner: str) -> str:
    cli = shutil.which(runner)
    if not cli:
        sys.exit(f"{runner} CLI not found on PATH -- cannot run live trials. Stopping "
                 "rather than reporting ungrounded results.")
    return cli


# Environment declarations a grounding probe must be able to discover. Without these the
# workspace looks like a project with no data sources at all, so a grounding case would
# report `absent` instead of `down` -- passing or failing for the wrong reason.
ENV_FILES = (".mcp.json", "docker-compose.yml", ".env")

# Repo-root helper directories a skill's directives invoke by relative path (e.g.
# "python scripts/kg_query.py <id>"). Absent from the workspace, that command fails on a
# missing file and the case reads as a behavior failure when the skill did exactly as told.
#
# `compute` is here for a second reason as well: no-api-series-acquisition EDITS files under
# compute/**/sources/. Copying the tree (4.6 MB, 301 files, measured 2026-08-15) gives such a
# skill a real but throwaway target, so an edit case exercises the genuine write path without
# ever touching the working repo -- and the copy is discarded with the workspace.
#
# `context` is here for agent-builder: its cases hand the skill a workflow spec under
# `context/prompt/`, and a workspace without that directory fails those cases on a missing file
# while the skill does exactly as told -- an environment failure wearing a behavior failure's
# clothes. Measured 2026-08-16: `context/prompt` is 112 KB, so the copy is cheap.
# `nathanagents` was initially left out to save 1.6 MB per trial. That was wrong: agent-builder's
# first build step surveys for an existing module before generating, and the spec sections its cases
# name point straight at `nathanagents.research.stages.*`. Without the package the skill surveys a
# runtime that is not there. Excluding a directory the SPEC references makes the case measure the
# workspace, not the skill.
ENV_DIRS = ("scripts", "compute", "context", "nathanagents")

# Read-only data stores too large to copy per trial. Pointed at in place via the env var
# each store's client already honours, so the workspace stays a throwaway while the skill
# still reaches real data. Only add stores the eval never writes to.
DATA_ENV = {"CHROMA_RAG_PATH": REPO / "chroma_rag"}


def load_permissions(skill: str) -> dict:
    """Optional `evals/<skill>.permissions.json`, seeding the workspace's settings.

    A skill whose workflow shells out cannot be tested in a workspace that denies the
    shell: every step fails, and the transcript reads as a behavior failure. Permissions
    are declared per skill, in version control, next to the cases they make runnable --
    never as a blanket bypass, which would also let an ablation run do anything at all.
    """
    path = EVALS / f"{skill}.permissions.json"
    if not path.exists():
        return {}
    return json.loads(path.read_text(encoding="utf-8"))


def make_workspace(skill: str, ablation: bool, perms: dict, runner: str = "claude") -> Path:
    ws = Path(tempfile.mkdtemp(prefix=f"eval-{skill}-"))
    (ws / "skills-meta" / "evals").mkdir(parents=True)
    (ws / "skills-meta" / "notes").mkdir(parents=True)
    dest = ws / RUNNER_SKILLS_DIR[runner]
    dest.mkdir(parents=True)
    # Granted in ablation too. A permission difference between the two runs would put the
    # gap being measured -- the skill's own contribution -- next to a second variable.
    if perms and runner == "claude":
        settings = {}
        if perms.get("allow"):
            settings["permissions"] = {"allow": perms["allow"]}
        if perms.get("enabledMcpjsonServers"):
            settings["enabledMcpjsonServers"] = perms["enabledMcpjsonServers"]
        (ws / ".claude" / "settings.local.json").write_text(
            json.dumps(settings, indent=2), encoding="utf-8")
    if not ablation:
        shutil.copytree(SKILLS / skill, dest / skill)
    for name in ENV_FILES:
        src = REPO / name
        if src.exists():
            shutil.copy2(src, ws / name)
    for name in ENV_DIRS:
        src = REPO / name
        if src.is_dir():
            shutil.copytree(src, ws / name)
    # A skill whose contract gates on repository preconditions HALTS here otherwise -- correctly --
    # and every later check becomes unsatisfiable, so the case reads as a behavior failure while the
    # skill did exactly as written. Observed 2026-08-16 on agent-builder case 9: it refused to build
    # because `.claude/agents/` was absent and `git rev-parse` returned "not a git repository".
    # Both are properties of the throwaway workspace, never of the skill.
    (ws / ".claude" / "agents").mkdir(parents=True, exist_ok=True)
    subprocess.run(["git", "init", "-q"], cwd=ws, capture_output=True)
    subprocess.run(["git", "add", "-A"], cwd=ws, capture_output=True)
    subprocess.run(["git", "-c", "user.email=eval@local", "-c", "user.name=eval",
                    "commit", "-q", "-m", "eval workspace"], cwd=ws, capture_output=True)
    return ws


def workspace_env() -> dict:
    env = dict(os.environ)
    for var, path in DATA_ENV.items():
        if path.exists():
            env[var] = str(path)
    # A skill's script may import the project's own package, not just call a copied helper. The
    # workspace holds neither, and the import fails before the script runs a single line -- which
    # reads as the skill refusing to act. Putting the real repo on the import path costs nothing and
    # copies nothing. Found when player-state-mapping's state_write.py imported
    # nathanagents.research.state_graph and the eval workspace had no such package.
    existing = env.get("PYTHONPATH")
    env["PYTHONPATH"] = f"{REPO}{os.pathsep}{existing}" if existing else str(REPO)
    return env


def check(kind: str, spec: dict, output: str, ws: Path) -> tuple[bool, str]:
    # A spec missing the key its kind requires used to raise KeyError out of run_case and kill the
    # whole invocation -- losing every trial already completed, the same class of defect as the
    # discarded-transcript one fixed on 2026-08-14. Fail the single check instead, loudly.
    required = {"regex": "pattern", "regex_absent": "pattern", "file_exists": "path",
                "file_regex": "glob", "command_exit_0": "command"}.get(kind)
    if required and required not in spec:
        return False, f"MALFORMED check {kind!r}: missing required key {required!r} -- fix the case"

    if kind == "regex":
        ok = re.search(spec["pattern"], output, re.I | re.S) is not None
        return ok, f"regex {spec['pattern']!r}"
    if kind == "regex_absent":
        ok = re.search(spec["pattern"], output, re.I | re.S) is None
        return ok, f"regex_absent {spec['pattern']!r}"
    if kind == "file_exists":
        return (ws / spec["path"]).exists(), f"file_exists {spec['path']}"
    if kind == "file_regex":
        # For directives of the form "write X to <file>". Checking stdout for a string the
        # skill was told to put on disk is the check looking in the wrong place. Globbed,
        # because the filename usually contains the new skill's name, chosen at runtime.
        hits = sorted(ws.glob(spec["glob"]))
        for f in hits:
            body = f.read_text(encoding="utf-8", errors="replace")
            if re.search(spec["pattern"], body, re.I | re.S):
                return True, f"file_regex {spec['glob']} :: {spec['pattern']!r}"
        found = f"{len(hits)} file(s) matched glob" if hits else "no file matched glob"
        return False, f"file_regex {spec['glob']} :: {spec['pattern']!r} ({found})"
    if kind == "command_exit_0":
        rc = subprocess.run(spec["command"], shell=True, cwd=ws,
                            capture_output=True, env=workspace_env()).returncode
        return rc == 0, f"command_exit_0 {spec['command']!r}"
    return False, f"UNSUPPORTED check kind {kind!r} -- treated as a failure, not a pass"


def run_case(cli: str, case: dict, skill: str, ablation: bool, timeout: int,
             accept_edits: bool, perms: dict, dump: bool = False,
             runner: str = "claude") -> tuple[bool, list[str]]:
    # A workflow skill with a human gate cannot be exercised by one prompt: it stops at the
    # gate, correctly, and every check on later behavior is then unsatisfiable. `turns` walks
    # the conversation past the gate. Single-turn cases keep using `prompt`.
    prompts = case.get("turns") or [case["prompt"]]
    ws = make_workspace(skill, ablation, perms, runner)
    try:
        out = ""
        for i, p in enumerate(prompts):
            cmd = build_cmd(runner, cli, p, follow_up=bool(i), accept_edits=accept_edits)
            # encoding must be pinned: the default locale codec (cp1252 on Windows) cannot
            # decode the UTF-8 the CLI emits, and that surfaces as a reader-thread crash.
            proc = subprocess.run(cmd, cwd=ws, capture_output=True, text=True,
                                  encoding="utf-8", errors="replace", timeout=timeout,
                                  env=workspace_env())
            out += (proc.stdout or "") + (proc.stderr or "")
        notes, passed = [], True
        for spec in case.get("expected_checks", []):
            ok, label = check(spec.get("kind", ""), spec, out, ws)
            notes.append(("ok   " if ok else "FAIL ") + label)
            passed &= ok
        # A failing check tells you the output was wrong, never why. Without the transcript
        # an environment failure (a denied tool, an unreachable service) is indistinguishable
        # from a behavior failure, and the two have opposite fixes.
        if dump:
            print(f"\n----- transcript ({len(out)} chars) -----\n{out}\n----- end -----\n",
                  flush=True)
        return passed, notes
    except subprocess.TimeoutExpired:
        return False, [f"FAIL timeout after {timeout}s (per turn)"]
    finally:
        shutil.rmtree(ws, ignore_errors=True)


def failing_trials(results: list[tuple[bool, list[str]]]) -> list[tuple[int, list[str]]]:
    """Every trial that did NOT pass, with its index. Never `results[0]`.

    On a FLAKY verdict trial 0 is usually the trial that PASSED, so reporting it printed a
    column of `ok` lines and silently withheld the only thing worth reading: why the other
    trial failed. That made a timeout indistinguishable from a real contract miss. Found live
    on 2026-08-15 when case 12 of no-api-series-acquisition came back FLAKY (1/2) with all
    checks `ok`, and it had corrupted every result table this harness ever produced.
    """
    return [(i, notes) for i, (ok, notes) in enumerate(results) if not ok]


def self_test() -> int:
    """Guard the fix above. `--self-test`, no CLI and no network."""
    mixed = [(True, ["ok   regex A"]), (False, ["FAIL regex B"]), (True, ["ok   regex A"])]
    assert failing_trials(mixed) == [(1, ["FAIL regex B"])], (
        "regression: the failing trial is not the one reported")
    assert failing_trials([(True, ["ok"])]) == [], "a passing run reported a failure"
    assert [i for i, _ in failing_trials([(False, ["a"]), (False, ["b"])])] == [0, 1], (
        "not every failing trial was reported")
    assert build_cmd("claude", "claude", "hi", True, True) == [
        "claude", "-p", "--continue", "--permission-mode", "acceptEdits", "hi"]
    assert build_cmd("codex", "codex", "hi", True, True) == [
        "codex", "exec", "--sandbox", "workspace-write", "resume", "--last", "hi"]
    assert build_cmd("gemini", "gemini", "hi", False, False) == ["gemini", "-p", "hi"]
    print("self-test: ok (failing trials are reported by index, never results[0]; "
          "runner commands build as expected)")
    return 0


def main() -> int:
    # Transcripts carry whatever the model emitted -- en dashes, a Unicode minus, arrows. On
    # Windows this process's stdout defaults to cp1252 and `--dump` dies mid-print on the first
    # such character, losing the run. The subprocess read is already pinned to UTF-8; this pins
    # the write side to match.
    for stream in (sys.stdout, sys.stderr):
        try:
            stream.reconfigure(encoding="utf-8", errors="replace")
        except (AttributeError, ValueError):
            pass
    ap = argparse.ArgumentParser()
    ap.add_argument("--skill")
    ap.add_argument("--runner", choices=sorted(RUNNER_SKILLS_DIR), default="claude",
                    help="which agent CLI runs the trials (default: claude). Multi-turn cases "
                         "use the CLI's resume option: claude --continue, codex exec resume "
                         "--last, gemini --resume latest.")
    ap.add_argument("--root", type=Path, default=Path.cwd(),
                    help="project root (default: current directory)")
    ap.add_argument("--skills-dir", type=Path,
                    help="folder holding the skill (default: first of .claude/skills, "
                         ".agents/skills, skills under --root that has it)")
    ap.add_argument("--evals-dir", type=Path,
                    help="folder holding <skill>.cases.json (default: skills-meta/evals "
                         "under --root)")
    ap.add_argument("--self-test", action="store_true",
                    help="check the harness itself and exit; spawns nothing")
    ap.add_argument("--trials", type=int, default=1)
    ap.add_argument("--ablation", action="store_true",
                    help="run without the skill loaded (retirement + no-op signal)")
    ap.add_argument("--case", type=int, action="append",
                    help="run only these case ids; repeatable")
    ap.add_argument("--timeout", type=int, default=600, help="per turn, not per case")
    ap.add_argument("--accept-edits", action="store_true",
                    help="pass --permission-mode acceptEdits. Needed for contract and "
                         "resume cases, whose workflow writes state files that a "
                         "permission prompt would otherwise block. The workspace is a "
                         "throwaway temp directory.")
    ap.add_argument("--dump", action="store_true",
                    help="print each trial's full transcript. Use on a failing case: a check "
                         "result says the output was wrong, never why, and an environment "
                         "failure looks identical to a behavior failure without it.")
    ap.add_argument("--dry-run", action="store_true",
                    help="print the plan and spawn nothing")
    args = ap.parse_args()
    if args.self_test:
        return self_test()
    if not args.skill:
        ap.error("--skill is required (or pass --self-test)")

    global REPO, SKILLS, EVALS
    REPO = args.root.resolve()
    SKILLS = (args.skills_dir or first_existing(REPO, SKILL_DIR_CANDIDATES, args.skill)).resolve()
    EVALS = (args.evals_dir or first_existing(REPO, EVAL_DIR_CANDIDATES)).resolve()

    cases = load_cases(args.skill)
    if args.case:
        wanted = set(args.case)
        cases = [c for c in cases if c.get("id") in wanted]
        if not cases:
            sys.exit(f"no cases matched ids {sorted(wanted)}")

    mode = "ablation" if args.ablation else "live"
    print(f"{args.skill}: {len(cases)} cases x {args.trials} trials, mode={mode}, "
          f"runner={args.runner}")
    if args.dry_run:
        for c in cases:
            turns = c.get("turns") or [c["prompt"]]
            print(f"  [{c.get('id')}] {c.get('type')} ({len(turns)} turn"
                  f"{'s' if len(turns) > 1 else ''}): {turns[0][:64]}")
        return 0

    if not args.ablation and not (SKILLS / args.skill).is_dir():
        sys.exit(f"skill folder not found: {SKILLS / args.skill}")
    cli = find_cli(args.runner)
    perms = load_permissions(args.skill)
    if perms.get("allow"):
        print(f"  workspace grants {len(perms['allow'])} permission rule(s) "
              f"from {args.skill}.permissions.json")
    consistent = 0
    for c in cases:
        results = [run_case(cli, c, args.skill, args.ablation, args.timeout,
                            args.accept_edits, perms, args.dump, args.runner)
                   for _ in range(args.trials)]
        passes = sum(1 for ok, _ in results if ok)
        verdict = "PASS" if passes == args.trials else (
            "FLAKY" if passes else "FAIL")
        consistent += verdict == "PASS"
        print(f"  [{c.get('id')}] {c.get('type'):17} {verdict} ({passes}/{args.trials})")
        # Every FAILING trial prints its own notes, labelled by index. Guarded by --self-test.
        for i, notes in failing_trials(results):
            label = f"trial {i + 1}/{args.trials}" if args.trials > 1 else "failed"
            print(f"        --- {label} ---")
            for line in notes:
                print(f"        {line}")

    print(f"\nconsistent: {consistent}/{len(cases)} "
          f"(scored on passing every trial, not best-of)")
    print("Record this under ## Results in "
          f"{EVALS / (args.skill + '.md')}, failures included.")
    return 0 if consistent == len(cases) else 1


if __name__ == "__main__":
    raise SystemExit(main())
