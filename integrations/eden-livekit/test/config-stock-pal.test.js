import test from 'node:test';
import assert from 'node:assert/strict';
import { defaults, loadConfig } from '../src/config.js';

const configured = {
  LIVEKIT_URL: 'wss://example.livekit.cloud',
  LIVEKIT_API_KEY: 'test-placeholder',
  LIVEKIT_API_SECRET: 'test-placeholder',
  OPENAI_API_KEY: 'test-placeholder',
  TAVUS_API_KEY: 'test-placeholder',
  EDEN_ADMISSION_PUBLIC_KEY: 'test-placeholder',
  EDEN_HOST_TOKEN: 'test-placeholder',
};

test('unset or blank application PAL selects pinned stock despite legacy environment aliases', () => {
  for (const value of [undefined, '', '   ']) {
    const env = {
      ...configured,
      TAVUS_PAL_ID: 'p27187c042d4',
      TAVUS_PERSONA_ID: 'pother1234',
      ...(value === undefined ? {} : { EDEN_TAVUS_PAL_ID: value }),
    };
    const before = { ...env };
    const config = loadConfig(env);
    assert.equal(config.palId, 'pb87e71797da');
    assert.equal(config.palId, defaults.palId);
    assert.equal(config.faceId, 'rf531072ccc1');
    assert.deepEqual(config.missing, []);
    assert.deepEqual(env, before);
  }
});

test('an explicit application PAL remains selected for authenticated validation', () => {
  const config = loadConfig({ ...configured, EDEN_TAVUS_PAL_ID: ' pcustom1234 ', TAVUS_PAL_ID: 'pother1234' });
  assert.equal(config.palId, 'pcustom1234');
});

test('the existing full identity PAL remains rejected, including surrounding whitespace', () => {
  for (const value of ['p27187c042d4', ' p27187c042d4 ']) {
    assert.throws(() => loadConfig({ ...configured, EDEN_TAVUS_PAL_ID: value }), /separate verified echo transport/);
  }
});
