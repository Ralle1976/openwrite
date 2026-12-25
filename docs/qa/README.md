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
| `qa-reverify-034a59a.md` | Re-Verify & Full-Workflow-Audit nach dem Batch #44–#53 & Mobile-Overlap-Fix (Merge-Commit `034a59a`, PR #55) |
| `qa-reverify-abc7854.md` | Re-Verify & Full-Workflow-Audit nach dem Import-Security-/Fidelity-Batch #5–#10 & UI-Batch #56–#58 (Merge-Commit `abc7854`, PR #61) |
