#!/usr/bin/env python3
"""Run a skill's eval cases against the installed Claude CLI.

Cases live in .claude/skills-meta/evals/<skill>.cases.json. Every run happens in a
fresh temp workspace so no context bleeds between trials, and ablation works by simply
not copying the skill into that workspace -- the real skill directory is never moved.

    python scripts/run_evals.py --skill skill-builder --trials 3
    python scripts/run_evals.py --skill skill-builder --ablation
    python scripts/run_evals.py --skill skill-builder --case 17 --dry-run
"""

from __future__ import annotations

import argparse
import json
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

REPO = Path(__file__).resolve().parents[4]
SKILLS = REPO / ".claude" / "skills"
EVALS = REPO / ".claude" / "skills-meta" / "evals"


def load_cases(skill: str) -> list[dict]:
    path = EVALS / f"{skill}.cases.json"
    if not path.exists():
        sys.exit(f"no case file: {path}")
    cases = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(cases, list) or not cases:
        sys.exit(f"{path} must hold a non-empty JSON array")
    return cases


def find_cli() -> str:
    cli = shutil.which("claude")
    if not cli:
        sys.exit("claude CLI not found on PATH -- cannot run live trials. Stopping "
                 "rather than reporting ungrounded results.")
    return cli


# Environment declarations a grounding probe must be able to discover. Without these the
# workspace looks like a project with no data sources at all, so a grounding case would
# report `absent` instead of `down` -- passing or failing for the wrong reason.
ENV_FILES = (".mcp.json", "docker-compose.yml", ".env")


def make_workspace(skill: str, ablation: bool) -> Path:
    ws = Path(tempfile.mkdtemp(prefix=f"eval-{skill}-"))
    (ws / ".claude" / "skills-meta" / "evals").mkdir(parents=True)
    (ws / ".claude" / "skills-meta" / "notes").mkdir(parents=True)
    dest = ws / ".claude" / "skills"
    dest.mkdir(parents=True)
    if not ablation:
        shutil.copytree(SKILLS / skill, dest / skill)
    for name in ENV_FILES:
        src = REPO / name
        if src.exists():
            shutil.copy2(src, ws / name)
    return ws


def check(kind: str, spec: dict, output: str, ws: Path) -> tuple[bool, str]:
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
                            capture_output=True).returncode
        return rc == 0, f"command_exit_0 {spec['command']!r}"
    return False, f"UNSUPPORTED check kind {kind!r} -- treated as a failure, not a pass"


def run_case(cli: str, case: dict, skill: str, ablation: bool, timeout: int,
             accept_edits: bool) -> tuple[bool, list[str]]:
    # A workflow skill with a human gate cannot be exercised by one prompt: it stops at the
    # gate, correctly, and every check on later behavior is then unsatisfiable. `turns` walks
    # the conversation past the gate. Single-turn cases keep using `prompt`.
    prompts = case.get("turns") or [case["prompt"]]
    ws = make_workspace(skill, ablation)
    try:
        out = ""
        for i, p in enumerate(prompts):
            cmd = [cli, "-p"]
            if i:
                cmd.append("--continue")
            if accept_edits:
                cmd += ["--permission-mode", "acceptEdits"]
            cmd.append(p)
            # encoding must be pinned: the default locale codec (cp1252 on Windows) cannot
            # decode the UTF-8 the CLI emits, and that surfaces as a reader-thread crash.
            proc = subprocess.run(cmd, cwd=ws, capture_output=True, text=True,
                                  encoding="utf-8", errors="replace", timeout=timeout)
            out += (proc.stdout or "") + (proc.stderr or "")
        notes, passed = [], True
        for spec in case.get("expected_checks", []):
            ok, label = check(spec.get("kind", ""), spec, out, ws)
            notes.append(("ok   " if ok else "FAIL ") + label)
            passed &= ok
        return passed, notes
    except subprocess.TimeoutExpired:
        return False, [f"FAIL timeout after {timeout}s (per turn)"]
    finally:
        shutil.rmtree(ws, ignore_errors=True)


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--skill", required=True)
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
    ap.add_argument("--dry-run", action="store_true",
                    help="print the plan and spawn nothing")
    args = ap.parse_args()

    cases = load_cases(args.skill)
    if args.case:
        wanted = set(args.case)
        cases = [c for c in cases if c.get("id") in wanted]
        if not cases:
            sys.exit(f"no cases matched ids {sorted(wanted)}")

    mode = "ablation" if args.ablation else "live"
    print(f"{args.skill}: {len(cases)} cases x {args.trials} trials, mode={mode}")
    if args.dry_run:
        for c in cases:
            turns = c.get("turns") or [c["prompt"]]
            print(f"  [{c.get('id')}] {c.get('type')} ({len(turns)} turn"
                  f"{'s' if len(turns) > 1 else ''}): {turns[0][:64]}")
        return 0

    cli = find_cli()
    consistent = 0
    for c in cases:
        results = [run_case(cli, c, args.skill, args.ablation, args.timeout,
                            args.accept_edits) for _ in range(args.trials)]
        passes = sum(1 for ok, _ in results if ok)
        verdict = "PASS" if passes == args.trials else (
            "FLAKY" if passes else "FAIL")
        consistent += verdict == "PASS"
        print(f"  [{c.get('id')}] {c.get('type'):17} {verdict} ({passes}/{args.trials})")
        if verdict != "PASS":
            for line in results[0][1]:
                print(f"        {line}")

    print(f"\nconsistent: {consistent}/{len(cases)} "
          f"(scored on passing every trial, not best-of)")
    print("Record this under ## Results in "
          f".claude/skills-meta/evals/{args.skill}.md, failures included.")
    return 0 if consistent == len(cases) else 1


if __name__ == "__main__":
    raise SystemExit(main())
