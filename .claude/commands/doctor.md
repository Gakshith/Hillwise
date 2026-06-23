# Repository Doctor

Run a health check for this source repository.

Steps:

1. Confirm this directory is inside a git work tree.
2. Show current branch and `git status --short`.
3. Confirm required files/folders:
   - `CLAUDE.md`
   - `.gitignore`
   - `.claude/`
   - `docs/superpowers/specs/`
   - `docs/superpowers/plans/`
4. Detect project type from files such as `package.json`, `pyproject.toml`, `requirements.txt`, `Cargo.toml`, or `go.mod`.
5. List the best available verification commands for this repo.
6. Report missing pieces as a short checklist.
