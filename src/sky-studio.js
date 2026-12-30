import { footage } from './seasons.js?v=1';
import * as THREE from 'three';
import { createHologramShow } from './hologram-show.js?v=rides';
import { createControlRoom } from './control-room.js?v=hand';
import { createLivePanels } from './live-panels.js';
import { guests, screenWall, studio } from './sky-plan.js?v=relay';

// 하늘섬 사옥 1층의 뉴스 스튜디오. 모형은 scripts/blender/sky_studio.py, 벽 계산은 sky-plan.js.
// 휘어진 LED 벽의 그림은 여기서 직접 그린다. 바닥과 테이블은 거울 카메라 없이 LED 벽을 계산으로 비춘다.
const font = '"Apple SD Gothic Neo","Noto Sans KR",sans-serif';
export const stageUniforms = { ledFrom: { value: null }, ledTo: { value: null }, ledMix: { value: 0 } };
export const stageDeclare = 'uniform sampler2D ledFrom, ledTo; uniform float ledMix;';
const num = value => value.toFixed(4);
export const stageLight = `
  if (planTurn.y > .5) {
    vec3 eye = (toPlan * vec4(cameraPosition, 1.0)).xyz, way = normalize(planAt - eye); way.y = -way.y;
    vec2 off = planAt.xz - vec2(${num(screenWall.u)}, ${num(screenWall.w)});
    float a = max(1e-4, dot(way.xz, way.xz)), b = dot(off, way.xz), c = dot(off, off) - ${num(screenWall.r ** 2)};
    float go = (-b + sqrt(max(0.0, b * b - a * c))) / a, high = planAt.y + go * way.y;
    vec2 hit = off + go * way.xz;
    float turn = atan(hit.y, hit.x); if (turn < 0.0) turn += 6.28319;
    vec2 at = vec2((turn - ${num(screenWall.from)}) / ${num(screenWall.to - screenWall.from)}, (high - ${num(screenWall.low)}) / ${num(screenWall.high - screenWall.low)});
    float seen = smoothstep(-.01, .02, at.x) * smoothstep(1.01, .98, at.x) * smoothstep(-.03, .03, at.y) * smoothstep(1.04, .97, at.y);
    vec3 glow = mix(texture2D(ledFrom, clamp(at, 0.0, 1.0), 2.2).rgb, texture2D(ledTo, clamp(at, 0.0, 1.0), 2.2).rgb, ledMix);
    float rim = pow(1.0 - clamp(way.y, 0.0, 1.0), 3.0);
    outgoingLight = outgoingLight * .9 + (glow * seen + vec3(.10, .19, .38) * smoothstep(1.02, 1.08, at.y) * smoothstep(1.24, 1.14, at.y) * smoothstep(-.01, .02, at.x) * smoothstep(1.01, .98, at.x)) * (.16 + .62 * rim);
  }`;

function eight(ink, x, y, size, tone) {
  ink.strokeStyle = tone; ink.lineWidth = size * .115;
  ink.beginPath(); ink.arc(x, y - size * .225, size * .185, 0, Math.PI * 2); ink.stroke();
  ink.beginPath(); ink.arc(x, y + size * .195, size * .245, 0, Math.PI * 2); ink.stroke();
}
function title(ink, w, h) {
  const back = ink.createLinearGradient(0, 0, w, h * .6);
  back.addColorStop(0, '#0d1018'); back.addColorStop(.42, '#141a30'); back.addColorStop(.78, '#1c3f96'); back.addColorStop(1, '#1d7fa6');
  ink.fillStyle = back; ink.fillRect(0, 0, w, h);
  const shade = ink.createLinearGradient(0, 0, 0, h);
  shade.addColorStop(0, 'rgba(5,8,18,.55)'); shade.addColorStop(.6, 'rgba(5,8,18,0)');
  ink.fillStyle = shade; ink.fillRect(0, 0, w, h);
  eight(ink, w * .5, h * .5, h * .88, '#b4b9c4');
}
// 노을 진 강가의 도심: 정해진 순서의 난수로 그려 늘 같은 모습이다
function dusk(ink, w, h) {
  let seed = 7;
  const chance = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const sky = ink.createLinearGradient(0, 0, 0, h * .72);
  sky.addColorStop(0, '#4b4768'); sky.addColorStop(.4, '#94697f'); sky.addColorStop(.78, '#d39372'); sky.addColorStop(1, '#a87a72');
  ink.fillStyle = sky; ink.fillRect(0, 0, w, h);
  ink.filter = 'blur(7px)';
  for (let i = 0; i < 44; i++) {
    ink.fillStyle = `rgba(${i % 2 ? '255,190,165' : '74,62,102'},.16)`;
    ink.beginPath(); ink.ellipse(chance() * w, h * chance() * .52, 160 + chance() * 380, 4 + chance() * 11, (chance() - .5) * .05, 0, 7); ink.fill();
  }
  ink.filter = 'none';
  ink.fillStyle = '#4c4560'; ink.beginPath(); ink.moveTo(0, h);
  for (let x = 0; x <= w; x += 16) ink.lineTo(x, h * (.60 - .05 * Math.sin(x * .006) - .03 * Math.sin(x * .017 + 1) - .012 * Math.sin(x * .05)));
  ink.lineTo(w, h); ink.fill();
  const tower = (x, wide, tall, tone, cell, bright, crown) => {
    const top = h - tall, slope = crown * wide * .35;
    const face = ink.createLinearGradient(x, 0, x + wide, 0); face.addColorStop(0, tone[0]); face.addColorStop(.62, tone[0]); face.addColorStop(.64, tone[1]); face.addColorStop(1, tone[1]);
    ink.fillStyle = face; ink.beginPath(); ink.moveTo(x, h); ink.lineTo(x, top + Math.max(0, slope)); ink.lineTo(x + wide, top + Math.max(0, -slope)); ink.lineTo(x + wide, h); ink.fill();
    for (let row = top + Math.abs(slope) + cell * 2; row < h; row += cell * 2) {
      const busy = chance() ** 1.6;                                                         // 불 켜진 층과 꺼진 층
      for (let q = x + cell; q < x + wide - cell * 1.5;) {
        const run = cell * (1 + Math.floor(chance() * 5));
        if (chance() < .10 + busy * .75) {
          ink.fillStyle = ['#ffe3b6', '#e6eeff', '#ffcf95', '#b7cbf2'][Math.floor(chance() * 4)]; ink.globalAlpha = bright * (.25 + chance() * .7);
          ink.fillRect(q, row, Math.min(run, x + wide - cell - q), cell * .95);
        }
        q += run + cell * .5;
      }
    }
    ink.globalAlpha = 1;
  };
  for (let x = -20; x < w; x += 22 + chance() * 30) tower(x, 24 + chance() * 34, h * (.34 + chance() * .14), ['#3d3c5a', '#34344f'], 2, .5, 0);
  ink.fillStyle = 'rgba(190,130,120,.16)'; ink.fillRect(0, h * .5, w, h * .5);
  for (let x = -20; x < w; x += 60 + chance() * 90) tower(x, 50 + chance() * 60, h * (.34 + chance() * .26), ['#20264a', '#181d3b'], 3, .75, chance() < .3 ? chance() - .5 : 0);
  for (const [at, wide, tall, crown] of [[.02, 170, .66, .5], [.17, 120, .52, 0], [.27, 210, .93, 0], [.385, 110, .60, -.6], [.53, 130, .55, .4], [.635, 230, .88, .25], [.77, 120, .64, 0], [.86, 200, .97, 0], [.96, 130, .58, -.5]]) {
    tower(at * w, wide, h * tall, ['#0f1733', '#0a1026'], 4, .95, crown);
    if (tall > .85) for (let k = 0; k < 5; k++) {                                          // 불 밝힌 세로 골조
      ink.strokeStyle = 'rgba(255,214,160,.75)'; ink.lineWidth = 3; ink.beginPath();
      ink.moveTo(at * w + wide * (.08 + k * .12), h * (1 - tall) + wide * .1); ink.lineTo(at * w + wide * (.12 + k * .11), h); ink.stroke();
    }
  }
}

// 현장 연결 화면: 이 지도의 국회 앞을 찍은 그림(suite-footage.webp의 첫 칸)
function field(ink, w, h, picture) {
  const back = ink.createLinearGradient(0, 0, w, 0);
  back.addColorStop(0, '#0a1428'); back.addColorStop(.5, '#123a78'); back.addColorStop(1, '#0a1428');
  ink.fillStyle = back; ink.fillRect(0, 0, w, h);
  ink.fillStyle = 'rgba(120,190,255,.10)'; for (let x = 0; x < w; x += 64) ink.fillRect(x, 0, 2, h);
  for (const x of [w * .16, w * .5, w * .84]) {
    const wide = h * 1.42, high = wide * 9 / 16, y = h * .09;
    ink.fillStyle = '#7fc4ff'; ink.fillRect(x - wide / 2 - 4, y - 4, wide + 8, high + 8);
    if (picture) ink.drawImage(picture, 0, 0, picture.width / 4, picture.height / 2, x - wide / 2, y, wide, high); else { ink.fillStyle = '#1b2c48'; ink.fillRect(x - wide / 2, y, wide, high); }
  }
}

export function createSkyStudio({ sheet, plate, toPlan }) {
  let picture = null;                                        // 간판 글꼴이 늦게 와 다시 칠할 때도 남아 있어야 한다
  const link = sheet(2560, 512, (ink, w, h) => field(ink, w, h, picture)), scenes = [sheet(2560, 512, title), sheet(2560, 512, dusk), link];
  const show = createHologramShow({ toPlan });
  let filmed = false;
  const film = () => {
    if (filmed) return;
    filmed = true;
    const file = new Image();
    file.onload = () => { picture = file; const { image } = link; field(image.getContext('2d'), image.width, image.height, picture); link.needsUpdate = true; };
    file.src = new URL(footage('suite'), import.meta.url).href;
  };
  stageUniforms.ledFrom.value = scenes[0]; stageUniforms.ledTo.value = scenes[0];
  const group = new THREE.Group();
  group.add(show.group);
  const height = screenWall.high - screenWall.low, span = screenWall.to - screenWall.from;
  const led = new THREE.Mesh(new THREE.CylinderGeometry(screenWall.r, screenWall.r, height, 64, 1, true, Math.PI / 2 - screenWall.to, span),
    new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: stageUniforms,
      vertexShader: 'varying vec2 at; void main() { at = vec2(1.0 - uv.x, uv.y); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform sampler2D ledFrom, ledTo; uniform float ledMix; varying vec2 at;
        void main() { gl_FragColor = vec4(mix(texture2D(ledFrom, at).rgb, texture2D(ledTo, at).rgb, ledMix), 1.0);
        #include <colorspace_fragment>
        }` }));
  led.position.set(screenWall.u, (screenWall.high + screenWall.low) / 2, screenWall.w);
  group.add(led);
  const monitor = sheet(512, 288, (ink, w, h) => {
    title(ink, w, h);
    ink.fillStyle = 'rgba(0,0,0,.45)'; ink.fillRect(0, h - 52, w, 52);
    ink.fillStyle = '#fff'; ink.font = `700 28px ${font}`; ink.textAlign = 'center'; ink.fillText('하늘섬 뉴스 스튜디오', w / 2, h - 17);
  });
  const add = (...args) => { const sign = plate(...args); group.add(sign); return sign; };
  for (const x of [3, 8.6]) {
    const yaw = Math.PI + (x < studio.u ? .35 : -.35), screen = add(monitor, .80, .44, x + Math.sin(yaw) * .034, .465, 2.1 + Math.cos(yaw) * .034, yaw, false);
    screen.rotation.order = 'YXZ'; screen.rotation.x = -.16;
  }
  add(sheet(1024, 560, (ink, w, h) => {
    const back = ink.createLinearGradient(0, 0, w, h); back.addColorStop(0, '#0b2350'); back.addColorStop(1, '#0f5a9c');
    ink.fillStyle = back; ink.fillRect(0, 0, w, h);
    ink.fillStyle = '#fff'; ink.font = `700 74px ${font}`; ink.fillText('뉴스 스튜디오', 64, 140);
    ink.font = `500 42px ${font}`; ink.fillStyle = '#d6e8ff';
    ['LED 벽과 앵커 테이블은', '방송 화면을 참고해 만들었습니다.', '방과 장비의 배치는 상상이며', '실제 스튜디오와 다릅니다.'].forEach((line, i) => ink.fillText(line, 64, 240 + i * 72));
  }), 2.0, 1.09, 10.452, 1.2, 2.6, -Math.PI / 2, false);
  add(sheet(720, 280, (ink, w, h) => {
    ink.fillStyle = '#10151a'; ink.fillRect(0, 0, w, h);
    ink.fillStyle = '#fff'; ink.textBaseline = 'middle'; ink.textAlign = 'center'; ink.font = `700 92px ${font}`; ink.fillText('뉴스 스튜디오', w / 2, h / 2);
  }), .72, .28, .684, 1.8, 5.47, -Math.PI / 2, false);
  add(sheet(300, 260, (ink, w, h) => {
    ink.clearRect(0, 0, w, h);
    ink.fillStyle = '#fff'; ink.textBaseline = 'middle'; ink.textAlign = 'center'; ink.font = `800 78px ${font}`; ink.fillText('ON', w / 2, h * .32); ink.fillText('AIR', w / 2, h * .70);
  }), .28, .24, .676, 1.8, 6.01, -Math.PI / 2, false);

  const lamp = new THREE.MeshBasicMaterial({ color: 0x4a1512 }), red = new THREE.Color(0xff2b1f), off = new THREE.Color(0x4a1512);
  const control = createControlRoom({ lampOn: red, lampOff: new THREE.MeshBasicMaterial({ color: 0x4a1512 }) }), panels = createLivePanels();
  group.add(control.group, panels.group);
  let air = false;
  return {
    group, lamp, show, control,
    get air() { return air; },
    set air(on) { air = on; lamp.color.copy(on ? red : off); },
    // 두 그림을 14초마다 천천히 바꾼다. 방송 중에는 노을 진 도심에, 현장을 연결하면 국회 앞 화면에 머문다.
    update(time, dt, still, scene) {
      film();
      const now = show.update(time, dt, { still, air, ...scene });
      guests.host = show.host; guests.robots = control.robots;
      const more = { ...scene, still, air, weather: show.weather };
      panels.update(now, more); control.update(time, dt, now, more);
      const goal = scenes[now.name === 'link' && now.reporter > .02 ? 2 : air ? 1 : still || now.land > .02 ? 0 : Math.floor(time / 14) % 2], { ledFrom, ledTo, ledMix } = stageUniforms;
      if (ledMix.value === 0 && goal !== ledFrom.value) ledTo.value = goal;
      if (ledTo.value === ledFrom.value) return;
      ledMix.value = Math.min(1, ledMix.value + dt / 1.2);
      if (ledMix.value === 1) { ledFrom.value = ledTo.value; ledMix.value = 0; }
    }
  };
}
