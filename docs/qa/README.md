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
| `qa-export-tables.md` | Export-Round-Trip und Tabellenrechnung (Batch #21–#30) |
| `qa-reverify-ea0cd3a.md` | Re-Verify & Full-Workflow-Audit nach dem Batch #21–#30 (Merge-Commit `ea0cd3a`, PR #43) |
| `qa-security-batch-69-70.md` | Security-Hardening-Batch #69 & #70 (Sidecar-URL-Sanitizing & Build-CSP) |
| `qa-reverify-034a59a.md` | Re-Verify & Full-Workflow-Audit nach dem Batch #44–#53 (Merge-Commit `034a59a`, PR #55) |
| `qa-batch-71.md` | Batch #71: Nested ordered lists indent by marker width + drop unused indent param |
| `qa-reverify-e1b7f2b.md` | Re-Verify & Full-Workflow-Audit nach den Batches #69/#70 & #71 (Merge-Commit `e1b7f2b`, Issues #72–#78) |
| `qa-reverify-e9749c7.md` | Re-Verify & Cross-Audit nach PR #91 (HTTP-Sicherheitsheader, `_headers`, `ws`-Bump; Merge-Commit `e9749c7`) |
| `qa-batch-79.md` | Batch #79: HSTS, `X-Frame-Options`, `nosniff` in `public/_headers` |
| `qa-batch-93-96.md` | Batch #93–#96: Header-Konfiguration für nginx, Fullscreen der Hilfe-Filme, Header-Tests und Doku |
