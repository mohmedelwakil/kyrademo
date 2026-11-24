import { test } from 'node:test';
import assert from 'node:assert/strict';
import { redactSecrets } from '../src/lib/redact.js';

test('masks common credential formats', () => {
  const samples = {
    'aws-key': 'key AKIAIOSFODNN7EXAMPLE here',
    'github-token': 'token ghp_' + 'a'.repeat(36),
    'google-key': 'AIza' + 'B'.repeat(35),
    'stripe-key': 'sk_live_' + 'c'.repeat(24),
    'api-key': 'sk-ant-' + 'd'.repeat(30),
    jwt: 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTYifQ.abcdefghijklmnop',
    'private-key': '-----BEGIN RSA PRIVATE KEY-----\nMIIEow\n-----END RSA PRIVATE KEY-----'
  };
  for (const [kind, text] of Object.entries(samples)) {
    const r = redactSecrets(text);
    assert.equal(r.count, 1, kind);
    assert.ok(r.text.includes(`[REDACTED:${kind}]`), `${kind}: ${r.text}`);
  }
});

test('masks assignments and connection-string passwords but keeps names', () => {
  const r = redactSecrets('DB_PASSWORD=hunter2hunter\nconst apiKey = "abcd1234efgh";\npostgres://kyra:s3cretpw@db:5432/app');
  assert.equal(r.count, 3);
  assert.match(r.text, /DB_PASSWORD=\[REDACTED:secret\]/);
  assert.match(r.text, /apiKey = "\[REDACTED:secret\]"/);
  assert.match(r.text, /postgres:\/\/kyra:\[REDACTED:password\]@db/);
});

test('leaves ordinary text and env references alone', () => {
  const text = 'Fix the password reset email.\nconst token = process.env.API_TOKEN;\nsecret sauce';
  const r = redactSecrets(text);
  assert.equal(r.count, 0);
  assert.equal(r.text, text);
});

test('prompts leave the server redacted', async () => {
  const { callModel, generateAiChatResponse } = await import('../src/services/aiService.js');
  const secret = 'sk_live_' + 'z'.repeat(24);
  const sent = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    sent.push(String(init?.body));
    return new Response(JSON.stringify({ message: { content: 'ok' } }), { status: 200 });
  };
  try {
    const cfg = { provider: 'ollama', ollamaUrl: 'http://127.0.0.1:9', ollamaModel: 'm' };
    await callModel({ system: 's', prompt: `use ${secret}`, ...cfg });
    await generateAiChatResponse({ message: `my key is ${secret}`, ...cfg });
  } finally {
    globalThis.fetch = realFetch;
  }
  assert.equal(sent.length, 2);
  for (const body of sent) {
    assert.ok(!body.includes(secret), 'secret left the server');
    assert.ok(body.includes('[REDACTED:stripe-key]'));
  }
});
