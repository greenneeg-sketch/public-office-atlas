// '최신 정보 확인' 버튼: 전 직위 스캔(자동 반영 워크플로 즉시 실행)을 시작하고
// 진행 상태와 반영 결과를 보여준다. 스캔은 몇 분 걸릴 수 있다.
const productionBase = 'https://public-office-atlas-update-check.greenneeg.workers.dev';
const local = ['localhost', '127.0.0.1'].includes(location.hostname);
const base = local ? 'http://127.0.0.1:8787' : productionBase;
const ACTIONS_URL = 'https://github.com/greenneeg-sketch/public-office-atlas/actions/workflows/assembly-observations.yml';

const time = new Intl.DateTimeFormat('ko-KR', {
  month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', timeZone: 'Asia/Seoul'
});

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
    <p class="atlas-update-note">지도에 있는 모든 직위를 스캔해 인사이동·임명·재가 등 확정된 변동을 반영합니다.
    몇 분 걸릴 수 있고, 확정되지 않은 소식(사의 표명·후보 단계)은 반영하지 않습니다.</p>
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
  const confirm = dialog.querySelector('[data-confirm]');
  const reload = dialog.querySelector('[data-reload]');
  let state = null;
  let failed = false;
  let busy = false;
  let syncedAt = 0;
  let interval;

  const running = () => state && (state.phase === 'queued' || state.phase === 'running');

  function render() {
    const now = state ? state.now + performance.now() - syncedAt : 0;
    const wait = (state?.nextAllowedAt ?? 0) - now;
    summary.textContent = running() ? '전 직위 스캔 중…'
      : state?.finishedAt ? `마지막 스캔 ${time.format(state.finishedAt)}` : '';

    let text;
    if (busy && !state) text = '스캔 상태를 불러오는 중입니다.';
    else if (failed) text = '스캔 서버에 연결하지 못했습니다. 잠시 뒤 다시 시도해 주세요.';
    else if (state?.error === 'token_missing') {
      text = '스캔 실행 설정이 아직 끝나지 않았습니다. GitHub Actions에서 직접 실행할 수도 있습니다.';
    } else if (running()) {
      text = `전 직위를 스캔하고 있습니다. (${elapsedText(now - state.startedAt)} 경과) `
        + '창을 닫아도 스캔은 계속되고, 다시 열면 진행 상태를 볼 수 있습니다.';
    } else if (state?.phase === 'done') {
      const count = state.changes?.length ?? 0;
      text = count
        ? `스캔 완료 — 변동 ${count}건을 반영했습니다. 새로고침하면 반영된 명단을 볼 수 있습니다.`
        : '스캔 완료 — 새로 반영할 확정 변동이 없었습니다.';
    } else if (state?.phase === 'failed') {
      text = state.error === 'token_rejected'
        ? '스캔 실행 권한이 거부됐습니다. 토큰 설정을 확인해 주세요.'
        : '스캔이 실패했습니다. 잠시 뒤 다시 시도해 주세요.';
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

  async function request(path, method = 'GET') {
    if (busy) return;
    busy = true;
    render();
    try {
      const response = await fetch(base + path, {
        method, cache: 'no-store', signal: AbortSignal.timeout(20_000),
        ...(method === 'POST' ? { headers: { 'X-Atlas-Check': '1' } } : {})
      });
      const payload = await response.json().catch(() => null);
      if (!payload || !Number.isFinite(payload.now ?? 0)) throw new Error('Invalid status');
      // 구버전 Worker(토큰·배포 전)는 스캔을 못 하므로 설정 안내로 취급한다
      if (payload.error === 'not_found' || payload.result) payload = { error: 'token_missing', phase: 'idle' };
      state = { now: Date.now(), ...payload };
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
}

document.querySelectorAll('[data-atlas-update]').forEach(mountUpdateCheck);
