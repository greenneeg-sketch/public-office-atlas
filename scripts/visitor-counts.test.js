import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { initializeVisits, readVisits, recordVisit } from '../workers/update-check/visitor-counts.js';

test('counts a browser once per Seoul day and preserves the lifetime sum', () => {
  const db = new DatabaseSync(':memory:');
  const sql = { exec(query, ...params) {
    const result = db.prepare(query).all(...params);
    return { toArray: () => result };
  } };
  initializeVisits(sql);
  const beforeMidnight = Date.parse('2026-12-20T14:59:59Z');
  const afterMidnight = beforeMidnight + 1000;
  assert.deepEqual(readVisits(sql, beforeMidnight), { day: '2026-12-20', today: 0, total: 0 });
  assert.deepEqual(recordVisit(sql, 'a', beforeMidnight), { day: '2026-12-20', today: 1, total: 1 });
  assert.deepEqual(recordVisit(sql, 'a', beforeMidnight), { day: '2026-12-20', today: 1, total: 1 });
  assert.deepEqual(recordVisit(sql, 'b', beforeMidnight), { day: '2026-12-20', today: 2, total: 2 });
  assert.deepEqual(readVisits(sql, afterMidnight), { day: '2026-12-21', today: 0, total: 2 });
  assert.deepEqual(recordVisit(sql, 'a', afterMidnight), { day: '2026-12-21', today: 1, total: 3 });
  db.close();
});
