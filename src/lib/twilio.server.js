// Twilio: texts, picture messages and calls from the business number.
// Credentials are read from secrets on the server and never leave this module.
import { secrets } from "base44:runtime";
import { createHmac } from "node:crypto";

const API = "https://api.twilio.com/2010-04-01";

export function twilioConfigured() {
  return Boolean(
    secrets.get("TWILIO_ACCOUNT_SID") && secrets.get("TWILIO_AUTH_TOKEN") && secrets.get("TWILIO_PHONE_NUMBER"),
  );
}

function credentials() {
  const sid = secrets.get("TWILIO_ACCOUNT_SID");
  const token = secrets.get("TWILIO_AUTH_TOKEN");
  const from = secrets.get("TWILIO_PHONE_NUMBER");
  if (!sid || !token || !from) throw new Error("Twilio is not configured yet");
  return { sid, token, from };
}

const dialable = (value) => String(value ?? "").replace(/[^\d+]/g, "");
const escapeXml = (value) =>
  String(value ?? "").replace(/[<>&'"]/g, (character) => {
    const map = { "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" };
    return map[character];
  });

async function post(path, form) {
  const { sid, token } = credentials();
  const response = await fetch(`${API}/Accounts/${sid}${path}`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${btoa(`${sid}:${token}`)}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams(form).toString(),
  });
  const text = await response.text();
  if (!response.ok) throw new Error(`Twilio ${response.status}: ${text.slice(0, 160)}`);
  return JSON.parse(text);
}

export async function sendSms({ to, body, media = [] }) {
  const { from } = credentials();
  const form = { To: dialable(to), From: from, Body: String(body ?? "").slice(0, 1600) };
  const pictures = media.filter(Boolean).slice(0, 10);
  pictures.forEach((url, index) => {
    form[`MediaUrl${index}`] = url;
  });
  const message = await post("/Messages.json", form);
  return {
    sid: message.sid,
    status: message.status,
    to: message.to,
    from: message.from,
    channel: pictures.length ? "mms" : "sms",
  };
}

export async function placeCall({ to, message }) {
  const { from } = credentials();
  const spoken = String(message ?? "").slice(0, 600);
  const twiml = `<Response><Say voice="Polly.Joanna">${escapeXml(spoken)}</Say></Response>`;
  const call = await post("/Calls.json", { To: dialable(to), From: from, Twiml: twiml });
  return { sid: call.sid, status: call.status, to: call.to, from: call.from };
}

// Twilio signs every webhook with the account token; anything unsigned is not from Twilio.
export function verifyTwilioSignature({ signature, url, params }) {
  const token = secrets.get("TWILIO_AUTH_TOKEN");
  if (!token || !signature) return false;
  const payload = url + Object.keys(params).sort().map((key) => `${key}${params[key]}`).join("");
  const expected = createHmac("sha1", token).update(Buffer.from(payload, "utf-8")).digest("base64");
  return expected === signature;
}