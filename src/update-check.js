// '최신 정보 확인' 버튼: 전 직위 스캔(자동 반영 워크플로 즉시 실행)을 시작하고
// 진행 상태와 반영 결과를 보여준다. 스캔은 몇 분 걸릴 수 있다.
import { issueLines, progressOf, recentChanges } from './update-progress.js';

const productionBase = 'https://public-office-atlas-update-check.greenneeg.workers.dev';
const local = ['localhost', '127.0.0.1'].includes(globalThis.location?.hostname);
const base = local ? 'http://127.0.0.1:8787' : productionBase;
const ACTIONS_URL = 'https://github.com/greenneeg-sketch/public-office-atlas/actions/workflows/assembly-observations.yml';
const COVERAGE_URL = 'https://raw.githubusercontent.com/greenneeg-sketch/public-office-atlas/assembly-observations/coverage/latest';

const time = new Intl.DateTimeFormat('ko-KR', {
  month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', timeZone: 'Asia/Seoul'
});

// GitHub도 Cloudflare도 멈추면 이슈로 알릴 수 없으므로, 화면이 마지막 자동 확인 시각을 직접 묻는다.
export const WATCH_RUNS = 'https://api.github.com/repos/greenneeg-sketch/public-office-atlas/actions/workflows/personnel-watch.yml/runs?branch=main&status=success&per_page=1';
const ISSUES = 'https://api.github.com/repos/greenneeg-sketch/public-office-atlas/issues?state=open&per_page=30';
const RECENT_DAYS = 30;
export function watchText(lastSuccess, now) {
  const age = now - Date.parse(lastSuccess);
  if (!Number.isFinite(age)) return null;
  const hours = Math.floor(age / 3600_000);
  if (hours >= 6) return { stopped: true, text: `자동 확인이 ${hours >= 48 ? `${Math.floor(hours / 24)}일` : `${hours}시간`}째 멈춰 있습니다. 최근 인사가 빠져 있을 수 있습니다.` };
  return { stopped: false, text: `자동 확인 ${hours ? `${hours}시간` : `${Math.max(0, Math.floor(age / 60_000))}분`} 전` };
}

// 되살린 탭에서는 브라우저가 몇 시간 전 답을 다시 쓸 수 있으므로 늘 새로 묻는다(no-store).
// 그래도 멈춘 것으로 보이면 다른 방식으로 한 번 더 묻고, 그 답까지 같을 때만 멈췄다고 한다.
export async function lastWatchRun(ask, now) {
  const newest = async url => {
    const response = await ask(url, { cache: 'no-store', signal: AbortSignal.timeout(6000) });
    if (!response.ok) return null;
    return (await response.json()).workflow_runs.filter(r => r.conclusion === 'success').map(r => r.created_at).sort().pop() ?? null;
  };
  const first = await newest(WATCH_RUNS);
  if (first && !watchText(first, now).stopped) return first;
  const second = await newest(WATCH_RUNS.replace('&status=success&per_page=1', '&per_page=20'));
  return [first, second].filter(Boolean).sort().pop() ?? null;
}

function elapsedText(ms) {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(seconds / 60);
  return minutes ? `${minutes}분 ${seconds % 60}초` : `${seconds}초`;
}

const make = (tag, text = '', className = '') => Object.assign(document.createElement(tag), { textContent: text, className });
function outside(href, text) {
  const link = make('a', text);
  if (/^https:\/\//.test(href ?? '')) Object.assign(link, { href, target: '_blank', rel: 'noreferrer' });
  return link;
}

function mountUpdateCheck(widget) {
  const trigger = widget.querySelector('button');
  const summary = widget.querySelector('[data-update-summary]');
  const dialog = document.createElement('dialog');
  dialog.className = 'atlas-update-dialog';
  dialog.setAttribute('aria-labelledby', 'atlas-update-title');
  dialog.innerHTML = `
    <h2 id="atlas-update-title">최신 정보 확인</h2>
    <p class="atlas-update-message" role="status" aria-live="polite"></p>
    <div class="atlas-progress" data-progress hidden>
      <div class="atlas-progress-head"><strong data-percent></strong><span data-stage></span></div>
      <div class="atlas-progress-track" role="progressbar" aria-label="점검 진행률" aria-valuemin="0" aria-valuemax="100"><i></i></div>
      <ol data-stages></ol>
    </div>
    <section data-changes-box hidden><h3>이번 점검에서 바뀐 사람</h3><ul class="atlas-update-changes" data-changes></ul></section>
    <section data-recent hidden><h3>최근 ${RECENT_DAYS}일 자동으로 바뀐 사람</h3><ul class="atlas-update-changes"></ul></section>
    <section data-trouble hidden><h3>확인이 더 필요한 것</h3><div></div></section>
    <section data-methods hidden><h3>사람이 바뀌면 자동으로 고칠 수 있는 직위</h3>
      <div class="atlas-methods-bar" role="img"><i></i><i></i><i></i></div><ul class="atlas-methods-key"></ul><details><summary></summary><ul></ul></details></section>
    <p data-watch hidden></p>
    <p data-coverage hidden></p>
    <p><a href="./updates/">자동 업데이트는 어떻게 되나요?</a></p>
    <p class="atlas-update-note">조직도의 모든 직위에 대해 최근 14일 보도를 조회합니다. 연결된 공식 명단도 함께 확인하며,
    재임을 확인할 자료가 부족하거나 조회에 실패한 직위는 결과표에 표시합니다.</p>
    <form method="dialog">
      <button type="submit" autofocus>닫기</button>
      <button type="button" data-reload hidden>새로고침해 반영 보기</button>
      <button type="button" data-confirm hidden>전 직위 스캔 시작</button>
    </form>
  `;
  document.body.append(dialog);
  widget.hidden = false;
  const message = dialog.querySelector('.atlas-update-message');
  const changesEl = dialog.querySelector('[data-changes]');
  const changesBox = dialog.querySelector('[data-changes-box]');
  const progressEl = dialog.querySelector('[data-progress]');
  let shown = { run: null, percent: 0 };
  const coverageEl = dialog.querySelector('[data-coverage]');
  const confirm = dialog.querySelector('[data-confirm]');
  const reload = dialog.querySelector('[data-reload]');
  let state = null;
  let failed = false;
  let busy = false;
  let syncedAt = 0;
  let interval;
  let lastCoverage = null;
  let coverageRequest = 0;
  let watch = null;
  let watchAsked = 0;

  const running = () => state && (state.phase === 'queued' || state.phase === 'running');

  // 도는 동안과 이 창에서 지켜본 점검이 끝난 뒤에 보여 준다. 숫자가 뒤로 가지 않게 한다.
  function renderProgress(now) {
    if (running()) shown.watched = state.startedAt;
    const visible = state && (running() || (shown.watched === state.startedAt && ['done', 'failed'].includes(state.phase)));
    const progress = visible ? progressOf(state, now) : null;
    progressEl.hidden = !progress;
    if (!progress) return null;
    if (shown.run !== state.startedAt) shown = { ...shown, run: state.startedAt, percent: 0 };
    shown.percent = Math.max(shown.percent, progress.percent);
    progressEl.dataset.phase = state.phase;
    progressEl.querySelector('[data-percent]').textContent = `${shown.percent}%`;
    const current = progress.stages.find(s => ['running', 'failed'].includes(s.state));
    progressEl.querySelector('[data-stage]').textContent = state.phase === 'done' ? '점검 완료' : current ? `${current.label}${current.state === 'failed' ? '에서 멈춤' : ' 중'}` : '';
    const track = progressEl.querySelector('.atlas-progress-track');
    track.setAttribute('aria-valuenow', shown.percent);
    track.firstElementChild.style.width = `${shown.percent}%`;
    const list = progressEl.querySelector('[data-stages]');
    const words = { done: '끝남', running: '하는 중', waiting: '기다림', failed: '멈춤' };
    if (list.children.length !== progress.stages.length) list.replaceChildren(...progress.stages.map(({ label }) => {
      const li = make('li');
      li.append(make('span', label), make('small'));
      return li;
    }));
    progress.stages.forEach((stage, i) => {
      list.children[i].dataset.state = stage.state;
      list.children[i].lastElementChild.textContent = words[stage.state];
    });
    return shown.percent;
  }

  const changeLine = ({ title, before, after, on, url }) => {
    const li = make('li');
    li.append(make('b', title), make('span', `${before ?? '공석'} → ${after ?? '공석'}`));
    if (on) { const small = make('small', `${Number(on.slice(5, 7))}월 ${Number(on.slice(8))}일 `); small.append(outside(url, '근거')); li.append(small); }
    return li;
  };

  function render() {
    const now = state ? state.now + performance.now() - syncedAt : 0;
    const wait = (state?.nextAllowedAt ?? 0) - now;
    const percent = renderProgress(now);
    summary.textContent = running() ? `전 직위 스캔 중${percent == null ? '…' : ` ${percent}%`}`
      : watch?.stopped ? '자동 확인이 멈춰 있습니다'
      : watch ? watch.text
      : state?.finishedAt ? `마지막 스캔 ${time.format(state.finishedAt)}` : '';

    summary.toggleAttribute('data-stopped', Boolean(watch?.stopped) && !running());

    let text;
    if (busy && !state) text = '스캔 상태를 불러오는 중입니다.';
    else if (failed) text = '스캔 서버에 연결하지 못했습니다. 잠시 뒤 다시 시도해 주세요.';
    else if (state?.error === 'token_missing') {
      text = '스캔 실행 설정이 아직 끝나지 않았습니다. GitHub Actions에서 직접 실행할 수도 있습니다.';
    } else if (running()) {
      text = `전 직위를 스캔하고 있습니다. (${elapsedText(now - state.startedAt)} 경과) `
        + '창을 닫아도 스캔은 계속되고, 다시 열면 진행 상태를 볼 수 있습니다.';
    } else if (state?.phase === 'done') {
      const count = state.changes?.length;
      text = count ? `스캔 완료 · 조직도 현직자 ${count}개 직위 변경. 새로고침하면 볼 수 있습니다.`
        : count === 0 ? '스캔 완료 · 조직도 현직자 변경 0개.' : '스캔 완료 · 반영 전후 명단을 비교하지 못했습니다.';
    } else if (state?.phase === 'failed') {
      text = state.error === 'token_rejected'
        ? '스캔 실행 권한이 거부됐습니다. 토큰 설정을 확인해 주세요.'
        : '스캔 작업 일부가 실패했습니다. 열 수 있는 결과표를 확인하거나 잠시 뒤 다시 시도해 주세요.';
    } else if (wait > 0) text = `최근 스캔이 끝났습니다. ${elapsedText(wait)} 뒤 다시 스캔할 수 있습니다.`;
    else text = '모든 직위를 지금 스캔할까요?';
    if (message.textContent !== text) message.textContent = text;

    const changes = state?.phase === 'done' ? state.changes ?? [] : [];
    changesBox.hidden = !changes.length;
    if (changes.length) changesEl.replaceChildren(...changes.map(changeLine));
    reload.hidden = !(state?.phase === 'done' && changes.length);
    confirm.hidden = running() || state?.error === 'token_missing';
    confirm.disabled = busy || wait > 0;
    confirm.textContent = state?.phase === 'done' || state?.phase === 'failed' ? '다시 스캔' : '전 직위 스캔 시작';
  }

  async function showWatch() {
    try {
      const last = await lastWatchRun(fetch, Date.now());
      const found = watchText(last, Date.now());
      if (!found) return;
      const line = dialog.querySelector('[data-watch]');
      line.textContent = found.text;
      line.hidden = false;
      watch = found;
      watchAsked = Date.now();
      render();
    } catch { /* 물어보지 못했으면 아무 말도 하지 않는다. */ }
  }

  async function showCoverage() {
    const requestId = ++coverageRequest;
    try {
      const suffix = `?v=${Date.now()}`;
      const response = await fetch(`${COVERAGE_URL}.json${suffix}`, { signal: AbortSignal.timeout(6000) });
      if (!response.ok) return;
      const report = await response.json();
      if (requestId !== coverageRequest || !Number.isInteger(report.total) || !Number.isInteger(report.searched)
        || !Number.isFinite(Date.parse(report.checkedAt))) return;
      const summary = `전체 직위 ${report.total}개 중 뉴스 조회 ${report.searched}개 완료 · ${time.format(new Date(report.checkedAt))}`;
      const link = document.createElement('a');
      link.href = `${COVERAGE_URL}.csv${suffix}`;
      link.target = '_blank';
      link.rel = 'noreferrer';
      link.textContent = '직위별 결과표 (CSV)';
      coverageEl.replaceChildren(`${summary} · `, link);
      coverageEl.hidden = false;
      lastCoverage = String(report.runId);
      counted = report.counts ?? {};
      showMethods(report);
    } catch { /* Keep the last available report visible on a connection error. */ }
  }

  function showMethods({ automation }) {
    const box = dialog.querySelector('[data-methods]');
    const { official, news, manual } = automation ?? {};
    if (!Array.isArray(manual) || !(automation.total > 0)) return;
    const parts = [[official, '공식 자료와 대조'], [news, '뉴스에 보도되면 고침'], [manual.length, '자동으로 못 고침']];
    const bar = box.querySelector('.atlas-methods-bar');
    parts.forEach(([n], i) => { bar.children[i].style.flexGrow = n; });
    bar.setAttribute('aria-label', parts.map(([n, label]) => `${label} ${n}개`).join(', '));
    box.querySelector('.atlas-methods-key').replaceChildren(...parts.map(([n, label]) => {
      const li = make('li', `${label} `);
      li.append(make('b', `${n}개`));
      return li;
    }));
    const details = box.querySelector('details');
    details.hidden = !manual.length;
    details.querySelector('summary').textContent = `자동으로 못 고치는 ${manual.length}개 보기`;
    details.querySelector('ul').replaceChildren(...manual.map(m => { const li = make('li'); li.append(make('b', m.title), make('span', m.reason)); return li; }));
    box.hidden = false;
  }

  let counted = {};
  async function showRecent() {
    try {
      const response = await fetch('./data/catalog.json', { cache: 'no-cache', signal: AbortSignal.timeout(20_000) });
      if (!response.ok) return;
      const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(new Date());
      const list = recentChanges(await response.json(), today, RECENT_DAYS);
      const box = dialog.querySelector('[data-recent]');
      box.querySelector('ul').replaceChildren(...(list.length ? list.map(changeLine) : [make('li', '바뀐 사람이 없습니다.')]));
      box.hidden = false;
    } catch { /* 명단을 읽지 못하면 이 칸을 비워 둔다. */ }
  }

  // 자동으로 정하지 못한 항목은 GitHub 검토 이슈에 쌓인다.
  async function showTrouble() {
    const box = dialog.querySelector('[data-trouble]');
    let groups = null;
    try {
      const response = await fetch(ISSUES, { cache: 'no-store', signal: AbortSignal.timeout(6000) });
      if (response.ok) groups = issueLines(await response.json());
    } catch { /* 아래에서 알린다. */ }
    const parts = [];
    if (counted.search_error > 0) parts.push(make('p', `뉴스 조회에 실패한 직위 ${counted.search_error}개`));
    if (counted.official_review > 0) parts.push(make('p', `연결된 공식 명단에서 이름을 확인하지 못한 직위 ${counted.official_review}개 (명단 접속 실패 포함, 아래 결과표에 표시)`));
    for (const { title, url, items, more } of groups ?? []) {
      const heading = make('p');
      heading.append(make('b', title), ' ', outside(url, more ? `자세히 (추가 내용 ${more}건)` : '자세히'));
      const list = make('ul');
      list.append(...items.slice(0, 8).map(item => make('li', item)), ...(items.length > 8 ? [make('li', `그 밖에 ${items.length - 8}건`)] : []));
      parts.push(heading, list);
    }
    if (!groups) parts.push(make('p', '확인할 항목을 불러오지 못했습니다.'));
    else if (!groups.length) parts.push(make('p', '지금 열려 있는 검토 항목은 없습니다.'));
    box.querySelector('div').replaceChildren(...parts);
    box.hidden = false;
  }

  async function request(path, method = 'GET') {
    if (busy) return;
    busy = true;
    render();
    try {
      const response = await fetch(base + path, {
        method, cache: 'no-store', signal: AbortSignal.timeout(20_000),
        ...(method === 'POST' ? { headers: { 'X-Atlas-Check': '1' } } : {})
      });
      let payload = await response.json().catch(() => null);
      if (!payload || !Number.isFinite(payload.now ?? 0)) throw new Error('Invalid status');
      // 구버전 Worker(토큰·배포 전)는 스캔을 못 하므로 설정 안내로 취급한다
      if (payload.error === 'not_found' || payload.result) payload = { error: 'token_missing', phase: 'idle' };
      const previousPhase = state?.phase;
      state = { now: Date.now(), ...payload };
      if (dialog.open && previousPhase !== state.phase && ['done', 'failed'].includes(state.phase)
        && lastCoverage !== String(state.runId)) { void showCoverage().then(showTrouble); void showRecent(); }
      syncedAt = performance.now();
      failed = false;
    } catch {
      failed = true;
    } finally {
      busy = false;
      render();
    }
  }

  trigger.addEventListener('click', () => {
    dialog.showModal();
    render();
    void request('/status');
    void showWatch();
    void showCoverage().then(showTrouble);
    void showRecent();
    let ticks = 0;
    clearInterval(interval);
    interval = setInterval(() => {
      if (document.hidden) return;
      if (++ticks % 5 === 0 && running() && !busy) void request('/status');
      else render();
    }, 1000);
  });
  dialog.addEventListener('close', () => clearInterval(interval));
  confirm.addEventListener('click', () => void request('/scan', 'POST'));
  reload.addEventListener('click', () => location.reload());
  // token_missing 안내에 Actions 링크를 붙인다
  const note = dialog.querySelector('.atlas-update-note');
  const link = document.createElement('a');
  link.href = ACTIONS_URL;
  link.target = '_blank';
  link.rel = 'noreferrer';
  link.textContent = 'GitHub Actions에서 직접 실행';
  note.append(' ', link);
  void request('/status');
  void showWatch();
  // 켜 둔 화면에서도, 다른 창에 갔다 돌아와도 그사이 돈 확인을 다시 묻는다.
  const refreshWatch = () => { if (!document.hidden && Date.now() - watchAsked > 5 * 60_000) void showWatch(); };
  document.addEventListener('visibilitychange', refreshWatch);
  setInterval(refreshWatch, 10 * 60_000);
}

if (typeof document !== 'undefined') document.querySelectorAll('[data-atlas-update]').forEach(mountUpdateCheck);
