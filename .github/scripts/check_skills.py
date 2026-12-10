#!/usr/bin/env python3
"""Check every skill in skills/ against the basic Agent Skills rules.

- SKILL.md exists and starts with YAML frontmatter
- name: lowercase letters, numbers and hyphens, max 64 characters, same as the folder name
- description: present, max 1024 characters
- every skill is listed in .claude-plugin/marketplace.json, and every listed path exists
"""

import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
NAME_RE = re.compile(r"^[a-z0-9]+(-[a-z0-9]+)*$")


def frontmatter(text: str) -> dict:
    if not text.startswith("---"):
        return {}
    end = text.find("\n---", 3)
    if end == -1:
        return {}
    fields, key = {}, None
    for line in text[3:end].splitlines():
        top = re.match(r"^([A-Za-z0-9_-]+):\s*(.*)$", line)
        if top:
            key, value = top.group(1), top.group(2).strip()
            fields[key] = "" if value in (">", "|", ">-", "|-") else value
        elif key and line.startswith(" "):
            fields[key] = (fields[key] + " " + line.strip()).strip()
    return fields


def main() -> int:
    errors = []
    skills = sorted(p for p in (ROOT / "skills").iterdir() if p.is_dir())
    for skill in skills:
        md = skill / "SKILL.md"
        if not md.exists():
            errors.append(f"{skill.name}: no SKILL.md")
            continue
        fm = frontmatter(md.read_text(encoding="utf-8"))
        name, desc = fm.get("name", ""), fm.get("description", "")
        if not NAME_RE.match(name) or len(name) > 64:
            errors.append(f"{skill.name}: bad name {name!r}")
        if name != skill.name:
            errors.append(f"{skill.name}: name {name!r} does not match folder name")
        if not desc:
            errors.append(f"{skill.name}: no description")
        elif len(desc) > 1024:
            errors.append(f"{skill.name}: description is {len(desc)} characters (max 1024)")

    market = json.loads((ROOT / ".claude-plugin" / "marketplace.json").read_text(encoding="utf-8"))
    listed = set()
    for plugin in market.get("plugins", []):
        for rel in plugin.get("skills", []):
            path = (ROOT / rel).resolve()
            listed.add(path)
            if not (path / "SKILL.md").exists():
                errors.append(f"marketplace.json: {rel} has no SKILL.md")
    for skill in skills:
        if skill.resolve() not in listed:
            errors.append(f"{skill.name}: not listed in .claude-plugin/marketplace.json")

    for line in errors:
        print("FAIL", line)
    print(f"{len(skills)} skills checked, {len(errors)} problems")
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())
