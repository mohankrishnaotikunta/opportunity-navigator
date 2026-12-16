# Opportunity Navigator

A decision tool for Software Toolbox's commercial team. It answers three questions for a sales rep: **who should I engage, why now, and what exactly should I do next.** It is not a CRM. Every screen pushes toward an action, and every score and recommendation is explained in plain English.

Built from the data in `docs/Software_Toolbox_GTM_Engineering_Challenge.pdf`. No contacts, emails, regions, revenue or dates were invented. The only data beyond the PDF is the demo staff and the action history staff create (plus a few seeded history entries so the demo is not empty).

## How to run

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # unit tests for scoring, parsing and status logic
npm run build    # typecheck + production build
```

State (actions, assignments, weights, the active user) is saved in `localStorage` and syncs between browser tabs. **Reset demo data** in the header restores the seed.

Use the user switcher in the header to try each role. Suggested tour: sign in as Priya (rep), open Atlas, log a call with a follow-up date and watch the donut move; switch to Dana (manager) to reassign an account, tune scoring weights and open the Team page; switch to Sam (exec) to see gated buttons.

## Scoring model

Pure functions in `src/lib/scoring.ts` (constants in `src/lib/constants.ts`). Each customer gets three scores from 0 to 100, built by adding up the rules that fired. The "Why this customer, why now" section in the detail panel lists every rule with its points.

**Overall priority = 40% urgency + 30% intent + 30% impact** (weights are normalised; managers can change them in "Tune scoring"). **High is 55 or more, Medium is 35 or more, otherwise Low.**

### Rules

| Dimension | Rule | Points |
|---|---|---|
| Urgency | Renewal due within 30 days | +85 |
| Urgency | Open support request | +60 |
| Urgency | Upgrade-page visit or trial download within 2 days | +55 |
| Urgency | Trial download with no stated age | +30 |
| Urgency | Product is end-of-life | +40 |
| Urgency | Silent and no maintenance (slipping) | +35 |
| Intent | Visited the upgrade page | +80 (+15 if within 2 days) |
| Intent | Downloaded a trial | +70 |
| Intent | Requested technical help | +50 |
| Intent | Renewal window open | +50 |
| Intent | Downloaded documentation | +30 |
| Intent | No activity | 0 |
| Impact | Licenses | 1.2 per license, max 40 |
| Impact | No active maintenance | +25 |
| Impact | 2 or more major versions behind | +20 |
| Impact | Behind the latest version | +10 |
| Impact | End-of-life product | +15 |
| Impact | Large account (25+ licenses) | +15 |
| Impact | Medium account (10 to 24 licenses) | +7 |
| Impact | Renewal revenue at risk (renewal within 30 days) | +20 |

### Opportunity type (first match wins)

1. Renewal within 30 days: **Renewal**
2. Support request and no maintenance: **Support-to-Sale**
3. Upgrade-page visit and not on the latest version: **Upgrade Lead**
4. End-of-life product: **Migrate off EOL**
5. Trial download: **Cross-sell**
6. No activity and no maintenance: **Win-back**
7. Anything else: **Nurture**

### Result with the seed data

| Customer | Type | Urgency | Intent | Impact | Overall | Priority |
|---|---|---|---|---|---|---|
| Atlas Manufacturing | Upgrade Lead | 55 | 95 | 66 | 70 | High |
| Horizon Foods | Support-to-Sale | 60 | 50 | 70 | 60 | High |
| Apex Pharmaceuticals | Renewal | 85 | 50 | 37 | 60 | High |
| Blue Ridge Packaging | Migrate off EOL | 75 | 0 | 50 | 45 | Medium |
| Evergreen Utilities | Win-back | 35 | 0 | 100 | 44 | Medium |
| Meridian Automotive | Cross-sell | 30 | 70 | 25 | 41 | Medium |
| Summit Energy | Nurture | 0 | 30 | 5 | 11 | Low |

(The test suite asserts this grouping and the expected opportunity types.)

### Engagement status (pipeline donut)

Derived from the history, never stored: **To approach** (no outreach yet), **Approached**, **Follow-up due** (follow-up date is today or within 2 days), **Delayed** (untouched for more than 7 days after assignment, or a follow-up date has passed), **Closed / Won** (last action was Won or Not interested). Reassigning and opening a quote form are logged but do not count as outreach.

### Roles

| Role | Can do |
|---|---|
| Sales Rep | Sees own accounts by default (toggle to all), logs actions, emails, opens quotes |
| Account Manager | Same, plus reassign accounts |
| Sales Manager | Sees everything, Team dashboard, reassign, edit scoring weights |
| Read-only (Exec) | Sees dashboards and activity; cannot log, email or reassign |

Gated buttons are disabled with a tooltip that says why.

## Project layout

- `src/lib/` pure logic: `scoring.ts`, `parse.ts`, `status.ts`, `copy.ts` (narratives, playbooks, email drafts), `permissions.ts`, `seed.ts`, `store.tsx` (state and persistence)
- `src/components/` UI
- Tests: `src/lib/*.test.ts`

## Known limitations

- **Frontend only.** "Live" means the UI updates instantly and syncs across tabs of the same browser through `localStorage`; there is no server, so other people's browsers do not see changes.
- **Simulated login and roles.** Permissions are enforced in the UI only.
- **Few signals.** The only behaviour signal per customer is one line of text from the PDF, parsed with simple patterns. Signal age is only known for "yesterday". Trial downloads have no date, so they score lower on urgency than they might deserve.
- **Scores are hand-tuned heuristics**, not trained on win/loss data. The weights and points are transparent so they can be argued with, but they are judgement calls.
- **No contact data.** The email "To" field is blank by design. The Instant Quote form is not pre-filled (no query parameters); the rep copies product, version and license count.
- **"Yesterday" is fixed.** Signal age does not advance as real days pass, so Atlas stays "fresh".
- **The business assumptions** (latest versions, EOL) are constants in `constants.ts`, not fetched from a product catalogue.
- Demo staff names and the seeded history are invented for the demo.

## How AI was used

This was built with Claude Code from a detailed build prompt. I used the AI to scaffold the project, write the scoring module and tests first, then build the UI in the seven steps from the prompt, running the tests and checking screenshots of the running app (desktop, mobile, each role) after each step. I made the product decisions in the prompt (three scores, rule transparency, role gating); the AI made implementation choices (specific point values, status derivation, copy), which I would review before relying on. One concrete issue surfaced along the way: the newest Vitest major failed to run with this Vite version, so Vitest is pinned to 3.x.

## What I would improve with two more hours

- A real backend (or a shared store) so liveness works across users, and real authentication with server-side permissions.
- Pull customer, activity and renewal data from the CRM and product telemetry, with real timestamps instead of text parsing.
- Calibrate the scoring against historical wins and losses, and show score changes over time.
- Pre-fill the quote request when the quote tool offers a supported way to do it, and add real contacts for email.
- Notifications for delayed accounts and follow-ups due, plus a calendar view.
- Component and end-to-end tests (the logic is tested; the UI is only checked by hand), and a stronger accessibility pass with a screen reader.
