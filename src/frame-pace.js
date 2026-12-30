// 기기 속도에 맞춰 화소와 그림자 주기를 고르고, 그래도 느리면 가벼운 화면으로 넘어간다. three를 쓰지 않아 node에서 시험한다.
const CHECK_MS = 1000;                  // 장면 수가 아니라 시간으로 재야 느린 기기도 빨리 낮춘다
const STEADY_MS = 6000;                 // 이만큼 계속 부드러우면 한 단계 올려 본다
const STEP = .25;
const SETTLE_MS = 8000;                 // 모형을 불러오는 동안의 끊김으로 가벼운 화면을 켜지 않는다
const SLOW_CHECKS = 3;                  // 1초씩 연달아 이만큼 느려야 한 단계 가볍게 한다
// 가벼운 화면의 단계: 1은 화소를 줄이고, 2는 초당 30장으로 고르게 그린다.
const RETRY_MS = 30_000;                 // 무리라고 본 단계도 이만큼 부드러우면 다시 올려 본다. 또 느려지면 두 배로 기다린다
const LIGHT = [null, { ratio: .75, interval: 0 }, { ratio: .6, interval: 29 }];
const DENSE = [0, 1, .85];               // 화면이 촘촘한 휴대폰은 더 낮추면 뭉개진다

export function createPace(cap, { light = 0, auto = true } = {}) {
  let ratio = cap, ceiling = cap, average = 16.7, sinceCheck = 0, steady = 0, raised = false, age = 0, slow = 0, level = 0, heavy = 0, calm = 0, wait = RETRY_MS / 2;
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
      // 한 번 멈칫한 것만으로 화소를 낮추지 않도록, 갑자기 긴 장면은 줄여서 센다. 계속 느리면 금세 따라간다
      const felt = Math.min(ms, average * 4);
      average += (felt - average) * Math.min(.5, felt / 330);
      sinceCheck += ms;
      age += ms;
      if (sinceCheck < CHECK_MS) return false;
      const before = ratio, was = level;
      steady = average < 17.8 ? steady + sinceCheck : 0;
      calm = average < 17.8 ? calm + sinceCheck : 0;
      heavy = average > 19.5 ? heavy + 1 : 0;              // 1초 간격으로 두 번 이어서 느려야 낮춘다
      if (!level && ceiling < cap && calm >= wait) { ceiling = Math.min(cap, ceiling + STEP); calm = 0; }
      sinceCheck = 0;
      slow = auto && level < 2 && ratio <= 1 && age > SETTLE_MS && average > 24 ? slow + 1 : 0;
      if (slow >= SLOW_CHECKS) setLight(level + 1);
      else if ((heavy > 1 || average > 33) && ratio > 1) {
        ratio = Math.max(1, ratio - (average > 33 ? STEP * 2 : STEP));
        // 올려 보자마자 느려진 단계는 이 기기에 무리다. 다시 시도하지 않는다.
        if (raised) { ceiling = ratio; wait = Math.min(wait * 2, 480_000); }
        raised = false; heavy = calm = 0;
      } else if (steady >= STEADY_MS && ratio < ceiling) {
        ratio = Math.min(ceiling, ratio + STEP);
        steady = 0;
        raised = true;
      } else if (steady >= STEADY_MS) raised = false;
      return ratio !== before || level !== was;
    }
  };
}
