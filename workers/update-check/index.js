import { DurableObject } from 'cloudflare:workers';
import { assemblyTurn, dailyCheck, dailyWorkflow, hourlyCheck } from './hourly.js';
import { currentLive, loadLiveList, loadLivePage } from './live.js';
import { holdersFromCatalog, diffHolders, pickRun, runPhase, stepsOf } from './scan-logic.js';
import { initializeVisits, readVisits, recordVisit } from './visitor-counts.js';

// '최신 정보 확인' 버튼: GitHub Actions 자동 반영 워크플로를 즉시 실행해
// 전 직위를 스캔하고, 완료되면 반영된 변동 목록을 돌려준다.
// 필요한 비밀값: GITHUB_TOKEN (이 저장소 Actions 읽기/쓰기 권한의 fine-grained PAT).
// 토큰이 없으면 token_missing을 돌려주고 프론트가 설정 안내를 보여준다.
const REPO = 'greenneeg-sketch/public-office-atlas';
const WORKFLOW = 'assembly-observations.yml';
const COOLDOWN_MS = 10 * 60 * 1000;
const MAX_RUN_MS = 30 * 60 * 1000;
const PUBLIC_ORIGIN = 'https://greenneeg-sketch.github.io';
const LOCAL_ORIGIN = /^http:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?$/;
const STORAGE_KEY = 'scan-state';
const HOURLY_KEY = 'hourly-check';
const LIVE_KEY = 'sbs-live';

async function github(env, path, init = {}) {
  return fetch(`https://api.github.com${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${env.GITHUB_TOKEN}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'public-office-atlas-update-check',
      ...(init.headers ?? {})
    },
    signal: AbortSignal.timeout(15_000)
  });
}

async function fetchHolders(env) {
  const response = await github(env, `/repos/${REPO}/contents/data/catalog.json?ref=main`, {
    headers: { Accept: 'application/vnd.github.raw+json' }
  });
  if (!response.ok) throw new Error(`catalog HTTP ${response.status}`);
  return holdersFromCatalog(await response.json());
}

export class UpdateCheck extends DurableObject {
  visits(browser = null) {
    const storage = this.ctx.storage;
    if (!this.visitsInitialized) {
      initializeVisits(storage.sql);
      this.visitsInitialized = true;
    }
    if (!browser) return readVisits(storage.sql);
    return storage.transactionSync(() => recordVisit(storage.sql, browser));
  }

  read() {
    return this.ctx.storage.kv.get(STORAGE_KEY) ?? {
      phase: 'idle', startedAt: null, finishedAt: null, nextAllowedAt: 0,
      runId: null, runUrl: null, changes: null, error: null, before: null
    };
  }

  save(state) {
    this.ctx.storage.kv.put(STORAGE_KEY, state);
    return state;
  }

  status(now = Date.now()) {
    const { before, ...state } = this.read();
    const phase = (state.phase === 'queued' || state.phase === 'running')
      && now - state.startedAt > MAX_RUN_MS ? 'failed' : state.phase;
    return { ...state, phase, now, hourly: this.ctx.storage.kv.get(HOURLY_KEY) ?? null };
  }

  async hourly() {
    const outcome = this.env.GITHUB_TOKEN
      ? await hourlyCheck((path, init) => github(this.env, path, init), REPO)
      : { at: Date.now(), result: 'token_missing' };
    this.ctx.storage.kv.put(HOURLY_KEY, outcome);
    return outcome;
  }

  // 전광판 방송 주소는 여기에 기억만 한다. 유튜브는 저장 서버가 있는 곳의 접속을 로그인 확인으로 막아서,
  // 조회는 방문자와 가까운 서버(fetch)가 한다. 사람이 많아도 약 3분에 한 번만 묻는다.
  readLive() {
    return this.ctx.storage.kv.get(LIVE_KEY);
  }

  keepLive(found) {
    this.ctx.storage.kv.put(LIVE_KEY, found);
  }

  async start() {
    const env = this.env;
    const now = Date.now();
    const state = this.read();
    const current = this.status(now);
    if (current.phase === 'queued' || current.phase === 'running') {
      return { accepted: false, status: this.status(now) };
    }
    if (state.nextAllowedAt > now) return { accepted: false, status: this.status(now) };
    const queued = this.save({
      phase: 'queued', startedAt: now, finishedAt: null,
      nextAllowedAt: now + COOLDOWN_MS, runId: null, runUrl: null,
      changes: null, error: null, before: null
    });
    const before = await fetchHolders(env).catch(() => null);
    const dispatch = await github(env,
      `/repos/${REPO}/actions/workflows/${WORKFLOW}/dispatches`,
      { method: 'POST', body: JSON.stringify({ ref: 'main' }) }).catch(() => null);
    if (!dispatch?.ok) {
      const error = dispatch?.status === 401 || dispatch?.status === 403
        ? 'token_rejected' : dispatch ? `dispatch_http_${dispatch.status}` : 'dispatch_unavailable';
      this.save({ ...state, phase: 'failed', startedAt: now, finishedAt: now, error, changes: null });
      return { accepted: false, status: this.status(now) };
    }
    const running = this.read();
    if (running.startedAt === queued.startedAt && ['queued', 'running'].includes(running.phase)) {
      this.save({ ...running, before });
    }
    return { accepted: true, status: this.status(now) };
  }

  // 실행 상태를 GitHub에서 가져와 갱신한다. 완료되면 catalog를 다시 읽어 변동을 계산한다.
  async refresh() {
    const env = this.env;
    const state = this.read();
    if (state.phase !== 'queued' && state.phase !== 'running') return this.status();
    try {
      let run = null;
      if (state.runId) {
        const res = await github(env, `/repos/${REPO}/actions/runs/${state.runId}`);
        if (res.ok) run = await res.json();
      } else {
        const res = await github(env,
          `/repos/${REPO}/actions/workflows/${WORKFLOW}/runs?event=workflow_dispatch&per_page=5`);
        if (res.ok) run = pickRun((await res.json()).workflow_runs, state.startedAt);
      }
      const phase = runPhase(run);
      // 보는 사람이 많아도 단계는 4초에 한 번만 묻는다. 끝난 순간에는 마지막 모습을 남긴다.
      let steps = state.steps ?? [];
      if (run && (phase === 'failed' || (phase === 'running' && Date.now() - (this.stepsAt ?? 0) > 4000))) {
        this.stepsAt = Date.now();
        const res = await github(env, `/repos/${REPO}/actions/runs/${run.id}/jobs?per_page=20`).catch(() => null);
        if (res?.ok) steps = stepsOf(await res.json());
      }
      if (phase === 'done' || phase === 'failed') {
        let changes = null;
        if (phase === 'done' && state.before) {
          const after = await fetchHolders(env).catch(() => null);
          if (after) changes = diffHolders(state.before, after);
        }
        if (this.read().startedAt !== state.startedAt) return this.status();
        this.save({
          ...state, phase, finishedAt: Date.now(),
          runId: run?.id ?? state.runId, runUrl: run?.html_url ?? state.runUrl,
          steps, changes, error: phase === 'failed' ? 'workflow_failed' : null, before: null
        });
      } else if (run) {
        if (this.read().startedAt === state.startedAt) this.save({ ...state, phase, steps, runId: run.id, runUrl: run.html_url });
      }
    } catch (error) {
      console.error('Scan refresh failed', error);
    }
    return this.status();
  }
}

export default {
  async scheduled(controller, env) {
    const call = async workflow => {
      if (!env.GITHUB_TOKEN) throw new Error('GITHUB_TOKEN missing');
      const { result } = await dailyCheck((path, init) => github(env, path, init), REPO, workflow);
      console.log('Daily check', workflow, result);
      if (!['started', 'recent_run'].includes(result)) throw new Error(`Daily check failed: ${workflow} ${result}`);
    };
    const hourly = async () => {
      const { result } = await env.UPDATE_CHECK.getByName('public-office-atlas').hourly();
      console.log('Hourly check', result);
      if (!['started', 'recent_run'].includes(result)) throw new Error(`Hourly check failed: ${result}`);
    };
    const workflow = dailyWorkflow(controller.cron);
    if (workflow) return call(workflow);
    // 한쪽이 실패해도 다른 쪽은 부르고, 실패는 기록에 남긴다.
    const extra = assemblyTurn(controller.scheduledTime);
    const failed = (await Promise.allSettled([hourly(), ...(extra ? [call(extra)] : [])])).find(r => r.status === 'rejected');
    if (failed) throw failed.reason;
  },

  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get('Origin');
    const allowed = origin === PUBLIC_ORIGIN || (env.ATLAS_ALLOW_LOCAL === '1' && LOCAL_ORIGIN.test(origin ?? ''));
    const visits = url.pathname === '/visitors';
    const readingVisits = visits && request.method === 'GET';
    const readingLive = url.pathname === '/sbs-live' && request.method === 'GET';
    const headers = new Headers({ 'Cache-Control': 'no-store', Vary: 'Origin' });
    if (readingVisits || readingLive) headers.set('Access-Control-Allow-Origin', '*');
    else if (allowed) headers.set('Access-Control-Allow-Origin', origin);
    const reply = (data, status = 200) => Response.json(data, { status, headers });

    if (readingLive) {
      try {
        const memory = env.UPDATE_CHECK.getByName('public-office-atlas-live');
        const saved = await memory.readLive();
        const found = await currentLive(saved, Date.now(), loadLivePage, loadLiveList);
        if (found !== saved) await memory.keepLive(found);
        const { id, title, checkedAt } = found;
        return reply({ id, title, checkedAt });
      } catch (error) {
        console.error('SBS live unavailable', error);
        return reply({ error: 'unavailable' }, 503);
      }
    }
    if (!visits && !['/status', '/scan'].includes(url.pathname)) return reply({ error: 'not_found' }, 404);
    if (origin && !allowed && !readingVisits) return reply({ error: 'origin_denied' }, 403);
    if (request.method === 'OPTIONS') {
      if (!allowed) return reply({ error: 'origin_denied' }, 403);
      headers.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      headers.set('Access-Control-Allow-Headers', visits ? 'Content-Type' : 'X-Atlas-Check');
      headers.set('Access-Control-Max-Age', '3600');
      return new Response(null, { status: 204, headers });
    }
    if (visits) {
      const counter = env.UPDATE_CHECK.getByName('public-office-atlas-visitors');
      try {
        if (readingVisits) return reply(await counter.visits());
        if (request.method !== 'POST') {
          headers.set('Allow', 'GET, POST, OPTIONS');
          return reply({ error: 'method_not_allowed' }, 405);
        }
        if (origin !== PUBLIC_ORIGIN) return reply({ error: 'origin_denied' }, 403);
        const type = request.headers.get('Content-Type')?.split(';')[0];
        if (type !== 'application/json') return reply({ error: 'invalid_visit' }, 400);
        const { browser } = await request.json().catch(() => ({})) ?? {};
        if (typeof browser !== 'string' || !/^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/.test(browser)) {
          return reply({ error: 'invalid_visit' }, 400);
        }
        return reply(await counter.visits(browser));
      } catch (error) {
        console.error('Visitor count unavailable', error);
        return reply({ error: 'unavailable' }, 503);
      }
    }
    const state = env.UPDATE_CHECK.getByName('public-office-atlas');
    try {
      if (url.pathname === '/status' && request.method === 'GET') {
        if (!env.GITHUB_TOKEN) return reply({ error: 'token_missing', phase: 'idle', now: Date.now() });
        return reply(await state.refresh());
      }
      if (url.pathname === '/scan' && request.method === 'POST') {
        if (!allowed || request.headers.get('X-Atlas-Check') !== '1') {
          return reply({ error: 'confirmation_required' }, 403);
        }
        if (!env.GITHUB_TOKEN) return reply({ error: 'token_missing' }, 501);
        const { accepted, status } = await state.start();
        return reply(status, accepted ? 202 : 429);
      }
      headers.set('Allow', 'GET, POST, OPTIONS');
      return reply({ error: 'method_not_allowed' }, 405);
    } catch (error) {
      console.error('Update scan unavailable', error);
      return reply({ error: 'unavailable' }, 503);
    }
  }
};
