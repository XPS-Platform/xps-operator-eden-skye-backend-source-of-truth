// GoDaddy: check whether a domain is free, buy it, and point its DNS.
// Keys live in secrets and never leave this module.
import { secrets } from "base44:runtime";

const API = "https://api.godaddy.com/v1";

function credentials() {
  const key = secrets.get("GODADDY_API_KEY");
  const secret = secrets.get("GODADDY_API_SECRET");
  const shopper = secrets.get("GODADDY_SHOPPER_ID") || "";
  if (!key || !secret) throw new Error("GoDaddy is not configured yet");
  return { key, secret, shopper };
}

const headersFor = ({ key, secret, shopper }) => ({
  Authorization: `sso-key ${key}:${secret}`,
  "Content-Type": "application/json",
  ...(shopper ? { "X-Shopper-Id": shopper } : {}),
});

export function godaddyConfigured() {
  return Boolean(secrets.get("GODADDY_API_KEY") && secrets.get("GODADDY_API_SECRET"));
}

export async function checkDomain(domain) {
  const credentials_ = credentials();
  const response = await fetch(
    `${API}/domains/available?domain=${encodeURIComponent(domain)}&checkType=FAST&forTransfer=false`,
    { headers: headersFor(credentials_) },
  );
  if (!response.ok) throw new Error(`GoDaddy ${response.status}`);
  const data = await response.json();
  return {
    domain: data.domain ?? domain,
    available: Boolean(data.available),
    price: data.price ?? null,
    currency: data.currency ?? "USD",
    period: data.period ?? 1,
    definitive: Boolean(data.definitive),
  };
}

export async function listDomains() {
  const credentials_ = credentials();
  const response = await fetch(`${API}/domains?limit=100`, { headers: headersFor(credentials_) });
  if (!response.ok) throw new Error(`GoDaddy ${response.status}`);
  const data = await response.json();
  return (data ?? []).map((entry) => ({
    domain: entry.domain,
    status: entry.status,
    expires: entry.expires ?? "",
    auto_renew: Boolean(entry.renewAuto),
  }));
}

export async function purchaseDomain({ domain, years = 1, contact, privacy = false }) {
  const credentials_ = credentials();
  if (!credentials_.shopper) throw new Error("A GoDaddy shopper id is needed to buy a domain");

  const tld = String(domain).split(".").pop();
  const agreementResponse = await fetch(
    `${API}/domains/agreements?tlds=${encodeURIComponent(tld)}&privacy=${privacy}&forTransfer=false`,
    { headers: headersFor(credentials_) },
  );
  if (!agreementResponse.ok) throw new Error(`GoDaddy agreements ${agreementResponse.status}`);
  const agreementKeys = await agreementResponse.json();

  const response = await fetch(`${API}/domains/purchase`, {
    method: "POST",
    headers: headersFor(credentials_),
    body: JSON.stringify({
      domain,
      consent: { agreementKeys, agreedBy: contact.email, agreedAt: new Date().toISOString() },
      contacts: { registrant: contact, admin: contact, billing: contact, tech: contact },
      period: Math.min(Math.max(Number(years) || 1, 1), 10),
      privacy: Boolean(privacy),
      renewAuto: true,
    }),
  });
  const text = await response.text();
  if (!response.ok) throw new Error(`GoDaddy ${response.status}: ${text.slice(0, 200)}`);
  const data = text ? JSON.parse(text) : {};
  return { domain, purchased: true, order_id: data.orderId ?? null };
}

// Replaces every record of a given type and name — that is how GoDaddy's API works.
export async function setDnsRecords({ domain, records }) {
  const credentials_ = credentials();
  const applied = [];
  for (const record of records) {
    const type = String(record.type || "A").toUpperCase();
    const name = String(record.name || "@");
    const response = await fetch(
      `${API}/domains/${encodeURIComponent(domain)}/records/${type}/${encodeURIComponent(name)}`,
      {
        method: "PUT",
        headers: headersFor(credentials_),
        body: JSON.stringify([{ data: String(record.data), ttl: Number(record.ttl) || 600 }]),
      },
    );
    if (!response.ok) throw new Error(`GoDaddy ${response.status} on ${type} ${name}`);
    applied.push({ type, name, data: String(record.data) });
  }
  return { domain, applied };
}