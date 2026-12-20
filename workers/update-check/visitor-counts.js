const seoulDay = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' });

export function initializeVisits(sql) {
  sql.exec('CREATE TABLE IF NOT EXISTS visit_browsers (browser TEXT PRIMARY KEY) WITHOUT ROWID');
  sql.exec(`CREATE TABLE IF NOT EXISTS visit_counts (
    id INTEGER PRIMARY KEY CHECK (id = 1), day TEXT NOT NULL,
    today INTEGER NOT NULL, total INTEGER NOT NULL
  )`);
}

export function readVisits(sql, now = Date.now()) {
  const day = seoulDay.format(now);
  const counts = sql.exec('SELECT day, today, total FROM visit_counts WHERE id = 1').toArray()[0];
  return { day, today: counts?.day === day ? counts.today : 0, total: counts?.total ?? 0 };
}

// The caller wraps the rollover, deduplication, and counter update in one transaction.
export function recordVisit(sql, browser, now = Date.now()) {
  const day = seoulDay.format(now);
  const counts = sql.exec('SELECT day FROM visit_counts WHERE id = 1').toArray()[0];
  if (counts?.day !== day) {
    sql.exec('DELETE FROM visit_browsers');
    sql.exec(`INSERT INTO visit_counts (id, day, today, total) VALUES (1, ?, 0, 0)
      ON CONFLICT(id) DO UPDATE SET day = excluded.day, today = 0`, day);
  }
  const inserted = sql.exec('INSERT OR IGNORE INTO visit_browsers (browser) VALUES (?) RETURNING browser', browser).toArray();
  if (inserted.length) sql.exec('UPDATE visit_counts SET today = today + 1, total = total + 1 WHERE id = 1');
  return readVisits(sql, now);
}
