// 거북선 해전 계산. 화면과 떼어 두어 따로 시험한다. 높이 y는 물 위에서 잰다.
// ship은 boat-motion.js의 배, water는 { blocked(x, z) }이다. 거북선은 가라앉지 않는다.
export const arms = { reload: 1.5, breath: 1.15, breathRest: .7, breathReach: 4.6, openSea: 36 };
const gravity = 6, ballPace = 10.5, foePace = 3.1;
const bend = angle => Math.atan2(Math.sin(angle), Math.cos(angle));
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
// 배 방향으로 본 자리: [오른쪽·왼쪽, 앞]
function seen(from, x, z) {
  const sin = Math.sin(from.yaw), cos = Math.cos(from.yaw), dx = x - from.x, dz = z - from.z;
  return [dx * cos - dz * sin, dx * sin + dz * cos];
}
const inside = (from, x, z, wide, long) => { const [side, ahead] = seen(from, x, z); return Math.abs(side) < wide && Math.abs(ahead) < long; };

export function createBattle(random = Math.random) {
  const foes = [], balls = [];
  let wave = 0, sunk = 0, rest = 2.5, loading = 0, breathLeft = 0, breathWait = 0, ramWait = 0, queue = [];
  const afloat = () => foes.filter(foe => !foe.sinking);

  // from에서 (x, z)에 떨어지도록 쏜다
  function shoot(from, x, z, owner) {
    const range = Math.max(.5, Math.hypot(x - from.x, z - from.z)), flight = range / ballPace;
    balls.push({ x: from.x, y: from.y, z: from.z, owner, vx: (x - from.x) / flight, vz: (z - from.z) / flight,
      vy: gravity * flight / 2 + (.15 - from.y) / flight });
    queue.push({ type: 'cannon', x: from.x, y: from.y, z: from.z, dx: (x - from.x) / range, dz: (z - from.z) / range, owner });
  }
  function hurt(foe, amount) {
    if (foe.sinking) return;
    foe.strength -= amount;
    if (foe.strength > 0) return;
    foe.sinking = .001;
    sunk++;
    queue.push({ type: 'sink', x: foe.x, z: foe.z });
  }

  function muster(ship, water) {
    wave++;
    const count = Math.min(5, 1 + wave), start = foes.length;
    for (let attempt = 0; attempt < 160 && foes.length - start < count; attempt++) {
      // 뱃머리 앞쪽에서 나타난다. 자리가 없으면 점점 넓게 찾는다.
      const angle = ship.yaw + (random() - .5) * (1.6 + attempt * .05), away = 16 + random() * 7;
      const x = ship.x + Math.sin(angle) * away, z = ship.z + Math.cos(angle) * away;
      if (Math.hypot(x, z) < arms.openSea - 2 || foes.some(foe => Math.hypot(foe.x - x, foe.z - z) < 3)) continue;
      if ([0, 1, 2, 3].some(i => water.blocked(x + Math.sin(i * 1.571) * 1.2, z + Math.cos(i * 1.571) * 1.2))) continue;
      foes.push({ x, z, yaw: angle + Math.PI, speed: foePace, strength: 3, burning: 0, sinking: 0,
        reload: 2.5 + random() * 3, side: random() < .5 ? -1 : 1 });
    }
    if (foes.length > start) queue.push({ type: 'wave', wave, count: foes.length - start });
    else wave--;
  }

  function steer(foe, ship, water, dt) {
    const dx = ship.x - foe.x, dz = ship.z - foe.z, gap = Math.hypot(dx, dz);
    // 다가오다가 가까워지면 옆구리를 보이며 맴돈다. 섬 쪽으로는 가지 않는다.
    let wish = Math.atan2(dx, dz) + foe.side * 1.45 * clamp((9.5 - gap) / 3.5, 0, 1.15);
    if (Math.hypot(foe.x, foe.z) < arms.openSea - 2) wish = Math.atan2(foe.x, foe.z);
    for (const other of foes) if (other !== foe && Math.hypot(other.x - foe.x, other.z - foe.z) < 2.6)
      wish += bend(Math.atan2(foe.x - other.x, foe.z - other.z) - wish) * .5;
    foe.yaw += clamp(bend(wish - foe.yaw), -.85 * dt, .85 * dt);
    const goal = foePace * (gap > 12 ? 1.35 : 1);
    foe.speed += clamp(goal - foe.speed, -2 * dt, 2 * dt);
    const x = foe.x + Math.sin(foe.yaw) * foe.speed * dt, z = foe.z + Math.cos(foe.yaw) * foe.speed * dt;
    if (water.blocked(x + Math.sin(foe.yaw), z + Math.cos(foe.yaw))) { foe.yaw += 1.4 * dt; foe.speed *= .9; }
    else { foe.x = x; foe.z = z; }
    foe.reload -= dt;
    if (foe.reload <= 0 && gap < 11 && gap > 1.6) {
      foe.reload = 3.2 + random() * 2.4;
      const flight = gap / ballPace, stray = () => (random() - .5) * 2.6;
      shoot({ x: foe.x, y: .3, z: foe.z }, ship.x + Math.sin(ship.yaw) * ship.speed * flight + stray(),
        ship.z + Math.cos(ship.yaw) * ship.speed * flight + stray(), 'foe');
    }
  }

  return {
    foes, balls,
    get sunk() { return sunk; },
    get wave() { return wave; },
    get left() { return afloat().length; },
    get breathing() { return breathLeft > 0; },
    get loading() { return Math.max(0, loading / arms.reload); },
    // 양옆 대포를 함께 쏜다. 옆쪽에 적선이 있으면 그리로 겨눈다.
    fire(ship) {
      if (loading > 0) return false;
      loading = arms.reload;
      const sin = Math.sin(ship.yaw), cos = Math.cos(ship.yaw);
      for (const side of [-1, 1]) {
        let mark = null, nearest = 11.5;
        for (const foe of afloat()) {
          const [across, ahead] = seen(ship, foe.x, foe.z), gap = Math.hypot(across, ahead);
          if (across * side > 0 && Math.abs(ahead) < across * side * .85 + .6 && gap < nearest) { nearest = gap; mark = foe; }
        }
        for (const [i, along] of [-.43, -.05, .33].entries()) {
          const from = { x: ship.x + side * .36 * cos + along * sin, y: .12, z: ship.z - side * .36 * sin + along * cos };
          const flight = nearest / ballPace, spread = (i - 1) * .5;
          if (mark) shoot(from, mark.x + Math.sin(mark.yaw) * (mark.speed * flight + spread), mark.z + Math.cos(mark.yaw) * (mark.speed * flight + spread), 'ship');
          else shoot(from, from.x + side * 7.5 * cos + spread * sin, from.z - side * 7.5 * sin + spread * cos, 'ship');
        }
      }
      return true;
    },
    breathe() {
      if (breathWait > 0) return false;
      breathLeft = arms.breath;
      breathWait = arms.breath + arms.breathRest;
      return true;
    },
    update(dt, ship, water) {
      loading = Math.max(0, loading - dt);
      breathLeft = Math.max(0, breathLeft - dt);
      breathWait = Math.max(0, breathWait - dt);
      ramWait = Math.max(0, ramWait - dt);

      if (!foes.length && Math.hypot(ship.x, ship.z) > arms.openSea) {
        rest -= dt;
        if (rest <= 0) muster(ship, water);
      } else if (afloat().length && afloat().every(foe => Math.hypot(foe.x - ship.x, foe.z - ship.z) > 42)) {
        foes.length = balls.length = 0;
        wave = Math.max(0, wave - 1);
        rest = 5;
        queue.push({ type: 'escaped' });
      }

      for (const foe of foes) {
        if (foe.sinking) { foe.sinking += dt; foe.speed *= Math.exp(-dt); foe.burning = Math.max(0, foe.burning - dt); continue; }
        steer(foe, ship, water, dt);
        const [across, ahead] = seen(ship, foe.x, foe.z), gap = Math.hypot(across, ahead);
        if (breathLeft > 0 && ahead > .4 && gap < arms.breathReach + .8 && Math.abs(across) < .55 + ahead * .3) {
          foe.burning = 3;
          hurt(foe, 1.7 * dt);
        }
        if (foe.burning > 0) { foe.burning -= dt; hurt(foe, .3 * dt); }
        // 뱃머리로 들이받기(충파). 겹치면 밀어낸다.
        const reach = 1.05 + .55 * Math.abs(ahead) / (gap || 1);
        if (gap < reach) {
          if (ship.speed > 5.5 && ahead > 0 && ramWait <= 0) {
            ramWait = .8;
            queue.push({ type: 'ram', x: (ship.x + foe.x) / 2, z: (ship.z + foe.z) / 2 });
            hurt(foe, ship.speed > 8.5 ? 3 : 1.5);
            ship.speed *= .55;
            ship.bumped = 1;
          }
          const dx = gap ? (foe.x - ship.x) / gap : 1, dz = gap ? (foe.z - ship.z) / gap : 0;
          foe.x = ship.x + dx * reach; foe.z = ship.z + dz * reach;
        }
      }

      for (let i = balls.length - 1; i >= 0; i--) {
        const ball = balls[i];
        ball.vy -= gravity * dt;
        ball.x += ball.vx * dt; ball.y += ball.vy * dt; ball.z += ball.vz * dt;
        const foe = ball.owner === 'ship' && ball.y < .55 && foes.find(foe => !foe.sinking && inside(foe, ball.x, ball.z, .45, 1.1));
        if (foe) {
          queue.push({ type: 'hit', x: ball.x, y: Math.max(.1, ball.y), z: ball.z });
          hurt(foe, 1);
        } else if (ball.owner === 'foe' && ball.y < .3 && inside(ship, ball.x, ball.z, .36, .95)) {
          queue.push({ type: 'struck', x: ball.x, y: Math.max(.15, ball.y), z: ball.z });
          ship.bumped = .8;
          ship.speed *= .85;
        } else if (ball.y < 0) queue.push({ type: 'splash', x: ball.x, z: ball.z });
        else continue;
        balls.splice(i, 1);
      }

      const before = foes.length;
      for (let i = foes.length - 1; i >= 0; i--) if (foes[i].sinking > 4.5) foes.splice(i, 1);
      if (before && !foes.length) { rest = 9; queue.push({ type: 'won', wave }); }
      const events = queue;
      queue = [];
      return events;
    }
  };
}
