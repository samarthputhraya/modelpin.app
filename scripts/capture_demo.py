"""Capture the offline demo at build (spec section 10, copy C11, C15).

Installs modelpin at the release version into a private virtual environment, runs the README's
`mp:smoke` commands (read from the engine at the release tag) in a temporary folder, and writes
src/data/generated/demo.json: the commands, the last command's output and exit code, the version
the tool reports, the scenario count, and when it ran (UTC). No API is called: the demo uses
recorded answers.

Run after scripts/export.py (it reads build.json for the tag).
"""

from __future__ import annotations

import datetime as dt
import json
import os
import re
import shlex
import subprocess
import sys
import tempfile
import venv
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
GEN = ROOT / "src" / "data" / "generated"
VENV = ROOT / ".cache" / "demo-venv"
INSTALL = "pip install modelpin"


def smoke_commands(readme: str) -> list[str]:
    m = re.search(r"<!-- mp:smoke -->\s*```(?:bash|sh)?\n(.*?)```", readme, re.S)
    if not m:
        sys.exit("the README at the release tag has no mp:smoke block")
    return [ln.strip() for ln in m.group(1).splitlines() if ln.strip()]


def ensure_venv(version: str) -> Path:
    bindir = VENV / ("Scripts" if os.name == "nt" else "bin")
    exe = bindir / ("modelpin.exe" if os.name == "nt" else "modelpin")
    marker = VENV / f".modelpin-{version}"
    if not marker.exists():
        venv.EnvBuilder(with_pip=True, clear=True).create(VENV)
        py = bindir / ("python.exe" if os.name == "nt" else "python")
        subprocess.run(
            [
                str(py),
                "-m",
                "pip",
                "install",
                "--quiet",
                "--disable-pip-version-check",
                f"modelpin=={version}",
            ],
            check=True,
        )
        marker.write_text(version, encoding="utf-8")
    if not exe.exists():
        sys.exit(f"modelpin was not installed at {exe}")
    return bindir


def main() -> None:
    build = json.loads((GEN / "build.json").read_text(encoding="utf-8"))
    engine = Path(os.environ.get("ENGINE_DIR") or ROOT / ".cache" / "engine")
    readme = subprocess.run(
        ["git", "-C", str(engine), "show", f"{build['tag']}:README.md"],
        check=True,
        capture_output=True,
        text=True,
        encoding="utf-8",
    ).stdout
    if INSTALL not in readme:
        sys.exit(f"the README at {build['tag']} no longer says `{INSTALL}`")
    commands = smoke_commands(readme)
    bindir = ensure_venv(build["version"])
    env = {
        **os.environ,
        "PATH": str(bindir) + os.pathsep + os.environ.get("PATH", ""),
        "NO_COLOR": "1",
        "TERM": "dumb",
        "COLUMNS": "400",  # one logical line per printed line; the page wraps them
        "PYTHONIOENCODING": "utf-8",
    }
    version_out = subprocess.run(
        ["modelpin", "version"],
        env=env,
        capture_output=True,
        text=True,
        encoding="utf-8",
        check=True,
        shell=os.name == "nt",
    ).stdout.strip()
    if version_out != f"modelpin {build['version']}":
        sys.exit(f"installed {version_out!r}, expected modelpin {build['version']}")

    with tempfile.TemporaryDirectory(prefix="mp-demo-") as tmp:
        cwd = Path(tmp)
        last = None
        for cmd in commands:
            words = shlex.split(cmd)
            if words[0] == "cd":
                cwd = cwd / words[1]
                continue
            last = subprocess.run(
                words,
                cwd=cwd,
                env=env,
                capture_output=True,
                text=True,
                encoding="utf-8",
                shell=os.name == "nt",
            )
            if last.returncode not in (0, 1):
                sys.exit(
                    f"`{cmd}` exited {last.returncode}:\n{last.stdout}\n{last.stderr}"
                )
        if last is None:
            sys.exit("the mp:smoke block has no command to run")

    out = last.stdout.replace("\r\n", "\n").rstrip("\n")
    m = re.search(r"\((\d+) scenario\(s\) x(\d+) runs\)", out)
    if not m:
        sys.exit("could not read the scenario count from the check output")
    data = {
        "commands": [INSTALL, *commands],
        "lastCommand": commands[-1],
        "output": out,
        "exitCode": last.returncode,
        "version": build["version"],
        "scenarios": int(m.group(1)),
        "runs": int(m.group(2)),
        "capturedAt": dt.datetime.now(dt.UTC)
        .replace(microsecond=0)
        .isoformat()
        .replace("+00:00", "Z"),
        "platform": sys.platform,
    }
    (GEN / "demo.json").write_text(
        json.dumps(data, indent=1, ensure_ascii=False) + "\n", encoding="utf-8"
    )
    print(
        f"captured the offline demo from modelpin {build['version']}: exit {last.returncode}, {data['scenarios']} scenarios"
    )


if __name__ == "__main__":
    main()
