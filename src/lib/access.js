// What she can reach, in one place. Shared by the console and the bridge, so it
// holds no secrets — only names, connector ids and the shape of each ability.
import { BRIDGE_TOOLS } from "@/lib/bridge-tools";

// mode "byo" reads a workspace-registered OAuth app by connector id.
// mode "shared" reads the platform connection by integration type.
export const GOOGLE_SURFACES = [
  {
    key: "gmail",
    label: "Gmail",
    account: "eden@strategicmindsai.com",
    mode: "shared",
    integration: "gmail",
    abilities: ["read", "send", "trash"],
    note: "Her own inbox. Delete means move to Trash — Google does not allow permanent deletion on this scope.",
  },
  {
    key: "googlecalendar",
    label: "Google Calendar",
    account: "Strategic Minds AI",
    mode: "shared",
    integration: "googlecalendar",
    abilities: ["read", "create", "move"],
    note: "Her week. Book, move and cancel, and read what is coming.",
  },
  {
    key: "googledrive",
    label: "Google Drive",
    mode: "byo",
    connector: "69db1e5e75a5f8c15c80cf34",
    abilities: [],
    note: "Registered, not consented yet.",
  },
  {
    key: "googledocs",
    label: "Google Docs",
    mode: "byo",
    connector: "69ddcb7e5d965b5605cd24b4",
    abilities: [],
    note: "Registered, not consented yet.",
  },
  {
    key: "googlesheets",
    label: "Google Sheets",
    mode: "byo",
    connector: "69db1fad3c50db37ad0ce8dd",
    abilities: [],
    note: "Registered, not consented yet.",
  },
  {
    key: "googletasks",
    label: "Google Tasks",
    mode: "byo",
    connector: "69db201897e4e8f9ae073be7",
    abilities: [],
    note: "Registered, not consented yet.",
  },
  {
    key: "google_contacts",
    label: "Google Contacts",
    mode: "byo",
    connector: "6ad9dfffef86c988847dbbe8",
    abilities: [],
    note: "Registered, not consented yet.",
  },
];

export const KIND_ORDER = ["read", "write", "delete"];

export const KIND_LABEL = {
  read: "Can read",
  write: "Can write",
  delete: "Can delete",
};

export const groupTools = () =>
  KIND_ORDER.map((kind) => ({
    kind,
    label: KIND_LABEL[kind],
    tools: BRIDGE_TOOLS.filter((tool) => (tool.kind === "delete" ? "delete" : tool.kind === "write" ? "write" : "read") === kind).map(
      (tool) => ({ name: tool.name, description: tool.description }),
    ),
  }));