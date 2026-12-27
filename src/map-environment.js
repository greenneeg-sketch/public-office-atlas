import * as THREE from 'three';
import { connectSeoulWeather, onStage, sunlightAt } from './seoul-weather.js?v=moon-tilt';

const blend = THREE.MathUtils.lerp;
const wrap = THREE.MathUtils.euclideanModulo;

function snowTexture() {
  const size = 16;
  const pixels = new Uint8Array(size * size * 4).fill(255);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const radius = Math.hypot(x + .5 - size / 2, y + .5 - size / 2);
    pixels[(y * size + x) * 4 + 3] = 255 * (1 - THREE.MathUtils.smoothstep(radius, 3.5, size / 2));
  }
  const texture = new THREE.DataTexture(pixels, size, size);
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

function precipitation(scene, count, fallingAsSnow) {
  const space = { width: 58, height: 19, depth: 42 };
  const particles = Array.from({ length: count }, () => [
    Math.random() * space.width, Math.random() * space.height,
    Math.random() * space.depth, Math.random()
  ]);
  const positions = new Float32Array(count * (fallingAsSnow ? 3 : 6));
  const geometry = new THREE.BufferGeometry();
  const attribute = new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position', attribute);
  const options = { transparent: true, depthWrite: false, opacity: 0, toneMapped: false };
  const material = fallingAsSnow
    ? new THREE.PointsMaterial({ ...options, color: 0xf6fbff, map: snowTexture(), size: .24 })
    : new THREE.LineBasicMaterial({ ...options, color: 0xb8d8ea });
  const mesh = fallingAsSnow ? new THREE.Points(geometry, material) : new THREE.LineSegments(geometry, material);
  mesh.frustumCulled = false;
  mesh.visible = false;
  scene.add(mesh);

  // blown은 바람에 밀려난 거리, slant는 빗줄기가 기운 정도
  return (time, opacity, blown = 0, slant = 0) => {
    mesh.visible = opacity > .012;
    if (!mesh.visible) return;
    material.opacity = opacity;
    const speed = fallingAsSnow ? 1.8 : 15;
    let i = 0;
    for (const [startX, startY, startZ, drift] of particles) {
      const y = wrap(startY - time * (speed + speed * drift * .45), space.height);
      const x = wrap(startX + blown + (fallingAsSnow ? Math.sin(time * .9 + drift * 18) : 0), space.width) - space.width / 2;
      const z = startZ - space.depth / 2;
      positions[i++] = x;
      positions[i++] = y;
      positions[i++] = z;
      if (!fallingAsSnow) {
        positions[i++] = x - slant * .58;
        positions[i++] = y + .58;
        positions[i++] = z;
      }
    }
    attribute.needsUpdate = true;
  };
}


// Deterministic pseudo-random so the moon's craters and the star field
// look identical on every load (no shimmering reshuffle between visits).
function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function radialTexture(size, stops) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const context = canvas.getContext('2d');
  const gradient = context.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [offset, color] of stops) gradient.addColorStop(offset, color);
  context.fillStyle = gradient;
  context.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

// NASA의 달 관측 자료로 구운 앞면 한 장(scripts/blender/moon.py). 초록은 표면 밝기, 빨강·파랑은 표면이 기운 방향이다.
function moonTexture(use) {
  const plain = new THREE.DataTexture(new Uint8Array([128, 170, 128, 255]), 1, 1);
  plain.needsUpdate = true;
  new THREE.TextureLoader().load('./assets/moon.webp', texture => {
    texture.anisotropy = 4;
    use(texture);
  }, undefined, () => console.warn('달 그림을 불러오지 못해 무늬 없는 달을 보여줍니다.'));
  return plain;
}

// 오늘의 달: 해가 비추는 쪽만 밝히고 나머지는 하늘에 묻는다. full이 1이면 보름달로 보인다.
function litMoon() {
  const phase = { sunward: { value: new THREE.Vector3(0, 0, 1) }, full: { value: 0 }, earthshine: { value: .08 },
    axis: { value: 0 }, day: { value: 0 }, low: { value: 0 } };
  const sprite = skySprite(moonTexture(texture => { sprite.material.map = texture; }), 30);
  sprite.material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, phase);
    shader.fragmentShader = 'uniform vec3 sunward; uniform float full, earthshine, axis, day, low;\n' + shader.fragmentShader.replace('#include <map_fragment>',
      `vec2 face = (vMapUv - .5) / .48;
      float rim = length(face);
      vec2 north = vec2(sin(axis), cos(axis)), east = vec2(north.y, -north.x);
      vec3 rock = texture2D(map, .5 + .478 * vec2(dot(face, east), dot(face, north))).rgb;
      vec2 lean = (rock.rb * 2.0 - 1.0);
      vec3 ground = vec3(east * lean.x + north * lean.y, 0.0);
      ground.z = sqrt(max(.0025, 1.0 - dot(ground.xy, ground.xy)));
      vec3 sunlight = normalize(mix(sunward, vec3(0.0, 0.0, 1.0), full));
      float up = max(dot(ground, sunlight), 0.0);
      // 달 표면은 가루라서 가장자리까지 고르게 밝고, 밝고 어두운 경계에서만 분화구 그림자가 진다
      float shine = clamp(2.0 * up / (up + ground.z + .02), 0.0, 1.25);
      float pale = smoothstep(.26, .92, rock.g);
      vec3 dust = mix(vec3(.30, .32, .36), vec3(1.0, .97, .90), pale);
      diffuseColor.rgb = mix(dust, dust * vec3(1.0, .74, .48), low) * mix(.55, 1.0, min(shine, 1.0));
      diffuseColor.a *= (1.0 - smoothstep(.965, 1.0, rim)) * mix(earthshine, 1.0, smoothstep(.0, .55, shine)) * mix(1.0, .35 + .65 * pale, day);`);
  };
  return { sprite, phase };
}

// 눈부신 해: 한낮에는 가장자리가 빛에 번지고, 낮게 뜨면 둥근 테두리가 또렷해지며 아래쪽부터 붉어진다.
function brightSun() {
  const glare = { low: { value: 0 }, veil: { value: 0 } };
  const sprite = skySprite(radialTexture(4, [[0, '#fff'], [1, '#fff']]), 34);
  sprite.material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, glare);
    shader.fragmentShader = 'uniform float low, veil;\n' + shader.fragmentShader.replace('#include <map_fragment>',
      `vec2 face = (vMapUv - .5) * 2.0;
      float rim = length(face);
      float soft = max(mix(.42, .07, low), veil * .7);
      float limb = sqrt(max(0.0, 1.0 - rim * rim));
      vec3 noon = mix(vec3(1.0, .95, .80), vec3(1.0), smoothstep(.0, .7, limb));
      vec3 dusk = mix(vec3(1.0, .74, .30), vec3(1.0, .99, .86), clamp(.45 + .60 * limb + .35 * face.y, 0.0, 1.0));
      diffuseColor.rgb = mix(noon, dusk, low);
      diffuseColor.a *= 1.0 - smoothstep(1.0 - soft, 1.0, rim);`);
  };
  return { sprite, glare };
}

function skySprite(texture, scale, blending = THREE.NormalBlending) {
  const material = new THREE.SpriteMaterial({
    map: texture, transparent: true, opacity: 0, depthWrite: false,
    blending, toneMapped: false, fog: false
  });
  const sprite = new THREE.Sprite(material);
  sprite.scale.setScalar(scale);
  sprite.renderOrder = -90;
  sprite.frustumCulled = false;
  return sprite;
}

// Two star layers on a far dome so they can twinkle against each other.
// One draw call each; sizes are in pixels (no attenuation) for phones.
function starLayer(scene, count, seed, size) {
  const random = seededRandom(seed);
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const tint = new THREE.Color();
  let placed = 0;
  while (placed < count) {
    const y = random() * 1.04 - .04;              // keep stars above the sea
    const angle = random() * Math.PI * 2;
    const ring = Math.sqrt(Math.max(0, 1 - y * y));
    positions.set([Math.cos(angle) * ring * 190, y * 190, Math.sin(angle) * ring * 190], placed * 3);
    const warmth = random();
    tint.setRGB(1, .92 + warmth * .08, .82 + warmth * .18)
      .multiplyScalar(.45 + Math.pow(random(), 2.2) * .95);
    colors.set([tint.r, tint.g, tint.b], placed * 3);
    placed++;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const material = new THREE.PointsMaterial({
    size, sizeAttenuation: false, vertexColors: true, transparent: true,
    opacity: 0, depthWrite: false, toneMapped: false, fog: false
  });
  const points = new THREE.Points(geometry, material);
  points.renderOrder = -95;
  points.frustumCulled = false;
  scene.add(points);
  return material;
}

// 해와 달을 보는 사람에게서 이만큼 떨어뜨린다. 바다 끝(460)에 가까워 뜨고 질 때 수평선에 가려진다.
const FAR = 440;

export function createMapEnvironment({ scene, sky, ocean, island, sun, ambient, cloudMaterial, lampMaterial, lampGlow, nightMaterials, reducedMotion, renderer, camera, clouds = [] }) {
  const seoulWeather = connectSeoulWeather();
  const rain = precipitation(scene, 720, false);
  const snow = precipitation(scene, 900, true);
  // 안개는 처음부터 농도 0으로 켜 둔다. 나중에 켜면 모든 재질을 다시 만드느라 화면이 멈춘다.
  scene.fog = new THREE.FogExp2(0xb7dbe4, 0);
  // Night sky: today's moon with halo, two twinkling star layers,
  // and a visible sun disc that carries the sunrise/sunset glow.
  const moonHalo = skySprite(radialTexture(256, [
    [0, 'rgba(226,235,255,.85)'], [.32, 'rgba(196,212,248,.34)'], [1, 'rgba(180,200,245,0)']
  ]), 86, THREE.AdditiveBlending);
  const { sprite: moonDisc, phase: moonPhase } = litMoon();
  const sunHalo = skySprite(radialTexture(256, [
    [0, 'rgba(255,255,255,.95)'], [.12, 'rgba(255,255,255,.72)'], [.26, 'rgba(255,255,255,.36)'],
    [.48, 'rgba(255,255,255,.13)'], [.74, 'rgba(255,255,255,.035)'], [1, 'rgba(255,255,255,0)']
  ]), 104, THREE.AdditiveBlending);
  const { sprite: sunDisc, glare: sunGlare } = brightSun();
  for (const sprite of [moonHalo, moonDisc, sunHalo, sunDisc]) scene.add(sprite);
  const starsA = starLayer(scene, 650, 1123, 1.7);
  const starsB = starLayer(scene, 420, 9877, 2.6);
  const color = value => new THREE.Color(value);
  const palette = {
    top: [color(0x69b0dc), color(0x1d3862), color(0x829faf), color(0x192c49)],
    bottom: [color(0xb7dbe4), color(0x5d81a6), color(0x9fbbc7), color(0x3b5471)],
    sea: [color(0x328ba6), color(0x20546e), color(0x417a90), color(0x1f435a)]
  };
  const glintDay = color(0xa2d7dd), glintNight = color(0x4f8194);
  const foamDay = color(0xd8eeea), foamNight = color(0x709ca4);
  const moon = color(0xc9d9ff);
  const daylight = sun.color.clone();
  const lowSun = color(0xff9a4d);          // sunrise / sunset warmth
  const skyDay = color(0xffffff), skyDusk = color(0xffd9b0), skyNight = color(0xa9c0e4);
  const groundDay = color(0x9fc6ba), groundNight = color(0x46626e);
  const glintDusk = color(0xffc98a), sunShine = color(0xfff3da), haloNoon = color(0xfff1cf), haloDusk = color(0xff7a30), sunEmber = color(0xffa55c), moonShine = color(0xbfd2ff);
  const sunDirection = new THREE.Vector3(0, 1, 0);
  // moonStage는 산타가 가로지르는 보름달의 자리다. 평소의 달은 서울 하늘의 실제 자리를 따르고,
  // 달빛은 읽기 쉬운 그림자를 위해 더 높은 곳에서 온다.
  const moonDirection = new THREE.Vector3(-.42, .155, -.87).normalize();   // 위 도구 막대에 가리지 않는 높이
  const moonStage = new THREE.Vector3(), moonPlace = new THREE.Vector3(), viewer = new THREE.Vector3(), frame = { half: .5, top: .115 };
  const moonLightDirection = new THREE.Vector3(-.42, .52, -.74).normalize();
  const cloudDay = color(0xffffff), cloudNight = color(0x7284a6);
  const offBulb = color(0xa7b4ad), onBulb = color(0xffe7b1);
  const overcast = color(0xd9e0e5);
  const cloudyColor = new THREE.Color();
  const blendSky = (output, choices, night, haze) => {
    cloudyColor.lerpColors(choices[2], choices[3], night);
    output.lerpColors(choices[0], choices[1], night).lerp(cloudyColor, haze);
  };

  let nextReading = Date.now();
  let reading = seoulWeather(nextReading);
  let previous = 0;
  let night = 1 - (reading.sun?.daylight ?? Number(!reading.night));
  let twilight = reading.sun?.twilight ?? 0;
  let cover = reading.weather.cover, haze = reading.weather.haze;
  let rainOpacity = 0, snowOpacity = 0, fog = 0, blown = 0, drift = 0;
  let strikes = 0, nextStrike = 6, struckAt = -9;
  const flashColor = color(0xdfe8ff);

  const deepTop = color(0x030816), deepBottom = color(0x14213d), deepSea = color(0x0b2233);
  const stagedSun = new THREE.Vector3(), visualSun = new THREE.Vector3();
  // nightfall(0~1)은 실제 시각과 상관없이 하늘을 밤으로 끌어당긴다(산타가 달 앞을 지날 때).
  // staged는 새해 행사가 정한 해의 자리 { k 세기, altitude 도, azimuth 라디안 }이다.
  return Object.assign((time, nightfall = 0, staged = null) => {
    const now = Date.now();
    if (now >= nextReading) {
      reading = seoulWeather(now);
      nextReading = now + 1000;
    }
    const reduce = reducedMotion.matches;
    const target = reading.weather, k = staged?.k ?? 0, light = k ? sunlightAt(staged.altitude) : null;
    const mixed = (real, wanted) => k ? blend(real, wanted, k) : real;
    const delta = THREE.MathUtils.clamp(time - previous, 0, .1);
    const rate = reduce ? 1 : 1 - Math.exp(-delta * 2.1);
    previous = time;
    // Continuous daylight from the sun's altitude: dawn and dusk now
    // fade through twilight instead of flipping day/night at once.
    night = blend(night, Math.max(nightfall, 1 - mixed(reading.sun?.daylight ?? Number(!reading.night), light?.daylight)), rate);
    twilight = blend(twilight, mixed(reading.sun?.twilight ?? 0, light?.twilight) * (1 - nightfall), rate);
    cover = blend(cover, mixed(target.cover, Math.min(target.cover, .3)), rate);   // 흐린 날에도 불꽃과 해돋이는 보이게 걷는다
    haze = blend(haze, target.haze * (1 - k), rate);
    rainOpacity = blend(rainOpacity, target.rain * (1 - k), rate);
    snowOpacity = blend(snowOpacity, target.snow * (1 - k), rate);
    fog = blend(fog, target.fog * (1 - k), rate);
    // 바람: 동쪽이 화면 왼쪽이므로 동풍은 왼쪽에서 오른쪽으로 분다. 구름은 바람이 없어도 조금씩 흐른다.
    const breeze = Math.sin(target.wind.from * Math.PI / 180), gust = breeze * Math.min(target.wind.speed, 60);
    blown += delta * gust * .16;
    drift += delta * (.06 + Math.min(target.wind.speed, 60) * .016) * (breeze < 0 ? -1 : 1);
    // 천둥번개 예보일 때만 가끔 번쩍인다. 빠르게 깜박이지 않게 한 번에 부드럽게 사그라든다.
    if (target.storm && k < .5 && time > nextStrike) { strikes++; struckAt = time; nextStrike = time + 9 + Math.random() * 14; }
    const flash = reduce ? 0 : Math.exp(-Math.max(0, time - struckAt) * 3.2) * .8;

    blendSky(sky.material.uniforms.top.value, palette.top, night, haze);
    blendSky(sky.material.uniforms.bottom.value, palette.bottom, night, haze);
    const dim = (staged?.dim ?? 0) * k;
    sky.material.uniforms.top.value.lerp(deepTop, dim * .92); sky.material.uniforms.bottom.value.lerp(deepBottom, dim * .88);
    if (flash > .01) { sky.material.uniforms.top.value.lerp(flashColor, flash * .5); sky.material.uniforms.bottom.value.lerp(flashColor, flash * .6); }
    scene.fog.color.copy(sky.material.uniforms.bottom.value);
    scene.fog.density = fog * .017;
    if (ocean.fog) ocean.fog.value = scene.fog.density;
    sky.material.uniforms.cloudCover.value = cover * (1 - dim);
    blendSky(ocean.seaColor, palette.sea, night, haze);
    ocean.seaColor.lerp(deepSea, dim * .6);
    ocean.glint.lerpColors(glintDay, glintNight, night).lerp(glintDusk, twilight * .55);
    island.foamTint.lerpColors(foamDay, foamNight, night);
    island.clock.value = reduce ? 0 : time;

    // Sun arc: the directional light (and therefore every building
    // shadow) follows Seoul's real sun altitude and its east-west side
    // (east is on the left, matching the visible sun), warming and
    // lengthening shadows near sunrise/sunset, then handing over to a
    // fixed cool moonlight at night. Altitude is floored so shadows
    // stay readable instead of stretching across the whole island.
    const solar = reading.sun;
    if (solar) {
      const altitude = Math.max(solar.altitude, .12);
      sunDirection.set(
        -Math.sin(solar.azimuth) * Math.cos(altitude),
        Math.sin(altitude),
        -Math.cos(solar.azimuth) * Math.cos(altitude)
      ).normalize();
    }
    const place = (target, altitude) => target.set(Math.sin(staged.azimuth) * Math.cos(altitude), Math.sin(altitude), -Math.cos(staged.azimuth) * Math.cos(altitude));
    const stagedAltitude = k ? staged.altitude * Math.PI / 180 : 0;
    visualSun.copy(sunDirection);
    if (k) sunDirection.lerp(place(stagedSun, Math.max(stagedAltitude, .12)), k).normalize();
    const tall = innerWidth < innerHeight * .75;       // 세로 화면은 옆이 좁아 가운데로 모은다
    frame.half = tall ? .15 : .5;
    frame.top = tall ? .07 : .13;                    // 위쪽 메뉴와 안내 줄에 가리지 않는 높이
    const { moon: lunar } = reading, moonUp = THREE.MathUtils.smoothstep(lunar.altitude, -.05, .03);
    viewer.set(camera.position.x, 0, camera.position.z);   // 높이는 더하지 않아야 화면에 보이는 수평선에서 뜨고 진다
    moonPlace.fromArray(onStage(lunar, frame));
    moonLightDirection.set(blend(-.42, THREE.MathUtils.clamp(moonPlace.x * 1.2, -.5, .5), moonUp), .52, -.74).normalize();
    sun.position.copy(sunDirection).lerp(moonLightDirection, night).normalize().multiplyScalar(34);
    // The visible sun crosses the sky in front of the home view (see
    // onStage), while the shadow light above keeps its real altitude.
    if (solar) visualSun.fromArray(onStage({ azimuth: solar.azimuth, altitude: Math.max(solar.altitude, -.14) }, frame));
    if (k) visualSun.lerp(place(stagedSun, stagedAltitude), k).normalize();
    if (sky.material.uniforms.sunDirection) {
      sky.material.uniforms.sunDirection.value.copy(visualSun);
      sky.material.uniforms.twilight.value = twilight * (1 - haze * .7);
    }
    // Stars and moon fade behind cloud; the moonlight itself does not, so
    // the night is never murky.
    const starlight = THREE.MathUtils.smoothstep(night, .35, .92)
      * (1 - cover * .85) * (1 - haze * .75);
    const twinkle = reduce ? .92 : .86 + Math.sin(time * 1.7) * .14;
    starsA.opacity = starlight * twinkle;
    starsB.opacity = starlight * (reduce ? .92 : .86 + Math.sin(time * 1.7 + Math.PI) * .14);
    const moonlight = THREE.MathUtils.smoothstep(night, .18, .8);
    // 산타가 달 앞을 지날 때만 정해 둔 자리의 큰 보름달로 바뀐다. 움직이지 않고 사라졌다 나타난다.
    moonStage.copy(moonDirection.set(tall ? -.2 : -.42, .155, -.87).normalize()).multiplyScalar(190);
    const onShow = nightfall > .5, swap = Math.abs(nightfall * 2 - 1);
    const veil = onShow ? 1 : moonUp * (1 - .95 * cover ** 3) * (1 - haze * .5);
    if (onShow) moonDisc.position.copy(moonStage); else moonDisc.position.copy(moonPlace).multiplyScalar(FAR).add(viewer);
    moonHalo.position.copy(moonDisc.position);
    moonDisc.scale.setScalar(onShow ? 30 : 17 * FAR / 190);
    moonHalo.scale.setScalar(onShow ? 86 : 48 * FAR / 190);
    const { sunward, full, earthshine, axis, day, low } = moonPhase;
    const sideways = Math.abs(Math.sin(lunar.elongation));
    sunward.value.set(Math.sin(lunar.limb) * sideways, Math.cos(lunar.limb) * sideways, -Math.cos(lunar.elongation));
    full.value = Number(onShow);
    earthshine.value = .10 * night;
    axis.value = onShow ? 0 : lunar.axis;
    day.value = 1 - moonlight;
    low.value = onShow ? 0 : (1 - THREE.MathUtils.smoothstep(lunar.altitude, .02, .22)) * .75;   // 뜨고 질 때는 누르스름하다
    // 낮에 떠 있는 달은 희미한 낮달로 보인다.
    moonDisc.material.opacity = Math.max(moonlight, .55 * (1 - k)) * veil * swap * (1 - dim * .72);
    moonHalo.material.opacity = moonlight * .8 * veil * swap * (onShow ? 1 : lunar.lit * lunar.lit) * (1 - dim * .9);
    // Sun disc + halo carry the sunrise/sunset moment; they sink with the
    // true sun and are gone once it is well below the horizon.
    const shownAltitude = Math.asin(visualSun.y);
    const sunVisible = solar || k
      ? THREE.MathUtils.smoothstep(shownAltitude, -.1, -.015) * (1 - haze * .55) * (1 - .97 * cover ** 3 * (1 - k)) * (1 - nightfall)
      : 0;
    // 첫 해돋이 때는 수평선 너머에 두어, 떠오르기 전에는 바다에 가려진다
    const farther = (k > .5 ? 420 : FAR) / 190;
    sunDisc.position.copy(visualSun).multiplyScalar(190 * farther);
    if (k <= .5) sunDisc.position.add(viewer);
    sunHalo.position.copy(sunDisc.position);
    const ember = Math.max(k, 1 - THREE.MathUtils.smoothstep(solar ? reading.sun.altitude * 180 / Math.PI : 90, .5, 9));
    sunGlare.low.value = ember;
    sunGlare.veil.value = Math.min(1, cover ** 3 + haze) * (1 - k);
    sunDisc.material.opacity = sunVisible;
    sunHalo.material.color.lerpColors(haloNoon, haloDusk, ember);
    sunHalo.material.opacity = sunVisible * (.8 - .52 * ember);
    const breadth = (17 + 8 * k) * farther;
    sunDisc.scale.set(breadth, breadth * (1 - .1 * ember), 1);   // 수평선 가까이에서는 살짝 납작해 보인다
    sunHalo.scale.setScalar((62 + 42 * k) * farther);
    sun.color.lerpColors(daylight, lowSun, twilight * .85).lerp(moon, night);
    const { sunward: sunAt, sunGlow, moonward, moonGlow, rough } = ocean.light;
    sunAt.value.copy(visualSun);
    sunGlow.value.lerpColors(sunShine, sunEmber, Math.max(twilight, k * .8)).multiplyScalar(sunVisible * (1 - fog));
    moonward.value.copy(onShow ? moonStage : moonPlace).normalize();
    moonGlow.value.copy(moonShine).multiplyScalar(moonHalo.material.opacity * (1 - fog));
    rough.value = blend(rough.value, .28 + Math.min(target.wind.speed, 50) / 50 * .72, rate * .2);
    const sunHeight = solar || k ? THREE.MathUtils.clamp(Math.max(visualSun.y, 0) * 2.4, .18, 1) : 1;
    sun.intensity = blend(2.15 * sunHeight, .95, night) * (1 - .56 * haze);
    ambient.color.lerpColors(skyDay, skyDusk, twilight * .6).lerp(skyNight, night);
    ambient.groundColor.lerpColors(groundDay, groundNight, night);
    ambient.intensity = blend(.78, .7, night) + .1 * twilight + .08 * haze + flash * .9;
    if (renderer) renderer.toneMappingExposure = blend(1.08, 1.13, night) + .05 * twilight;
    cloudMaterial.color.lerpColors(cloudDay, cloudNight, night).lerp(overcast, haze * .23);
    // 구름양이 늘수록 구름이 하나씩 피어나고, 바람을 따라 흐르다 가장자리에서 옅어진다.
    cloudMaterial.opacity = THREE.MathUtils.smoothstep(cover, 0, .5) * .9;
    clouds.forEach((cloud, i) => {
      const { x, size } = cloud.userData, at = wrap(x + drift + 28, 56) - 28;
      const grown = THREE.MathUtils.smoothstep(cover, i / clouds.length * .85, i / clouds.length * .85 + .15) * THREE.MathUtils.smoothstep(28 - Math.abs(at), 0, 6);
      cloud.visible = grown > .02;
      cloud.position.x = at;
      cloud.scale.setScalar(size * Math.max(grown, .02));
    });
    const power = THREE.MathUtils.smoothstep(night, .22, .78);
    lampMaterial.color.lerpColors(offBulb, onBulb, power);
    lampMaterial.emissiveIntensity = power * 1.9;
    lampGlow.opacity = power * .66;
    for (const material of nightMaterials) material.emissiveIntensity = power * material.userData.nightGlow;

    rain(reduce ? 0 : time, rainOpacity * (reduce ? .42 : 1), reduce ? 0 : blown * 1.6, gust * .0171);
    snow(reduce ? 0 : time, snowOpacity * (reduce ? .48 : 1), reduce ? 0 : blown);
  }, {
    // 물속에서는 해·달·별과 비가 보이지 않는다.
    hideSky() {
      for (const { material } of [moonHalo, moonDisc, sunHalo, sunDisc]) material.opacity = 0;
      starsA.opacity = starsB.opacity = 0;
    }, moon: moonDisc, moonStage, sky: { get reading() { return reading; }, get strikes() { return strikes; }, get night() { return night; }, get rain() { return rainOpacity; }, get snow() { return snowOpacity; } } });
}
