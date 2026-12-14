const productionEndpoint = 'https://public-office-atlas-update-check.greenneeg.workers.dev/status';
const local = ['localhost', '127.0.0.1'].includes(location.hostname);
const endpoint = local ? 'http://127.0.0.1:8787/status' : productionEndpoint;

const time = new Intl.DateTimeFormat('ko-KR', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Seoul'
});
const compactTime = new Intl.DateTimeFormat('ko-KR', {
  month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', timeZone: 'Asia/Seoul'
});
const hour = 3_600_000;
const minute = 60_000;

function remainingText(ms) {
  const minutes = Math.max(1, Math.ceil(ms / minute));
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return [hours ? `${hours}시간` : '', rest ? `${rest}분` : ''].filter(Boolean).join(' ');
}

function agoText(ms) {
  if (ms >= hour) return `${Math.floor(ms / hour)}시간 전에 확인했습니다.`;
  if (ms >= minute) return `${Math.floor(ms / minute)}분 전에 확인했습니다.`;
  return '방금 확인했습니다.';
}

function renderReview(result) {
  if (!result) return '';
  const { roster, personnel } = result;
  const assembly = roster.status === 'checked'
    ? `국회의원 명부 ${roster.changes ? `검토할 차이 ${roster.changes}건` : '차이 없음'}`
    : roster.status === 'review' ? '국회의원 명부는 두 출처를 다시 대조해야 합니다.' : '국회의원 명부를 확인하지 못했습니다.';
  const news = personnel.status === 'unavailable' ? '주요 인사 소식을 확인하지 못했습니다.'
    : `인사 관련 기사 ${personnel.articles}건${personnel.directFeeds ? ' (공개 정치 뉴스 피드 기준)' :
      personnel.status === 'partial' ? ' (일부 검색 실패)' : ''}`;
  return `${assembly} · ${news}`;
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
    <dl><dt>마지막 확인</dt><dd data-checked></dd><dt>공개 자료 마지막 반영</dt><dd data-published></dd></dl>
    <p class="atlas-update-result" data-result hidden></p>
    <p class="atlas-update-note">의원 명부와 주요 인사 소식을 확인합니다. 변경 사항은 원문을 검토한 뒤 공개 자료에 반영됩니다.</p>
    <form method="dialog"><button type="submit" autofocus>닫기</button><button type="button" data-confirm hidden>다시 확인</button></form>
  `;
  document.body.append(dialog);
  widget.hidden = false;
  const message = dialog.querySelector('.atlas-update-message');
  const checked = dialog.querySelector('[data-checked]');
  const published = dialog.querySelector('[data-published]');
  const result = dialog.querySelector('[data-result]');
  const confirm = dialog.querySelector('[data-confirm]');
  let state;
  let failed = false;
  let busy = false;
  let syncedAt = 0;
  let interval;

  function render() {
    const now = state ? state.now + performance.now() - syncedAt : 0;
    const wait = (state?.nextAllowedAt ?? 0) - now;
    const canRequest = Boolean(state) && !failed && state.phase !== 'running' && wait <= 0;
    const last = state?.lastCheckedAt;
    const applied = state?.publishedAt;
    checked.textContent = last ? time.format(last) : '기록 없음';
    published.textContent = applied ? time.format(applied) : '시각 미확인';
    summary.textContent = state ? `확인 ${last ? compactTime.format(last) : '기록 없음'} · 반영 ${applied ? compactTime.format(applied) : '시각 미확인'}` : '';
    result.textContent = state?.phase === 'running' ? '' : renderReview(state?.result);
    result.hidden = !result.textContent;
    confirm.textContent = failed ? '상태 다시 불러오기' : '다시 확인';
    if ((busy || !(failed || canRequest)) && document.activeElement === confirm) {
      dialog.querySelector('button[type="submit"]').focus();
    }
    confirm.hidden = !(failed || canRequest);
    confirm.disabled = busy;

    let text;
    if (busy) text = '확인 상태를 불러오는 중입니다.';
    else if (failed) text = '확인 상태에 연결하지 못했습니다. 잠시 뒤 다시 시도해 주세요.';
    else if (state?.phase === 'running') text = '최신 정보를 확인 중입니다.';
    else if (state?.phase === 'interrupted' && wait > 0) text = `직전 확인이 완료되지 않았습니다. ${remainingText(wait)} 뒤 다시 확인할 수 있습니다.`;
    else if (wait > 0) {
      const start = last && last >= state.lastStartedAt ? agoText(now - last) : '최근 확인을 완료하지 못했습니다.';
      text = `${start} ${remainingText(wait)} 뒤 다시 확인할 수 있습니다.`;
    } else text = last ? `${agoText(now - last)} 지금 다시 확인할까요?` : '지금 최신 정보를 확인할까요?';
    if (message.textContent !== text) message.textContent = text;
  }

  async function request(method = 'GET', showLoading = false) {
    if (busy) return;
    busy = true;
    if (showLoading) render();
    try {
      const response = await fetch(endpoint, {
        method, cache: 'no-store', signal: AbortSignal.timeout(10_000),
        ...(method === 'POST' ? { headers: { 'X-Atlas-Check': '1' } } : {})
      });
      if (!(response.ok || response.status === 429)) throw new Error('Status unavailable');
      const payload = await response.json();
      if (!Number.isFinite(payload.now) || !Number.isFinite(payload.nextAllowedAt)) throw new Error('Invalid status');
      state = payload;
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
    void request('GET', true);
    interval = setInterval(() => {
      if (document.hidden || busy) return;
      const age = performance.now() - syncedAt;
      if (!failed && state && (state.phase === 'running' ? age >= 4000 : age >= 60_000)) void request();
      else render();
    }, 1000);
  });
  dialog.addEventListener('close', () => clearInterval(interval));
  confirm.addEventListener('click', () => void request(failed ? 'GET' : 'POST', true));
  void request();
}

if (endpoint) document.querySelectorAll('[data-atlas-update]').forEach(mountUpdateCheck);
