"""Export the engine's released data for the site build.

Reads the Modelpin engine repository at its latest release tag (vX.Y.Z, never `main`, never the
floating `v1`) and writes JSON under src/data/generated/ for the Astro pages. Every number and date
on the site comes from these files.

Environment:
  ENGINE_DIR   a local clone of the engine (default: clone into .cache/engine)
  ENGINE_TAG   force a tag (default: the highest vX.Y.Z tag)
  BUILD_TIME   ISO UTC timestamp to build against (default: now); days-left is computed from it
"""

from __future__ import annotations

import datetime as dt
import json
import os
import re
import subprocess
import sys
from pathlib import Path
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "src" / "data" / "generated"
ENGINE_URL = "https://github.com/samarthputhraya/modelpin.git"
ENGINE_WEB = "https://github.com/samarthputhraya/modelpin"
VENDORS = {"openai": "OpenAI", "anthropic": "Anthropic", "google": "Google"}
TAG_RE = re.compile(r"^v(\d+)\.(\d+)\.(\d+)$")


def git(engine: Path, *args: str) -> str:
    return subprocess.run(
        ["git", "-C", str(engine), *args],
        check=True,
        capture_output=True,
        text=True,
        encoding="utf-8",
    ).stdout


def engine_dir() -> Path:
    env = os.environ.get("ENGINE_DIR")
    if env:
        return Path(env).resolve()
    path = ROOT / ".cache" / "engine"
    if (path / ".git").exists():
        subprocess.run(
            ["git", "-C", str(path), "fetch", "--quiet", "--tags", "--force", "origin"],
            check=True,
        )
    else:
        path.parent.mkdir(parents=True, exist_ok=True)
        subprocess.run(
            ["git", "clone", "--quiet", "--filter=blob:none", ENGINE_URL, str(path)],
            check=True,
        )
    return path


def release_tag(engine: Path) -> str:
    forced = os.environ.get("ENGINE_TAG")
    tags = [t for t in git(engine, "tag", "--list").split() if TAG_RE.match(t)]
    if forced:
        if forced not in tags:
            sys.exit(f"ENGINE_TAG {forced} is not a release tag of the engine")
        return forced
    if not tags:
        sys.exit("the engine has no vX.Y.Z release tag")
    return max(tags, key=lambda t: tuple(int(x) for x in t[1:].split(".")))


def build_time() -> dt.datetime:
    env = os.environ.get("BUILD_TIME")
    if env:
        return dt.datetime.fromisoformat(env.replace("Z", "+00:00")).astimezone(dt.UTC)
    return dt.datetime.now(dt.UTC).replace(microsecond=0)


def write(name: str, data: object) -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / name).write_text(
        json.dumps(data, indent=1, ensure_ascii=False) + "\n", encoding="utf-8"
    )


def registry(raw: str, today: dt.date) -> dict:
    doc = json.loads(raw)
    models = doc["models"]
    ids = {m["id"] for m in models}
    entries, pages = [], []
    for m in models:
        vendor = m["provider"]
        if vendor not in VENDORS:
            sys.exit(f"unknown provider {vendor!r} on {m['id']}")
        for field in ("source_url", "fetched_at", "notes"):
            if not m.get(field):
                sys.exit(f"{m['id']} has no {field}; every page must show it")
        retired = m.get("retired_at")
        days = (dt.date.fromisoformat(retired) - today).days if retired else None
        e = {
            "id": m["id"],
            "vendor": vendor,
            "vendorName": VENDORS[vendor],
            "family": m["family"],
            "status": m["status"],
            "deprecatedAt": m.get("deprecated_at"),
            "retiredAt": retired,
            "daysLeft": days,
            "replacementId": m.get("replacement_id"),
            "replacementInRegistry": m.get("replacement_id") in ids,
            "aliases": m.get("aliases") or [],
            "modality": m.get("modality"),
            "sourceUrl": m["source_url"],
            "sourceHost": urlparse(m["source_url"]).hostname,
            "fetchedAt": m["fetched_at"],
            "notes": m["notes"],
        }
        entries.append(e)
        pages.append(
            {"vendor": vendor, "slug": m["id"], "entry": m["id"], "alias": False}
        )
        for a in e["aliases"]:
            pages.append({"vendor": vendor, "slug": a, "entry": m["id"], "alias": True})
    slugs = [(p["vendor"], p["slug"]) for p in pages]
    if len(slugs) != len(set(slugs)):
        sys.exit("two registry pages would share one URL")
    fetched = sorted(e["fetchedAt"] for e in entries)
    return {
        "schema": doc.get("schema"),
        "entries": entries,
        "pages": pages,
        "counts": {
            "entries": len(entries),
            "aliases": sum(len(e["aliases"]) for e in entries),
            "pages": len(pages),
            "text": sum(1 for e in entries if not e["modality"]),
            "byVendor": {
                v: sum(1 for e in entries if e["vendor"] == v) for v in VENDORS
            },
        },
        "fetchedRange": [fetched[0], fetched[-1]],
        "vendors": [{"id": k, "name": n} for k, n in VENDORS.items()],
    }


def main() -> None:
    engine = engine_dir()
    tag = release_tag(engine)
    commit = git(engine, "rev-list", "-n", "1", tag).strip()
    now = build_time()
    today = now.date()

    def at_tag(path: str) -> str:
        return git(engine, "show", f"{tag}:{path}")

    raw_registry = at_tag("data/models.json")
    write(
        "build.json",
        {
            "tag": tag,
            "version": tag[1:],
            "commit": commit,
            "builtAt": now.isoformat().replace("+00:00", "Z"),
            "buildDate": today.isoformat(),
            "engineRepo": ENGINE_WEB,
            "engineAtTag": f"{ENGINE_WEB}/blob/{tag}",
        },
    )
    write("registry.json", registry(raw_registry, today))
    # the daily canary's results, from the engine's gh-pages branch (decision T2)
    canary = json.loads(git(engine, "show", "origin/gh-pages:canary/results.json"))
    runs = sorted(canary["runs"], key=lambda r: (r["date"], r["model"]), reverse=True)
    write(
        "canary.json",
        {
            "runs": runs,
            "first": runs[-1]["date"],
            "last": runs[0]["date"],
            "models": sorted({r["model"] for r in runs}),
            "results": {
                k: sum(1 for r in runs if r["result"] == k)
                for k in sorted({r["result"] for r in runs})
            },
            "pagesBase": "https://samarthputhraya.github.io/Modelpin/",
        },
    )
    # the shipped file, byte for byte, for /registry.json
    (OUT / "registry-shipped.json").write_text(raw_registry, encoding="utf-8")
    print(f"exported modelpin {tag} ({commit[:7]}) for build date {today}")


if __name__ == "__main__":
    main()
