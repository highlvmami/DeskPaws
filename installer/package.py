"""Windows paketinin (DeskPaws-windows.tar.xz / .zip) seçilmesi, doğrulanması, açılması ve üretilmesi.

* Sürümde ``DeskPaws-windows.tar.xz`` varsa o seçilir (tek parça LZMA, zip'ten küçük).
  Yoksa ``DeskPaws-windows.zip`` kullanılır.
* GitHub her sürüm dosyası için SHA-256 özeti (``digest``) yayınlar; indirilen paket bununla
  karşılaştırılır.
* .tar.xz paketinin ilk üyesi ``PAKET_BILGI`` dosyasıdır (dosya sayısı ve toplam boyut);
  böylece açarken ilerleme yüzdesi gösterilebilir.

Yayın iş akışı paketi şöyle üretir:
    python -m installer.package release/<sürüm>/win-unpacked DeskPaws-windows.tar.xz
"""
from __future__ import annotations

import hashlib
import io
import json
import shutil
import tarfile
import threading
import zipfile
from dataclasses import dataclass
from pathlib import Path, PurePosixPath
from typing import IO, Callable, Iterator

APP_NAME = "DeskPaws"
EXE_NAME = "DeskPaws.exe"
PREFERRED_SUFFIXES = ("windows.tar.xz", "windows.zip")
PAKET_BILGI = ".deskpaws-paket.json"
# Bölünmüş paket: büyük ve nadiren değişen çalışma ortamı (Electron) + küçük uygulama kısmı.
# Güncellemede çalışma ortamı aynıysa yalnızca uygulama kısmı (birkaç MB) indirilir.
APP_PART = f"{APP_NAME}-app.tar.xz"
RUNTIME_PREFIX = f"{APP_NAME}-runtime-"
APP_DIR = "resources"


def is_app_file(rel: str) -> bool:
    """Uygulamanın kendisine ait dosyalar (``resources/``); geri kalanı Electron çalışma ortamı."""
    return rel.replace("\\", "/").split("/", 1)[0] == APP_DIR


class Cancelled(Exception):
    """Kullanıcı işlemi iptal etti."""


class VerifyError(RuntimeError):
    """İndirilen paket yayınlanan SHA-256 özetiyle uyuşmuyor."""


@dataclass
class Asset:
    name: str
    url: str
    size: int = 0
    sha256: str = ""


def pick_asset(assets: list[dict]) -> Asset | None:
    """Sürüm dosyaları arasından tercih sırasına göre Windows paketini seçer."""
    for suffix in PREFERRED_SUFFIXES:
        for a in assets:
            name = str(a.get("name", ""))
            if name.endswith(suffix):
                digest = str(a.get("digest") or "")
                sha = digest.split(":", 1)[1] if digest.startswith("sha256:") else ""
                return Asset(name, a.get("browser_download_url", ""), int(a.get("size") or 0),
                             sha.lower())
    return None


def _asset(a: dict) -> Asset:
    digest = str(a.get("digest") or "")
    sha = digest.split(":", 1)[1] if digest.startswith("sha256:") else ""
    return Asset(str(a.get("name", "")), a.get("browser_download_url", ""),
                 int(a.get("size") or 0), sha.lower())


def pick_parts(assets: list[dict]) -> tuple[Asset, Asset, str] | None:
    """(uygulama, çalışma ortamı, çalışma ortamı kimliği); sürümde bölünmüş paket yoksa None."""
    app = next((a for a in assets if a.get("name") == APP_PART), None)
    rt = next((a for a in assets if str(a.get("name", "")).startswith(RUNTIME_PREFIX)
               and str(a.get("name", "")).endswith(".tar.xz")), None)
    if not app or not rt:
        return None
    rid = str(rt["name"])[len(RUNTIME_PREFIX):-len(".tar.xz")]
    return _asset(app), _asset(rt), rid


def archive_name(url: str) -> str:
    """İndirilen dosyanın yerel adı (uzantı açma yöntemini belirler)."""
    return f"{APP_NAME}-windows.tar.xz" if url.lower().endswith(".tar.xz") \
        else f"{APP_NAME}-windows.zip"


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as fh:
        while chunk := fh.read(1 << 20):
            h.update(chunk)
    return h.hexdigest()


def verify(path: Path, expected_sha256: str) -> None:
    """Özet biliniyorsa dosyayı doğrular; uyuşmazsa ``VerifyError``."""
    if not expected_sha256:
        return
    if sha256_file(path) != expected_sha256.lower():
        raise VerifyError("İndirilen paket bozuk ya da eksik (SHA-256 uyuşmuyor). "
                          "Lütfen tekrar deneyin.")


@dataclass
class Member:
    path: str        # paket köküne göre (DeskPaws/ öneki atılmış)
    size: int
    compressed: int  # zip'te sıkıştırılmış boyut, tar.xz'de 0


def _safe_dest(root: Path, rel: str) -> Path:
    dest = (root / rel).resolve()
    if root not in dest.parents:
        raise RuntimeError(f"Geçersiz dosya yolu: {rel}")
    return dest


def _iter_zip(archive: Path) -> Iterator[tuple[Member, int, IO[bytes]]]:
    with zipfile.ZipFile(archive) as zf:
        files = [m for m in zf.infolist() if not m.is_dir()]
        exe = next((m.filename for m in files if PurePosixPath(m.filename).name == EXE_NAME),
                   None)
        if exe is None:
            raise RuntimeError(f"Pakette {EXE_NAME} bulunamadı.")
        parent = str(PurePosixPath(exe).parent)
        prefix = "" if parent == "." else parent + "/"
        members = [m for m in files if m.filename.startswith(prefix)]
        for m in members:
            with zf.open(m) as src:
                yield Member(m.filename[len(prefix):], m.file_size, m.compress_size), \
                    len(members), src


def _iter_tar(archive: Path, require_exe: bool = True) -> Iterator[tuple[Member, int, IO[bytes]]]:
    total = 0
    prefix: str | None = None
    seen_exe = False
    with tarfile.open(archive, mode="r|xz") as tf:  # akış: paket tek geçişte açılır
        for info in tf:
            name = info.name[2:] if info.name.startswith("./") else info.name
            if name == PAKET_BILGI:
                fh = tf.extractfile(info)
                try:
                    total = int(json.loads(fh.read().decode("utf-8")).get("files", 0))
                except (ValueError, AttributeError):
                    total = 0
                continue
            if not info.isfile():
                continue
            if prefix is None:
                first = name.split("/", 1)[0]
                prefix = first + "/" if "/" in name else ""
            if not name.startswith(prefix):
                continue
            rel = name[len(prefix):]
            seen_exe = seen_exe or rel == EXE_NAME
            src = tf.extractfile(info)
            if src is not None:
                yield Member(rel, info.size, 0), total, src
    if require_exe and not seen_exe:
        raise RuntimeError(f"Pakette {EXE_NAME} bulunamadı.")


def iter_members(archive: Path, require_exe: bool = True
                 ) -> Iterator[tuple[Member, int, IO[bytes]]]:
    """(üye, toplam dosya sayısı (bilinmiyorsa 0), içerik akışı) üçlülerini verir."""
    if archive.name.lower().endswith(".tar.xz"):
        return _iter_tar(archive, require_exe)
    return _iter_zip(archive)


def extract(archive: Path, target: Path,
            on_file: Callable[[Member, int, int], None] | None = None,
            cancel: threading.Event | None = None, require_exe: bool = True,
            offset: int = 0, grand_total: int = 0) -> list[Member]:
    """Paketi dosya dosya ``target`` klasörüne açar; her dosyada ``on_file(üye, i, n)``.

    Birden çok parça art arda açılırken ``offset``/``grand_total`` sayacı sürdürür."""
    root = target.resolve()
    root.mkdir(parents=True, exist_ok=True)
    done: list[Member] = []
    for i, (member, total, src) in enumerate(iter_members(archive, require_exe), 1):
        if cancel is not None and cancel.is_set():
            raise Cancelled()
        dest = _safe_dest(root, member.path)
        dest.parent.mkdir(parents=True, exist_ok=True)
        with open(dest, "wb") as out:
            shutil.copyfileobj(src, out, 1 << 20)
        done.append(member)
        if on_file:
            on_file(member, offset + i, max(grand_total or offset + total, offset + i))
    if not done:
        raise RuntimeError(f"Pakette {EXE_NAME} bulunamadı.")
    return done


def pack(app_dir: Path, out: Path, preset: int = 9 | 0x80000000,
         select: Callable[[str], bool] | None = None) -> dict:
    """``app_dir`` klasörünü ``DeskPaws/`` önekiyle .tar.xz paketine yazar.

    ``select(göreli_yol)`` verilirse yalnızca seçilen dosyalar paketlenir."""
    import lzma

    files = sorted(p for p in app_dir.rglob("*") if p.is_file()
                   and (select is None or select(p.relative_to(app_dir).as_posix())))
    if not (app_dir / EXE_NAME).is_file():
        raise RuntimeError(f"{app_dir} içinde {EXE_NAME} yok.")
    info = {"files": len(files), "size": sum(p.stat().st_size for p in files)}
    filters = [{"id": lzma.FILTER_X86},
               {"id": lzma.FILTER_LZMA2, "preset": preset, "dict_size": 64 << 20}]
    with lzma.open(out, "wb", format=lzma.FORMAT_XZ, filters=filters) as xz, \
            tarfile.open(fileobj=xz, mode="w|", format=tarfile.PAX_FORMAT) as tf:
        data = json.dumps(info).encode("utf-8")
        meta = tarfile.TarInfo(PAKET_BILGI)
        meta.size = len(data)
        tf.addfile(meta, io.BytesIO(data))
        for p in files:
            tf.add(p, arcname=f"{APP_NAME}/{p.relative_to(app_dir).as_posix()}",
                   recursive=False)
    return info


def runtime_id(app_dir: Path) -> str:
    """Çalışma ortamının kimliği: uygulama dışındaki tüm dosyaların özeti (DeskPaws.exe hariç,
    çünkü onun sürüm bilgisi her sürümde değişir ama çalışması değişmez)."""
    h = hashlib.sha256()
    for p in sorted(app_dir.rglob("*")):
        rel = p.relative_to(app_dir).as_posix()
        if p.is_file() and not is_app_file(rel) and rel != EXE_NAME:
            h.update(rel.encode("utf-8") + b"\0" + sha256_file(p).encode("ascii"))
    return h.hexdigest()[:12]


def split(app_dir: Path, out_dir: Path, reuse: Path | None = None) -> tuple[Path, Path]:
    """Uygulama ve çalışma ortamı paketlerini ``out_dir`` içine yazar.

    ``reuse`` klasöründe aynı kimlikli çalışma ortamı paketi varsa (önceki sürümden indirilmiş)
    yeniden sıkıştırılmaz, kopyalanır: derlemenin en uzun adımı atlanır."""
    out_dir.mkdir(parents=True, exist_ok=True)
    rid = runtime_id(app_dir)
    app_out = out_dir / APP_PART
    rt_out = out_dir / f"{RUNTIME_PREFIX}{rid}.tar.xz"
    pack(app_dir, app_out, select=is_app_file)
    old = reuse / rt_out.name if reuse else None
    if old and old.is_file() and old.stat().st_size > 0:
        shutil.copyfile(old, rt_out)
        print(f"{rt_out.name}: reused from the previous release")
    else:
        pack(app_dir, rt_out, select=lambda rel: not is_app_file(rel))
    return app_out, rt_out


def _report(dst: Path, result: dict) -> None:
    print(f"{dst}: {result['files']} dosya, {result['size'] / 1e6:.1f} MB -> "
          f"{dst.stat().st_size / 1e6:.1f} MB")


if __name__ == "__main__":
    import sys

    if sys.argv[1] == "runtime-id":
        print(runtime_id(Path(sys.argv[2])))
    elif sys.argv[1] == "split":
        reuse = Path(sys.argv[4]) if len(sys.argv) > 4 else None
        for part in split(Path(sys.argv[2]), Path(sys.argv[3]), reuse):
            print(f"{part}: {part.stat().st_size / 1e6:.1f} MB")
    else:
        src, dst = Path(sys.argv[1]), Path(sys.argv[2])
        # Tam paket yalnızca eski sihirbazlar içindir: hızlı ayarla sıkıştırılır.
        _report(dst, pack(src, dst, preset=3))
