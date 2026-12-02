"""Kurulum sihirbazının arayüzden bağımsız işleri.

GitHub'daki son DeskPaws sürümünü bulur, Windows paketini indirir, SHA-256 ile doğrular,
dosyaları tek tek kurulum klasörüne açar (her dosya için geri çağırım yapılır, sihirbaz
bunları canlı listeler), kısayolları, açılışta başlatma girdisini ve Windows "Uygulamalar"
kaydını oluşturur. Yönetici izni gerekmez: her şey kullanıcının kendi klasörüne/kaydına yazılır.
"""
from __future__ import annotations

import json
import os
import shutil
import subprocess
import sys
import threading
import time
import urllib.request
from dataclasses import asdict, dataclass, field
from pathlib import Path, PurePosixPath

from installer import package as pkg

REPOSITORY = "highlvmami/DeskPaws"
API = f"https://api.github.com/repos/{REPOSITORY}/releases/latest"
APP_NAME = pkg.APP_NAME
EXE_NAME = pkg.EXE_NAME
MANIFEST = "kurulum.json"
UNINSTALLER = "Kaldir.cmd"
HEADERS = {"User-Agent": "DeskPaws-setup", "Accept": "application/vnd.github+json"}
UNINSTALL_KEY = rf"Software\Microsoft\Windows\CurrentVersion\Uninstall\{APP_NAME}"
RUN_KEY = r"Software\Microsoft\Windows\CurrentVersion\Run"

KINDS = [  # (uzantılar, tür adı) - ilk eşleşen kazanır
    ({".exe"}, "Uygulama"),
    ({".dll", ".node"}, "Kütüphane"),
    ({".asar"}, "Uygulama paketi"),
    ({".pak"}, "Arayüz kaynağı"),
    ({".bin", ".dat"}, "Çalışma verisi"),
    ({".json", ".yml", ".yaml", ".txt", ".html"}, "Veri / lisans"),
    ({".png", ".ico", ".svg"}, "Görsel"),
]

Cancelled = pkg.Cancelled


@dataclass
class ReleaseInfo:
    version: str
    url: str
    size: int
    published: str = ""
    notes: str = ""
    sha256: str = ""
    # Bölünmüş paket (varsa): uygulama + çalışma ortamı
    app: pkg.Asset | None = None
    runtime: pkg.Asset | None = None
    runtime_id: str = ""


@dataclass
class FileEntry:
    path: str
    size: int
    compressed: int
    kind: str

    @property
    def folder(self) -> str:
        parent = str(PurePosixPath(self.path).parent)
        return "" if parent == "." else parent

    @property
    def name(self) -> str:
        return PurePosixPath(self.path).name


@dataclass
class InstallReport:
    version: str
    target: str
    files: list[FileEntry] = field(default_factory=list)
    downloaded: int = 0
    download_seconds: float = 0.0
    extract_seconds: float = 0.0
    shortcuts: list[str] = field(default_factory=list)
    autostart: bool = False
    runtime: str = ""

    @property
    def total_size(self) -> int:
        return sum(f.size for f in self.files)

    def by_kind(self) -> list[tuple[str, int, int]]:
        """(tür, dosya sayısı, toplam boyut), boyuta göre büyükten küçüğe."""
        groups: dict[str, list[int]] = {}
        for f in self.files:
            g = groups.setdefault(f.kind, [0, 0])
            g[0] += 1
            g[1] += f.size
        return sorted(((k, c, s) for k, (c, s) in groups.items()), key=lambda r: -r[2])

    def to_json(self) -> str:
        data = {"version": self.version, "target": self.target,
                "installed_at": time.strftime("%Y-%m-%d %H:%M:%S"),
                "file_count": len(self.files), "total_size": self.total_size,
                "downloaded": self.downloaded, "shortcuts": self.shortcuts,
                "autostart": self.autostart, "runtime": self.runtime,
                "files": [asdict(f) for f in self.files]}
        return json.dumps(data, ensure_ascii=False, indent=1)


# --------------------------------------------------------------------------- yardımcılar
def human_size(n: float) -> str:
    for unit in ("B", "KB", "MB", "GB"):
        if n < 1024 or unit == "GB":
            return f"{n:.0f} {unit}" if unit == "B" else f"{n:.1f} {unit}"
        n /= 1024
    return f"{n:.1f} GB"


def human_time(seconds: float) -> str:
    seconds = max(0, int(seconds))
    if seconds < 60:
        return f"{seconds} sn"
    return f"{seconds // 60} dk {seconds % 60:02d} sn"


def file_kind(path: str) -> str:
    suffix = PurePosixPath(path).suffix.lower()
    for suffixes, name in KINDS:
        if suffix in suffixes:
            return name
    return "Diğer"


def default_target() -> Path:
    base = os.environ.get("LOCALAPPDATA")
    if base:
        return Path(base) / "Programs" / APP_NAME
    return Path.home() / "AppData" / "Local" / "Programs" / APP_NAME


def free_space(path: Path) -> int:
    probe = path
    while not probe.exists() and probe.parent != probe:
        probe = probe.parent
    try:
        return shutil.disk_usage(probe).free
    except OSError:
        return 0


def installed_version(target: Path) -> str | None:
    try:
        return json.loads((target / MANIFEST).read_text(encoding="utf-8")).get("version")
    except (OSError, ValueError):
        return None


# --------------------------------------------------------------------------- sürüm ve indirme
def latest_release(timeout: float = 10.0) -> ReleaseInfo:
    request = urllib.request.Request(API, headers=HEADERS)
    with urllib.request.urlopen(request, timeout=timeout) as resp:
        data = json.load(resp)
    return parse_release(data)


def parse_release(data: dict) -> ReleaseInfo:
    asset = pkg.pick_asset(data.get("assets", []))
    if asset is None:
        raise RuntimeError("Son sürümde Windows paketi bulunamadı.")
    info = ReleaseInfo(version=str(data.get("tag_name", "")).lstrip("vV"), url=asset.url,
                       size=asset.size, published=str(data.get("published_at", ""))[:10],
                       notes=data.get("body") or "", sha256=asset.sha256)
    parts = pkg.pick_parts(data.get("assets", []))
    if parts:
        info.app, info.runtime, info.runtime_id = parts
    return info


def installed_runtime(target: Path) -> str:
    """Kurulu çalışma ortamının kimliği (bölünmüş paketle kurulduysa)."""
    try:
        data = json.loads((target / MANIFEST).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return ""
    if not (target / EXE_NAME).is_file():
        return ""
    return str(data.get("runtime") or "")


def plan(release: ReleaseInfo, target: Path) -> list[tuple[str, pkg.Asset]]:
    """İndirilecek parçalar: [("full"|"runtime"|"app", dosya)]."""
    if release.app and release.runtime:
        if installed_runtime(target) == release.runtime_id:
            return [("app", release.app)]
        return [("runtime", release.runtime), ("app", release.app)]
    return [("full", pkg.Asset(pkg.archive_name(release.url), release.url, release.size,
                               release.sha256))]


def download_size(release: ReleaseInfo, target: Path) -> int:
    return sum(a.size for _, a in plan(release, target))


PARALLEL = 8
MIN_PART = 4 << 20


def _resolve(url: str) -> tuple[str, int, bool]:
    """Yönlendirmeleri izler: (son adres, boyut, parça parça indirilebilir mi)."""
    req = urllib.request.Request(url, headers={"User-Agent": HEADERS["User-Agent"],
                                               "Range": "bytes=0-0"})
    with urllib.request.urlopen(req, timeout=30) as resp:
        final = resp.geturl()
        rng = resp.headers.get("Content-Range") or ""
        if resp.status == 206 and "/" in rng:
            return final, int(rng.rsplit("/", 1)[1]), True
        return final, int(resp.headers.get("Content-Length") or 0), False


def download(url: str, target: Path, on_progress=None,
             cancel: threading.Event | None = None, expected: int = 0,
             parallel: int = PARALLEL) -> int:
    """İndirir; ``on_progress(indirilen, toplam, hız_B/sn)``. İndirilen bayt sayısını döndürür.

    Sunucu destekliyorsa dosya ``parallel`` parçaya bölünüp aynı anda indirilir (GitHub tek
    bağlantıyı yavaşlattığı için genelde birkaç kat hızlıdır)."""
    started = time.monotonic()
    try:
        final, total, ranges = _resolve(url)
    except OSError:
        final, total, ranges = url, 0, False
    total = total or expected
    if not ranges or total < 2 * MIN_PART or parallel < 2:
        return _download_single(final, target, on_progress, cancel, total, started)

    n = max(2, min(parallel, total // MIN_PART))
    step = -(-total // n)
    with open(target, "wb") as fh:
        fh.truncate(total)
    lock = threading.Lock()
    state = {"done": 0, "last": 0.0}
    errors: list[BaseException] = []
    stop = threading.Event()

    def part(start: int, end: int) -> None:
        pos = start
        for attempt in range(4):
            try:
                req = urllib.request.Request(final, headers={
                    "User-Agent": HEADERS["User-Agent"], "Range": f"bytes={pos}-{end}"})
                with urllib.request.urlopen(req, timeout=30) as resp, \
                        open(target, "r+b") as out:
                    if resp.status != 206:
                        raise RuntimeError("Sunucu parça indirmeyi desteklemiyor.")
                    out.seek(pos)
                    while chunk := resp.read(1 << 17):
                        if stop.is_set() or (cancel is not None and cancel.is_set()):
                            return
                        out.write(chunk)
                        pos += len(chunk)
                        with lock:
                            state["done"] += len(chunk)
                            now = time.monotonic()
                            if on_progress and now - state["last"] > 0.1:
                                state["last"] = now
                                on_progress(state["done"], total,
                                            state["done"] / max(now - started, 1e-6))
                if pos > end:
                    return
            except Exception as exc:  # noqa: BLE001 - tekrar denenir
                if attempt == 3:
                    errors.append(exc)
                    stop.set()
                    return
                time.sleep(1 + attempt)

    threads = [threading.Thread(target=part, args=(i * step, min(total, (i + 1) * step) - 1),
                                daemon=True) for i in range(n)]
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    if cancel is not None and cancel.is_set():
        raise Cancelled()
    if errors:
        raise errors[0]
    if state["done"] != total:
        raise RuntimeError(f"İndirme yarım kaldı ({human_size(state['done'])} / "
                           f"{human_size(total)}).")
    if on_progress:
        on_progress(total, total, total / max(time.monotonic() - started, 1e-6))
    return total


def _download_single(url: str, target: Path, on_progress, cancel, expected: int,
                     started: float) -> int:
    request = urllib.request.Request(url, headers={"User-Agent": HEADERS["User-Agent"]})
    done = 0
    with urllib.request.urlopen(request, timeout=30) as resp, open(target, "wb") as fh:
        total = int(resp.headers.get("Content-Length") or 0) or expected
        last = 0.0
        while chunk := resp.read(1 << 17):
            if cancel is not None and cancel.is_set():
                raise Cancelled()
            fh.write(chunk)
            done += len(chunk)
            now = time.monotonic()
            if on_progress and (now - last > 0.1 or done == total):
                last = now
                on_progress(done, total, done / max(now - started, 1e-6))
    if total and done != total:
        raise RuntimeError(f"İndirme yarım kaldı ({human_size(done)} / {human_size(total)}).")
    if on_progress:
        on_progress(done, total or done, done / max(time.monotonic() - started, 1e-6))
    return done


def extract(archive: Path, target: Path, on_file=None,
            cancel: threading.Event | None = None, require_exe: bool = True,
            offset: int = 0, grand_total: int = 0) -> list[FileEntry]:
    """Paketi dosya dosya açar; her dosyada ``on_file(entry, i, n)``."""
    entries: list[FileEntry] = []

    def each(member: pkg.Member, i: int, n: int) -> None:
        entry = FileEntry(member.path, member.size, member.compressed, file_kind(member.path))
        entries.append(entry)
        if on_file:
            on_file(entry, i, n)

    pkg.extract(archive, target, each, cancel, require_exe, offset, grand_total)
    return entries


def _previous_files(target: Path) -> list[FileEntry]:
    try:
        data = json.loads((target / MANIFEST).read_text(encoding="utf-8"))
        return [FileEntry(**f) for f in data.get("files", [])]
    except (OSError, ValueError, TypeError):
        return []


# --------------------------------------------------------------------------- Windows entegrasyonu
def _no_window() -> int:
    return getattr(subprocess, "CREATE_NO_WINDOW", 0)


def _ps_quote(text: str) -> str:
    return "'" + text.replace("'", "''") + "'"


def create_shortcut(link: Path, target: Path, workdir: Path) -> bool:
    if os.name != "nt":
        return False
    link.parent.mkdir(parents=True, exist_ok=True)
    script = (f"$s=(New-Object -ComObject WScript.Shell).CreateShortcut({_ps_quote(str(link))});"
              f"$s.TargetPath={_ps_quote(str(target))};"
              f"$s.WorkingDirectory={_ps_quote(str(workdir))};"
              f"$s.IconLocation={_ps_quote(str(target))};$s.Save()")
    result = subprocess.run(["powershell", "-NoProfile", "-NonInteractive", "-Command", script],
                            capture_output=True, creationflags=_no_window())
    return result.returncode == 0 and link.exists()


def shortcut_paths() -> dict[str, Path]:
    home = Path.home()
    appdata = Path(os.environ.get("APPDATA", home / "AppData" / "Roaming"))
    desktop = home / "Desktop"
    if os.name == "nt":
        try:  # OneDrive'a taşınmış masaüstü
            out = subprocess.run(["powershell", "-NoProfile", "-Command",
                                  "[Environment]::GetFolderPath('Desktop')"],
                                 capture_output=True, text=True, creationflags=_no_window())
            if out.returncode == 0 and out.stdout.strip():
                desktop = Path(out.stdout.strip())
        except OSError:
            pass
    start = appdata / "Microsoft" / "Windows" / "Start Menu" / "Programs"
    return {"desktop": desktop / f"{APP_NAME}.lnk", "start": start / f"{APP_NAME}.lnk"}


def autostart_command(target: Path) -> str:
    """Windows açılışında tepsiye gizli başlatma komutu."""
    return f'"{target / EXE_NAME}" --hidden'


def set_autostart(target: Path, enabled: bool) -> bool:
    if os.name != "nt":
        return False
    import winreg
    with winreg.CreateKey(winreg.HKEY_CURRENT_USER, RUN_KEY) as k:
        if enabled:
            winreg.SetValueEx(k, APP_NAME, 0, winreg.REG_SZ, autostart_command(target))
        else:
            try:
                winreg.DeleteValue(k, APP_NAME)
            except FileNotFoundError:
                pass
    return enabled


def uninstall_script(target: Path, shortcuts: list[str]) -> str:
    """Kaldırma betiği: uygulamayı kapatır, kısayolları ve kayıtları siler, klasörü kaldırır.
    Hayvanlarınız ve ayarlarınız (%APPDATA%\\DeskPaws) silinmez."""
    lines = ["@echo off", "chcp 65001 >nul",
             f"taskkill /IM {EXE_NAME} >nul 2>&1",
             "timeout /t 2 >nul",
             f"taskkill /F /IM {EXE_NAME} >nul 2>&1"]
    lines += [f'del /q "{s}" 2>nul' for s in shortcuts]
    lines += [rf'reg delete "HKCU\{RUN_KEY}" /v {APP_NAME} /f >nul 2>&1',
              rf'reg delete "HKCU\{UNINSTALL_KEY}" /f >nul 2>&1',
              "echo DeskPaws kaldırıldı. Görüşmek üzere!",
              f'cd /d "%TEMP%" & start "" /b cmd /c "timeout /t 1 >nul & rmdir /s /q "{target}""']
    return "\r\n".join(lines) + "\r\n"


def register_uninstall(target: Path, version: str, size: int) -> None:
    if os.name != "nt":
        return
    import winreg
    with winreg.CreateKey(winreg.HKEY_CURRENT_USER, UNINSTALL_KEY) as k:
        values = {"DisplayName": APP_NAME, "DisplayVersion": version,
                  "Publisher": REPOSITORY.split("/")[0],
                  "DisplayIcon": str(target / EXE_NAME), "InstallLocation": str(target),
                  "UninstallString": f'cmd /c "{target / UNINSTALLER}"',
                  "URLInfoAbout": f"https://github.com/{REPOSITORY}"}
        for name, value in values.items():
            winreg.SetValueEx(k, name, 0, winreg.REG_SZ, value)
        winreg.SetValueEx(k, "EstimatedSize", 0, winreg.REG_DWORD, size // 1024)
        winreg.SetValueEx(k, "NoModify", 0, winreg.REG_DWORD, 1)
        winreg.SetValueEx(k, "NoRepair", 0, winreg.REG_DWORD, 1)


def app_running() -> bool:
    if os.name != "nt":
        return False
    out = subprocess.run(["tasklist", "/FI", f"IMAGENAME eq {EXE_NAME}"], capture_output=True,
                         text=True, creationflags=_no_window())
    return EXE_NAME.lower() in out.stdout.lower()


def close_app() -> None:
    """Tepside çalışan DeskPaws'ı kapatır (güncelleme/yeniden kurulum için)."""
    if os.name != "nt":
        return
    subprocess.run(["taskkill", "/F", "/IM", EXE_NAME], capture_output=True,
                   creationflags=_no_window())
    for _ in range(20):
        if not app_running():
            return
        time.sleep(0.25)


def launch(target: Path) -> None:
    exe = target / EXE_NAME
    flags = 0
    if os.name == "nt":
        flags = subprocess.DETACHED_PROCESS | subprocess.CREATE_NEW_PROCESS_GROUP
    subprocess.Popen([str(exe)], cwd=target, creationflags=flags, close_fds=True)


def finalize(report: InstallReport, desktop: bool, start_menu: bool,
             autostart: bool = False) -> None:
    """Kısayolları, açılış girdisini, kaldırma betiğini, kaydı ve dosya listesini yazar."""
    target = Path(report.target)
    exe = target / EXE_NAME
    links = shortcut_paths()
    for wanted, key in ((desktop, "desktop"), (start_menu, "start")):
        if wanted and create_shortcut(links[key], exe, target):
            report.shortcuts.append(str(links[key]))
    try:
        report.autostart = set_autostart(target, autostart)
    except OSError:
        report.autostart = False
    (target / UNINSTALLER).write_text(uninstall_script(target, report.shortcuts),
                                      encoding="utf-8")
    (target / MANIFEST).write_text(report.to_json(), encoding="utf-8")
    try:
        register_uninstall(target, report.version, report.total_size)
    except OSError:
        pass


def _install_dir(target: Path) -> Path:
    """Kurulum klasörünü doğrular: gerçek, mutlak yol ve sürücü kökü değil."""
    real = Path(os.path.realpath(target))
    if not real.is_absolute() or real.parent == real:
        raise ValueError(f"Geçersiz kurulum klasörü: {real}")
    return real


def install(release: ReleaseInfo, target: Path, work: Path, on_progress=None, on_file=None,
            on_phase=None, cancel: threading.Event | None = None) -> InstallReport:
    """İndir + doğrula + aç. Kısayollar için ardından ``finalize`` çağrılır.

    Sürüm bölünmüş paket sunuyorsa ve kurulu çalışma ortamı aynıysa yalnızca küçük uygulama
    parçası indirilir; yoksa çalışma ortamı + uygulama (ya da tek parça paket) indirilir."""
    report = InstallReport(release.version, str(target))
    work.mkdir(parents=True, exist_ok=True)
    try:
        target = _install_dir(target)
        report.target = str(target)
        parts = plan(release, target)
        total = sum(a.size for _, a in parts) or release.size
        if on_phase:
            on_phase("download")
        t0 = time.monotonic()
        files: list[tuple[str, Path]] = []
        for kind, asset in parts:
            base = report.downloaded
            path = work / (asset.name or pkg.archive_name(asset.url))
            progress = (lambda d, _t, sp, b=base: on_progress(b + d, total, sp)) \
                if on_progress else None
            report.downloaded += download(asset.url, path, progress, cancel, asset.size)
            files.append((kind, path))
        if on_phase:
            on_phase("verify")
        for (kind, path), (_, asset) in zip(files, parts):
            pkg.verify(path, asset.sha256)
        report.download_seconds = time.monotonic() - t0
        if on_phase:
            on_phase("extract")
        t0 = time.monotonic()
        target.mkdir(parents=True, exist_ok=True)
        kept = _previous_files(target) if [k for k, _ in parts] == ["app"] else []
        for kind, path in files:
            if kind == "app":
                # Eski uygulama dosyaları (silinmiş paketler vb.) kalmasın.
                old = (target / pkg.APP_DIR).resolve()
                if target in old.parents:
                    shutil.rmtree(old, ignore_errors=True)
            report.files += extract(path, target, on_file, cancel, kind != "app",
                                    len(report.files))
        if kept:
            report.files = [f for f in kept if not pkg.is_app_file(f.path)] + report.files
        report.runtime = release.runtime_id if release.app else ""
        report.extract_seconds = time.monotonic() - t0
    finally:
        shutil.rmtree(work, ignore_errors=True)
    return report


def frozen() -> bool:
    return bool(getattr(sys, "frozen", False))


def previous_options(target: Path) -> dict:
    """Önceki kurulumun seçimleri (kısayollar, açılışta başlatma); güncellemede korunur."""
    try:
        data = json.loads((target / MANIFEST).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        data = {}
    links = shortcut_paths()
    saved = [str(s).lower() for s in data.get("shortcuts", [])]
    had = lambda key: str(links[key]).lower() in saved or links[key].exists()  # noqa: E731
    return {"desktop": had("desktop"), "start": had("start"),
            "autostart": bool(data.get("autostart", True))}


def wait_app_closed(seconds: float = 15.0) -> None:
    """Uygulama kendini kapatırken bekler; kapanmazsa zorla kapatır."""
    end = time.monotonic() + seconds
    while time.monotonic() < end:
        if not app_running():
            return
        time.sleep(0.5)
    close_app()
