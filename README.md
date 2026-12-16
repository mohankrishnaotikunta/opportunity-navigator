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

Derived from the history, never stored: **To approach** (no outreach yet), **Approached**, **Follow-up due** (follow-up date is today or within 2 days), **Delayed** (untouched for more than 7 days after assignment, a follow-up date has passed, or an escalation has had no response for more than 2 days), **Escalated** (open escalation), **Closed / Won** (last action was Won or Not interested). Reassigning, opening a quote form and escalation steps are logged but do not count as outreach.

### Roles

| Role | Can do |
|---|---|
| Sales Rep | Sees own accounts by default (toggle to all), logs actions, emails, opens quotes, escalates, messages, posts/votes/comments on ideas |
| Account Manager | Same, plus reassign accounts |
| Sales Manager | Sees everything, Team dashboard, reassign, edit scoring weights; is the team lead: Escalations queue, accepts, sends back and resolves, changes idea status |
| Read-only (Exec) | Sees dashboards, analytics, the escalation queue and activity; cannot log, email, reassign, escalate, post messages or post, vote and comment on ideas |

Gated buttons are disabled with a tooltip that says why.

## Today screen and navigation

The app opens on **Today**, built for a busy rep: "what is going on, how many customers need me, what do I do first".

- **Greeting and summary**: "Good morning, Priya. 2 customers need you today." plus one sentence on what customers did (taken from the PDF activity text).
- **Four tiles** (Need action today, Follow-ups due, Delayed, Escalated to you / Waiting on your lead). Click one to filter the plan.
- **Your plan for today**: at most 7 tasks, highest first. Each has one action in plain words, the customer, a priority chip, the reason, a time estimate, **Open** and **Done**. Done opens a quick log (what you did, optional note and follow-up date), saves it as normal history and moves the task to **Done today** with a progress bar.
- **What's happening**: "Needs your reply" (escalations waiting for you and unread @mentions) above the latest activity.
- **Where your customers stand**: small donut. A slice opens Customers filtered by that status.

How tasks are chosen (`src/lib/today.ts`, pure and tested): one task per customer, using the most urgent reason. Escalation waiting for you (+100) > unanswered escalation you raised, 2+ days (+60) > unread @mention (+35) > renewal within 30 days (+25) > follow-up due (+20) > delayed (+15) > High or Medium priority not yet approached. The score is the existing overall priority score plus that bonus, so **scoring logic is unchanged**. Closed customers, Low priority customers with nothing due, and customers you already contacted today are left out. Reps and Account Managers see their own accounts; managers and execs see everyone's.

Navigation has five items: **Today**, **Customers** (the previous Navigator list, map and filters), **Team** (Chat, Escalations, Ideas, Team performance), **Insights** (analytics) and **Activity**. Old links such as `#/ideas`, `#/escalations` and `#/analytics` still work. Search (press `/`), **Drop an idea** and the chat button stay in the top bar. Tune scoring, switching user, theme and Reset demo data are in the profile menu at the top right. On phones the sidebar becomes a bottom bar.

## Upload customers (Excel, CSV, PDF)

**Customers > Upload customers** is a single button (Sales Managers and Account Managers; disabled with a tooltip for other roles). It opens the file picker for `.xlsx`, `.xls`, `.csv` and `.pdf` and loads the customers straight away, with no second screen. Columns are matched by header name automatically (case-insensitive, with synonyms such as Company, Seats, Qty). A customer with the same name and product (case and spacing ignored) is updated, anything else is added. Rows with a missing customer, product or version, an unknown product, maintenance other than Active or Inactive, or a license count that is not a whole number are skipped, and so are repeats inside the file. The existing scoring runs on everything loaded and one toast reports the result, for example "7 customers loaded, 3 are High priority, 2 rows skipped". One entry (who, file name, count) is added to Activity and a line to the Team channel. New customers are assigned to the person who uploaded. "Download template" next to the button gives a sample `.xlsx`, and "Reset demo data" brings back the original 7.

Everything runs in the browser. Excel and CSV use SheetJS. PDFs use pdf.js to read text with positions: the header line gives the column positions, every later piece of text goes to the column it sits under, and a wrapped cell (a two-line Recent Activity is centred on its row) is merged into the nearest row. A PDF with no recognisable header falls back to splitting lines on tabs and runs of spaces. Nothing is guessed: unknown cells stay empty, and a row with an empty required cell is skipped. The Software Toolbox PDF in `docs/` yields exactly the 7 seed customers (a test checks this). The logic is in `src/lib/importMap.ts`, `importPdf.ts`, `importFile.ts` and `importApply.ts`, with tests.

## Customer window

Opening a customer (or a task) shows a large centred window (up to 1100 px, full screen on phones; Esc or Close dismisses it). The header never scrolls and holds the name, product and version, priority, assigned rep and the main actions: **Email customer**, **Instant Quote**, **Log action** and **Escalate to lead**. Opened from a task, a banner repeats the task and its reason with **Mark done**.

Under the header, one compact card gives **What happened**, **Why it matters** and **Why now** as one or two short bullets each (12 words or fewer, bold keyword first; `src/lib/brief.ts`, tested). "More detail" expands the longer text and every rule contribution. A **Notes** field under the card saves a quick note to the customer history (type "Note added"; it is not counted as outreach, so it does not change the status). Below come the journey timeline, then Suggested action beside tabs for Likelihood, Scores, Team chat and History (each tab remembers its scroll position). On a 1366x768 laptop the card and the timeline fit without scrolling.

## Customer journey and drift

The **journey timeline** shows ordered stages, not dates (the brief has none): what the customer owns, version position ("2 major versions behind", "Current", "End-of-life"), maintenance (active or lapsed), latest activity (coloured by signal type: intent green, support need amber, deadline blue, engagement teal, silent gray, with the signal named in words), Today, and a dashed **Projected** step taken from the opportunity type the scoring already assigns ("Likely to upgrade", "Renewal decision in 30 days", "Risk of churn if no contact", "Migration needed (end-of-life)", "Cross-sell opportunity"). It runs left to right on wide screens and top to bottom on phones.

The **drift indicator** (`src/lib/drift.ts`, tested on all 7 seed customers) is Healthy, Cooling or Drifting. Risk points: maintenance lapsed 2; one step behind the latest version 1, two or more behind or end-of-life 2; no recent activity 2, an open support request 1. Total 0 to 1 is Healthy, 2 to 4 Cooling, 5 or more Drifting. Evergreen and Blue Ridge are Drifting, Atlas and Horizon Cooling, Summit, Apex and Meridian Healthy. A small chip shows on every customer card and Today task, with the one-line reason on hover and for screen readers; the shape and the word carry the meaning, not only the colour. Insights lists the **Drifting customers**.

## Analytics

The **Analytics** page (nav item) shows, each with a one-line "so what" caption: maintenance coverage by product, version health by product, licenses at stake by opportunity type, signal mix, a priority matrix (x = intent, y = impact, size = licenses, colour = urgency, quadrants Act now / Protect / Nurture / Monitor split at 50), a funnel built from logged actions, team performance (Sales Manager and Exec only), a per-customer score breakdown (stacked rule contributions with a portfolio-average marker; also shown in the customer detail panel), and a **Key insights** box whose sentences are generated in code from the numbers (`generateInsights` in `src/lib/analytics.ts`).

The data has no revenue, so **licenses are the proxy for commercial size** and are labelled "licenses at stake (proxy for revenue)". All the analytics maths is pure and tested (`src/lib/analytics.test.ts`).

## Team messaging (simulated)

The speech-bubble icon in the header opens a docked chat drawer with an unread badge. There is one **Team channel** plus one **thread per customer** (also shown at the bottom of the customer detail panel). Messages show sender, role badge and timestamp. `@name` (first name) and `@lead` (the Sales Manager) are highlighted and count as unread for the person mentioned. System messages are posted automatically in the customer thread for reassignment, escalation steps, quote opened and every logged action.

Unread state is stored per user and per thread, so it changes when you switch user. A thread counts toward your badge if it is the team channel, a customer you own or are involved in through an escalation, or any message that mentions you. Your own messages never count.

> **This is simulated.** Messages live in this browser's `localStorage` (and sync between tabs of the same browser). It is not real-time multi-user messaging, and there is no server.

## Escalate to team lead

- **Escalate to lead** is on every customer. Sales Reps and Account Managers can use it; other roles see it disabled with a tooltip. A customer can have one open escalation at a time.
- The form takes a reason (Needs pricing approval, Technical issue beyond me, Large or strategic account, Customer upset or at risk, Need senior contact, Other), urgency (Normal or Urgent) and a required note.
- On submit: the customer's status becomes **Escalated**, it is assigned to the team lead (the Sales Manager), the original rep stays visible as "raised by", a system message is posted in the customer thread, a history entry is written, and the lead's **Escalations** nav item shows a badge.
- The lead's **Escalations queue** (Sales Manager; Execs can view it read-only) lists customer, reason, urgency, raised by, age and the three scores, urgent first. Actions: **Accept**, **Send back with guidance** (note required, account returns to the original rep) and **Resolve** (note required; the account also returns to the original rep). Each step is logged in history and posted to the thread. The same controls appear in the customer panel.
- Escalated customers get a badge on their card and are counted in the summary strip, the donut and the funnel. A **Pending** escalation with no response after 2 days counts as **Delayed**; an accepted one does not.
- The older "Escalated" option in the log-action dropdown is unchanged: it is just a logged note and does not start this workflow.

## Likelihood to act

> **Estimate based on activity signals, not a trained model.** With seven customers and no win/loss history there is nothing to train on. This is a transparent rule-based heuristic, shown as bands (Low / Medium / High) with the internal 0 to 100 score beside it. Do not read the numbers as probabilities.

Priority answers "how much should we care". Likelihood answers "how likely is this customer to act". They are separate, and **the existing urgency / intent / impact scores are unchanged**. The logic is pure and tested: `assessLikelihood` in `src/lib/likelihood.ts` (re-exported from `scoring.ts`), with every weight in `LIKELIHOOD` in `src/lib/constants.ts`.

Each customer gets two likelihoods, each with a score, a band and a list of drivers with their signed points (shown in the customer panel, "Likelihood to act"):

- **Upgrade** (or **Migrate** for an end-of-life product), and
- **Renew** (or **Buy maintenance** when maintenance has lapsed).

Both start from a baseline of 25 and add or subtract points. **High is 60 or more, Medium is 35 or more, otherwise Low.** The list filter and sort use the stronger of the two.

| Likelihood | Rule | Points |
|---|---|---|
| Upgrade / migrate | Upgrade-page visit within 2 days | +30 |
| | Older upgrade-page visit | +20 |
| | Downloaded a trial | +15 |
| | Asked for technical help | +10 |
| | Renewal due within 30 days (chance to bundle) | +10 |
| | Downloaded documentation | +5 |
| | No recent activity | -25 |
| | 2 or more major versions behind | +15 |
| | Behind the latest version | +8 |
| | No maintenance (an upgrade can restart it) | +10 |
| | End-of-life product: route to migration | +15 (replaces the version rules) |
| | Already on the latest version | Not applicable |
| Renew / maintenance | Renewal due within 30 days | +30 |
| | Asked for technical help | +15 |
| | Upgrade-page visit or trial (actively evaluating) | +10 |
| | Downloaded documentation | +8 |
| | No recent activity | -25 |
| | Maintenance active (renewing is the default) | +20 |
| | Maintenance already lapsed | -10 |
| | End-of-life product | -15 |

**Confidence** (Low / Medium / High) says how many independent signals agree: a clear activity signal is 2 points, a weak one (documentation) is 1, no activity is 0; +1 when account facts (version, maintenance or renewal date) agree with the signal; +1 for one staff action that backs it up, +2 for several. 3 or more is High, 2 is Medium, otherwise Low. So an account with only a docs download, or with no activity (Evergreen), is Low.

**Feedback from staff actions** adjusts both likelihoods and appears in the drivers list as "Staff action". Each action type counts once.

| Logged action | Upgrade | Renew |
|---|---|---|
| Demo booked | +20 | +10 |
| Quote opened | +10 | +10 |
| Quote sent | +15 | +15 |
| No answer or Left voicemail (from the 2nd try) | -10 per extra try, max -30 | same |
| Won | set to **Won** (100) | set to **Won** |
| Not interested | set to **Lost** (0) | set to **Lost** |

The latest of Won or Not interested decides. Confidence becomes High once an outcome is logged.

**Where it shows:** a two-row indicator on each card; the full gauges, confidence and drivers in the customer panel; on Analytics, a chart of customers by likelihood band and a "High priority or high stake, but low likelihood" list with a suggested different approach (valuable means High priority, or an impact score of 60 or more, which is how Evergreen qualifies); and a Likelihood filter and sort on the Navigator list.

### Result with the seed data

| Customer | Upgrade / migrate | Renew / maintenance | Confidence |
|---|---|---|---|
| Atlas Manufacturing | High (80) | Low (25) | High |
| Apex Pharmaceuticals | Medium (43) | High (75) | High |
| Horizon Foods | Medium (53) | Low (30) | High |
| Meridian Automotive | n/a (already current) | Medium (55) | Medium |
| Summit Energy | n/a (already current) | Medium (53) | Low |
| Evergreen Utilities | Low (25) | Low (0) | Low |
| Blue Ridge Packaging | Migrate: Low (25) | Low (0) | Low |

## Idea Drop Box

A place to share an idea the moment you have it, without waiting for a meeting.

- **Drop an idea** (lightbulb button in the header, on every page) opens a short form: *What's the problem?* and *What's your idea for a solution?* (both required), category (Process, Product or pricing, Customer approach, Tool or app improvement, Other), expected impact (Low / Medium / High), an optional related customer, and **Post anonymously to the lead**. In a customer's detail panel, **Suggest an idea about this customer** opens the same form with that customer prefilled.
- **Ideas board** (nav item): cards with problem, idea, category, impact, author (or Anonymous), date, related customer, upvotes, comments and status. Filters: status, category, related customer, "My ideas". Sort: most upvoted, newest, highest impact.
- **Statuses:** New, Under review, Planned, Done, Declined. **Only the Sales Manager (team lead) can change status**, and must give a short reason for Done or Declined. Everyone else sees a disabled control with a tooltip.
- **Votes and comments:** any staff member except the read-only Exec can upvote once (clicking again removes the vote) and comment. Exec can view only, and also cannot post ideas.
- **Notification:** when the lead changes the status of your idea you see a "Your idea was moved to Planned" banner on the card and a badge on the Ideas nav item until you click "Got it". This also works for your own anonymous ideas.
- **Anonymous ideas:** everyone, including the lead, sees only "Anonymous" (the author sees "Anonymous (you)", which is how "My ideas" and the notification still work). The Team channel message and the idea log do not show the name either. The UI only receives a view of each idea that does not contain the author id (`toIdeaView` in `src/lib/ideas.ts`, tested).
- **Team channel:** a system message is posted when an idea is submitted (without the author's name if anonymous) and when its status changes.
- **Log:** every submission, status change and decision is written to an append-only idea log (actor, note, time), shown under **Activity** as "Idea activity". The submission of an anonymous idea shows "Anonymous" as the actor; status changes and decisions show the lead.
- **Analytics:** managers (Sales Manager and Exec) get an Ideas panel: ideas by status, ideas by category and the top 3 most upvoted.
- **Sample data:** three example ideas ship with the demo and are labelled "Sample data" on their cards. "Reset demo data" restores them and clears everything else idea-related.

The rules (vote toggling, who may change status, anonymity, filters and sorting) are pure functions in `src/lib/ideas.ts` with tests in `src/lib/ideas.test.ts`.

## Light and dark mode (switch in the top bar)

The pill-shaped **sun/moon switch** in the top bar (`role="switch"`, keyboard operable, visible focus ring) toggles light and dark. Until you choose, the app follows your OS setting (`prefers-color-scheme`) and switches live when it changes; once you choose, the choice is saved on this device and applied before first paint, so there is no flash. The knob stretches sideways while it moves and squashes as it lands, while the track colour and the sun/moon icon crossfade. With `prefers-reduced-motion` the squash becomes a plain fade. It is a display preference, so "Reset demo data" does not change it.

How it works: Tailwind's colours are CSS variables, so dark mode remaps the whole palette once instead of restyling every component. `scripts/gen-dark-theme.mjs` reads Tailwind's own colour scale and writes `src/theme-dark.css` (neutrals keep a clear surface / inset / border hierarchy; coloured tints are mirrored; "white", the card surface, becomes a dark slate). Chart colours reference the same variables, so axes, grids and quadrant shading follow the theme. Re-run `node scripts/gen-dark-theme.mjs` if you change the mapping. The Instant Quote button stays navy in both themes, matching the reference.

## Project layout

- `src/lib/` pure logic: `scoring.ts`, `parse.ts`, `status.ts`, `analytics.ts`, `likelihood.ts`, `ideas.ts`, `escalation.ts`, `messaging.ts`, `copy.ts` (narratives, playbooks, email drafts), `permissions.ts`, `seed.ts`, `store.tsx` (state and persistence)
- `src/components/` UI
- `src/lib/theme.ts` theme resolution; `scripts/gen-dark-theme.mjs` generates the dark palette
- Tests: `src/lib/*.test.ts`

## Known limitations

- **Anonymity is a UI promise, not security.** Ideas are stored in this browser's `localStorage` together with an internal author id (needed for "My ideas" and the status-change notification). The app never shows it to other users, but anyone with access to the browser's developer tools could read it. Real anonymity would need a server that stores the author separately and never sends it to other clients.
- **Ideas are local to one browser**, like chat: there is no real multi-user sharing, and the idea log is only as trustworthy as the browser it lives in.
- **The likelihood is not a trained model.** It is a hand-written rule set, so the points are opinions, not measured probabilities, and the bands will be wrong for some accounts. To make it a real model we would need: real **win/loss history** (which customers upgraded or renewed, and what they did beforehand), **product usage data** (installs, active use, version in the field, support tickets with dates), **contract values and renewal dates** (so impact is revenue, not license count), and enough customers (hundreds, not seven) to learn from. Until then, treat it as a structured way to explain a judgement.
- **Messaging is simulated.** Chat, unread counts and escalation notifications work inside one browser only; two real people on two machines would not see each other's messages.
- **Escalation notifications are badges only.** There is no email or push notification, and there is a single team lead (the Sales Manager).
- **Analytics rely on seven customers.** Team metrics (for example average days to first touch) are based on very few events and use each account's current owner, so an escalation resets the clock.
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
