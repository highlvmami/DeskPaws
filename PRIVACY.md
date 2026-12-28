# Privacy

- **No telemetry, no analytics.** DeskPaws never phones home.
- Logs and crash dumps are written **only to your local disk** (`%APPDATA%/DeskPaws/logs`, or
  `data/logs` next to the exe in portable mode). You can export a diagnostic bundle yourself.
- Audio (music reaction), notification content, screen contents and file names are **never
  stored or sent**. Desktop icon names are used only in memory to recognise special icons.
- Typing reactions only notice **how often** keys are pressed, never which keys.
- A file dropped on an animal is **never opened, read, moved or uploaded**; only the drop position is used.
- **Account and cloud backup are optional.** When you sign in, only DeskPaws' own settings file
  (animals, points, achievements, notes, reminders, preferences; **not** your calendar link or
  birthday) is backed up to the DeskPaws
  Supabase project, protected by row level security so only your account can read it. Your
  sign-in session is kept on your PC, encrypted with the Windows key store when available.
- **Online gallery is optional.** Browsing is anonymous. Sharing a pack uploads only that pack
  and the name you type; likes are stored with your account id.
- **Deleting your account** (Settings > Account) removes the account, backup, shared packs, likes and
  reports from the server for good.
- **Real weather is optional.** If you pick a city, its position rounded to about 10 km is sent to
  [Open-Meteo](https://open-meteo.com) every 30 minutes. The city is not part of the cloud backup.
- **Calendar is optional.** Your private iCal link is stored only on your PC and read directly
  from your calendar provider; events are kept in memory only.
