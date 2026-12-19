// Every role a person plays in a day, in the order the day plays them.
// For each: the manual loop they run now, the automation Eden runs instead
// (trigger → what she does → the output), and the part that stays human.

export const ROLE_BLOCKS = [
  {
    key: "before-open",
    label: "Before open",
    clock: "5:45 – 7:00",
    roles: [
      {
        role: "The opener",
        playedBy: "Store manager",
        manual: "Unlock, lights, till float, read the board for today's installs",
        eden: "At 5:45 she builds the day board — installs, deliveries, callbacks, staffing gaps — and flags a short till before anyone counts it.",
        handoff: "The walk-through, and the call on a crew that has not shown.",
      },
      {
        role: "The dispatcher",
        playedBy: "PM or warehouse lead",
        manual: "Call each crew to confirm, reshuffle when one is late",
        eden: "Confirms every crew by text at 6am, collects replies, and reflows the schedule the moment one says no.",
        handoff: "The hard conversation with a crew that keeps missing.",
      },
      {
        role: "The material checker",
        playedBy: "Warehouse",
        manual: "Walk the racks against tomorrow's jobs",
        eden: "Matches tomorrow's jobs to stock and open purchase orders, and names the shortfall before the truck is loaded.",
        handoff: "Physical count and damage judgment.",
      },
      {
        role: "The safety lead",
        playedBy: "Crew lead",
        manual: "Read the same briefing aloud, sign the sheet",
        eden: "Sends the day's briefing to each crew, collects acknowledgement, and flags anyone unsigned before they start.",
        handoff: "Site inspection and stop-work authority.",
      },
    ],
  },
  {
    key: "morning",
    label: "Morning",
    clock: "7:00 – 11:00",
    roles: [
      {
        role: "The inbox triager",
        playedBy: "Anyone with an inbox",
        manual: "Read, re-read, sort, promise, forget",
        eden: "Sorts every thread into delete, delegate, defer, do, and drafts the replies that need one in the owner's voice.",
        handoff: "Anything with a number attached or a relationship at stake.",
      },
      {
        role: "The quote builder",
        playedBy: "Sales",
        manual: "Retype measurements into a second document",
        eden: "Builds the quote from the measurement record, with the same pricing every time, and sends it before the rep is back in the truck.",
        handoff: "The price call on a job that does not fit the pattern.",
      },
      {
        role: "The estimator",
        playedBy: "Estimating",
        manual: "Take off quantities, look up costs, hope they are current",
        eden: "Takeoff by division with dated unit costs, reconciled to the dollar, with the missing line named before the bid is due.",
        handoff: "Risk, margin and whether to bid at all.",
      },
      {
        role: "The scheduler",
        playedBy: "PM or store",
        manual: "Fit a job in by moving three others",
        eden: "Proposes the slot that breaks the fewest commitments, and shows what it costs before it is accepted.",
        handoff: "The commitment to a customer who was promised a date.",
      },
      {
        role: "The credit checker",
        playedBy: "Accounting",
        manual: "Ring round, dig through a file, decide late",
        eden: "Pulls the payment history, flags the account before the order is released, and holds the order with a reason attached.",
        handoff: "The credit decision itself.",
      },
    ],
  },
  {
    key: "midday",
    label: "Midday",
    clock: "11:00 – 14:00",
    roles: [
      {
        role: "The counter salesperson",
        playedBy: "Store staff",
        manual: "Quote from memory while three people wait",
        eden: "Pulls live pricing and stock for the counter in seconds, so the answer is right without leaving the customer.",
        handoff: "The upsell and the read of the person in front of you.",
      },
      {
        role: "The phone answerer",
        playedBy: "Call centre or anyone near a phone",
        manual: "Answer the same status question all day",
        eden: "Answers status from live data on SMS, MMS and WhatsApp, and only rings a human when the answer needs one.",
        handoff: "The apology, the negotiation, the angry customer.",
      },
      {
        role: "The complaint handler",
        playedBy: "Manager on duty",
        manual: "Hear it, promise, route it, lose it",
        eden: "Logs the complaint, routes it to the named owner, sets the callback, and escalates if the callback slips.",
        handoff: "The remedy and the relationship repair.",
      },
      {
        role: "The chaser",
        playedBy: "Whoever remembers",
        manual: "Chase material, chase the crew, chase the answer",
        eden: "Watches every open dependency and chases on a cadence until it closes, then reports once.",
        handoff: "Supplier relationships that need leverage.",
      },
      {
        role: "The site checker",
        playedBy: "PM",
        manual: "Drive out to confirm what a photo could have shown",
        eden: "Collects the crew's photos, checks them against the job spec, and only asks for a visit when something does not match.",
        handoff: "Quality sign-off and the final walk.",
      },
    ],
  },
  {
    key: "afternoon",
    label: "Afternoon",
    clock: "14:00 – 17:00",
    roles: [
      {
        role: "The follow-up caller",
        playedBy: "Sales",
        manual: "Remember which quotes went quiet",
        eden: "Runs every quote on cadence — same day, +2, +5, close-out at +10 — and never lets one die of silence.",
        handoff: "The close.",
      },
      {
        role: "The collector",
        playedBy: "AR",
        manual: "Chase one email at a time, late",
        eden: "Chases on cadence from the invoice record, tracks waivers to close, and surfaces the oldest dollar first.",
        handoff: "The legal escalation and the credit stop.",
      },
      {
        role: "The invoicer",
        playedBy: "Accounting",
        manual: "Read a job file, then type an invoice",
        eden: "Raises the invoice from the job record the day it closes, and names any job that finished without one.",
        handoff: "Anything disputed or off-contract.",
      },
      {
        role: "The review asker",
        playedBy: "Whoever remembers",
        manual: "Ask happy customers one at a time",
        eden: "Asks on job close, on the channel they already use, and routes anything unhappy to a human before it becomes public.",
        handoff: "Recovering the unhappy ones.",
      },
      {
        role: "The reporter",
        playedBy: "Manager",
        manual: "Assemble the same numbers for three people",
        eden: "Builds one board — revenue, open bids, jobs at risk, callbacks, staffing — and sends it before anyone asks.",
        handoff: "What the numbers mean and what to do about them.",
      },
    ],
  },
  {
    key: "close",
    label: "Close",
    clock: "17:00 – 19:00",
    roles: [
      {
        role: "The cashier",
        playedBy: "Store staff",
        manual: "Ring sales, count the drawer",
        eden: "Reconciles the till against the day's transactions and flags the gap with the transaction that explains it.",
        handoff: "Physical cash handling.",
      },
      {
        role: "The reconciler",
        playedBy: "Accounting or manager",
        manual: "Match three systems that disagree",
        eden: "Matches sales, stock and payments nightly, and names the three rows that do not agree.",
        handoff: "Corrections that change a customer's balance.",
      },
      {
        role: "Tomorrow's planner",
        playedBy: "Manager",
        manual: "Think about tomorrow at 19:00, tired",
        eden: "Publishes tomorrow's plan at close: crews, deliveries, callbacks, gaps — built while the day's facts are still fresh.",
        handoff: "The judgment on what to drop.",
      },
      {
        role: "The stock counter",
        playedBy: "Warehouse",
        manual: "Count once a quarter, find the gap late",
        eden: "Reconciles stock weekly from receiving, staging and job consumption, so the gap shows up while it can still be explained.",
        handoff: "The physical count that verifies it.",
      },
    ],
  },
  {
    key: "night",
    label: "Night",
    clock: "19:00 – 06:00",
    roles: [
      {
        role: "The roll-up",
        playedBy: "Nobody, usually",
        manual: "It waits until someone asks",
        eden: "Rolls every company and all 70 stores into one board at 8pm, and names the three things that need a human tomorrow.",
        handoff: "The decisions those three need.",
      },
      {
        role: "The systems watch",
        playedBy: "Nobody, usually",
        manual: "Found out when a customer complains",
        eden: "Scores every system against its metric twice a day, fixes what is on her list, and reports below the 95% floor.",
        handoff: "Anything touching production data.",
      },
      {
        role: "The marketer",
        playedBy: "Whoever has time",
        manual: "Post when someone remembers",
        eden: "Runs the social calendar per store, asks for reviews on close, and keeps each location page carrying real local proof.",
        handoff: "Brand judgment and the offer.",
      },
    ],
  },
];

export const TOTAL_ROLES = ROLE_BLOCKS.reduce((count, block) => count + block.roles.length, 0);