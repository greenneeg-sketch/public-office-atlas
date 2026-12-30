import * as THREE from 'three';
import { blurPower, clampLens, cropView, filmFrame, filmSize, lensFov, lensRange, lensToSlider, sliderToLens, stops, tapeTime, videoSize } from './film-lens.js';
import { createFilmFocus } from './film-focus.js';
import { longestTape, recordingWay, shutterSound, signPicture, startTape } from './film-tape.js?v=first';

const metres = 2;                 // 지도 1은 사람 키로 재면 2m쯤이다
const heights = { min: .4, start: 1.65, max: 3.6 };
const { clamp, lerp, smoothstep, degToRad, radToDeg } = THREE.MathUtils;

/** 촬영 기자의 카메라를 들여다보는 화면. 사진과 동영상을 찍는다. */
export function createFilmMode({ renderer, scene, small, reducedMotion, screenSize, startView, faces, leave }) {
  const find = id => document.querySelector(id);
  const root = find('#film'), trigger = find('#film-trigger'), frameBox = find('#film-frame'), ring = find('#film-ring');
  const shutter = find('#film-shutter'), clockBox = find('#film-clock'), flash = find('#film-flash'), note = find('#film-note');
  const zoomBar = find('#film-zoom'), stopBar = find('#film-stop'), heightBar = find('#film-height');
  const blurButton = find('#film-blur'), markButton = find('#film-mark'), result = find('#film-result');
  const shapes = [...root.querySelectorAll('[data-shape]')], modes = [...trigger.querySelectorAll('[data-mode]')];
  const lens = new THREE.PerspectiveCamera(50, 1, .05, 450), focus = createFilmFocus(renderer, small);
  const eye = new THREE.Vector3(), facing = new THREE.Quaternion(), fromPlace = new THREE.Vector3(), fromFacing = new THREE.Quaternion();
  const turn = new THREE.Euler(0, 0, 0, 'YXZ'), aim = new THREE.Vector2();
  let range = heights;
  let on = false, shape = 'wide', mode = 'photo', mm = lensRange.start, stop = 0, tall = heights.start, blurred = false, signed = true;
  let frame = null, frameKey = '', glide = 1, fromFov = 50, wanted = false, tape = null, dt = 0, aimed = null, noteTimer, ringTimer, shown = null;

  const frameAspect = () => frame.width / frame.height;
  // 렌즈 수치는 틀 안쪽 기준이다. 화면 전체의 화각은 틀이 차지하는 만큼 넓다.
  const screenFov = () => radToDeg(2 * Math.atan(Math.tan(degToRad(lensFov(mm, frameAspect()) / 2)) * screenSize().height / frame.height));

  function say(text) {
    note.textContent = text;
    clearTimeout(noteTimer);
    if (text) noteTimer = setTimeout(() => { note.textContent = ''; }, 3600);
  }
  function setLens(value) {
    mm = clampLens(value);
    zoomBar.value = lensToSlider(mm);
    zoomBar.setAttribute('aria-valuetext', `${Math.round(mm)}mm`);
    find('#film-mm').textContent = `${Math.round(mm)}mm`;
  }
  function setStop(index) {
    stop = clamp(Math.round(index), 0, stops.length - 1);
    stopBar.value = stops.length - 1 - stop;   // 오른쪽으로 밀수록 더 흐려진다
    stopBar.setAttribute('aria-valuetext', `f/${stops[stop]}`);
    find('#film-f').textContent = `f/${stops[stop]}`;
  }
  function setHeight(value) {
    tall = clamp(value, range.min, range.max);
    heightBar.value = tall;
    heightBar.setAttribute('aria-valuetext', `${tall.toFixed(1)}미터`);
    find('#film-tall').textContent = `${tall.toFixed(1)}m`;
  }
  function setShape(next) {
    shape = next;
    for (const button of shapes) button.setAttribute('aria-pressed', String(button.dataset.shape === shape));
    aimed = null;
    frameKey = '';
  }
  function setMode(next) {
    if (next === 'video' && !recordingWay()) return say('이 브라우저는 화면 녹화를 지원하지 않습니다');
    mode = next;
    for (const button of modes) button.setAttribute('aria-pressed', String(button.dataset.mode === mode));
    shutter.dataset.mode = mode;
    shutter.setAttribute('aria-label', mode === 'video' ? '녹화 시작' : '사진 찍기');
  }
  function setBlur(next) {
    blurred = next;
    blurButton.setAttribute('aria-pressed', String(blurred));
    find('#film-stop-row').hidden = !blurred;
    frameKey = '';
    if (!blurred) focus.rest();
  }
  function layout() {
    const { width, height } = screenSize(), key = `${width} ${height} ${shape} ${blurred}`;
    if (key === frameKey) return;
    if (tape) { stopTape(); return; }   // 화면을 돌리면 틀이 달라지므로 거기까지 저장한다
    frameKey = key;
    const top = find('#film-top').getBoundingClientRect().bottom + 10;
    const bottom = height - Math.min(find('#film-lens').getBoundingClientRect().top, trigger.getBoundingClientRect().top) + 10;
    frame = filmFrame(width, height, shape, { top, bottom: Math.min(bottom, height * .4) });
    frameBox.hidden = shape === 'full';
    // 휴대폰 세로에서 가로 사진을 찍을 때는 높이 막대가 틀을 가리지 않게 틀 아래에 둔다.
    const side = find('#film-side'), room = height - bottom - frame.y - frame.height;
    const below = shape !== 'full' && frame.x + frame.width > width - 60 && room >= 130;
    side.classList.toggle('below', below);
    side.style.top = below ? `${frame.y + frame.height + 10}px` : '';
    if (below) side.style.setProperty('--side', `${Math.min(230, room - 10)}px`);
    else side.style.removeProperty('--side');
    Object.assign(frameBox.style, { left: `${frame.x}px`, top: `${frame.y}px`, width: `${frame.width}px`, height: `${frame.height}px` });
  }
  // 초점 자리: 손으로 누른 곳, 없으면 틀 안에서 가운데에 가까운 얼굴, 얼굴도 없으면 한가운데
  function focusSpot({ width, height }) {
    if (aimed) return aimed;
    const middle = { x: frame.x + frame.width / 2, y: frame.y + frame.height / 2 };
    let best = middle, nearest = Infinity;
    for (const face of faces()) {
      const far = face.distanceTo(lens.position);
      face.project(lens);
      const x = (face.x + 1) / 2 * width, y = (1 - face.y) / 2 * height;
      if (face.z > 1 || far > 9 || x < frame.x || x > frame.x + frame.width || y < frame.y || y > frame.y + frame.height) continue;
      const off = Math.hypot(x - middle.x, y - middle.y) / frame.height + far * .12;
      if (off < nearest) { nearest = off; best = { x, y }; }
    }
    return best;
  }
  function draw(still = false) {
    if (!blurred) return renderer.render(scene, lens);
    if (!still) {
      const screen = screenSize(), at = focusSpot(screen);
      aim.set(at.x / screen.width, 1 - at.y / screen.height);
    }
    const high = still ? renderer.getDrawingBufferSize(new THREE.Vector2()).y : frame.height * renderer.getPixelRatio();
    focus.render(scene, lens, { aim, power: blurPower(mm, stops[stop], frameAspect()), mm, high, dt, still });
  }
  function fileName(ending) {
    const stamp = new Date(Date.now() - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 19).replaceAll(':', '-');
    return `공직인물지도-${stamp}.${ending}`;
  }
  function takePhoto() {
    wanted = false;
    const size = filmSize(frame), screen = screenSize(), ratio = renderer.getPixelRatio();
    const view = cropView(frame, size)(screen.width, screen.height);
    const picture = Object.assign(document.createElement('canvas'), size), context = picture.getContext('2d', { alpha: false });
    try {
      lens.setViewOffset(view.fullWidth, view.fullHeight, view.x, view.y, view.width, view.height);
      renderer.setPixelRatio(1);
      renderer.setSize(size.width, size.height, false);
      draw(true);
      context.drawImage(renderer.domElement, 0, 0);
    } finally {
      lens.clearViewOffset();
      renderer.setPixelRatio(ratio);
      renderer.setSize(screen.width, screen.height);
      draw();
    }
    if (signed) signPicture(context, size.width, size.height);
    picture.toBlob(blob => blob ? showResult(blob, 'jpg') : say('사진을 만들지 못했습니다'), 'image/jpeg', .93);
  }
  function startRecording() {
    try {
      tape = startTape({ screen: renderer.domElement, size: videoSize(frame, small), small, signed,
        done: (blob, ending) => showResult(blob, ending), failed: () => say('녹화하지 못했습니다') });
    } catch (error) {
      console.error(error);
      return say('녹화를 시작하지 못했습니다');
    }
    document.body.classList.add('film-rolling');
    shutter.setAttribute('aria-label', '녹화 끝내기');
    clockBox.textContent = tapeTime(0);
    say('');
  }
  function stopTape() {
    const ending = tape;
    tape = null;
    frameKey = '';
    document.body.classList.remove('film-rolling');
    clockBox.textContent = '';
    setMode(mode);
    ending.stop();
  }
  function press() {
    if (!on || result.open || glide < 1) return;
    if (mode === 'video') return tape ? stopTape() : startRecording();
    shutterSound();
    wanted = true;
    if (!reducedMotion.matches) flash.animate([{ opacity: .85 }, { opacity: 0 }], { duration: 320, easing: 'ease-out' });
  }
  function clearResult() {
    if (!shown) return;
    URL.revokeObjectURL(shown.url);
    shown = null;
    find('#film-shown').replaceChildren();
  }
  function showResult(blob, ending) {
    clearResult();
    const video = ending !== 'jpg', name = fileName(ending), url = URL.createObjectURL(blob);
    const file = new File([blob], name, { type: blob.type });
    shown = { url, name, file };
    const view = document.createElement(video ? 'video' : 'img');
    if (video) Object.assign(view, { controls: true, loop: true, muted: true, autoplay: true, playsInline: true });
    else view.alt = '방금 찍은 사진';
    view.src = url;
    find('#film-shown').append(view);
    find('#film-result-title').textContent = video ? '녹화한 동영상' : '찍은 사진';
    find('#film-share').hidden = !navigator.canShare?.({ files: [file] });
    result.showModal();
  }
  find('#film-save').addEventListener('click', () => {
    const link = Object.assign(document.createElement('a'), { href: shown.url, download: shown.name });
    document.body.append(link);
    link.click();
    link.remove();
  });
  find('#film-share').addEventListener('click', async () => {
    try { await navigator.share({ files: [shown.file] }); }
    catch (error) { if (error.name !== 'AbortError') say('공유하지 못했습니다. 저장을 눌러 주세요'); }
  });
  find('#film-again').addEventListener('click', () => result.close());
  result.addEventListener('close', () => { clearResult(); renderer.domElement.focus({ preventScroll: true }); });

  find('#film-walk').addEventListener('click', leave);
  shutter.addEventListener('click', press);
  for (const button of shapes) button.addEventListener('click', () => { if (!tape) setShape(button.dataset.shape); });
  for (const button of modes) button.addEventListener('click', () => { if (!tape) setMode(button.dataset.mode); });
  blurButton.addEventListener('click', () => { if (!tape) setBlur(!blurred); });
  markButton.addEventListener('click', () => {
    if (tape) return;
    signed = !signed;
    markButton.setAttribute('aria-pressed', String(signed));
  });
  zoomBar.addEventListener('input', () => setLens(sliderToLens(+zoomBar.value)));
  stopBar.addEventListener('input', () => setStop(stops.length - 1 - stopBar.value));
  heightBar.addEventListener('input', () => setHeight(+heightBar.value));
  // 막대에 키보드 초점이 남으면 방향키로 걸을 수 없다.
  for (const bar of [zoomBar, stopBar, heightBar]) bar.addEventListener('pointerup', () => bar.blur());

  // 두 손가락으로 벌리면 당겨 찍고, 짧게 누르면 그곳에 초점을 맞춘다.
  const canvas = renderer.domElement, fingers = new Map();
  let pinch = null, tap = null;
  const gap = () => { const [a, b] = fingers.values(); return Math.hypot(a.x - b.x, a.y - b.y) || 1; };
  canvas.addEventListener('pointerdown', event => {
    if (!on) return;
    fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    tap = fingers.size === 1 ? { x: event.clientX, y: event.clientY, at: performance.now() } : null;
    if (fingers.size === 2) pinch = { gap: gap(), mm };
  });
  addEventListener('pointermove', event => {
    if (!fingers.has(event.pointerId)) return;
    fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pinch && fingers.size === 2) setLens(pinch.mm * gap() / pinch.gap);
  });
  for (const type of ['pointerup', 'pointercancel']) addEventListener(type, event => {
    if (!fingers.delete(event.pointerId)) return;
    if (!fingers.size) pinch = null;
    if (!on || !tap || type !== 'pointerup' || performance.now() - tap.at > 450 || Math.hypot(event.clientX - tap.x, event.clientY - tap.y) > 10) return;
    if (!blurred) return say('아웃포커스를 켜면 누른 곳에 초점을 맞춥니다');
    aimed = { x: tap.x, y: tap.y };
    Object.assign(ring.style, { left: `${tap.x}px`, top: `${tap.y}px` });
    ring.classList.add('shown');
    clearTimeout(ringTimer);
    ringTimer = setTimeout(() => ring.classList.remove('shown'), 900);
  });
  canvas.addEventListener('wheel', event => {
    if (!on) return;
    event.preventDefault();
    setLens(mm * Math.exp(-event.deltaY * .0016));
  }, { passive: false });
  document.addEventListener('visibilitychange', () => { if (document.hidden && tape) stopTape(); });

  setLens(mm); setStop(stop); setHeight(tall); setMode(mode); setShape(shape); setBlur(false);
  return {
    get on() { return on; },
    get pinching() { return fingers.size > 1; },
    get settled() { return glide > .55; },   // 이때부터 카메라가 기자의 머리 안에 있다
    // 당겨 찍을수록 시점을 천천히 돌린다.
    get steadiness() { return on ? clamp(lens.fov / 62, .06, 1.1) : 1; },
    // 스튜디오 카메라는 받침대가 있어 높이의 폭이 다르다. limits는 { min, start, max }(미터)
    get tall() { return tall / metres; },
    open({ limits = heights, tip = '화면을 끌어 구도를 잡고, 이동 스틱으로 걸으며 찍어 보세요' } = {}) {
      range = limits; heightBar.min = range.min; heightBar.max = range.max;
      setLens(lensRange.start); setHeight(range.start);
      on = true; wanted = false; aimed = null; frameKey = '';
      fromPlace.copy(startView.position); fromFacing.copy(startView.quaternion); fromFov = startView.fov;
      glide = reducedMotion.matches ? 1 : 0;
      root.hidden = trigger.hidden = false;
      document.body.classList.add('filming');
      say(tip);
    },
    close() {
      if (!on) return;
      if (tape) stopTape();
      on = false;
      fingers.clear(); pinch = tap = null;
      focus.rest();
      root.hidden = trigger.hidden = true;
      document.body.classList.remove('filming');
      say('');
    },
    press,
    /** 기자가 선 자리(세계 좌표)에서 yaw 뒤쪽을 등지고 pitch만큼 올려다본다. */
    place(foot, yaw, pitch, seconds) {
      dt = seconds;
      layout();
      const { width, height } = screenSize();
      eye.copy(foot);
      eye.y += tall / metres;
      facing.setFromEuler(turn.set(pitch, yaw, 0));
      if (glide < 1) glide = Math.min(1, glide + dt / .75);
      const k = smoothstep(glide, 0, 1);
      lens.position.lerpVectors(fromPlace, eye, k);
      lens.quaternion.slerpQuaternions(fromFacing, facing, k);
      lens.aspect = width / height;
      lens.fov = lerp(fromFov, screenFov(), k);
      lens.updateProjectionMatrix();
      return lens;
    },
    camera: lens,
    render() {
      draw();
      if (wanted) takePhoto();
      if (!tape) return;
      try { tape.draw(frame, renderer.getPixelRatio()); }
      catch (error) { console.error(error); stopTape(); return; }
      const { seconds } = tape, text = tapeTime(seconds);
      if (clockBox.textContent !== text) clockBox.textContent = text;
      if (seconds >= longestTape) stopTape();
    }
  };
}
