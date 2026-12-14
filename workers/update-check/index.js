import { DurableObject } from 'cloudflare:workers';
import { checkSources } from './check-sources.js';
import { checkDirectPersonnelNews } from '../../src/personnel-observations.js';

const COOLDOWN_MS = 3 * 60 * 60 * 1000;
const MAX_RUN_MS = 40_000;
const PUBLIC_ORIGIN = 'https://greenneeg-sketch.github.io';
const LOCAL_ORIGIN = /^http:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?$/;
const STORAGE_KEY = 'state';

export class UpdateCheck extends DurableObject {
  read() {
    return this.ctx.storage.kv.get(STORAGE_KEY) ?? {
      lastStartedAt: null, lastCheckedAt: null, nextAllowedAt: 0,
      completedAt: null, publishedAt: null, result: null
    };
  }

  status(now = Date.now()) {
    const state = this.read();
    const pending = state.lastStartedAt !== null && state.completedAt === null;
    return {
      ...state,
      now,
      phase: pending ? now - state.lastStartedAt <= MAX_RUN_MS ? 'running' : 'interrupted' : 'idle'
    };
  }

  start() {
    const now = Date.now();
    const state = this.read();
    if (state.nextAllowedAt > now) return { accepted: false, status: this.status(now) };
    this.ctx.storage.kv.put(STORAGE_KEY, {
      ...state, lastStartedAt: now, nextAllowedAt: now + COOLDOWN_MS,
      completedAt: null, personnelRetried: false
    });
    return { accepted: true, status: this.status(now) };
  }

  complete(startedAt, result) {
    const state = this.read();
    if (state.lastStartedAt !== startedAt || state.completedAt !== null) return;
    const { publishedAt, ...sources } = result;
    const completedAt = Date.now();
    const checked = sources.roster.status !== 'unavailable' || sources.personnel.status !== 'unavailable';
    this.ctx.storage.kv.put(STORAGE_KEY, {
      ...state,
      lastCheckedAt: checked ? completedAt : state.lastCheckedAt,
      completedAt,
      publishedAt: publishedAt ?? state.publishedAt,
      result: sources
    });
  }

  async run(startedAt) {
    this.complete(startedAt, await checkSources(startedAt));
  }

  async retryPersonnel() {
    const state = this.read();
    if (!state.completedAt || state.personnelRetried || state.nextAllowedAt <= Date.now() ||
        state.result?.personnel.status !== 'unavailable') return;
    this.ctx.storage.kv.put(STORAGE_KEY, { ...state, personnelRetried: true });
    const personnel = await checkDirectPersonnelNews();
    const current = this.read();
    if (current.lastStartedAt === state.lastStartedAt && personnel.status !== 'unavailable') {
      this.ctx.storage.kv.put(STORAGE_KEY, { ...current, result: { ...current.result, personnel } });
    }
  }
}

export default {
  async fetch(request, env, context) {
    const url = new URL(request.url);
    const origin = request.headers.get('Origin');
    const allowed = origin === PUBLIC_ORIGIN || (env.ATLAS_ALLOW_LOCAL === '1' && LOCAL_ORIGIN.test(origin ?? ''));
    const headers = new Headers({ 'Cache-Control': 'no-store', Vary: 'Origin' });
    if (allowed) headers.set('Access-Control-Allow-Origin', origin);
    const reply = (data, status = 200) => Response.json(data, { status, headers });

    if (url.pathname !== '/status') return reply({ error: 'not_found' }, 404);
    if (origin && !allowed) return reply({ error: 'origin_denied' }, 403);
    if (request.method === 'OPTIONS') {
      if (!allowed) return reply({ error: 'origin_denied' }, 403);
      headers.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      headers.set('Access-Control-Allow-Headers', 'X-Atlas-Check');
      headers.set('Access-Control-Max-Age', '3600');
      return new Response(null, { status: 204, headers });
    }
    if (!['GET', 'POST'].includes(request.method)) {
      headers.set('Allow', 'GET, POST, OPTIONS');
      return reply({ error: 'method_not_allowed' }, 405);
    }
    if (request.method === 'POST' && (!allowed || request.headers.get('X-Atlas-Check') !== '1')) {
      return reply({ error: 'confirmation_required' }, 403);
    }

    const state = env.UPDATE_CHECK.getByName('public-office-atlas');
    try {
      if (request.method === 'GET') {
        const status = await state.status();
        if (status.completedAt && !status.personnelRetried && status.nextAllowedAt > status.now &&
            status.result?.personnel.status === 'unavailable') {
          context.waitUntil(state.retryPersonnel().catch(error => console.error('Personnel retry failed', error)));
        }
        return reply(status);
      }
      const { accepted, status } = await state.start();
      if (!accepted) {
        headers.set('Retry-After', String(Math.max(1, Math.ceil((status.nextAllowedAt - status.now) / 1000))));
        return reply(status, 429);
      }
      const startedAt = status.lastStartedAt;
      context.waitUntil(state.run(startedAt)
        .catch(error => console.error('Update check failed', error)));
      return reply(status, 202);
    } catch (error) {
      console.error('Update check state unavailable', error);
      return reply({ error: 'unavailable' }, 503);
    }
  }
};
