// '최신 정보 확인' 버튼: 전 직위 스캔(자동 반영 워크플로 즉시 실행)을 시작하고
// 진행 상태와 반영 결과를 보여준다. 스캔은 몇 분 걸릴 수 있다.
const productionBase = 'https://public-office-atlas-update-check.greenneeg.workers.dev';
const local = ['localhost', '127.0.0.1'].includes(globalThis.location?.hostname);
const base = local ? 'http://127.0.0.1:8787' : productionBase;
const ACTIONS_URL = 'https://github.com/greenneeg-sketch/public-office-atlas/actions/workflows/assembly-observations.yml';
const COVERAGE_URL = 'https://raw.githubusercontent.com/greenneeg-sketch/public-office-atlas/assembly-observations/coverage/latest';

const time = new Intl.DateTimeFormat('ko-KR', {
  month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', timeZone: 'Asia/Seoul'
});

// GitHub도 Cloudflare도 멈추면 이슈로 알릴 수 없으므로, 화면이 마지막 자동 확인 시각을 직접 묻는다.
const WATCH_RUNS = 'https://api.github.com/repos/greenneeg-sketch/public-office-atlas/actions/workflows/personnel-watch.yml/runs?branch=main&status=success&per_page=1';
export function watchText(lastSuccess, now) {
  const age = now - Date.parse(lastSuccess);
  if (!Number.isFinite(age)) return null;
  const hours = Math.floor(age / 3600_000);
  if (hours >= 6) return { stopped: true, text: `자동 확인이 ${hours >= 48 ? `${Math.floor(hours / 24)}일` : `${hours}시간`}째 멈춰 있습니다. 최근 인사가 빠져 있을 수 있습니다.` };
  return { stopped: false, text: `자동 확인 ${hours ? `${hours}시간` : `${Math.max(0, Math.floor(age / 60_000))}분`} 전` };
}

function elapsedText(ms) {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(seconds / 60);
  return minutes ? `${minutes}분 ${seconds % 60}초` : `${seconds}초`;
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
    <ul class="atlas-update-changes" data-changes hidden></ul>
    <p data-watch hidden></p>
    <p data-coverage hidden></p>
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

  const running = () => state && (state.phase === 'queued' || state.phase === 'running');

  function render() {
    const now = state ? state.now + performance.now() - syncedAt : 0;
    const wait = (state?.nextAllowedAt ?? 0) - now;
    summary.textContent = running() ? '전 직위 스캔 중…'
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
    changesEl.hidden = !changes.length;
    if (changes.length) {
      changesEl.replaceChildren(...changes.map(change => {
        const li = document.createElement('li');
        li.textContent = `${change.title}: ${change.before ?? '공석'} → ${change.after ?? '공석'}`;
        return li;
      }));
    }
    reload.hidden = !(state?.phase === 'done' && changes.length);
    confirm.hidden = running() || state?.error === 'token_missing';
    confirm.disabled = busy || wait > 0;
    confirm.textContent = state?.phase === 'done' || state?.phase === 'failed' ? '다시 스캔' : '전 직위 스캔 시작';
  }

  async function showWatch() {
    try {
      const response = await fetch(WATCH_RUNS, { signal: AbortSignal.timeout(6000) });
      const found = response.ok ? watchText((await response.json()).workflow_runs[0]?.created_at, Date.now()) : null;
      if (!found) return;
      const line = dialog.querySelector('[data-watch]');
      line.textContent = found.text;
      line.hidden = false;
      watch = found;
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
    } catch { /* Keep the last available report visible on a connection error. */ }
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
        && lastCoverage !== String(state.runId)) void showCoverage();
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
    void showCoverage();
    interval = setInterval(() => {
      if (document.hidden) return;
      if (running() && !busy) void request('/status');
      else render();
    }, 5000);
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
}

if (typeof document !== 'undefined') document.querySelectorAll('[data-atlas-update]').forEach(mountUpdateCheck);
