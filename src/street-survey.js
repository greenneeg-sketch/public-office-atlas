// 땅을 재는 일은 오래 걸린다. 잘게 나눠 한가할 때 미리 해 두고, 모형이 그대로면 다시 재지 않는다.
// prepare()는 지금 모형의 { mark, steps }를 돌려준다. mark는 모형의 자리를 적은 숫자들, steps는 조금씩 재는 제너레이터이고 끝날 때 새 땅으로 바꾼다.
const same = (a, b) => Boolean(a && b) && a.length === b.length && a.every((value, i) => Math.abs(value - b[i]) < .02);

export function createSurvey(prepare, clock = () => performance.now()) {
  let done = null, job = null, seen = null;
  // 잰 뒤로 모형이 바뀌었으면 새로 잴 준비를 한다. calm이면 지난번에 보았을 때와도 같아야(모형을 다 받아야) 시작한다.
  function check(calm = false) {
    const plan = prepare();
    const settled = same(plan.mark, seen);
    seen = plan.mark;
    if (same(plan.mark, done)) job = null;
    else if (!same(plan.mark, job?.mark)) job = calm && !settled ? null : plan;
  }
  // ms만큼만 재고, 다 쟀으면 true
  function work(ms) {
    const until = clock() + ms;
    while (job) {
      if (job.steps.next().done) { done = job.mark; job = null; return true; }
      if (clock() >= until) break;
    }
    return false;
  }
  return {
    check, work,
    get pending() { return Boolean(job); },
    get ready() { return Boolean(done); },
    // 지금 당장 필요할 때: 바뀐 것이 없으면 바로 돌아오고, 재던 중이면 남은 만큼만 잰다
    finish() { check(); if (job) work(Infinity); }
  };
}
