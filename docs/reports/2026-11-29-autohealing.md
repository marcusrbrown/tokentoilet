# Daily autohealing evidence — 2026-11-29 (UTC)

<!-- fro-bot -->
<!-- fro-bot:run-summary -->
Run 46220933182. Seven of eight default-branch quality gates pass. Production audit is clean; full audit retains one High, four Moderate and four Low findings. No minimal safe runtime repair established. This delivery adds evidence only, not an application fix.
<!-- /fro-bot:run-summary -->

**Baseline:** `main` at `327ae2eded055949cb3b8c16e68222638b98a3e1`.
**Run:** https://github.com/marcusrbrown/tokentoilet/actions/runs/46220933182.
**Previous report:** #1759.

The rotating daily issue is the canonical reporting index, including portfolio
observations and deferred work. This snapshot records local validation and
repository-specific evidence; it does not replace existing remediation issues.

## Quality gates

| Gate | Result | Evidence |
| --- | --- | --- |
| `pnpm lint` | Pass | Zero errors; two known NetworkSwitcher Fast Refresh warnings, covered by #1559. |
| `pnpm exec tsc --noEmit` | Pass | Independent type check; production build skips type validation. |
| `pnpm test` | Pass | 71 files; 1,504 passed, seven existing skips. |
| `pnpm build` | Pass | Next.js 16.4.6 production build; Reown remote configuration returns 403 and falls back to local/default values. |
| `pnpm run build-storybook` | Pass | Static Storybook 10.6.9 builds; entrypoint-size warning, main 4.08 MiB. |
| `pnpm audit --audit-level moderate --json` | Fail | One High, four Moderate, four Low; production-only audit reports zero. |
| `pnpm run validate:design-system` | Pass | All four checks pass. |
| `pnpm run validate:web3` | Pass | All seven checks pass. |

Commands ran serially against unchanged default-branch application/configuration
bytes, with a seven-minute command limit. An initial background wrapper stopped at
its one-second tool timeout; the full sequence was rerun with an adequate bounded
wrapper. No validation configuration, assertions, skips or budgets changed.

## Coverage

`pnpm test:coverage` passes the same 1,504 tests, with seven existing skips.

| Metric | Current | Previous #1759 | Delta (percentage points) |
| --- | --- | --- | --- |
| Statements | 65.72% (2911/4429) | 65.56% | +0.16 |
| Branches | 66.71% (2556/3831) | 66.61% | +0.10 |
| Functions | 60.36% (661/1095) | 59.54% | +0.82 |
| Lines | 66.11% (2749/4158) | 65.99% | +0.12 |

Unchanged S/B/F/L budgets **59/60/55/59.5%** pass; no daily regression.
Largest uncovered statement counts: `lib/web3/transaction-queue.ts` 176,
`hooks/use-token-filtering.ts` 135, `hooks/use-token-balance.ts` 90,
`lib/web3/token-metadata.ts` and `hooks/use-transaction-queue.ts` 83 each.
These gaps do not establish the cause of historical variability; reuse #1241/#1608.

## Hosted checks and security

- Inventoried all 62 open PRs; every file list matches its `changedFiles` count.
  Read 44 failed Actions job logs: 42 audit jobs and two browser-test jobs.
  No existing PR head was executed or mutated.
- Fully paginated November 22–28 UTC: **545 workflow runs**, daily counts checked
  against `total_count`. CI: 56 successful, 23 failed, seven cancelled; no workflow
  exceeds 50% failure. Failed logs classify as 17 minimatch dependency-review
  failures and six disposing-heading browser failures.
- Both main runs 45327069484 and 46126860627 fail the same
  `e2e/burn-gates.spec.ts:108` observation as unrelated PR heads. Refreshed #1757;
  immediate fixture receipts remain a hypothesis, not a proven root cause.
  No local browser reproduction or production submission defect is claimed.
- Seven expected daily schedules succeeded and produced verified commits.
  November 26–28 produced report-only commits, not runtime healing.
- Accessible Dependabot data: one High, three Medium, four Low; no Critical.
  High middleware GHSA-g84c-rxfj-3j2c remains tracked in #1553. Builder 10.6.9
  requires `webpack-dev-middleware ^6.1.2`, installed 6.1.3; structured patch
  metadata says 7.4.6, registry audit says >=7.4.5, coordinated prose says
  8.3.0/no older-major backport. No compatible minimal cross-major repair is
  established. Static Storybook success does not prove dev-server traversal safety.
- Historical security PR targets are superseded on main; never restore obsolete
  lockfile snapshots to resolve their conflicts. Routine/Moderate updates remain
  Renovate-owned. No dependencies were changed.

## Hygiene and constrained follow-up

- Scoped tracked-file scans find no confirmed literal wallet secret or embedded
  production RPC credential. Two RPC-literal candidates are explicitly dummy test
  fixtures. `.env.example` contains placeholders/local defaults. No direct runtime
  `eval()`/`Function()` invocation found; this is not a complete secret-history audit.
- Existing convention debt remains in #1523/#1554/#1559/#1560/#1561. Broad scans
  find 163 unsafe-cast/suppression lines in 13 tests, none in production source
  roots; 130 source-root files contain relative-import matches, many already
  covered by pending PRs or loader exceptions.
- Refreshed #1507: the sole actual stale annotation is the archived monitoring TODO
  at `docs/archive/RFCs/RFC-001-Project-Foundation.md:323`, authored June 20,
  **162 days old**. Preserve archival scope; it does not authorize monitoring work.
- Refreshed #1555: root commands/directories match, but the primary instructions
  still name older Wagmi/pnpm/Storybook versions, misdescribe validation/E2E paths,
  and `llms.txt:13` links absent `legacy.md`. Instruction edits remain deferred.
- `IS_SUNDAY_UTC` is unset despite the workflow's explicit forwarding. Category 7
  was skipped entirely under its exact-`true` contract. Investigate propagation
  before changing cadence logic; do not infer or inject a value in this run.

No application, dependency, workflow, instruction, user-facing copy or guardrail
changes. Deferred work retains its original trust, scope and approval requirements.
