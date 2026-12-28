// 기기 속도에 맞춰 화소와 그림자 주기를 고르고, 그래도 느리면 가벼운 화면으로 넘어간다. three를 쓰지 않아 node에서 시험한다.
const CHECK_MS = 1000;                  // 장면 수가 아니라 시간으로 재야 느린 기기도 빨리 낮춘다
const STEADY_MS = 6000;                 // 이만큼 계속 부드러우면 한 단계 올려 본다
const STEP = .25;
const SETTLE_MS = 8000;                 // 모형을 불러오는 동안의 끊김으로 가벼운 화면을 켜지 않는다
const SLOW_CHECKS = 3;                  // 1초씩 연달아 이만큼 느려야 한 단계 가볍게 한다
// 가벼운 화면의 단계: 1은 화소를 줄이고, 2는 초당 30장으로 고르게 그린다.
const LIGHT = [null, { ratio: .75, interval: 0 }, { ratio: .6, interval: 29 }];
const DENSE = [0, 1, .85];               // 화면이 촘촘한 휴대폰은 더 낮추면 뭉개진다

export function createPace(cap, { light = 0, auto = true } = {}) {
  let ratio = cap, ceiling = cap, average = 16.7, sinceCheck = 0, steady = 0, raised = false, age = 0, slow = 0, level = 0;
  function setLight(next) {
    level = next;
    slow = steady = sinceCheck = 0;
    raised = false;
    ratio = ceiling = level ? Math.min(cap, cap >= 1.75 ? DENSE[level] : LIGHT[level].ratio) : cap;
    if (!level) average = 16.7;
  }
  if (light) setLight(light);
  return {
    get ratio() { return ratio; },
    get light() { return level; },
    get interval() { return level ? LIGHT[level].interval : 0; },
    get shadowEvery() { return level ? 12 : average > 24 ? 4 : 2; },
    // 사람이 직접 켜고 끈다. 끄면 스스로 다시 켜지 않는다.
    choose(on) { auto = on; setLight(on ? 1 : 0); },
    // 한 장면에 걸린 시간(ms)을 알린다. 화소나 단계를 바꿔야 하면 true.
    tick(ms) {
      if (!(ms > 0 && ms < 2500)) return false;       // 다른 창에 다녀온 시간은 뺀다. 1초에 두 장 그리는 기기는 넣는다
      average += (ms - average) * Math.min(.5, ms / 330);
      sinceCheck += ms;
      age += ms;
      if (sinceCheck < CHECK_MS) return false;
      const before = ratio, was = level;
      steady = average < 17.8 ? steady + sinceCheck : 0;
      sinceCheck = 0;
      slow = auto && level < 2 && ratio <= 1 && age > SETTLE_MS && average > 24 ? slow + 1 : 0;
      if (slow >= SLOW_CHECKS) setLight(level + 1);
      else if (average > 19.5 && ratio > 1) {
        ratio = Math.max(1, ratio - (average > 33 ? STEP * 2 : STEP));
        // 올려 보자마자 느려진 단계는 이 기기에 무리다. 다시 시도하지 않는다.
        if (raised) ceiling = ratio;
        raised = false;
      } else if (steady >= STEADY_MS && ratio < ceiling) {
        ratio = Math.min(ceiling, ratio + STEP);
        steady = 0;
        raised = true;
      } else if (steady >= STEADY_MS) raised = false;
      return ratio !== before || level !== was;
    }
  };
}
