# Project: Hillwise

This source repository lives inside a Superpowers-enabled project container.
The shared skills library is at `../../../../.claude/skills/` from this repo.

## MANDATORY: Use the Skills

Before responding to or acting on any task here, check whether a skill applies and use it.
If there is even a 1% chance a skill applies, read it. Process skills such as
brainstorming and debugging come first, before clarifying questions or code exploration.

Read skills directly from `../../../../.claude/skills/<skill-name>/SKILL.md` and follow
them exactly. Index: `../../../../.claude/skills/SUPERPOWERS.md`.

## Default Workflow

brainstorming → using-git-worktrees → writing-plans →
subagent-driven-development / executing-plans → test-driven-development →
requesting-code-review / receiving-code-review → verification-before-completion →
finishing-a-development-branch.

## Repository Conventions

- Specs → `docs/superpowers/specs/YYYY-MM-DD-<topic>-design.md`
- Plans → `docs/superpowers/plans/YYYY-MM-DD-<feature>.md`
- Worktrees → `.worktrees/`
- Never commit secrets, `.env` files, large generated outputs, or OS metadata.
