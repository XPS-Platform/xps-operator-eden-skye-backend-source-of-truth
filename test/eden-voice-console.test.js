import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { createPrivateKey, generateKeyPairSync, randomUUID, sign, webcrypto } from "node:crypto";
import { z } from "zod";
import { verifyAdmission } from "../integrations/eden-livekit/src/admission.js";
import { loadConfig } from "../integrations/eden-livekit/src/config.js";
import {
  FADER_CENTER,
  FADER_MAX,
  FADER_MIN,
  MIX_DEFAULTS,
  MIX_KEYS,
  NEXT_CALL_CONTROLS,
  OUTPUT_DEFAULT,
  clampFader,
  clampOutput,
  mixCaption,
  mixIsDefault,
  normalizeMix,
} from "../src/lib/voice-mixer.js";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const ROOM = "xps-eden-00000000-1111-4222-8333-444444444444";
const MIX = { warmth: 2, brevity: 0, space: 1 };
const adminContext = { user: { id: "admin-1", role: "admin", full_name: "Jeremy" }, getBase44: () => ({}) };
const memberContext = { user: { id: "member-1", role: "user", full_name: "Member" }, getBase44: () => ({}) };

/* ---------- the console's own bounds ---------- */

test("faders hold their bounds and land on a centre default", () => {
  assert.equal(clampFader(-1), FADER_MIN);
  assert.equal(clampFader(0), 0);
  assert.equal(clampFader(3), FADER_MAX);
  assert.equal(clampFader(1.5), 2);
  assert.equal(clampFader(1.4), 1);
  assert.equal(clampFader("1"), 1);
  for (const junk of [undefined, null, NaN, Infinity, "", "loud", {}, []]) {
    assert.equal(clampFader(junk), FADER_CENTER, `fader fallback for ${String(junk)}`);
  }
  assert.equal(clampOutput(-5), 0);
  assert.equal(clampOutput(150), 100);
  assert.equal(clampOutput(33.7), 34);
  assert.equal(clampOutput("abc"), OUTPUT_DEFAULT);
});

test("only the three signed keys leave the console", () => {
  const normalized = normalizeMix({ warmth: 9, brevity: -9, space: 1, energy: 2, voice: "marin" });
  assert.deepEqual(Object.keys(normalized), MIX_KEYS);
  assert.deepEqual(normalized, { warmth: 2, brevity: 0, space: 1 });
  assert.equal(mixIsDefault(normalized), false);
  assert.equal(mixIsDefault(MIX_DEFAULTS), true);
  assert.equal(mixIsDefault({ ...MIX_DEFAULTS, energy: 1 }), true);
});

test("every fader states a centre default, both endpoints and what it changes", () => {
  assert.equal(NEXT_CALL_CONTROLS.length, 3);
  for (const control of NEXT_CALL_CONTROLS) {
    assert.equal(control.captions.length, FADER_MAX + 1);
    assert.equal(control.captions[FADER_CENTER], mixCaption(control.id, FADER_CENTER));
    assert.ok(control.low && control.high && control.low !== control.high);
    assert.ok(control.effect.length > 20, `${control.id} needs a plain-language effect`);
  }
});

/* ---------- the server boundary, privilege and the locked pilot ---------- */

async function edenFns({ role = "admin", pilot } = {}) {
  const source = read("src/lib/eden-fns.js");
  const context = vm.createContext({ console });
  const admitted = [];
  const values = { EDEN_ONE_TAP_PILOT_ENABLED: pilot };
  const createServerFn = () => {
    const chain = {
      middleware: () => chain,
      validator: (fn) => {
        chain.validate = fn;
        return chain;
      },
      inputValidator: (fn) => {
        chain.validate = fn;
        return chain;
      },
      handler: (fn) => (args = {}) => {
        if (chain.validate) chain.validate(args.data);
        return fn(args);
      },
    };
    return chain;
  };
  const bindings = {
    createServerFn,
    z,
    requireUser: {},
    admitEden: async (options) => {
      admitted.push(options);
      return { serverUrl: "wss://unit-test.invalid", participantToken: "unit-token" };
    },
    edenConfig: () => ({ url: "wss://unit-test.invalid", apiKey: "k", apiSecret: "s", privateKey: "p", hostToken: "h" }),
    secrets: { get: (name) => values[name] },
  };
  const names = new Map();
  for (const match of source.matchAll(/import\s*\{([^}]+)\}\s*from\s*["']([^"']+)["'];/g)) {
    names.set(match[2], match[1].split(",").map((value) => value.trim()));
  }
  const module = new vm.SourceTextModule(source, { context });
  await module.link(
    (name) =>
      new vm.SyntheticModule(
        names.get(name),
        function () {
          for (const key of names.get(name)) this.setExport(key, bindings[key]);
        },
        { context },
      ),
  );
  await module.evaluate();
  return { fns: module.namespace, admitted, role };
}

test("the signed mix is exactly what the console sent, in the same bounds", async () => {
  const { fns, admitted } = await edenFns({ pilot: "true" });
  await fns.startEdenPilot({ data: MIX, context: adminContext });
  assert.equal(admitted.length, 1);
  assert.deepEqual({ ...admitted[0].voiceMix }, MIX);
  assert.deepEqual([...admitted[0].tools], ["agent_brief", "search_knowledge"]);
  assert.equal(admitted[0].subject, "admin-1");

  const rejected = [
    { ...MIX, warmth: -1 },
    { ...MIX, brevity: 3 },
    { ...MIX, space: 1.5 },
    { ...MIX, energy: 1 },
    { ...MIX, voice: "marin" },
    { warmth: 1, brevity: 1 },
    { warmth: "1", brevity: 1, space: 1 },
    null,
  ];
  for (const data of rejected) {
    await assert.rejects(async () => fns.startEdenPilot({ data, context: adminContext }));
  }
  assert.equal(admitted.length, 1, "no rejected mix may reach admission");
});

test("the mixer stays locked to admins, and to a switched-on pilot", async () => {
  const on = await edenFns({ pilot: "true" });
  await assert.rejects(on.fns.startEdenPilot({ data: MIX, context: memberContext }), /Private voice pilot is locked/);
  assert.equal(on.admitted.length, 0);

  const off = await edenFns({ pilot: undefined });
  await assert.rejects(off.fns.startEdenPilot({ data: MIX, context: adminContext }), /Private voice pilot is locked/);
  assert.equal(off.admitted.length, 0);

  const other = await edenFns({ pilot: "yes" });
  await assert.rejects(other.fns.startEdenPilot({ data: MIX, context: adminContext }), /locked/);

  assert.equal((await on.fns.edenStatus({ context: adminContext })).oneTapPilot, true);
  assert.equal((await on.fns.edenStatus({ context: memberContext })).oneTapPilot, false);
  assert.equal((await off.fns.edenStatus({ context: adminContext })).oneTapPilot, false);
});

/* ---------- app-signed ticket, worker-verified ---------- */

async function hostModule() {
  const source = read("src/lib/eden-host.server.js");
  const context = vm.createContext({
    Buffer,
    TextEncoder,
    URL,
    AbortSignal,
    Date,
    console,
    crypto: { subtle: webcrypto.subtle },
    fetch: () => {
      throw new Error("this test makes no provider call");
    },
  });
  const runtime = new vm.SyntheticModule(
    ["secrets"],
    function () {
      this.setExport("secrets", { get: () => undefined });
    },
    { context },
  );
  const cryptoModule = new vm.SyntheticModule(
    ["createPrivateKey", "randomUUID", "sign"],
    function () {
      this.setExport("createPrivateKey", createPrivateKey);
      this.setExport("randomUUID", randomUUID);
      this.setExport("sign", sign);
    },
    { context },
  );
  const module = new vm.SourceTextModule(source, { context });
  await module.link((name) => (name === "base44:runtime" ? runtime : cryptoModule));
  await module.evaluate();
  return module.namespace;
}

test("the mix is bound by signature: the worker verifies it, tampering fails closed", async () => {
  const host = await hostModule();
  const pair = generateKeyPairSync("ed25519");
  const privateKey = pair.privateKey.export({ type: "pkcs8", format: "pem" });
  const publicKey = pair.publicKey.export({ type: "spki", format: "pem" });
  const issue = (extra = {}) =>
    host.issueTicket({
      privateKey,
      subject: "admin-1",
      room: ROOM,
      identity: "caller-1",
      tools: ["agent_brief", "search_knowledge"],
      ttlSeconds: 120,
      voiceMix: MIX,
      ...extra,
    });

  const { ticket, claims } = issue();
  assert.equal(claims.exp - claims.iat, 120, "a mixer grant is short lived");
  const verified = verifyAdmission({ ticket, publicKey, room: ROOM, identity: "caller-1" });
  assert.deepEqual({ ...verified.voiceMix }, MIX);
  assert.throws(() => verifyAdmission({ ticket, publicKey, room: "xps-eden-other-room" }), /does not match/);

  const [head, body, signature] = ticket.split(".");
  const forged = JSON.parse(Buffer.from(body, "base64url").toString());
  forged.voiceMix = { warmth: 2, brevity: 2, space: 2 };
  const forgedTicket = `${head}.${Buffer.from(JSON.stringify(forged)).toString("base64url")}.${signature}`;
  assert.throws(() => verifyAdmission({ ticket: forgedTicket, publicKey, room: ROOM }), /signature rejected/);

  const long = issue({ ttlSeconds: 600 });
  assert.throws(() => verifyAdmission({ ticket: long.ticket, publicKey, room: ROOM }), /voice mixer/);

  const wide = issue({ voiceMix: { warmth: 3, brevity: 1, space: 1 } });
  assert.throws(() => verifyAdmission({ ticket: wide.ticket, publicKey, room: ROOM }));
});

/* ---------- voice-only mode never touches Tavus ---------- */

test("voice-only mode needs no Tavus credential and refuses the mixer path", () => {
  const base = {
    LIVEKIT_URL: "wss://example.livekit.cloud",
    LIVEKIT_API_KEY: "placeholder",
    LIVEKIT_API_SECRET: "placeholder",
    OPENAI_API_KEY: "placeholder",
    EDEN_ADMISSION_PUBLIC_KEY: "placeholder",
    EDEN_HOST_TOKEN: "placeholder",
  };
  const voiceOnly = loadConfig({ ...base, EDEN_VOICE_ONLY: "true" });
  assert.deepEqual(voiceOnly.missing, []);
  assert.equal(voiceOnly.voiceOnly, true);
  assert.ok(voiceOnly.maxSessionSeconds <= 120);
  assert.deepEqual(loadConfig(base).missing, ["TAVUS_API_KEY"]);

  const worker = read("integrations/eden-livekit/src/worker.js");
  assert.match(worker, /const avatar = settings\.voiceOnly \? null : new tavus\.AvatarSession/);
  assert.match(worker, /if \(grant\.voiceMix && !settings\.voiceOnly\) throw/);
  assert.match(worker, /outputOptions: \{ audioEnabled: settings\.voiceOnly/);
});

/* ---------- the console's markup, checked where it lives ---------- */

test("every control is labelled, keyboard reachable and visibly focused", () => {
  const fader = read("src/components/talk/MixerFader.jsx");
  assert.match(fader, /SliderPrimitive\.Root/);
  assert.match(fader, /orientation=\{orientation\}/);
  assert.match(fader, /aria-valuetext=\{valueText\}/);
  assert.match(fader, /aria-labelledby=\{`\$\{id\}-label`\}/);
  assert.match(fader, /focus-visible:ring-2/);
  assert.match(fader, /h-7 w-7/, "thumb-sized target");

  const meter = read("src/components/talk/MicMeter.jsx");
  assert.match(meter, /role="meter"/);
  assert.match(meter, /aria-valuenow=\{percent\}/);
  assert.match(meter, /does not change input gain/);
  assert.doesNotMatch(meter, /onChange|onInput|onValueChange/, "a meter is read-only");

  const toggle = read("src/components/talk/ConsoleSwitch.jsx");
  assert.match(toggle, /role="switch"/);
  assert.match(toggle, /aria-checked=\{checked\}/);

  const console = read("src/components/talk/VoiceConsole.jsx");
  assert.match(console, /"vertical" : "horizontal"/);
  const live = read("src/components/talk/LiveAudioBank.jsx");
  assert.match(live, /title="Live audio"/);
  assert.match(live, /Playback A\/B/);
  const next = read("src/components/talk/NextCallBank.jsx");
  assert.match(next, /title="Next call"/);
  assert.match(next, /Signed into the call when you press Talk to Eden/);
});

test("the page keeps one-tap start, the signed mix and the real output volume", () => {
  const page = read("src/routes/_authed/talk.jsx");
  assert.match(page, /await admit\(\{ data: mix \}\)/);
  assert.match(page, /track\.setVolume\(outputLevel\.current\)/);
  assert.match(page, /setMicrophoneEnabled\(true\)/);
  assert.match(page, /outputLevel\.current = silence \? 0 : value \/ 100/);
  assert.match(page, /savedLevels = useRef\(\{ A: OUTPUT_DEFAULT, B: 75 \}\)/);
  assert.doesNotMatch(page, /TavusCall|AvatarSession|tavus\.server|createTavusConversation/);
});