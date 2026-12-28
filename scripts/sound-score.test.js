import test from 'node:test';
import assert from 'node:assert/strict';
import { songs, notesOf, ambienceFor, createCues } from '../src/sound-score.js';

test('캐럴은 마디마다 박자가 꼭 맞고 음이 악기 소리 범위 안에 있다', () => {
  for (const [name, song] of Object.entries(songs)) {
    const total = notesOf(song).at(-1).end;
    // 여린내기로 시작하는 곡은 첫 박과 끝 마디를 더해 한 마디가 된다
    assert.equal(total, song.chords.length * song.beats, `${name}: ${total}박, 화음 ${song.chords.length}마디`);
    for (const { pitch } of notesOf(song)) assert.ok(pitch >= 55 && pitch <= 84, `${name}: ${pitch}`);
  }
});

test('배경음은 날씨와 밤낮과 계절을 따른다', () => {
  const calm = { night: 0, rain: 0, snow: 0, month: 6, sea: 1 };
  assert.ok(ambienceFor(calm).birds > 0);
  assert.equal(ambienceFor({ ...calm, night: 1 }).birds, 0);
  assert.ok(ambienceFor({ ...calm, night: 1 }).crickets > 0);
  assert.equal(ambienceFor({ ...calm, night: 1, month: 12 }).crickets, 0, '겨울에는 풀벌레가 없다');
  assert.ok(ambienceFor({ ...calm, rain: 1 }).rain > .5);
  assert.equal(ambienceFor({ ...calm, rain: 1 }).birds, 0);
  assert.ok(ambienceFor({ ...calm, snow: 1, month: 12 }).sea < ambienceFor(calm).sea, '눈 오는 날은 조용하다');
});

const quiet = { ufo: null, kaiju: null, robot: null, dragon: null, duel: null, turtle: 0, bridges: 0, santa: null };
const heard = (cues, time, state) => cues.step(time, { ...quiet, ...state }).map(({ name }) => name);

test('사건이 바뀌는 순간에 효과음이 한 번만 난다', () => {
  const cues = createCues();
  assert.deepEqual(heard(cues, 0, {}), []);
  assert.deepEqual(heard(cues, 1, { ufo: { phase: 'approach' } }), []);
  assert.deepEqual(heard(cues, 2, { ufo: { phase: 'beam' } }), ['beam']);
  assert.deepEqual(heard(cues, 3, { ufo: { phase: 'beam' } }), []);
  assert.deepEqual(heard(cues, 4, { ufo: { phase: 'absorb' } }), ['collapse']);
  assert.deepEqual(heard(cues, 5, { ufo: { phase: 'absorb' } }), []);
});

test('괴수가 발을 디딜 때마다 쿵 소리가 나고 다리가 부서지면 무너지는 소리가 난다', () => {
  const cues = createCues();
  heard(cues, 0, { kaiju: { phase: 'roam', step: .1 } });
  assert.deepEqual(heard(cues, .1, { kaiju: { phase: 'roam', step: 1.2 } }), []);
  assert.deepEqual(heard(cues, .2, { kaiju: { phase: 'roam', step: 1.8 } }), ['stomp']);
  assert.deepEqual(heard(cues, .3, { kaiju: { phase: 'roam', step: 2 }, bridges: 1 }), ['collapse']);
  assert.deepEqual(heard(cues, .4, { kaiju: { phase: 'roam', step: 2, breathing: true }, bridges: 1 }), ['breath']);
});

test('옥상 결투는 칼이 맞부딪칠 때 쨍 소리가 난다', () => {
  const cues = createCues();
  heard(cues, 0, {});
  assert.deepEqual(heard(cues, 1, { duel: { blows: 0 } }), ['gong']);
  assert.deepEqual(heard(cues, 2, { duel: { blows: 1 } }), ['clash']);
  assert.deepEqual(heard(cues, 3, { duel: { blows: 1 } }), []);
});

test('소리를 켠 순간 이미 벌어진 일은 한꺼번에 울리지 않는다', () => {
  assert.deepEqual(heard(createCues(), 9, { ufo: { phase: 'absorb' }, bridges: 2, dragon: { strikes: 2 } }), []);
});

test('산타는 달 앞에서 한 번 웃는다', () => {
  const cues = createCues();
  heard(cues, 0, { santa: { onMoon: false } });
  assert.deepEqual(heard(cues, 1, { santa: { onMoon: true } }), ['hohoho']);
  assert.deepEqual(heard(cues, 2, { santa: { onMoon: true } }), []);
});

test('우주에서는 바다와 바람, 새 소리가 그친다', () => {
  assert.ok(Object.values(ambienceFor({ night: 0, rain: 1, snow: 0, month: 5, sea: 1, space: true })).every(level => level === 0));
});
