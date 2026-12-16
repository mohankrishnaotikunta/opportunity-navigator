# Build prompt for Claude Code: Opportunity Navigator

Paste everything below the line into Claude Code in an empty project folder.

---

Build a working prototype called **Opportunity Navigator** for Software Toolbox's commercial team. It answers three questions for a sales rep: **who should I engage, why now, and what exactly should I do next.**

This is NOT a CRM and NOT a generic contact list. It is a decision tool. Every screen should push the rep toward an action, and every recommendation must be explainable in plain English.

## Setup before you start
Put these in the project folder first: `docs/Software_Toolbox_GTM_Engineering_Challenge.pdf` (the original brief) and `assets/instant-quote-button.png` (the reference image for the quote button). Read the PDF before building. There is no time limit on this exercise, so build it fully and carefully.

## Stack
- Vite + React + TypeScript + Tailwind CSS
- Recharts for charts
- No backend. Persist state in localStorage so the demo survives refresh. Include a "Reset demo data" button.
- Keep it to one page app with a slide-over detail panel. Clean, modern, light theme with one accent color. Priority colors only: red (high), amber (medium), slate (low).

## Seed data (use exactly this)
| Customer | Product | Version | Maintenance | Recent activity | Licenses |
|---|---|---|---|---|---|
| Atlas Manufacturing | TOP Server | V5 | Inactive | Visited upgrade page yesterday | 12 |
| Summit Energy | OPC Router | V5.7 | Active | Downloaded documentation | 4 |
| Blue Ridge Packaging | OPC Data Logger | V3 | Inactive | No recent activity | 8 |
| Horizon Foods | TOP Server | V6 | Inactive | Requested technical assistance | 23 |
| Apex Pharmaceuticals | OPC Router | V5.6 | Active | Renewal due in 30 days | 6 |
| Meridian Automotive | TOP Server | V7 | Active | Downloaded a trial of another product | 15 |
| Evergreen Utilities | TOP Server | V5 | Inactive | No recent activity | 35 |

Business assumptions (encode these as constants, not magic strings):
- TOP Server V7 is the latest major version. OPC Router V5.7 is the latest. OPC Data Logger is end-of-life.
- Customers without active maintenance may be eligible for renewal, upgrade, or subscription conversion.

Use ONLY the data in the PDF (`docs/Software_Toolbox_GTM_Engineering_Challenge.pdf`, which is in the project folder). Do not invent contacts, emails, regions, revenue or dates. The only things allowed beyond the PDF are the demo staff users and the action history that staff create while using the app. Parse the renewal window from the text ("Renewal due in 30 days" gives `daysUntilRenewal = 30` for Apex) and the freshness from "yesterday" for Atlas. The recent activity text is the only signal per customer.

## Derived fields (compute in a pure `lib/scoring.ts`, with unit tests)
- `versionStatus`: Current | Behind | Major-behind | End-of-life
- `maintenanceGap`: boolean
- `signalType`: Intent (upgrade page, trial download) | Support need | Deadline (renewal) | Engagement (docs) | Silent
- `accountSize`: Small / Medium / Large by license count

## Opportunity prioritization: three scores, each 0 to 100
1. **Urgency** (how soon must we act): renewal deadline within 30 days, support request, very fresh intent signal (yesterday), EOL product, silent account that is slipping.
2. **Intent** (how much is the customer signalling interest): upgrade page visit and trial download are highest, support request is medium (a pain signal), docs download is low-medium, no activity is zero.
3. **Commercial impact** (how much is at stake): license count, maintenance gap (revenue not being captured), versions behind, large accounts weighted higher.

Overall priority = weighted blend (default 40% urgency, 30% intent, 30% impact; weights exposed as constants and adjustable by sliders in a small "Tune scoring" popover so the demo shows the model is transparent). Map to High / Medium / Low.

Also assign each customer ONE **opportunity type** with a colored badge:
Upgrade Lead, Renewal, Support-to-Sale, Cross-sell, Win-back, Migrate off EOL, Nurture.

Expected sanity check (make tests assert roughly this ordering, top group first):
- Atlas: Upgrade Lead, High (V5 is two majors behind, no maintenance, fresh upgrade-page visit)
- Apex: Renewal, High (deadline in 30 days)
- Horizon: Support-to-Sale, High (support request, no maintenance, 23 licenses)
- Evergreen: Win-back, High or Medium (biggest account, 35 licenses, no maintenance, silent)
- Meridian: Cross-sell, Medium
- Blue Ridge: Migrate off EOL, Medium (EOL product, silent, small account)
- Summit: Nurture, Low

## Screens and features

### 1. Navigator (main view)
- **Top summary strip** with 4 to 5 figures: customers needing action now, licenses with no maintenance (78), accounts on outdated or EOL versions, time-sensitive triggers, and total "licenses at stake".
- **Donut chart: engagement pipeline** with statuses: *To approach*, *Approached*, *Follow-up due*, *Delayed* (To approach and not touched for more than 7 days, or Follow-up past its date), *Closed/Won*. Clicking a slice filters the list. Update live as staff log actions.
- **Priority ranked list of opportunity cards**, one per customer, sorted by priority score. Each card shows: customer, product and version, priority badge, opportunity type badge, three small bars for Urgency / Intent / Impact, a one-line **Why now**, a **Next action** button label, the currently assigned rep (avatar plus name), and status.
- Filters: opportunity type, status, assigned rep, "mine only". Sort: priority, license count, urgency.
- Optional bonus: a 2x2 bubble chart (x = intent, y = commercial impact, bubble size = licenses, color = urgency) as an alternate "Map" view toggle.

### 2. Customer detail slide-over (opens on click of a customer name)
Sections, in this order:
1. **Header**: name, product, version, license count, priority badge, status, assigned rep (live).
2. **What happened**: a plain-English summary of the signal (e.g. "Atlas visited the TOP Server upgrade page yesterday. They are on V5 and have no active maintenance.").
3. **Why it matters**: the commercial reasoning (e.g. "Two major versions behind with 12 licenses unprotected by maintenance. An upgrade now can be bundled with a maintenance restart.").
4. **Why this customer, why now**: a short checklist of the exact rules that fired, each with its point contribution, so the rep sees the logic (e.g. +25 fresh upgrade intent, +20 two majors behind, +15 maintenance gap).
5. **Suggested action**: one primary recommended action plus one backup, with a short talk track (2 to 3 bullets of what to say).
6. **Opportunity prioritization**: the three score bars (urgency, intent, impact) with the overall score.
7. **Action buttons**:
   - **Email customer**: opens a modal with a pre-drafted, editable email tailored to the opportunity type (subject and body), a Copy button, and an "Open in mail app" `mailto:` link. The PDF has no contact emails, so leave the "To" field blank and editable. Log it as an action when used.
   - **Instant Quote button**: a link button that opens `https://quotes.softwaretoolbox.com/request-a-quote` in a new tab (`target="_blank"` with `rel="noopener noreferrer"`). Keep the URL in one constant. Do not append query parameters. Instead, show the customer's product, version and license count in a small "copy for the quote form" line next to the button so the rep can paste them. Style the button exactly like the reference image `assets/instant-quote-button.png`: a dark navy blue (about #1e3a8a to #22408f) rounded rectangle with a thin lighter border, white text on two lines. The top line is small and regular weight and shows the customer's product (for example "TOP Server" or "OPC Router"; for TOP Server you may show "TOP Server / Cogent Datahub" to match the reference). The bottom line is larger and bold: "Instant Quote". Build it in CSS, not as an image, so it stays sharp. Log "Quote opened" as an action when clicked.
8. **Log your action** (after dealing with the customer): dropdown of action taken (Called, Emailed, Quote sent, Demo booked, Left voicemail, No answer, Not interested, Escalated, Won, Other), an optional short note textarea, an optional follow-up date, and a Save button. Saving updates status, writes to history, and updates the donut chart.
9. **History timeline** for this customer: who did what, when, with their note. Include 1 or 2 seeded past entries on some customers.

### 3. Roles and staff (simulated login via a role switcher in the header)
Roles and what they can do:
- **Sales Rep**: sees own assigned customers by default (can toggle to all), logs actions, emails, creates quotes.
- **Account Manager**: same as rep plus can reassign a customer to any rep.
- **Sales Manager**: sees everything, team dashboard (actions per rep, delayed accounts per rep), can reassign, can edit scoring weights.
- **Read-only (Exec)**: sees dashboards, cannot log or reassign.

Seed 5 or 6 named staff across these roles. Show the active user and role in the header, and gate buttons by role (disabled with a tooltip explaining why).

### 4. Assignment and live details
- Each customer has a **currently assigned rep** shown on card and detail. Managers and Account Managers can reassign via dropdown, which writes a history entry ("Reassigned from X to Y by Z").
- Show a small "last touched by X, N days ago" line and a subtle "live" indicator. Simulate liveness: when any action is logged, update the UI immediately; optionally add a "recent activity" feed panel that updates in real time.

### 5. Staff history
- A global **Activity** page or drawer: every action by every staff member, filterable by staff, customer, and action type. Each staff member also has a profile view of their own history. History is append-only and never edited.

## Quality bar
- Every recommendation shows its reasoning. No unexplained scores.
- The scoring and recommendation logic lives in pure, tested functions separate from the UI.
- Looks polished on a laptop screen and does not break on mobile width.
- Empty and edge states handled (no activity, no renewal date, filter returns nothing).
- Accessible: keyboard navigable cards and slide-over, sufficient contrast, labelled charts.
- Add a README with: how to run, the scoring model, the rules table, and a "Known limitations" section. The README should also have a short "How AI was used" section and "What I would improve with two more hours".

## Build order (do these in sequence, committing after each)
1. Scaffold, types, seed data, scoring module with tests.
2. Navigator list with cards, summary strip, filters.
3. Detail slide-over with what happened / why it matters / why now / suggested action.
4. Action logging, history, status changes, donut chart wired to live state.
5. Roles, assignment, reassignment, activity page.
6. Email modal and Rosie quote link.
7. Polish, empty states, README.

After each step, run the app and the tests and fix anything broken before moving on. Ask me only if something is truly blocking.
