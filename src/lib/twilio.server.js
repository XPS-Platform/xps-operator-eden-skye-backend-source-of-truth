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
  const from = toE164(secrets.get("TWILIO_PHONE_NUMBER"));
  if (!sid || !token || !from) throw new Error("Twilio is not configured yet");
  return { sid, token, from };
}

// Twilio wants E.164. Accept a number typed any way — 10 digits, 11 with a leading 1, or with +.
const toE164 = (value) => {
  const raw = String(value ?? "").trim();
  const digitsOnly = raw.replace(/\D/g, "");
  if (!digitsOnly) return "";
  if (raw.startsWith("+")) return `+${digitsOnly}`;
  if (digitsOnly.length === 10) return `+1${digitsOnly}`;
  if (digitsOnly.length === 11 && digitsOnly.startsWith("1")) return `+${digitsOnly}`;
  return `+${digitsOnly}`;
};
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
  const form = { To: toE164(to), From: from, Body: String(body ?? "").slice(0, 1600) };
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
  const twiml = `<Response><Say voice="Polly.Joanna-Generative">${escapeXml(spoken)}</Say></Response>`;
  const call = await post("/Calls.json", { To: toE164(to), From: from, Twiml: twiml });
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