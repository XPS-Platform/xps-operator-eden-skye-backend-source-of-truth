// Static canonical stage definitions for the fresh application. No runtime dependency on the reference package.
export const STAGES = Object.freeze([
  {
    "stage_id": "S00",
    "title": "Control and Master Plan",
    "depends_on": [],
    "required_deliverable": "Produce the scoped master plan, requirements/exclusions, tenant and resource map, owner decisions, numerical budget or explicit unknown, cancellation policy and first unverified checkpoint."
  },
  {
    "stage_id": "S01",
    "title": "Radar",
    "depends_on": [
      "S00"
    ],
    "required_deliverable": "Build a dated source-backed radar of opportunities, niches and relevant alternatives. Distinguish observed evidence, inference and untested hypotheses."
  },
  {
    "stage_id": "S02",
    "title": "Vision",
    "depends_on": [
      "S01"
    ],
    "required_deliverable": "Translate the vision into user outcomes, measurable success, intended users, scope and exclusions. For an ideas request, offer reasoned choices and record what remains undecided."
  },
  {
    "stage_id": "S03",
    "title": "Discovery and Benchmarks",
    "depends_on": [
      "S02"
    ],
    "required_deliverable": "Produce discovery and benchmark findings, requirement traceability, architecture/data boundaries, threat model, industry obligations, dependencies and feasibility gaps."
  },
  {
    "stage_id": "S04",
    "title": "Strategy Approval",
    "depends_on": [
      "S03"
    ],
    "required_deliverable": "Present at least five distinct strategy options with evidence and tradeoffs. Preserve exact owner selection or an existing effective decision; do not invent approval."
  },
  {
    "stage_id": "S05",
    "title": "Logo and Identity Approval",
    "depends_on": [
      "S04"
    ],
    "required_deliverable": "Prepare identity concepts, provenance and usage rights where relevant. Record an independently reviewed non-applicability decision when identity work is outside scope."
  },
  {
    "stage_id": "S06",
    "title": "Brand Pack Approval",
    "depends_on": [
      "S05"
    ],
    "required_deliverable": "Prepare the selected brand system, accessible color/type tokens, reusable assets and usage guidance, or the applicable reviewed non-applicability evidence."
  },
  {
    "stage_id": "S07",
    "title": "Website and System Approval",
    "depends_on": [
      "S06"
    ],
    "required_deliverable": "Provide ten distinct linked design proposals with responsive views and system/interaction architecture. Bind the owner selection to the exact proposal revision and viewport."
  },
  {
    "stage_id": "S08",
    "title": "Social Automation Approval",
    "depends_on": [
      "S07"
    ],
    "required_deliverable": "Prepare social or communication plans as drafts. Admit exact recipients and operations separately before sending; use reviewed non-applicability when outside scope."
  },
  {
    "stage_id": "S09",
    "title": "Contract and Deposit",
    "depends_on": [
      "S08"
    ],
    "required_deliverable": "Prepare applicable commercial scope, contract and deposit decisions. Do not sign, invoice, charge or assume payment; retain authenticated evidence or reviewed internal non-applicability."
  },
  {
    "stage_id": "S10",
    "title": "Builder Packet",
    "depends_on": [
      "S09"
    ],
    "required_deliverable": "Freeze a builder packet containing requirements, selected artifacts, prior decision references, acceptance criteria, permitted resources and rollback. Hash final bytes externally; never embed its own final digest or a future approval."
  },
  {
    "stage_id": "S11",
    "title": "Build",
    "depends_on": [
      "S10"
    ],
    "required_deliverable": "Use the admitted isolated writer and existing AWS execution authority to build the actual artifact. Preserve source/dependency versions, scoped secrets, migrations, real tests and preview evidence."
  },
  {
    "stage_id": "S12",
    "title": "Guardian QA",
    "depends_on": [
      "S11"
    ],
    "required_deliverable": "Run independent Guardian QA over the exact candidate: positive/negative scope tests, two real end-to-end runs, security, accessibility, recovery and rollback. Hold on missing evidence."
  },
  {
    "stage_id": "S13",
    "title": "Deployment and Acceptance",
    "depends_on": [
      "S12"
    ],
    "required_deliverable": "Use the admitted release mechanism for the exact environment and candidate. Verify actual endpoint/artifact readback and owner acceptance; use document/recipient acceptance for nonsoftware delivery."
  },
  {
    "stage_id": "S14",
    "title": "Invoice and Settlement",
    "depends_on": [
      "S13"
    ],
    "required_deliverable": "Reconcile authorized invoices and settlement against actual commercial evidence, or record reviewed non-applicability for internal work. Never infer a payment from a draft."
  },
  {
    "stage_id": "S15",
    "title": "Review",
    "depends_on": [
      "S14"
    ],
    "required_deliverable": "Evaluate real outcomes against acceptance criteria, capture user review and observed limitations, and distinguish measured performance from self-assessment."
  },
  {
    "stage_id": "S16",
    "title": "Referrals Support and Improvement",
    "depends_on": [
      "S15"
    ],
    "required_deliverable": "Create bounded support, operations, referral and improvement proposals. Use telemetry and reviewed evaluations; preserve cancellation, budget, grants and release policy."
  }
]);