import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { voiceInstructions as style } from '../src/eden-voice.js';
import { loadConfig } from '../src/config.js';
const src=readFileSync(new URL('../src/worker.js',import.meta.url),'utf8');
test('Only the speaking agent receives the conversation style and the tool backend stays separate',()=>{
  assert.match(src,/new voice\.Agent\(\{ instructions: voiceInstructions \+ identity \+ styleMix, tools/);
  assert.match(src,/instructions: backendInstructions \+ identity/);
  assert.ok(src.indexOf("const preflight = await client.call") < src.indexOf("new voice.AgentSession"));
  assert.ok(style.includes("use the new detail in the next sentence"));
  assert.match(src,/parallelToolCalls: false/);
  assert.match(src,/record: false/);
  assert.match(src,/outputOptions: \{ audioEnabled: settings\.voiceOnly/);
  assert.equal(loadConfig({}).voice,'gleam');
  assert.equal(loadConfig({}).agentName,'eden-livekit-readonly');
});
test('Private delivery, read restrictions and emotional boundaries remain in initial instructions',()=>{
  for(const rule of ['yield immediately','go silent','adult who clearly invites','Never flirt with minors','without flirtation or jokes','Never repeat a secret','only read approved summaries','You cannot see','Do not invent stock','AI Chief of Staff','one practical next step','specific credit','one concrete question','soft spontaneous giggle']) assert.ok(style.includes(rule),rule);
  assert.ok(style.length<4000);
});
test('Voice-only bypasses Tavus and caps a call at two minutes', () => {
  const voiceOnly = loadConfig({ EDEN_VOICE_ONLY: 'true' });
  assert.equal(voiceOnly.voiceOnly, true);
  assert.equal(voiceOnly.maxSessionSeconds, 120);
  assert.ok(!voiceOnly.missing.includes('TAVUS_API_KEY'));
  assert.ok(loadConfig({}).missing.includes('TAVUS_API_KEY'));
  assert.match(src, /settings\.voiceOnly \? null : new tavus\.AvatarSession/);
});
test('Cloud public-key line breaks round-trip while local PEM stays unchanged',()=>{
  const pem='-----BEGIN PUBLIC KEY-----\nexample\n-----END PUBLIC KEY-----';
  for(const val of [pem,pem.replaceAll('\n','\\n')])assert.equal(loadConfig({EDEN_ADMISSION_PUBLIC_KEY:val}).publicKey,pem);
});
test('Managed HTTPS becomes WSS in the LiveKit SDK. Reject plaintext, embedded credentials and query parameters.',()=>{
  const cfg=(url,cloud=true)=>loadConfig({LIVEKIT_URL:url,...(cloud?{EDEN_RUNTIME:'livekit-cloud'}:{})});
  assert.doesNotThrow(()=>cfg('https://example.livekit.cloud'));
  assert.throws(()=>cfg('https://example.livekit.cloud',false));
  assert.doesNotThrow(()=>cfg('wss://example.livekit.cloud'));
  for(const v of ['ws://localhost:7890','ws://example.livekit.cloud','http://example.livekit.cloud','https://example.org/?token=fixture','wss://user@example.org']) assert.throws(()=>cfg(v));
});
