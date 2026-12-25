// 자동 업데이트 안내 페이지. 자리 수와 마지막 확인 시각만 최신 점검 결과에서 읽어 넣는다. 읽지 못하면 그 칸을 비운다.
const COVERAGE = 'https://raw.githubusercontent.com/greenneeg-sketch/public-office-atlas/assembly-observations/coverage/latest.json';

export function countText({ total, official, news, manual } = {}) {
  if (!(total > 0) || !Array.isArray(manual) || official + news + manual.length !== total) return null;
  return {
    text: `등록된 ${total}개 자리 가운데 ${official + news}개는 사람이 바뀌면 자동으로 고칠 방법이 있습니다.`,
    parts: [{ kind: 'official', label: '공식 자료로 확인', count: official }, { kind: 'news', label: '뉴스로 확인', count: news },
      { kind: 'manual', label: '아직 자동으로 못 고침', count: manual.length }].filter(p => p.count)
  };
}

async function showCount() {
  const response = await fetch(`${COVERAGE}?v=${Date.now()}`, { signal: AbortSignal.timeout(8000) });
  const found = response.ok ? countText((await response.json()).automation) : null;
  if (!found) return;
  const mark = kind => Object.assign(document.createElement('i'), { className: kind });
  document.querySelector('#count').textContent = found.text;
  document.querySelector('.bar').append(...found.parts.map(p => { const i = mark(p.kind); i.style.flexGrow = p.count; return i; }));
  document.querySelector('.key').append(...found.parts.map(p => {
    const li = document.createElement('li');
    li.append(mark(p.kind), `${p.label} ${p.count}개`);
    return li;
  }));
  document.querySelector('#reach').hidden = false;
}
async function showWatch() {
  const { WATCH_RUNS, watchText } = await import('../src/update-check.js');
  const response = await fetch(WATCH_RUNS, { signal: AbortSignal.timeout(6000) });
  const found = response.ok ? watchText((await response.json()).workflow_runs[0]?.created_at, Date.now()) : null;
  if (found) Object.assign(document.querySelector('#watch'), { textContent: found.text, className: found.stopped ? 'stopped' : '' });
}
if (typeof document !== 'undefined') for (const show of [showCount, showWatch]) show().catch(() => {});
