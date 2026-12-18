// The tools Tavus can call on the bridge. Shared by the server (execution) and
// the Connect page (documentation), so it holds no secrets and no server imports.
export const BRIDGE_TOOLS = [
  {
    name: "get_agent_brief",
    kind: "read",
    description:
      "Load who you are, your standing instructions, your skills and what is in the workspace. Call this first in every session.",
    parameters: { type: "object", properties: {}, required: [] },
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
];

export const BRIDGE_TOOL_NAMES = BRIDGE_TOOLS.map((tool) => tool.name);