import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { officeholdersOn } from '../src/catalog.js';

const catalog = JSON.parse(readFileSync(new URL('../data/catalog.json', import.meta.url)));
const sources = new Map(catalog.sources.map(s => [s.id, s]));
const month = /^\d{4}(?:\.(?:0[1-9]|1[0-2]))?$/;

test('한 시점만 확인된 경력은 이어지는 기간과 섞지 않고, 정리하다 남은 부호가 없다', () => {
  for (const { name, bio } of catalog.people) for (const item of bio?.career ?? []) {
    assert.ok(item.title?.trim(), name);
    if (!item.on) continue;
    assert.ok(!item.from && !item.to, `${name}: ${item.title}`);
    assert.match(item.on, month, `${name}: ${item.title}`);
    assert.doesNotMatch(item.title, /\*|\($|-->|장의위원회/, name);
  }
});

test('공식 약력은 그 사람을 소개한 공식 페이지를 근거로 달고 화면으로 보낸다', () => {
  const own = catalog.people.filter(p => p.bio && sources.has(p.bio.source) && /-profile-bio$|^kp-person.*-photo$/.test(p.bio.source));
  assert.ok(own.length > 100);
  for (const person of own) {
    assert.match(new URL(sources.get(person.bio.source).url).hostname, /\.go\.kr$|^www\.korea\.kr$/, person.name);
    assert.ok(person.relatedSourceIds.includes(person.bio.source), person.name);
  }
});

test('취임일이 확인일보다 늦은 자리도 오늘 화면에서 사람이 빠지지 않는다', () => {
  const now = Date.parse('2026-12-27T03:00:00Z');
  const seats = new Map(officeholdersOn(catalog, catalog.asOf, true, now).map(o => [o.id, o.holders.map(h => h.name)]));
  for (const term of catalog.terms.filter(t => !t.endsOn && t.sourceIds.some(id => id.endsWith('-start-date'))))
    assert.ok(seats.get(term.officeId)?.includes(catalog.people.find(p => p.id === term.personId).name), term.officeId);
});
