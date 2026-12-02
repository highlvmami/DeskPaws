import sys
from pathlib import Path


def _arg(name: str) -> str | None:
    if name in sys.argv:
        i = sys.argv.index(name)
        if i + 1 < len(sys.argv):
            return sys.argv[i + 1]
    return None


if len(sys.argv) >= 2 and sys.argv[1] == "--self-test":
    from installer.selftest import run

    raise SystemExit(run(sys.argv[2:]))

target = _arg("--target")
if "--update" in sys.argv and target:
    from installer.updater import run as update

    raise SystemExit(update(Path(target)))

from installer.wizard import main

raise SystemExit(main(Path(target) if target else None))
