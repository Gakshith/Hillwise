# Repository Security Scan

Run a security-focused repository check.

Check:

- No secrets in tracked or staged files.
- No `.env` files staged.
- `.gitignore` covers local secrets and caches.
- Dependencies have a reasonable audit path for the detected stack.

Use available local tools when present:

- `git status --short`
- `rg`
- `gitleaks`
- `semgrep`
- `npm audit`
- `pip-audit`

If a tool is not installed, report that clearly and continue with the checks available.
