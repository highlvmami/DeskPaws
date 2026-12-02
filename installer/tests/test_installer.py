"""Kurulum sihirbazının arayüzden bağımsız kısmı (python -m pytest installer/tests)."""
import json
import tarfile
import io
import zipfile
from pathlib import Path

import pytest

from installer import core
from installer import package as pkg

PACKAGE = {"DeskPaws.exe": b"MZ" * 500,
           "resources/app.asar": b"a" * 3000,
           "locales/tr.pak": b"p" * 100,
           "ffmpeg.dll": b"d" * 700,
           "LICENSE.electron.txt": b"MIT\n"}


def _app_dir(tmp: Path) -> Path:
    root = tmp / "win-unpacked"
    for rel, data in PACKAGE.items():
        (root / rel).parent.mkdir(parents=True, exist_ok=True)
        (root / rel).write_bytes(data)
    return root


def _zip(path: Path) -> Path:
    with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as zf:
        for name, data in PACKAGE.items():
            zf.writestr(f"DeskPaws/{name}", data)
    return path


def test_parse_release_prefers_tar_xz_and_reads_digest():
    data = {"tag_name": "v0.2.0", "published_at": "2026-12-03T10:00:00Z",
            "assets": [{"name": "DeskPaws-Setup.exe", "browser_download_url": "u0", "size": 5},
                       {"name": "DeskPaws-windows.zip", "browser_download_url": "u1", "size": 9},
                       {"name": "DeskPaws-windows.tar.xz", "browser_download_url": "u2",
                        "size": 7, "digest": "sha256:ABC"}]}
    rel = core.parse_release(data)
    assert (rel.version, rel.url, rel.size, rel.sha256, rel.published) == \
        ("0.2.0", "u2", 7, "abc", "2026-12-03")
    with pytest.raises(RuntimeError):
        core.parse_release({"tag_name": "v1", "assets": [{"name": "DeskPaws-Setup.exe"}]})


def test_file_kinds_and_formatting():
    assert core.file_kind("DeskPaws.exe") == "Uygulama"
    assert core.file_kind("resources/app.asar") == "Uygulama paketi"
    assert core.file_kind("locales/tr.pak") == "Arayüz kaynağı"
    assert core.file_kind("ffmpeg.dll") == "Kütüphane"
    assert core.file_kind("chrome-sandbox") == "Diğer"
    assert core.human_size(512) == "512 B"
    assert core.human_size(1536) == "1.5 KB"
    assert core.human_time(75) == "1 dk 15 sn"


@pytest.mark.parametrize("kind", ["tar.xz", "zip"])
def test_install_downloads_verifies_and_extracts_every_file(tmp_path, kind):
    if kind == "tar.xz":
        archive = tmp_path / "DeskPaws-windows.tar.xz"
        info = pkg.pack(_app_dir(tmp_path), archive, preset=1)
        assert info["files"] == len(PACKAGE)
    else:
        archive = _zip(tmp_path / "DeskPaws-windows.zip")
    rel = core.ReleaseInfo("0.2.0", archive.as_uri(), archive.stat().st_size,
                           sha256=pkg.sha256_file(archive))
    target = tmp_path / "Programs" / "DeskPaws"
    seen, phases = [], []
    report = core.install(rel, target, tmp_path / "work",
                          on_file=lambda e, i, n: seen.append((e.path, i, n)),
                          on_phase=phases.append)
    assert phases == ["download", "verify", "extract"]
    assert sorted(p for p, _, _ in seen) == sorted(PACKAGE)
    assert seen[-1][1] == seen[-1][2] == len(PACKAGE)  # ilerleme %100'e ulaşır
    for rel_path, data in PACKAGE.items():
        assert (target / rel_path).read_bytes() == data
    assert report.total_size == sum(len(d) for d in PACKAGE.values())
    assert report.by_kind()[0][0] == "Uygulama paketi"
    assert not (tmp_path / "work").exists()

    core.finalize(report, desktop=False, start_menu=False, autostart=False)
    assert core.installed_version(target) == "0.2.0"
    manifest = json.loads((target / core.MANIFEST).read_text(encoding="utf-8"))
    assert manifest["file_count"] == len(PACKAGE)
    assert (target / core.UNINSTALLER).exists()


def test_corrupt_download_is_rejected(tmp_path):
    archive = _zip(tmp_path / "DeskPaws-windows.zip")
    rel = core.ReleaseInfo("1", archive.as_uri(), archive.stat().st_size, sha256="0" * 64)
    with pytest.raises(pkg.VerifyError):
        core.install(rel, tmp_path / "t", tmp_path / "w")


def test_package_without_exe_and_path_traversal_are_rejected(tmp_path):
    bad = tmp_path / "x.zip"
    with zipfile.ZipFile(bad, "w") as zf:
        zf.writestr("DeskPaws/readme.txt", b"x")
    with pytest.raises(RuntimeError):
        pkg.extract(bad, tmp_path / "a")

    evil = tmp_path / "evil.tar.xz"
    with tarfile.open(evil, "w:xz") as tf:
        for name in ("DeskPaws/DeskPaws.exe", "DeskPaws/../../kacak.txt"):
            ti = tarfile.TarInfo(name)
            ti.size = 2
            tf.addfile(ti, io.BytesIO(b"MZ"))
    with pytest.raises(RuntimeError):
        pkg.extract(evil, tmp_path / "b")
    assert not (tmp_path / "kacak.txt").exists()


def test_cancel_stops_extraction(tmp_path):
    import threading
    archive = _zip(tmp_path / "p.zip")
    ev = threading.Event()
    ev.set()
    with pytest.raises(pkg.Cancelled):
        pkg.extract(archive, tmp_path / "t", cancel=ev)


def test_uninstall_script_and_autostart_command():
    target = Path("C:/Users/Oruçoğlu/AppData/Local/Programs/DeskPaws")
    script = core.uninstall_script(target, ["C:/Users/x/Desktop/DeskPaws.lnk"])
    assert "taskkill /IM DeskPaws.exe" in script
    assert 'del /q "C:/Users/x/Desktop/DeskPaws.lnk"' in script
    assert r"CurrentVersion\Run" in script and "/v DeskPaws" in script
    assert "Uninstall\\DeskPaws" in script
    assert str(target) in script and script.endswith("\r\n")
    assert core.autostart_command(target).endswith('DeskPaws.exe" --hidden')


def test_wizard_builds_without_errors():
    tk = pytest.importorskip("tkinter")
    try:
        root = tk.Tk()
    except tk.TclError:
        pytest.skip("ekran yok")
    root.withdraw()
    from installer import wizard
    w = wizard.Wizard(root)
    for step in range(4):
        w._show(step)
        root.update()
    root.destroy()
