# QA Nachweise — OpenWrite

Dieses Verzeichnis enthält die QA-Nachweise für die einzelnen QA-Batches (z. B. Batch #3: Dark Mode / `prefers-color-scheme: dark`).

## Platzhalter-Hygiene (Zero-Leak)

Alle Dateien unter `docs/qa/*` dürfen **ausschließlich Platzhalter-Pfade** enthalten:

- `<worktree>/…` — Arbeitsverzeichnis des aktuellen Fleet-Jobs
- `<venv>/…` — Python-Virtual-Environment des Runners

Echte lokale Pfade (absolut, `/home/…`, `C:\…`, `NVME2M_…`), interne Hostnames, IPs, Secrets oder orchestration Job-IDs sind verboten und werden vom `zero-leak-guard` (sowie `check_zero_leak.py --mode tree --fail-on-findings`) blockiert.

## Nachweis-Artikel

| Datei | Inhalt |
|---|---|
| `qa-dark-mode.md` | Dark-Mode / `prefers-color-scheme: dark` Token- und Kontrast-Nachweis (Batch #3) |
| `qa-editor-core-io.md` | Modul-Rundgang Dokument-/Tabellen-Kernfunktionen, Import & Export (reine Diagnose, 36 Issues #5–#40) |
