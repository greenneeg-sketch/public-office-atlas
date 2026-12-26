const endpoint = 'https://public-office-atlas-update-check.greenneeg.workers.dev/visitors';
const number = new Intl.NumberFormat('ko-KR');
const day = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' });
const idKey = 'public-office-atlas-browser';
const dayKey = 'public-office-atlas-visited-on';
// Browsers driven by a checking script read the count but are not visitors.
const checking = navigator.webdriver === true || /HeadlessChrome/.test(navigator.userAgent);
const counters = document.querySelectorAll('[data-visit-count]');

async function refreshVisits() {
  let browser = null;
  try {
    if (!checking && location.origin === 'https://greenneeg-sketch.github.io' && localStorage.getItem(dayKey) !== day.format(new Date())) {
      browser = localStorage.getItem(idKey) ?? crypto.randomUUID();
      localStorage.setItem(idKey, browser);
    }
  } catch {
    browser = null;
  }
  try {
    const response = await fetch(endpoint, {
      cache: 'no-store', signal: AbortSignal.timeout(8000),
      ...(browser ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ browser }) } : {})
    });
    if (!response.ok) return;
    const counts = await response.json();
    if (!Number.isSafeInteger(counts.today) || !Number.isSafeInteger(counts.total) || counts.today < 0 || counts.total < counts.today) return;
    for (const counter of counters) counter.textContent = `오늘 방문 ${number.format(counts.today)}명 · 누적 방문 ${number.format(counts.total)}명`;
    if (browser) localStorage.setItem(dayKey, counts.day);
  } catch { /* Keep the last shown count when the connection is unavailable. */ }
}

if (counters.length) {
  void refreshVisits();
  setInterval(() => { if (!document.hidden) void refreshVisits(); }, 90_000);
}
