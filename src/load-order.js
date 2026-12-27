// 모형을 받는 순서. 앞줄일수록 먼저 받고, 적지 않은 것은 맨 뒤다.
const order = [
  ['prosecution', 'police', 'supreme', 'assembly', 'nkcabinet', 'constitutional', 'whitehouse', 'bluehouse'],
  ['mountains', 'rushmore', 'trees', 'bridges', 'ground'],
  ['christmas', 'shore', 'riverside', 'street'],
  ['park', 'bosingak', 'entrances', 'props', 'reporters', 'press-van']
];
export function loadRank(file) {
  const rank = order.findIndex(row => row.includes(file.replace('.glb', '')));
  return rank < 0 ? order.length : rank;
}

// 한 번에 limit개까지, 순위가 앞선 일부터 한다. 같은 순위는 부탁한 순서대로 한다.
export function createQueue(limit) {
  const waiting = [];
  let running = 0, planned = false;
  function next() {
    planned = false;
    while (running < limit && waiting.length) {
      const first = waiting.reduce((best, job) => job.rank < best.rank ? job : best);
      waiting.splice(waiting.indexOf(first), 1);
      running++;
      first.work().then(first.resolve, first.reject).finally(() => { running--; next(); });
    }
  }
  return (rank, work) => new Promise((resolve, reject) => {
    waiting.push({ rank, work, resolve, reject });
    // 지도가 모든 모형을 부탁한 뒤에 순서를 정한다.
    if (!planned) { planned = true; setTimeout(next, 0); }
  });
}

// 휴대폰에서는 받다가 한 번쯤 끊긴다. 세 번까지 다시 받는다. work에는 몇 번째 다시 받기인지(처음은 0) 알려 준다.
const pauses = [600, 2000, 5000];
export async function persist(work, wait = ms => new Promise(resolve => setTimeout(resolve, ms))) {
  for (let again = 0; ; again++) {
    try { return await work(again); } catch (error) {
      if (again >= pauses.length) throw error;
      await wait(pauses[again]);
    }
  }
}
