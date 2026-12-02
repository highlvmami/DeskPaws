# DeskPaws — Mimari Plan

## Özet (10–20 satır)

1. **Çatı:** Electron 45 + TypeScript (strict) + electron-vite (Vite 8). Kontrol penceresi React 19 + Zustand; overlay framework'süz Canvas 2D. Test Vitest, lint ESLint 9 + Prettier, doğrulama zod 4.
2. **Süreçler:** Ana süreç (pencereler, tray, log hub, servisler) · monitör başına bir overlay renderer · kontrol penceresi renderer · Win32 işleri için ayrı bir `utilityProcess` ("win32 worker").
3. **IPC:** Tüm kanallar `src/core/ipc.ts`'de; renderer→main her payload zod ile ana süreçte doğrulanır, gönderen URL + pencere tipi kontrol edilir. Her preload yalnızca kendi kanal listesini (`ipcSurfaces.ts`) açar; `contextIsolation`, `sandbox`, `nodeIntegration:false`, sıkı CSP, uzak içerik yok.
4. **Win32 → koffi seçildi.** Gerekçe: (a) ek .NET runtime/exe dağıtmaya gerek yok, MSIX/portable/NSIS'te aynı şekilde çalışır; (b) `FindWindowEx`, `SendMessage(LVM_*)`, `VirtualAllocEx/ReadProcessMemory`, `EnumWindows`, `DwmGetWindowAttribute(CLOAKED)` gibi düz C API'leri koffi ile birebir tanımlanır, JSON serileştirme/stdout ayrıştırma maliyeti olmaz; (c) prebuilt binary'leri var, electron-rebuild gerektirmez. Risk (yerel çağrıda çökme) şu şekilde sınırlanır: tüm koffi çağrıları ana süreçte değil `utilityProcess` içinde çalışır; çökerse yalnızca worker ölür, ana süreç yeniden başlatır (explorer yeniden başladığında da aynı yol). C# helper yalnızca WinRT gerektiren tek iş (C7) için, opsiyonel olarak düşünülür.
5. **İkon okuma:** `Progman`/`WorkerW` → `SHELLDLL_DefView` → `SysListView32`; explorer belleğinde `VirtualAllocEx` ile LVITEM/RECT tamponu, `LVM_GETITEMRECT(LVIR_ICON)` + `LVM_GETITEMTEXTW`, `ClientToScreen`. 1–2 sn poll, değişim yoksa 5 sn'ye kadar adaptif. Hata → yalnızca zemin + pencere platformları, UI'da uyarı rozeti.
6. **Dünya:** Platformlar (zemin, ikon üstleri, pencere üstleri) tek tip `Platform{ id, kind, x1, x2, y, ownerId }`; one-way AABB fizik, sabit 60 Hz adım + render interpolasyonu; platformlar arası erişilebilirlik grafiği (zıplama yayı simülasyonu) + A*. Seed'li RNG ile davranış durum makinesi.
7. **Pack formatı:** `packs/<id>/manifest.json` (id, ad tr/en, `formatVersion`, yetenekler, fizik, davranış ağırlıkları, slotlar, sesler, sezon), `palettes.json`, `frames/<anim>.json` (`{ fps, loop, anchor, hitbox, slots, frames: string[][] }`, `"."` şeffaf), opsiyonel `procedural.json`. Hepsi zod şemasıyla doğrulanır; hatalı pack loglanıp atlanır. Yükleyici tek: yerleşik ve `userData/packs` aynı yoldan. Açılışta tek texture atlas.
8. **C3 Müzik:** Electron'un `setDisplayMediaRequestHandler({ audio: 'loopback' })` yolu (Windows'ta WASAPI loopback'i kullanır) — gizli bir renderer'da `getDisplayMedia`, video track hemen durdurulur, WebAudio `AnalyserNode` ile yalnızca RMS/ritim. Hiçbir şey kaydedilmez. Kullanıcı açıkça açmadan başlamaz. Alternatif (yol çalışmazsa): koffi ile `IAudioMeterInformation::GetPeakValue` (Core Audio, yalnızca seviye — ses verisine hiç dokunmaz).
9. **C7 Bildirim:** Birincil: MSIX (paket kimliği) sürümünde WinRT `UserNotificationListener` — küçük, opsiyonel C# helper yalnızca "yeni bildirim geldi" sinyali basar (içerik okunmaz). İmzasız/NSIS/portable sürümde: koffi ile `SetWinEventHook(EVENT_OBJECT_SHOW)` + toast pencere sınıfı/sahip süreç (`ShellExperienceHost`) tespiti → "deneysel" etiketiyle. İkisi de olmazsa özellik pasif + log.
10. **Depolama:** Ayarlar `electron-store` (zod şemalı, sürüm migration'lı); hayvanlar/envanter/başarım/puan `better-sqlite3` (migration dosyaları). Portable'da `data/` klasörü.
11. **Senkron (E1):** Offline-first; yerel SQLite kaynak gerçek. Her senkron satırda `id (uuid), user_id, updated_at, deleted_at (tombstone), dirty`. Push: dirty satırlar Supabase RPC `sync_upsert` ile — sunucu yalnızca gelen `updated_at` daha yeniyse yazar (LWW). Pull: `updated_at > last_pulled_at` imleciyle. Puan bakiyesi istemcide yazılmaz: `points_ledger` + sunucu fonksiyonu (günlük tavan, RLS). Tüm tablolarda RLS `user_id = auth.uid()`.
12. **Log (E4):** Ana süreçte tek log hub: 5000 satır ring buffer + `electron-log` dönen dosyalar (2 MB × 5), renderer logları IPC ile aynı hub'a; kontrol penceresi gizliyken push durur.
13. **Genişletilebilirlik:** yeni hayvan = yeni pack klasörü; yeni başarım = yeni kural JSON'u; yeni dil = yeni çeviri dosyası (test anahtar eşitliğini zorlar); yeni sekme = `TAB_IDS` + bileşen; opsiyonel C-servisleri ortak `Service { start(); stop() }` arayüzüyle, kapalıyken hiç başlatılmaz.
14. **Riskler:** ikon okuma Windows sürümüne/explorer'a bağlı (fallback var); `alwaysOnTop` + tam ekran tespiti; DPI'da ikon koordinatları (fiziksel px → DIP dönüşümü `screen.screenToDipRect`); C3/C7 platform kısıtları; imzasız build'de SmartScreen.

## Klasörler

```
src/main      ana süreç (pencereler, tray, log hub, IPC, servisler)
src/preload   tipli, allow-list'li köprü (sandbox uyumlu tek dosya)
src/overlay   canvas oyun döngüsü, çizim
src/dock      sağ alttaki dikey hızlı menü
src/ui        kontrol penceresi (React)
src/core      paylaşılan tipler, IPC sözleşmesi, log, i18n, RNG, pixel-art
src/world     zemin/platformlar, fizik, erişilebilirlik grafiği
src/care      bakım, aksesuar, puan, başarım (Aşama 6+)
src/sync      Supabase senkron (Aşama 11)
packs/        yerleşik hayvan paketleri
```
