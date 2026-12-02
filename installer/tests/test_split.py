"""Bölünmüş paket: ilk kurulumda iki parça, güncellemede yalnızca uygulama parçası."""
from pathlib import Path

from installer import core
from installer import package as pkg


def _fake_app(root: Path, asar: bytes) -> Path:
    app = root / "win-unpacked"
    (app / "resources" / "packs" / "cat").mkdir(parents=True)
    (app / "locales").mkdir()
    (app / "DeskPaws.exe").write_bytes(b"MZ" + b"\0" * 1000)
    (app / "ffmpeg.dll").write_bytes(b"dll" * 500)
    (app / "locales" / "tr.pak").write_bytes(b"pak")
    (app / "resources" / "app.asar").write_bytes(asar)
    (app / "resources" / "packs" / "cat" / "manifest.json").write_text("{}")
    return app


def _release(parts: tuple[Path, Path], version: str) -> core.ReleaseInfo:
    app, rt = parts
    a = lambda p: pkg.Asset(p.name, p.as_uri(), p.stat().st_size, pkg.sha256_file(p))  # noqa: E731
    return core.ReleaseInfo(version, "file:///none", 0, app=a(app), runtime=a(rt),
                            runtime_id=rt.name[len(pkg.RUNTIME_PREFIX):-len(".tar.xz")])


def test_split_install_then_app_only_update(tmp_path: Path) -> None:
    v1 = pkg.split(_fake_app(tmp_path / "v1", b"one"), tmp_path / "p1")
    v2 = pkg.split(_fake_app(tmp_path / "v2", b"two"), tmp_path / "p2")
    assert v1[1].name == v2[1].name  # same runtime -> same id
    target = tmp_path / "Kurulum Oruçoğlu" / "DeskPaws"

    rel1 = _release(v1, "1.0.0")
    assert [k for k, _ in core.plan(rel1, target)] == ["runtime", "app"]
    report = core.install(rel1, target, tmp_path / "w1")
    core.finalize(report, False, False, False)
    assert (target / "DeskPaws.exe").is_file()

    (target / "resources" / "eski.txt").write_text("x")
    rel2 = _release(v2, "1.0.1")
    assert [k for k, _ in core.plan(rel2, target)] == ["app"]
    report = core.install(rel2, target, tmp_path / "w2")
    core.finalize(report, False, False, False)
    assert (target / "resources" / "app.asar").read_bytes() == b"two"
    assert not (target / "resources" / "eski.txt").exists()
    assert report.downloaded == rel2.app.size
    assert {f.path for f in report.files} >= {"DeskPaws.exe", "resources/app.asar"}


def test_runtime_change_downloads_both(tmp_path: Path) -> None:
    v1 = pkg.split(_fake_app(tmp_path / "v1", b"one"), tmp_path / "p1")
    app2 = _fake_app(tmp_path / "v2", b"two")
    (app2 / "ffmpeg.dll").write_bytes(b"new")
    v2 = pkg.split(app2, tmp_path / "p2")
    target = tmp_path / "DeskPaws"
    core.finalize(core.install(_release(v1, "1"), target, tmp_path / "w"), False, False, False)
    assert [k for k, _ in core.plan(_release(v2, "2"), target)] == ["runtime", "app"]


def test_split_reuses_previous_runtime(tmp_path: Path) -> None:
    app = _fake_app(tmp_path / "app", b"v1")
    _, first_rt = pkg.split(app, tmp_path / "a")
    first_rt.write_bytes(b"marker")  # proves the file was copied, not recompressed
    _, rt = pkg.split(app, tmp_path / "b", reuse=tmp_path / "a")
    assert rt.read_bytes() == b"marker"
