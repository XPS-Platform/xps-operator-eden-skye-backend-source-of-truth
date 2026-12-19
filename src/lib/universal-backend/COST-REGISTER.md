# XPS project cost register

**Version 1.0 · 2026-12-19 · work `xps-project-cost-log-01`**
Applies to branch `xps-universal-backend-private` (`b44/6b267d73ff98047b0d7a64e9`).
Base revision `0757c65bca1f62d0eccfd0adce1e43f87d1bf026`.
Owner: Jeremy. Writer: one (the Builder turn that produced it).
Companion document: [`SOP.md`](./SOP.md) — this register adds no operating rule to it.

> **This is not a project total.** It records only the receipts and events named in
> it, one row each. A missing row means "not recorded here", never "no cost".

> **Nothing in this register is a provider invoice.** Every figure is either a single
> owner-verified per-reply receipt, an owner-reported estimate, or a ceiling. No
> provider billing console was read, and no balance was queried.

---

## 1. Rules this register follows

1. **One row per deduplicated receipt or event.** The dedup key is
   `provider + receipt_or_event_id`. A repeated sighting of the same id updates that
   row's status; it never adds a second row.
2. **Units are never mixed.** Credits, USD and compute usage live in separate tables
   and are never added together. There is no credit-to-dollar rate in this document
   and none may be inferred from it.
3. **Unknown is never zero.** A figure that was not supplied, or not verified, is
   written `Unknown`. It is never filled with an estimate, an average or a guess.
4. **An estimate is never settled.** Owner-reported estimates are marked `estimate`
   and are kept apart from settled per-reply receipts. They are not reconciled into
   the same column and carry no conversion.
5. **A ceiling is not spend.** An authorised limit is recorded under §5 and is never
   entered as a cost row.
6. **An in-progress turn is not settled.** The turn that writes this register has no
   issued receipt and no measured cost; it appears as `in progress — not settled`
   with `Unknown`. It stays that way until a receipt exists.
7. **Observed time is only what was observed.** Where no UTC timestamp was supplied
   for the receipt or event, the column says `Unknown`. No time is reconstructed from
   a filename, a turn order or a document version.

## 2. How to read a row

| Column | Meaning |
|---|---|
| Provider | Who issued the receipt or produced the event |
| Work ID | The approved work this row belongs to; `Unknown` when it was never stated |
| Receipt / event ID | The provider's stable id for the single charge or event |
| Status | `settled — partial receipt`, `unverified estimate`, `observed — not billed-verified`, `in progress — not settled` |
| Unit | The unit the amount is denominated in: `credit`, `USD`, `USD / month`, `ms runtime`, `ms active CPU` |
| Amount | The single figure for that receipt or event, in that row's unit |
| Observed (UTC) | The UTC instant supplied for the receipt or event, or `Unknown` |
| Scope | Exactly what the row covers, and nothing beyond it |
| Basis | `actual` (a per-reply figure that was verified), `estimate` (owner-reported), `unknown` (nothing measured) |

`settled — partial receipt` means one thing only: the per-reply figure is verified as
belonging to that reply. It does not mean the project, the workspace or the month is
settled.

## 3. Credit ledger (unit: build credits)

| Provider | Work ID | Receipt / event ID | Status | Unit | Amount | Observed (UTC) | Scope | Basis |
|---|---|---|---|---|---|---|---|---|
| Base44 Builder | `xps-eden-comms-canary-01` | reply `b0d2dc71-782c-4142-af2f-3eae59ec63eb` | settled — partial receipt | credit | 2.66 | Unknown | one Builder reply (canary watcher test) | actual |
| Base44 Builder | Unknown (never stated) | reply `8a10b41f-38db-4995-ba1f-e342176b2457` | settled — partial receipt | credit | 3.99 | Unknown | one Builder reply | actual |
| Base44 Builder | Unknown (never stated) | reply `c6d531a1-f29f-475d-a1ab-5b0708e3b53e` | settled — partial receipt | credit | 3.61 | Unknown | one Builder reply | actual |
| Base44 Builder | `xps-timed-sheets-logs-01` | reply `b82c205f-bc39-4be6-91de-db73aff576a3` | settled — partial receipt | credit | 3.80 | Unknown | one Builder reply (Sheets adapter turn) | actual |
| Base44 Builder | `xps-project-cost-log-01` | Unknown (no receipt issued) | in progress — not settled | credit | Unknown | Unknown | the Builder turn that writes this register | unknown |

**Arithmetic on the four listed receipts only:** 2.66 + 3.99 + 3.61 + 3.80 = **14.06
credits**. This is the sum of those four rows and nothing else. It is not a project
total, not a month, not a balance, and it excludes every turn that was not listed.

**Owner-reported build credits (~300) are not in this table.** They are an unverified
estimate across a period with no receipts attached, so they are recorded in §4 as an
estimate and are never merged with the settled rows above.

## 4. USD ledger (unit: USD)

| Provider | Work ID | Receipt / event ID | Status | Unit | Amount | Observed (UTC) | Scope | Basis |
|---|---|---|---|---|---|---|---|---|
| Tavus | Unknown (recurring plan) | Unknown (no invoice id) | unverified estimate — owner-reported | USD / month | 59.00 | Unknown | Tavus plan, monthly, ongoing | estimate |
| Base44 Builder | Unknown (across a period) | Unknown (no receipts attached) | unverified estimate — owner-reported | credit | ~300 | Unknown | build credits across a period, per the owner | estimate |

The Tavus figure is a **monthly recurring estimate**, not a charge for one turn, and it
is not annualised here. It is kept in USD and is never converted to credits or the
reverse. The ~300 build-credit estimate stays in credits and is never converted to USD.

## 5. Ceilings (not spend, not a cost row)

| Provider | Limit | Amount | Status | Scope |
|---|---|---|---|---|
| Base44 workspace | `$100` | 100.00 USD | ceiling — not spend | the authorised build-spend ceiling for this work |

The `$100` is the ceiling that bounds spend. It is not an amount spent, not a budget
consumed, and not a target. No spend figure is derived from it.

## 6. Compute usage (unit: milliseconds; not credits, not USD)

| Provider | Work ID | Receipt / event ID | Status | Unit | Amount | Observed (UTC) | Scope | Basis |
|---|---|---|---|---|---|---|---|---|
| Vercel sandbox | Unknown (boot check) | session `sbx_vhKuMOReASpPRrRuBDHnNKGsmSGK` | observed — not billed-verified | ms runtime | 120553 | Unknown | boot-only session, deny-all egress | actual (duration) |
| Vercel sandbox | Unknown (boot check) | session `sbx_vhKuMOReASpPRrRuBDHnNKGsmSGK` | observed — not billed-verified | ms active CPU | 6190 | Unknown | boot-only session, deny-all egress | actual (duration) |
| Vercel | Unknown (boot check) | session `sbx_vhKuMOReASpPRrRuBDHnNKGsmSGK` | observed — not billed-verified | USD | Unknown | Unknown | billed cost of that session | unknown |

Runtime and active CPU are two measures of one session, not two sessions, and are
never added together. **No billed total for this session was verified**; Vercel billing
was not read. The durations are observed actuals, the cost is unknown, and no
USD-per-ms rate is applied here.

## 7. Deliberately absent from this register

Recorded so that an empty section cannot be read as a zero:

- **No customer data.** No customer, patient, contractor or store record, and no
  customer-identifying cost line, appears here or was used to build it.
- **No additional metered calls.** Beyond the one Builder turn writing this register,
  no model call, no provider call, no external request and no paid API was made to
  produce it.
- **No actual Sheets writes.** The Sheets projection in `sheets-projection.js` remains
  disabled and unbound; zero rows were written to any spreadsheet, so there is no
  Sheets cost row to record.
- **No provider billing access.** No Base44, Vercel, Tavus, OpenAI, Twilio or Google
  billing console, API or settings page was read or changed. No invoice was fetched.
- **No sandbox execution.** No sandbox was started for this work; the Vercel session in
  §6 is a prior boot-only observation, not a run of this turn.
- **No Production change.** No Production data, entity record, workflow, agent,
  deployment, merge or publish was touched by this work.

## 8. Change control for this register

- Corrections never rewrite an amount in place. A correction is a new version that
  states what changed and which row it supersedes, so a reader can see both figures.
- Adding a receipt means adding a row with its own dedup key; re-seeing the same id
  changes that row's status only.
- A row moves from `in progress — not settled` to `settled — partial receipt` only
  when a provider receipt exists for it, and the amount is copied from that receipt.
- Raising this register's version requires: the version line above updated, the new
  work ID named, the base revision recorded, and the arithmetic in §3 recomputed.
