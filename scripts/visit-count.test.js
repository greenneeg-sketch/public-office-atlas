import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';

const source = await readFile(new URL('../src/visit-count.js', import.meta.url), 'utf8');
const chrome = 'Mozilla/5.0 (Macintosh) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36';

async function visit(navigator) {
  const requests = [];
  const saved = new Map();
  const counter = { textContent: '' };
  vm.runInNewContext(source, {
    navigator, Intl, Date, AbortSignal, JSON, Number,
    crypto: { randomUUID: () => '11111111-1111-4111-8111-111111111111' },
    location: { origin: 'https://greenneeg-sketch.github.io' },
    localStorage: { getItem: key => saved.get(key) ?? null, setItem: (key, value) => saved.set(key, value) },
    document: { hidden: false, querySelectorAll: () => [counter] },
    setInterval() {},
    fetch: async (url, options) => {
      requests.push(options.method ?? 'GET');
      return { ok: true, json: async () => ({ day: '2026-12-26', today: 3, total: 9 }) };
    }
  });
  await new Promise(resolve => setTimeout(resolve, 20));
  return { requests, text: counter.textContent, saved: saved.size };
}

test('an ordinary browser is counted', async () => {
  const result = await visit({ userAgent: chrome, webdriver: false });
  assert.deepEqual(result.requests, ['POST']);
  assert.match(result.text, /오늘 방문 3명/);
});

test('a browser opened by a checking script sees the count without adding to it', async () => {
  for (const navigator of [
    { userAgent: chrome.replace('Chrome/', 'HeadlessChrome/'), webdriver: false },
    { userAgent: chrome, webdriver: true }
  ]) {
    const result = await visit(navigator);
    assert.deepEqual(result.requests, ['GET']);
    assert.equal(result.saved, 0);
    assert.match(result.text, /오늘 방문 3명/);
  }
});
