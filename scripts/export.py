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
#: Every id and alias in the registry today matches this (100 models at v0.5.7).
ID_SHAPE = re.compile(r"[A-Za-z0-9][A-Za-z0-9._:@+-]*")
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


#: Shutdown dates from this day on get a page, /shutdowns/<date>/ (MP-472). It is the day those pages
#: were written, so they cover the dates that were still ahead then. A page stays after its day for as
#: long as the registry carries that date; if a release drops or moves it, the address goes too.
SHUTDOWN_PAGES_FROM = "2026-12-26"

#: Google sets dates for two services on two pages, and they differ, so a date page names the service
#: whose page the date was read from: (group id, name, whether its dates are only the earliest). The
#: Gemini API page calls its own "the earliest possible dates on which a model might be retired".
GOOGLE_PAGES = {
    "docs.cloud.google.com": ("vertex", "Vertex AI", False),
    "ai.google.dev": ("gemini-api", "Gemini API", True),
}

#: The registry carries one replacement per entry. Where the date is Vertex AI's and the replacement is
#: the Gemini API's, the entry's note says so in these words, then names Vertex AI's own, and the site
#: says which service names which (MP-505).
GEMINI_API_REPLACEMENT = re.compile(
    r"carried as the replacement rather than Vertex's ([\w.-]*\w)"
)


def listed_on(entry: dict) -> tuple[str, str, bool]:
    """Who set an entry's shutdown date, as (group id, name, earliest only)."""
    if entry["vendor"] != "google":
        return entry["vendor"], VENDORS[entry["vendor"]], False
    if entry["sourceHost"] not in GOOGLE_PAGES:
        sys.exit(
            f"{entry['id']}: {entry['sourceHost']} is not a Google page with a name here"
        )
    return GOOGLE_PAGES[entry["sourceHost"]]


def shutdown_days(entries: list[dict]) -> list[dict]:
    """The registry by shutdown date, soonest first, then by who set it: what each date's page shows."""

    def names(listed: list[dict]) -> list[str]:
        # ids and aliases, the short everyday names (gpt-4o) before the dated ones
        found = [n for e in listed for n in (e["id"], *e["aliases"])]
        return sorted(found, key=lambda n: (len(n), n))

    days = []
    for date in sorted({e["retiredAt"] for e in entries if e["retiredAt"]}):
        if date < SHUTDOWN_PAGES_FROM:
            continue
        listed = [e for e in entries if e["retiredAt"] == date]
        groups: dict[tuple[str, str, bool], list[dict]] = {}
        for e in sorted(listed, key=lambda e: list(VENDORS).index(e["vendor"])):
            groups.setdefault(listed_on(e), []).append(e)
        days.append(
            {
                "date": date,
                "daysLeft": listed[0]["daysLeft"],
                "ids": names(listed),
                "vendors": [
                    {
                        "id": group,
                        "vendor": mine[0]["vendor"],
                        "name": name,
                        "earliest": earliest,
                        "entries": [e["id"] for e in mine],
                        "ids": names(mine),
                    }
                    for (group, name, earliest), mine in groups.items()
                ],
            }
        )
    return days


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
        # Registry text is data (security assessment 2026-12, W-03): an id becomes a URL path and
        # JSON-LD, and a source becomes a link, so both are held to a strict shape here.
        for name in [
            m["id"],
            *(m.get("aliases") or []),
            m.get("replacement_id") or "x",
        ]:
            if not ID_SHAPE.fullmatch(name):
                sys.exit(
                    f"model id or alias {name!r} has characters a page path cannot hold"
                )
        if urlparse(m["source_url"]).scheme not in ("https", "http"):
            sys.exit(
                f"{m['id']} source_url is not an http(s) URL; it would become a live link"
            )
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
            "dateOn": None,
            "replacementOn": None,
            "replacementOther": None,
        }
        if vendor == "google":
            # from the first date page on, so the service stays named once the day has passed
            if retired and retired >= SHUTDOWN_PAGES_FROM:
                _, name, earliest = listed_on(e)
                e["dateOn"] = {"name": name, "earliest": earliest}
            other = GEMINI_API_REPLACEMENT.search(m["notes"])
            if other:
                e["replacementOn"] = "Gemini API"
                e["replacementOther"] = other.group(1)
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
        "days": shutdown_days(entries),
        "daysFrom": SHUTDOWN_PAGES_FROM,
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


#: Text the site may not print as the release has it (copy C4: never "30 seconds"; the measured
#: install plus demo took about 46 s). Each override is (file, old, new); the build fails if an
#: override no longer matches, so it is removed when the release fixes the source (MP-419).
OVERRIDES = [
    ("README.md", "## Try it in 30 seconds, offline", "## Try it offline"),
]

#: Site pages rendered from the release's Markdown (spec 7.3, decision C2). A README page lists
#: the README's `## ` sections it shows, in order; the first section's title is the page title
#: unless `title` is given.
DOC_PAGES = [
    {
        "path": "/docs/",
        "title": "Quickstart",
        "readme": [
            "Install",
            "Try it offline",
            "Use it on your app",
            "Reading the results",
        ],
    },
    {
        "path": "/docs/github-action/",
        "title": "GitHub Action",
        "readme": ["Run it in CI (GitHub Action)"],
    },
    {"path": "/docs/cli/", "title": "CLI", "readme": ["CLI reference"]},
    {"path": "/docs/how-it-works/", "file": "docs/how-it-works.md"},
    {
        "path": "/docs/providers/",
        "title": "Providers and cost",
        "readme": ["Providers and credentials", "Cost"],
    },
    {"path": "/docs/writing-scenarios/", "file": "docs/writing-scenarios.md"},
    {
        "path": "/docs/troubleshooting/",
        "title": "Troubleshooting",
        "readme": ["Troubleshooting"],
    },
    {
        "path": "/method/",
        "title": "Method",
        "readme": ["How it works", "Limits, and the evidence behind the design"],
    },
    {"path": "/method/fp-measurement/", "file": "docs/fp-measurement.md"},
    {"path": "/method/live-validation/", "file": "docs/live-validation.md"},
]
#: Each Report with the day it was published: the day its file first reached the engine's `main`.
#: The run date is read from its text and can be earlier, as it is for the census.
REPORTS = {
    "docs/reports/modelpin-drift-map-1.md": "2026-06-24",
    "docs/reports/modelpin-voicerag-abstention-1.md": "2026-09-05",
    "docs/reports/modelpin-shutdown-census-1.md": "2027-01-01",
}


def readme_sections(md: str) -> dict[str, str]:
    """`## ` sections of the README, keyed by title, bodies without the heading line."""
    out, title, buf, fence = {}, None, [], False
    for line in md.splitlines():
        if line.startswith("```"):
            fence = not fence
        if not fence and line.startswith("## "):
            if title is not None:
                out[title] = "\n".join(buf).strip("\n")
            title, buf = line[3:].strip(), []
        elif title is not None:
            buf.append(line)
    if title is not None:
        out[title] = "\n".join(buf).strip("\n")
    return out


def split_title(md: str, path: str) -> tuple[str, str]:
    """A document's `# ` title and the body after it."""
    lines = md.splitlines()
    for i, line in enumerate(lines):
        if line.startswith("# "):
            return line[2:].strip(), "\n".join(lines[i + 1 :]).strip("\n")
    sys.exit(f"{path} at the release tag has no '# ' title")


RUN_DATE = re.compile(
    r"\b(20\d\d-\d\d-\d\d)\b|\b(\d{1,2} (?:January|February|March|April|May|June|July"
    r"|August|September|October|November|December) 20\d\d)\b"
)


def run_date(body: str, path: str) -> str:
    """The first date in a Report's opening lines, as 2026-12-25 or as 25 December 2026."""
    m = RUN_DATE.search(body[:900])
    if not m:
        sys.exit(f"{path}: no run date in its opening lines")
    return m[1] or dt.datetime.strptime(m[2], "%d %B %Y").date().isoformat()


def docs(at_tag) -> dict:
    files: dict[str, str] = {}

    def read(path: str) -> str:
        if path not in files:
            text = at_tag(path)
            for f, old, new in OVERRIDES:
                if f == path:
                    if old not in text:
                        sys.exit(
                            f"override no longer matches {path}: {old!r}; remove it"
                        )
                    text = text.replace(old, new)
            files[path] = text
        return files[path]

    sections = readme_sections(read("README.md"))
    pages = []
    for p in DOC_PAGES:
        if "readme" in p:
            missing = [t for t in p["readme"] if t not in sections]
            if missing:
                sys.exit(
                    f"README at the release tag lost the section(s) {missing} that {p['path']} renders"
                )
            parts = [(t, sections[t]) for t in p["readme"]]
            if len(parts) == 1:
                body = parts[0][1]
            else:
                body = "\n\n".join(f"## {t}\n\n{b}" for t, b in parts)
            pages.append(
                {
                    "path": p["path"],
                    "title": p["title"],
                    "source": "README.md",
                    "sections": p["readme"],
                    "md": body,
                }
            )
        else:
            title, body = split_title(read(p["file"]), p["file"])
            pages.append(
                {"path": p["path"], "title": title, "source": p["file"], "md": body}
            )
    reports = []
    for path, published in REPORTS.items():
        title, body = split_title(read(path), path)
        slug = path.rsplit("/", 1)[1][:-3]
        reports.append(
            {
                "path": f"/reports/{slug}/",
                "slug": slug,
                "title": title,
                "runDate": run_date(body, path),
                "published": published,
                "source": path,
                "md": body,
            }
        )
    # CHANGELOG: released versions only (the Unreleased section is dropped, spec 7.3)
    releases, cur = [], None
    for line in read("CHANGELOG.md").splitlines():
        m = re.match(r"^## \[(\d+\.\d+\.\d+)\] - (\d{4}-\d\d-\d\d)", line)
        if m:
            cur = {"version": m.group(1), "date": m.group(2), "md": []}
            releases.append(cur)
        elif line.startswith("## "):
            cur = None
        elif cur is not None:
            cur["md"].append(line)
    for r in releases:
        r["md"] = "\n".join(r["md"]).strip("\n")
    if not releases:
        sys.exit("CHANGELOG at the release tag has no released version")
    return {
        "pages": pages,
        "reports": reports,
        "releases": releases,
        "sections": list(sections),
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
    write("docs.json", docs(at_tag))
    print(f"exported modelpin {tag} ({commit[:7]}) for build date {today}")


if __name__ == "__main__":
    main()
