// Outbound webhook delivery: post one JSON payload to the configured endpoint and
// record the result. The trigger and payload shape are supplied by the caller, so
// this file carries no assumption about which build event fires it.

const TIMEOUT_MS = 10_000;
const RETRY_DELAY_MS = 750;

const hostOf = (url) => {
  try {
    return new URL(url).host;
  } catch {
    return "invalid-url";
  }
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function post(url, body) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json", "user-agent": "xps-operator/webhook" },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const text = await res.text().catch(() => "");
    return { ok: res.ok, status: res.status, excerpt: text.slice(0, 200) };
  } catch (error) {
    return { ok: false, status: 0, excerpt: "", error: String(error?.message ?? error).slice(0, 200) };
  } finally {
    clearTimeout(timer);
  }
}

// One delivery, one record. A 4xx is not retried (the receiver refused the payload);
// a network failure or 5xx gets exactly one retry.
export async function deliverWebhook(db, { event, eventId = "", reference = "", payload, url }) {
  const target_host = hostOf(url);

  // A replay of an event already accepted is not sent again.
  if (eventId) {
    const prior = await db.entities.WebhookDelivery.filter({ event_id: eventId, status: "sent" }, { limit: 1 });
    if (prior.items?.length) return { sent: true, duplicate: true, status: prior.items[0].http_status };
  }

  if (!url) {
    await db.entities.WebhookDelivery.create({
      event, event_id: eventId, reference, target_host: "", status: "skipped", http_status: 0, attempts: 0,
      error: "No endpoint configured", delivered_at: new Date().toISOString(),
    });
    return { sent: false, reason: "NO_ENDPOINT" };
  }

  let result = await post(url, payload);
  let attempts = 1;
  const retryable = result.status === 0 || result.status >= 500;
  if (!result.ok && retryable) {
    await sleep(RETRY_DELAY_MS);
    result = await post(url, payload);
    attempts = 2;
  }

  await db.entities.WebhookDelivery.create({
    event,
    event_id: eventId,
    reference,
    target_host,
    status: result.ok ? "sent" : "failed",
    http_status: result.status,
    attempts,
    response_excerpt: result.excerpt ?? "",
    error: result.ok ? "" : result.error ?? `HTTP ${result.status}`,
    delivered_at: new Date().toISOString(),
  });

  return { sent: result.ok, status: result.status, attempts };
}