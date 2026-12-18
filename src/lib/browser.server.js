const str = (value, max) => (typeof value === "string" ? value.trim().slice(0, max) : "");

// One remote browser per run, closed in the finally whatever happens. Used only
// when a plain fetch cannot do the job: JavaScript pages, logins, multi-step forms.
export async function browseWithCloudBrowser({ db, url, instruction }) {
  const target = str(url, 600);
  if (!/^https?:\/\//i.test(target)) throw new Error("browse_web needs an http or https address");
  const step = str(instruction, 500);

  const service = db.asServiceRole ?? db;
  // Loaded only when a browser run is actually asked for: the driver is Node-only and
  // must never sit in the app's main bundle.
  const { Stagehand } = await import("@browserbasehq/stagehand");
  const session = await service.browser.getSession();
  let stagehand;
  try {
    const { baseURL, token, headers } = service.aiGateway.connection();
    stagehand = new Stagehand({
      env: "LOCAL",
      localBrowserLaunchOptions: { cdpUrl: session.connectionUrl },
      model: {
        modelName: "openai/gpt_6_luna",
        apiKey: token,
        baseURL,
        headers,
        openaiEndpointFormat: "chat",
      },
      disablePino: true,
    });
    await stagehand.init();

    const page = stagehand.context.pages()[0];
    await page.goto(target, { waitUntil: "domcontentloaded", timeout: 45000 });
    if (step) await stagehand.act(step);

    const landedOn = page.url();
    const text = String(await page.evaluate(() => document.body?.innerText ?? ""))
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 6000);

    return { url: landedOn, text, acted: Boolean(step) };
  } finally {
    await stagehand?.close().catch(() => {});
    await session.end().catch(() => {});
  }
}