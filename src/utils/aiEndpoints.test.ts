import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BUILTIN_AI_ENDPOINTS,
  extractJsonObjectFromLlmText,
  isPrivateOrReservedIp,
  validateCloudEndpointUrl,
  validateLocalLoopbackUrl,
} from './aiEndpoints';

test('BUILTIN_AI_ENDPOINTS includes Gemini, OpenAI, OpenRouter, Groq, Together, and Local Ollama', () => {
  const ids = BUILTIN_AI_ENDPOINTS.map((e) => e.id);
  assert.ok(ids.includes('gemini-helium'));
  assert.ok(ids.includes('openai-chat'));
  assert.ok(ids.includes('openai-image'));
  assert.ok(ids.includes('openrouter-chat'));
  assert.ok(ids.includes('groq-chat'));
  assert.ok(ids.includes('together-chat'));
  assert.ok(ids.includes('ollama-local'));
});

test('validateCloudEndpointUrl permits public HTTPS and blocks HTTP, loopback, and private/metadata IPs', () => {
  const valid = validateCloudEndpointUrl('https://api.openai.com/v1/chat/completions');
  assert.equal(valid.ok, true);

  assert.equal(validateCloudEndpointUrl('http://api.openai.com/v1/chat').ok, false);
  assert.equal(validateCloudEndpointUrl('https://localhost:8080/v1').ok, false);
  assert.equal(validateCloudEndpointUrl('https://127.0.0.1/api').ok, false);
  assert.equal(validateCloudEndpointUrl('https://169.254.169.254/latest/meta-data/').ok, false);
  assert.equal(validateCloudEndpointUrl('https://192.168.1.50/v1').ok, false);
  assert.equal(validateCloudEndpointUrl('https://10.0.0.5/v1').ok, false);
  assert.equal(validateCloudEndpointUrl('https://user:pass@api.example.com/v1').ok, false);

  assert.equal(isPrivateOrReservedIp('::1'), true);
  assert.equal(isPrivateOrReservedIp('::ffff:127.0.0.1'), true);
  assert.equal(isPrivateOrReservedIp('fe80::1'), true);
  assert.equal(isPrivateOrReservedIp('8.8.8.8'), false);
});

test('validateLocalLoopbackUrl allows only localhost and 127.0.0.1 over http', () => {
  assert.equal(validateLocalLoopbackUrl('http://localhost:11434/api/generate').ok, true);
  assert.equal(validateLocalLoopbackUrl('http://127.0.0.1:1234/v1/chat/completions').ok, true);
  assert.equal(validateLocalLoopbackUrl('http://192.168.1.10:11434/api/generate').ok, false);
  assert.equal(validateLocalLoopbackUrl('https://localhost:11434/api/generate').ok, false);
});

test('extractJsonObjectFromLlmText unwraps markdown code fences cleanly', () => {
  const fenced = 'Here is the sprite:\n```json\n{"name":"test_knight","rows":["KKKK"]}\n```';
  const parsed = extractJsonObjectFromLlmText(fenced) as { name: string; rows: string[] };
  assert.equal(parsed.name, 'test_knight');
  assert.deepEqual(parsed.rows, ['KKKK']);
});
