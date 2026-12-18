// The tools Tavus can call on the bridge. Shared by the server (execution) and
// the Connect page (documentation), so it holds no secrets and no server imports.
export const BRIDGE_TOOLS = [
  {
    name: "get_agent_brief",
    kind: "read",
    description:
      "Load who you are, your standing instructions, your skills, the owners you serve and what is in the workspace. Call this first in every session.",
    parameters: { type: "object", properties: {}, required: [] },
  },
  {
    name: "identify_owner",
    kind: "read",
    description:
      "Work out which owner is speaking, from an email, a phone number or a name, before you answer. Returns their memory if matched.",
    parameters: {
      type: "object",
      properties: {
        email: { type: "string" },
        phone: { type: "string" },
        name: { type: "string", description: "Name or how they introduced themselves" },
      },
      required: [],
    },
  },
  {
    name: "recall_owner",
    kind: "read",
    description: "Read one owner's full memory: role, preferences, hard limits and context.",
    parameters: {
      type: "object",
      properties: { owner: { type: "string", description: "Name or owner key, e.g. chris" } },
      required: ["owner"],
    },
  },
  {
    name: "get_benchmark_bible",
    kind: "read",
    description:
      "Read the standing standards you are measured against: Base44 build standard, Twilio standard, voice standard, autonomy and escalation.",
    parameters: { type: "object", properties: {}, required: [] },
  },
  {
    name: "list_playbooks",
    kind: "read",
    description: "List the predefined workflows you can run, with their triggers.",
    parameters: {
      type: "object",
      properties: {
        query: { type: "string" },
        category: { type: "string" },
      },
      required: [],
    },
  },
  {
    name: "run_playbook",
    kind: "read",
    description:
      "Start a predefined workflow: returns its numbered steps, counts the run and logs it. Follow the steps in order.",
    parameters: {
      type: "object",
      properties: {
        id: { type: "string" },
        name: { type: "string", description: "Exact playbook name" },
      },
      required: [],
    },
  },
  {
    name: "search_templates",
    kind: "read",
    description:
      "Search the owner's saved templates by keyword, category or tag. Returns summaries, not full bodies.",
    parameters: {
      type: "object",
      properties: {
        query: { type: "string", description: "Keyword to match" },
        category: { type: "string", description: "Exact category name" },
        limit: { type: "integer", description: "1-50, defaults to 10" },
      },
      required: [],
    },
  },
  {
    name: "get_template",
    kind: "read",
    description: "Fetch one template in full, including its body, by id or exact name. Counts as a use.",
    parameters: {
      type: "object",
      properties: {
        id: { type: "string", description: "Template id" },
        name: { type: "string", description: "Exact template name" },
      },
      required: [],
    },
  },
  {
    name: "save_template",
    kind: "write",
    description: "Save a new template to the owner's library. Requires Act or Full autonomy.",
    parameters: {
      type: "object",
      properties: {
        name: { type: "string" },
        category: { type: "string" },
        description: { type: "string" },
        body: { type: "string" },
        tags: { type: "array", items: { type: "string" } },
      },
      required: ["name"],
    },
  },
  {
    name: "update_template",
    kind: "write",
    description: "Update an existing template by id. Requires Act or Full autonomy.",
    parameters: {
      type: "object",
      properties: {
        id: { type: "string" },
        name: { type: "string" },
        category: { type: "string" },
        description: { type: "string" },
        body: { type: "string" },
        tags: { type: "array", items: { type: "string" } },
      },
      required: ["id"],
    },
  },
  {
    name: "list_apps",
    kind: "read",
    description: "List the apps in the owner's registry with their status, address and notes.",
    parameters: {
      type: "object",
      properties: {
        query: { type: "string", description: "Keyword to match" },
        status: { type: "string", description: "live, building, paused or archived" },
      },
      required: [],
    },
  },
  {
    name: "get_app",
    kind: "read",
    description: "Fetch one app from the registry by id or exact name, including its notes.",
    parameters: {
      type: "object",
      properties: {
        id: { type: "string" },
        name: { type: "string" },
      },
      required: [],
    },
  },
  {
    name: "update_app",
    kind: "write",
    description: "Update an app's status, description, address or notes by id. Requires Act or Full autonomy.",
    parameters: {
      type: "object",
      properties: {
        id: { type: "string" },
        status: { type: "string", description: "live, building, paused or archived" },
        description: { type: "string" },
        url: { type: "string" },
        notes: { type: "string" },
      },
      required: ["id"],
    },
  },
  {
    name: "read_web_page",
    kind: "read",
    description:
      "Open a public web page and return a short summary, or the answer to one question about it. Use it when you need current facts you do not already hold.",
    parameters: {
      type: "object",
      properties: {
        url: { type: "string", description: "http or https address" },
        question: { type: "string", description: "What you need from the page" },
      },
      required: ["url"],
    },
  },
  {
    name: "list_companies",
    kind: "read",
    description:
      "List the companies she serves, with each one's site and what it actually does. Call this before you name a business, so you use the right name and the right line of work.",
    parameters: {
      type: "object",
      properties: { query: { type: "string", description: "Keyword to match" } },
      required: [],
    },
  },
  {
    name: "list_calendar_events",
    kind: "read",
    description: "Read what is on the calendar over the next few days, soonest first.",
    parameters: {
      type: "object",
      properties: { days: { type: "integer", description: "How many days ahead, 1-60. Defaults to 7" } },
      required: [],
    },
  },
  {
    name: "create_calendar_event",
    kind: "write",
    description:
      "Book an event on the calendar. Needs a title, a start and an end as ISO timestamps. Read it back to the owner before you book. Requires Act or Full autonomy.",
    parameters: {
      type: "object",
      properties: {
        title: { type: "string" },
        start: { type: "string", description: "ISO timestamp, e.g. 2026-12-19T15:00:00-05:00" },
        end: { type: "string", description: "ISO timestamp, after the start" },
        description: { type: "string" },
        location: { type: "string" },
        attendees: { type: "array", items: { type: "string" }, description: "Email addresses, up to 20" },
      },
      required: ["title", "start", "end"],
    },
  },
  {
    name: "delete_calendar_event",
    kind: "delete",
    description:
      "Cancel an event by its id. Destructive: say out loud which event you are cancelling and who is on it before you call this. Requires Full autonomy.",
    parameters: {
      type: "object",
      properties: { id: { type: "string", description: "Event id from list_calendar_events" } },
      required: ["id"],
    },
  },
];

export const BRIDGE_TOOL_NAMES = BRIDGE_TOOLS.map((tool) => tool.name);