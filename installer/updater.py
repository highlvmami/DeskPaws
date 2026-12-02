"""Sessiz güncelleme: ``DeskPaws-Setup.exe --update --target <klasör>``.

Uygulama yeni sürümü bulunca bu kipte başlatır ve kendini kapatır. Küçük bir pencere ilerlemeyi
gösterir; önceki kurulumun seçimleri (kısayollar, açılışta başlatma) korunur, ayarlar silinmez,
bitince DeskPaws yeniden açılır. Hata olursa tam sihirbazı açma seçeneği sunulur.
"""
from __future__ import annotations

import queue
import tempfile
import threading
import tkinter as tk
from pathlib import Path
from tkinter import ttk

from installer import core
from installer.wizard import ACCENT, BG, ERROR, FONT, MUTED, TEXT, draw_pixel_logo


def run(target: Path) -> int:
    root = tk.Tk()
    root.title("DeskPaws güncelleniyor")
    root.configure(bg=BG)
    root.resizable(False, False)
    root.geometry("420x150")
    events: queue.Queue = queue.Queue()

    logo = tk.Canvas(root, width=48, height=48, bg=BG, highlightthickness=0)
    logo.place(x=20, y=22)
    draw_pixel_logo(logo, 3)
    title = tk.Label(root, text="DeskPaws güncelleniyor…", bg=BG, fg=TEXT,
                     font=(FONT, 13, "bold"), anchor="w")
    title.place(x=84, y=20)
    status = tk.Label(root, text="Yeni sürüm aranıyor", bg=BG, fg=MUTED, font=(FONT, 9),
                      anchor="w")
    status.place(x=84, y=48)
    style = ttk.Style(root)
    style.theme_use("clam")
    style.configure("U.Horizontal.TProgressbar", background=ACCENT, troughcolor="#EADFCC",
                    bordercolor="#EADFCC", lightcolor=ACCENT, darkcolor=ACCENT)
    bar = ttk.Progressbar(root, style="U.Horizontal.TProgressbar", length=310, maximum=100)
    bar.place(x=84, y=76)
    button = ttk.Button(root, text="Sihirbazı aç")
    result = {"code": 1}

    def work() -> None:
        try:
            release = core.latest_release()
            events.put(("title", f"DeskPaws v{release.version} kuruluyor…"))
            opts = core.previous_options(target)
            events.put(("status", "Uygulamanın kapanması bekleniyor"))
            core.wait_app_closed()
            work_dir = Path(tempfile.mkdtemp(prefix="deskpaws_update_"))
            files = {"n": 0}

            def on_progress(done: int, total: int, _speed: float) -> None:
                events.put(("bar", 70 * done / max(total, 1)))
                events.put(("status", f"İndiriliyor: {core.human_size(done)} / "
                                      f"{core.human_size(total)}"))

            def on_file(_e, i: int, n: int) -> None:
                files["n"] = n
                events.put(("bar", 70 + 28 * i / max(n, 1)))

            report = core.install(release, target, work_dir, on_progress=on_progress,
                                  on_file=on_file,
                                  on_phase=lambda p: events.put(("status", {
                                      "download": "İndiriliyor", "verify": "Doğrulanıyor",
                                      "extract": "Dosyalar açılıyor"}.get(p, p))))
            core.finalize(report, opts["desktop"], opts["start"], opts["autostart"])
            events.put(("bar", 100))
            events.put(("status", "Tamamlandı, DeskPaws açılıyor"))
            core.launch(Path(report.target))
            events.put(("done", 0))
        except Exception as exc:  # noqa: BLE001
            events.put(("failed", f"{type(exc).__name__}: {exc}"))

    def open_wizard() -> None:
        root.destroy()
        result["code"] = -1

    def poll() -> None:
        try:
            while True:
                kind, data = events.get_nowait()
                if kind == "title":
                    title.configure(text=data)
                elif kind == "status":
                    status.configure(text=data)
                elif kind == "bar":
                    bar["value"] = data
                elif kind == "done":
                    result["code"] = 0
                    root.after(900, root.destroy)
                    return
                elif kind == "failed":
                    title.configure(text="Güncelleme tamamlanamadı", fg=ERROR)
                    status.configure(text=data[:70])
                    button.configure(command=open_wizard)
                    button.place(x=84, y=106)
                    return
        except queue.Empty:
            pass
        root.after(80, poll)

    threading.Thread(target=work, daemon=True).start()
    root.after(80, poll)
    root.mainloop()
    if result["code"] == -1:
        from installer.wizard import main
        return main(target)
    return result["code"]
