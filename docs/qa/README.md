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
| `qa-batch-71.md` | Nested Ordered Lists: Einrückung nach Marker-Breite & ungenutzter Parameter (`indent`) entfernt (Batch #71) |
| `qa-batch-79.md` | HTTP-Sicherheitsheader der ausgelieferten Antwort (HSTS, `X-Frame-Options`, `X-Content-Type-Options`) (Batch #79) |
| `qa-batch-92.md` | Datenschutz-Header der ausgelieferten Antwort (`Referrer-Policy`, `Permissions-Policy`) (Batch #92) |
