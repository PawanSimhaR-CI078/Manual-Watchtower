# SKILLS.md — Skill and agent inventory

Verified 2026-12-17 against the skills actually exposed to the session (Superpowers `7.0.2` loaded
via plugin; config at `~/.config/opencode/opencode.json`).

## Superpowers methodology skills (all present)

| Skill | Status | Use when |
|---|---|---|
| `using-superpowers` | present | Start of every session (already loaded by harness) |
| `brainstorming` | present | Before any new feature/design; Phase 1 domain questions |
| `writing-plans` | present | Turning an approved design into a milestone plan |
| `executing-plans` | present | Executing a written plan inline |
| `subagent-driven-development` | present | Delegating independent plan tasks |
| `dispatching-parallel-agents` | present | 2+ independent tasks with disjoint files |
| `tdd` / `test-driven-development` | present | Any feature or bugfix — test first |
| `systematic-debugging` | present | Any failing test / unexpected behaviour |
| `requesting-code-review` | present | Before merging a milestone |
| `receiving-code-review` | present | Processing review feedback |
| `verification-before-completion` | present | Before claiming anything done |
| `finishing-a-development-branch` | present | Merging a feature branch |

## Supporting skills (present)

`codebase-design`, `domain-modeling` (Phase 1–2), `diagnosing-bugs`, `ponytail` (active session
discipline), `modern-web-guidance` (mandatory before HTML/CSS/client JS), `ui-ux-pro-max`
(Phase 3 design system), `beinghuman`, `writing-for-agents`, `writing-skills`, `research`,
`pr`, `wizard`, `prototype`, `agent-reach` (read-only external research), `browser` (E2E
checks), `hyperframes`/`remotion-*`/`figma` (not used by this project).

## Custom OpenCode agents (verified in `~/.config/opencode/agents/`)

`architect-analyzer`, `design-ux-auditor`, `qa-sit-uat`, `release-cutover-lead`,
`security-load-auditor`, `fast`.

## Subagent types actually callable here

The `subagent` tool exposes only **`explore`** and **`general`**. The custom agent files above
are not selectable as subagent types in this session — the orchestrator maps logical roles onto
`general` (implementation/review) and `explore` (read-only recon). Logical roles used for this
project:

| Role | Mapped subagent | Owns |
|---|---|---|
| Architecture / DB | `general` | `documents/schema.md`, models, migrations |
| Backend | `general` | `backend/app/**`, `backend/tests/**` |
| Frontend | `general` | `frontend/**` |
| ETL | — deferred | Excel is a post-release enhancement |
| QA / Security | `general` | `documents/test_reports/**`, security review |

Rules: one task per subagent, explicit file ownership, no overlapping writes, review output
before integration, never delegate final acceptance.
