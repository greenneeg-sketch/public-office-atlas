// 기기 속도에 맞춰 화소와 그림자 주기를 고른다. three를 쓰지 않아 node에서 시험한다.
const CHECK_MS = 1000;                  // 장면 수가 아니라 시간으로 재야 느린 기기도 빨리 낮춘다
const STEADY_MS = 6000;                 // 이만큼 계속 부드러우면 한 단계 올려 본다
const STEP = .25;

export function createPace(cap) {
  let ratio = cap, ceiling = cap, average = 16.7, sinceCheck = 0, steady = 0, raised = false;
  return {
    get ratio() { return ratio; },
    get shadowEvery() { return average > 24 ? 4 : 2; },
    // 한 장면에 걸린 시간(ms)을 알린다. 화소를 바꿔야 하면 true.
    tick(ms) {
      if (!(ms > 0 && ms < 250)) return false;
      average += (ms - average) * Math.min(.5, ms / 330);
      sinceCheck += ms;
      if (sinceCheck < CHECK_MS) return false;
      const before = ratio;
      steady = average < 17.8 ? steady + sinceCheck : 0;
      sinceCheck = 0;
      if (average > 19.5 && ratio > 1) {
        ratio = Math.max(1, ratio - (average > 33 ? STEP * 2 : STEP));
        // 올려 보자마자 느려진 단계는 이 기기에 무리다. 다시 시도하지 않는다.
        if (raised) ceiling = ratio;
        raised = false;
      } else if (steady >= STEADY_MS && ratio < ceiling) {
        ratio = Math.min(ceiling, ratio + STEP);
        steady = 0;
        raised = true;
      } else if (steady >= STEADY_MS) raised = false;
      return ratio !== before;
    }
  };
}
