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
  {
    name: "save_briefing",
    kind: "write",
    description:
      "File the briefing you just gave, so a later session can recall it. Do this at the end of every daily briefing.",
    parameters: {
      type: "object",
      properties: {
        title: { type: "string", description: "Short name, e.g. Monday 18 December" },
        summary: { type: "string", description: "What you actually said, in the words you said it" },
        body: { type: "string", description: "The detail behind it" },
        kind: { type: "string", enum: ["daily", "weekly", "session", "ad_hoc"] },
        owner_key: { type: "string" },
        tenant_name: { type: "string" },
        highlights: { type: "array", items: { type: "string" } },
        open_items: { type: "array", items: { type: "string" }, description: "What you promised to do next" },
      },
      required: ["title", "summary"],
    },
  },
  {
    name: "recall_briefings",
    kind: "read",
    description: "Read back previous briefings, so you carry continuity and never repeat yourself.",
    parameters: {
      type: "object",
      properties: {
        query: { type: "string", description: "Words to search the history for" },
        limit: { type: "integer", description: "How many to bring back, 1-20. Defaults to 5" },
      },
      required: [],
    },
  },
  {
    name: "escalate_to_owner",
    kind: "read",
    description:
      "Get Chris or Jeremy's direct contact details when something needs a person now. Use this before anything else in an emergency.",
    parameters: {
      type: "object",
      properties: {
        owner: { type: "string", description: "chris, jeremy, or leave empty for either" },
        reason: { type: "string", description: "Why a human is needed" },
      },
      required: [],
    },
  },
  {
    name: "list_emails",
    kind: "read",
    description: "Read the inbox, newest first. Use a Gmail search string to narrow it.",
    parameters: {
      type: "object",
      properties: {
        query: { type: "string", description: "Gmail search, e.g. is:unread or from:someone@company.com" },
        limit: { type: "integer", description: "How many, 1-25. Defaults to 10" },
      },
      required: [],
    },
  },
  {
    name: "read_email",
    kind: "read",
    description: "Read one email in full by its id.",
    parameters: {
      type: "object",
      properties: { id: { type: "string" } },
      required: ["id"],
    },
  },
  {
    name: "send_email",
    kind: "write",
    description: "Send an email from the owner's address. Read it back before you send. Requires Act or Full autonomy.",
    parameters: {
      type: "object",
      properties: {
        to: { type: "string" },
        subject: { type: "string" },
        body: { type: "string" },
        cc: { type: "string" },
        bcc: { type: "string" },
      },
      required: ["to", "subject", "body"],
    },
  },
  {
    name: "trash_email",
    kind: "delete",
    description:
      "Move an email to Trash. Destructive: say which email and who it is from before you call this. Requires Full autonomy.",
    parameters: {
      type: "object",
      properties: { id: { type: "string" } },
      required: ["id"],
    },
  },
  {
    name: "send_sms",
    kind: "write",
    description: "Text someone from the business number. Keep it under 320 characters and sign as the business.",
    parameters: {
      type: "object",
      properties: {
        to: { type: "string", description: "Mobile number in any format" },
        body: { type: "string" },
      },
      required: ["to", "body"],
    },
  },
  {
    name: "send_mms",
    kind: "write",
    description: "Send a picture message from the business number. The picture must be a public https URL.",
    parameters: {
      type: "object",
      properties: {
        to: { type: "string" },
        body: { type: "string" },
        media_urls: { type: "array", items: { type: "string" }, description: "Up to 10 public https image URLs" },
      },
      required: ["to", "body", "media_urls"],
    },
  },
  {
    name: "place_call",
    kind: "write",
    description:
      "Ring a number and speak a short message when they pick up. Use for confirmations and call-backs, not for cold outreach.",
    parameters: {
      type: "object",
      properties: {
        to: { type: "string" },
        message: { type: "string", description: "What to say when they answer, under 600 characters" },
      },
      required: ["to"],
    },
  },
  {
    name: "read_messages",
    kind: "read",
    description: "Read incoming and outgoing texts, picture messages and calls, newest first.",
    parameters: {
      type: "object",
      properties: {
        channel: { type: "string", enum: ["sms", "mms", "voice"] },
        limit: { type: "integer", description: "How many, 1-50. Defaults to 15" },
      },
      required: [],
    },
  },
  {
    name: "browse_web",
    kind: "write",
    description:
      "Drive a real cloud browser: open an address, optionally carry out one step such as logging in, filling a form or pressing a button, then read back what is on the page. Use only when a plain page read will not do, because the site needs JavaScript, a login or a multi-step flow.",
    parameters: {
      type: "object",
      properties: {
        url: { type: "string", description: "The http or https address to open" },
        instruction: {
          type: "string",
          description: "The single step to perform before reading the page, under 500 characters. Omit to just read it.",
        },
      },
      required: ["url"],
    },
  },
  {
    name: "drive_folder",
    kind: "read",
    description:
      "List what is in her official Google Drive folder — the one place the system's working files live. Filter by name when there are many.",
    parameters: {
      type: "object",
      properties: {
        query: { type: "string", description: "Part of a file name to look for" },
        limit: { type: "number", description: "How many files, 1-40. Default 20." },
      },
      required: [],
    },
  },
  {
    name: "github_activity",
    kind: "read",
    description:
      "Read GitHub: the repositories that changed most recently, or one repository's open issues, open pull requests and recent commits. Use it when asked what is happening in the code.",
    parameters: {
      type: "object",
      properties: {
        repo: {
          type: "string",
          description: "Repository as owner/name. Leave empty to list the repositories that changed most recently.",
        },
        scope: {
          type: "string",
          enum: ["repos", "issues", "pulls", "commits"],
          description: "repos (default) lists repositories; the others need a repo.",
        },
        limit: { type: "number", description: "How many rows, 1-20. Default 8." },
      },
      required: [],
    },
  },
  {
    name: "lookup_directory",
    kind: "read",
    description:
      "Search the company phone directory by name, email, extension, phone number or store location. Returns every address and number on file. Use this before you ever say you do not know who someone is or how to reach them.",
    parameters: {
      type: "object",
      properties: {
        query: { type: "string", description: "A name, email, extension, phone number or city" },
        group: {
          type: "string",
          enum: ["corporate", "warehouse", "store"],
          description: "Narrow to one part of the company",
        },
        limit: { type: "integer", description: "How many rows, 1-30. Defaults to 10." },
      },
      required: [],
    },
  },
];

export const BRIDGE_TOOL_NAMES = BRIDGE_TOOLS.map((tool) => tool.name);