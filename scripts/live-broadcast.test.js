import assert from 'node:assert/strict';
import test from 'node:test';
import { currentLive, readLive, readLiveList } from '../workers/update-check/live.js';

const page = ({ id = 'CGGsYNWXMz0', live = true, embed = true, status = 'OK', title = '[🔴LIVE] &#39;속보&#39; &amp; 현장 - YouTube' } = {}) =>
  `<html><head><title>${title}</title><link rel="canonical" href="https://www.youtube.com/watch?v=${id}"></head>
   <script>{"playabilityStatus":{"status":"${status}","playableInEmbed":${embed}},"liveBroadcastDetails":{"isLiveNow":${live}}}</script></html>`;
const channel = '<link rel="canonical" href="https://www.youtube.com/channel/UCkinYTS9IHqOEwR1Sze2JTw">';

test('라이브 페이지에서 방송 주소와 제목을 읽는다', () => {
  assert.deepEqual(readLive(page()), { id: 'CGGsYNWXMz0', title: "[🔴LIVE] '속보' & 현장" });
});

test('방송이 없거나 예정뿐이거나 외부 재생이 막히면 null이다', () => {
  assert.equal(readLive(channel), null);
  assert.equal(readLive(page({ live: false })), null);
  assert.equal(readLive(page({ embed: false })), null);
});

test('로봇 확인 같은 알 수 없는 페이지는 방송 없음으로 치지 않는다', () => {
  assert.throws(() => readLive('<title>Before you continue</title>'));
  assert.throws(() => readLive(page({ status: 'LOGIN_REQUIRED' })));
});

test('3분 안에는 다시 묻지 않고, 지나면 새 주소로 바꾼다', async () => {
  let asked = 0;
  const load = async () => { asked++; return page({ id: 'newnewnew01' }); };
  const saved = { id: 'CGGsYNWXMz0', title: '옛 방송', checkedAt: 1000, foundAt: 1000 };
  assert.equal(await currentLive(saved, 1000 + 170_000, load), saved);
  assert.equal(asked, 0);
  const next = await currentLive(saved, 1000 + 190_000, load);
  assert.equal(next.id, 'newnewnew01');
  assert.equal(next.foundAt, 191_000);
});

test('유튜브를 못 읽으면 반나절까지만 아는 주소를 쓴다', async () => {
  const load = async () => { throw new Error('막힘'); };
  const saved = { id: 'CGGsYNWXMz0', title: '방송', checkedAt: 0, foundAt: 0 };
  assert.equal((await currentLive(saved, 3600_000, load)).id, 'CGGsYNWXMz0');
  assert.equal((await currentLive(saved, 13 * 3600_000, load)).id, null);
  assert.equal((await currentLive(undefined, 5, load)).id, null);
});

test('방송이 끝난 것이 확인되면 아는 주소도 버린다', async () => {
  const saved = { id: 'CGGsYNWXMz0', title: '방송', checkedAt: 0, foundAt: 0 };
  assert.equal((await currentLive(saved, 3600_000, async () => channel)).id, null);
});

const card = (id, badge, title) => `{"richItemRenderer":{"content":{"lockupViewModel":{"contentImage":{"badgeStyle":"THUMBNAIL_OVERLAY_BADGE_STYLE_${badge}"},"metadata":{"lockupMetadataViewModel":{"title":{"content":${JSON.stringify(title)}}}},"contentId":"${id}"}}}}`;
const list = (...cards) => `<script>var ytInitialData = {"contents":[${cards.join(',')}]};</script>`;

test('방송 중 표시가 빠져도 이어지는 라이브면 주소를 읽는다', () => {
  const html = page({ live: false }).replace('"playableInEmbed":true', '"playableInEmbed":true,"liveStreamability":{}');
  assert.equal(readLive(html).id, 'CGGsYNWXMz0');
  assert.equal(readLive(html.replace('"status":"OK"', '"status":"LIVE_STREAM_OFFLINE"')), null);
});

test('라이브 목록에서 예정과 끝난 방송을 건너뛰고 방송 중인 첫 영상을 고른다', () => {
  const html = list(card('upcoming001', 'DEFAULT', '예정'), card('onairnow001', 'LIVE', '[🔴LIVE] "속보" 현장'), card('onairnow002', 'LIVE', '둘째'));
  assert.deepEqual(readLiveList(html), { id: 'onairnow001', title: '[🔴LIVE] "속보" 현장' });
  assert.equal(readLiveList(list(card('upcoming001', 'DEFAULT', '예정'))), null);
  assert.throws(() => readLiveList('<title>Before you continue</title>'));
});

test('라이브 페이지가 로그인을 요구하면 라이브 목록에서 찾는다', async () => {
  const blocked = async () => page({ status: 'LOGIN_REQUIRED' });
  const found = await currentLive(undefined, 5000, blocked, async () => list(card('onairnow001', 'LIVE', '방송')));
  assert.deepEqual(found, { id: 'onairnow001', title: '방송', checkedAt: 5000, foundAt: 5000 });
});

test('둘 다 막히면 3분을 기다리지 않고 30초 뒤에 다시 묻는다', async () => {
  const blocked = async () => page({ status: 'LOGIN_REQUIRED' });
  const failed = await currentLive(undefined, 1_000_000, blocked, async () => '<title>막힘</title>');
  assert.equal(failed.id, null);
  let asked = 0;
  const works = async () => { asked++; return page(); };
  assert.equal(await currentLive(failed, 1_020_000, works), failed);
  assert.equal((await currentLive(failed, 1_031_000, works)).id, 'CGGsYNWXMz0');
  assert.equal(asked, 1);
});
