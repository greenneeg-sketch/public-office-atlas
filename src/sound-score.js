// 악보와 소리의 규칙. 소리 내는 일은 map-sound.js가 하고, 여기서는 무엇을 언제 울릴지만 정한다.
// 캐럴은 모두 저작 보호가 끝난 곡이다: 고요한 밤(그루버, 1818), 징글벨(피어폰트, 1857), 영국·웨일스 전통곡 둘.
const scale = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
export const pitchOf = name => 12 * (Number(name.at(-1)) + 1) + scale[name[0]] + (name.includes('#') ? 1 : name.includes('b') ? -1 : 0);

// 'E5:1' = 음:박. '-'는 쉼표.
export const songs = {
  silent: {
    title: '고요한 밤 거룩한 밤', beats: 3, bpm: 78, slow: true,
    tune: 'G4:1.5 A4:.5 G4:1 E4:3 G4:1.5 A4:.5 G4:1 E4:3 D5:2 D5:1 B4:3 C5:2 C5:1 G4:3 A4:2 A4:1 C5:1.5 B4:.5 A4:1 G4:1.5 A4:.5 G4:1 E4:3 '
      + 'A4:2 A4:1 C5:1.5 B4:.5 A4:1 G4:1.5 A4:.5 G4:1 E4:3 D5:2 D5:1 F5:1.5 D5:.5 B4:1 C5:3 E5:3 C5:1 G4:1 E4:1 G4:1.5 F4:.5 D4:1 C4:3 C4:3',
    chords: 'C C C C G G C C F F C C F F C C G G C C C G C C'.split(' ')
  },
  jingle: {
    title: '징글벨', beats: 4, bpm: 190,
    tune: 'E5:1 E5:1 E5:2 E5:1 E5:1 E5:2 E5:1 G5:1 C5:1.5 D5:.5 E5:4 F5:1 F5:1 F5:1.5 F5:.5 F5:1 E5:1 E5:1 E5:.5 E5:.5 E5:1 D5:1 D5:1 E5:1 D5:2 G5:2 '
      + 'E5:1 E5:1 E5:2 E5:1 E5:1 E5:2 E5:1 G5:1 C5:1.5 D5:.5 E5:4 F5:1 F5:1 F5:1.5 F5:.5 F5:1 E5:1 E5:1 E5:.5 E5:.5 G5:1 G5:1 F5:1 D5:1 C5:4',
    chords: 'C C C C F C G G C C C C F C G C'.split(' ')
  },
  wish: {
    title: '즐거운 성탄 되세요(영국 전통곡)', beats: 3, bpm: 150, pickup: 1,
    tune: 'G4:1 C5:1 C5:.5 D5:.5 C5:.5 B4:.5 A4:1 A4:1 A4:1 D5:1 D5:.5 E5:.5 D5:.5 C5:.5 B4:1 G4:1 G4:1 E5:1 E5:.5 F5:.5 E5:.5 D5:.5 C5:1 A4:1 G4:.5 G4:.5 A4:1 D5:1 B4:1 C5:2',
    chords: 'C F D G C F G C'.split(' ')
  },
  halls: {
    title: '집집마다 단장하세(웨일스 전통곡)', beats: 4, bpm: 168,
    tune: 'G5:1.5 F5:.5 E5:1 D5:1 C5:1 D5:1 E5:1 C5:1 D5:.5 E5:.5 F5:.5 D5:.5 E5:1.5 D5:.5 C5:1 B4:1 C5:2 '
      + 'D5:1.5 E5:.5 F5:1 D5:1 E5:1.5 F5:.5 G5:1 D5:1 E5:.5 F#5:.5 G5:1 A5:.5 B5:.5 C6:1 B5:1 A5:1 G5:2 '
      + 'G5:1.5 F5:.5 E5:1 D5:1 C5:1 D5:1 E5:1 C5:1 A5:.5 A5:.5 A5:.5 A5:.5 G5:1.5 F5:.5 E5:1 D5:1 C5:2',
    chords: 'C C G C G C C G C C F C'.split(' ')
  }
};
export function notesOf({ tune }) {
  let at = 0;
  return tune.split(' ').map(word => {
    const [name, beats] = word.split(':'), start = at;
    at += Number(beats);
    return { pitch: name === '-' ? null : pitchOf(name), start, beats: Number(beats), end: at };
  });
}
const roots = { C: 48, D: 50, F: 53, G: 55 };
export const chordOf = name => [0, name === 'D' ? 3 : 4, 7].map(step => roots[name] + step);

// 12월이 아닐 때의 배경음악: 평조 다섯 음을 드문드문 뜯는 가야금. 같은 가락이 되풀이되지 않는다.
const pyeong = [55, 57, 60, 62, 64, 67, 69, 72, 74];
export function wander(random, from) {
  const phrase = [], length = 4 + Math.floor(random() * 4);
  let step = from ?? 4, at = 0;
  for (let i = 0; i < length; i++) {
    step = Math.min(8, Math.max(0, step + Math.round((random() - .5) * 4)));
    phrase.push({ pitch: pyeong[step], at, bend: random() < .3 ? .5 + random() * .4 : 0, soft: .6 + random() * .4 });
    at += [.5, .75, 1, 1.5, 2][Math.floor(random() * 5)] * .8;
  }
  return { phrase, step, rest: at + 3 + random() * 4 };
}

// 배경음의 세기(0~1). sea는 바다가 얼마나 가까운지.
export function ambienceFor({ night, rain, snow, month, sea, space }) {
  if (space) return { sea: 0, wind: 0, rain: 0, birds: 0, crickets: 0, owl: 0 };      // 우주에서는 지도의 소리가 들리지 않는다
  const hush = 1 - .4 * Math.min(1, snow);
  const dry = Math.max(0, 1 - rain * 2) * (snow > .4 ? .35 : 1), warm = month >= 4 && month <= 10;
  return {
    sea: (.45 + .55 * sea) * hush,
    wind: (.35 + .3 * night + (warm ? 0 : .2)) * hush,
    rain,
    birds: night < .3 ? dry * (warm ? 1 : .5) : 0,
    crickets: night > .7 && month >= 6 && month <= 10 ? Math.max(0, 1 - rain * 2) : 0,
    owl: night > .7 && !warm ? Math.max(0, 1 - rain * 2) * .6 : 0
  };
}

// 앞 장면과 견주어 이번 장면에서 울릴 효과음을 고른다. 처음 한 번은 비교할 앞이 없으므로 조용하다.
export function createCues() {
  let was = null;
  return {
    reset() { was = null; },
    step(time, now) {
      const out = [], cue = (name, at, power = 1) => out.push({ name, at, power });
      const before = was;
      was = { ...now, kaiju: now.kaiju && { ...now.kaiju }, robot: now.robot && { ...now.robot }, ufo: now.ufo && { ...now.ufo },
        dragon: now.dragon && { ...now.dragon }, duel: now.duel && { ...now.duel }, santa: now.santa && { ...now.santa } };
      if (!before) return out;
      const { ufo, kaiju, robot, dragon, santa } = now;
      if (ufo && before.ufo?.phase !== ufo.phase) {
        if (ufo.phase === 'beam') cue('beam', ufo.at);
        if (ufo.phase === 'absorb' && before.ufo) cue('collapse', ufo.at);
      }
      if (kaiju) {
        const steps = step => Math.floor(step / Math.PI + .5);
        if (!before.kaiju && kaiju.phase === 'rise') cue('surge', kaiju.at);
        if (before.kaiju && steps(kaiju.step) !== steps(before.kaiju.step)) cue('stomp', kaiju.at);
        if (kaiju.roaring && !before.kaiju?.roaring) cue('roar', kaiju.at);
        if (kaiju.breathing && !before.kaiju?.breathing) cue('breath', kaiju.at);
        if (before.kaiju && kaiju.phase === 'sink' && before.kaiju.phase !== 'sink') cue('surge', kaiju.at);
      }
      if (now.bridges > before.bridges) cue('collapse', kaiju?.at);
      if (robot) {
        if (!before.robot) cue('hangar', robot.at);
        if (robot.jet > .1 && !(before.robot?.jet > .1)) cue('ignite', robot.at);
        if (before.robot && Math.floor((robot.stride ?? 0) / Math.PI) !== Math.floor((before.robot.stride ?? 0) / Math.PI)) cue('clank', robot.at);
      }
      if (dragon) {
        if (!before.dragon) cue('dragon', dragon.at, .8);
        if (dragon.strikes > (before.dragon?.strikes ?? 0)) cue('thunder', dragon.at);
      }
      if (now.storm > (before.storm ?? 0)) cue('thunder');
      if (now.duel && !before.duel) cue('gong', now.duel.at);
      if (now.duel && now.duel.blows > (before.duel?.blows ?? 0)) cue('clash', now.duel.at);
      if (now.turtle > .02 && !(before.turtle > .02)) cue('surge');
      if (now.turtle > .75 && !(before.turtle > .75)) cue('whale');
      if (santa && before.santa && santa.onMoon && !before.santa.onMoon) cue('hohoho', santa.at);
      return out;
    }
  };
}
