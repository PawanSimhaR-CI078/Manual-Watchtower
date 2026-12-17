# documents/ — project documentation

Written specifications and records. Start with `context.md` (current state) and `plan.md`
(roadmap); `AGENTS.md` at the repo root defines the working rules.

## Files

| File | Purpose |
|---|---|
| `context.md` | Living project state — read first, update after every milestone |
| `plan.md` | Master roadmap: phases, milestones, statuses |
| `requirements.md` | Functional (`FR-*`) and non-functional (`NFR-*`) requirements |
| `domain_model.md` | Entities, relationships, workflows, shared vocabulary |
| `business_rules.md` | Decided calculation rules and OPEN-1..10 policy questions |
| `architecture.md` | System architecture and module dependency rule |
| `schema.md` | Database design conventions and ERD |
| `design.md` | UI/UX specification, tokens, components |
| `api_specification.md` | HTTP API contract and error envelope |
| `testing_strategy.md` | Test pyramid, tools, isolation rules |
| `security.md` | Assets, threats, mitigations |
| `deployment.md` | Local setup, run, backup/restore on Windows |
| `implementation_checklist.md` | Milestone tracker with evidence |
| `owner_working_pattern.md` | Owner-provided context on working hours (informational, not a rule) |
| `session_log.md` | Chronological development log with observed evidence |

## Subdirectories

- `decisions/` — architecture decision records (ADRs).
- `implementation/` — per-phase implementation plans.
- `test_reports/` — recorded test/verification evidence per phase gate.

Rule: never record a result that was not actually observed; the repository is authoritative over
chat summaries.
