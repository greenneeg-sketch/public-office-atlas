import * as THREE from 'three';
import { christmas } from './christmas.js?v=new-year';
import { connectSeoulWeather, sunlightAt } from './seoul-weather.js?v=new-year';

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

  return (time, opacity) => {
    mesh.visible = opacity > .012;
    if (!mesh.visible) return;
    material.opacity = opacity;
    const speed = fallingAsSnow ? 1.8 : 15;
    let i = 0;
    for (const [startX, startY, startZ, drift] of particles) {
      const y = wrap(startY - time * (speed + speed * drift * .45), space.height);
      const x = wrap(startX + (fallingAsSnow ? Math.sin(time * .9 + drift * 18) : time * 2.2), space.width) - space.width / 2;
      const z = startZ - space.depth / 2;
      positions[i++] = x;
      positions[i++] = y;
      positions[i++] = z;
      if (!fallingAsSnow) {
        positions[i++] = x - .075;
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

// Always a bright full moon at night: pale disc with maria/craters and a
// soft halo, drawn on canvas so it needs no external asset.
function moonTexture() {
  const size = 256, random = seededRandom(20261221);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const context = canvas.getContext('2d');
  const disc = context.createRadialGradient(size * .42, size * .4, size * .05, size / 2, size / 2, size * .48);
  disc.addColorStop(0, '#fffdf2');
  disc.addColorStop(.72, '#f3ecd4');
  disc.addColorStop(.94, '#ddd2ae');
  disc.addColorStop(1, 'rgba(221,210,174,0)');
  context.fillStyle = disc;
  context.beginPath();
  context.arc(size / 2, size / 2, size * .48, 0, Math.PI * 2);
  context.fill();
  context.save();
  context.beginPath();
  context.arc(size / 2, size / 2, size * .465, 0, Math.PI * 2);
  context.clip();
  // Maria: large soft grey patches.
  for (let i = 0; i < 9; i++) {
    const x = size * (.3 + random() * .42), y = size * (.26 + random() * .46);
    const r = size * (.07 + random() * .13);
    const patch = context.createRadialGradient(x, y, 0, x, y, r);
    patch.addColorStop(0, 'rgba(148,150,142,.34)');
    patch.addColorStop(1, 'rgba(148,150,142,0)');
    context.fillStyle = patch;
    context.beginPath(); context.arc(x, y, r, 0, Math.PI * 2); context.fill();
  }
  // Craters: small rimmed dots.
  for (let i = 0; i < 46; i++) {
    const angle = random() * Math.PI * 2, distance = Math.sqrt(random()) * size * .42;
    const x = size / 2 + Math.cos(angle) * distance, y = size / 2 + Math.sin(angle) * distance;
    const r = 1.6 + random() * 5.2;
    context.fillStyle = 'rgba(150,148,138,.30)';
    context.beginPath(); context.arc(x, y, r, 0, Math.PI * 2); context.fill();
    context.strokeStyle = 'rgba(255,255,246,.35)';
    context.lineWidth = 1;
    context.beginPath(); context.arc(x - r * .22, y - r * .22, r * .82, Math.PI * .9, Math.PI * 1.75); context.stroke();
  }
  context.restore();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function skySprite(texture, scale, blending = THREE.NormalBlending) {
  const material = new THREE.SpriteMaterial({
    map: texture, transparent: true, opacity: 0, depthWrite: false,
    blending, toneMapped: false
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
    opacity: 0, depthWrite: false, toneMapped: false
  });
  const points = new THREE.Points(geometry, material);
  points.renderOrder = -95;
  points.frustumCulled = false;
  scene.add(points);
  return material;
}

export function createMapEnvironment({ scene, sky, ocean, island, sun, ambient, cloudMaterial, lampMaterial, lampGlow, nightMaterials, reducedMotion, renderer }) {
  const seoulWeather = connectSeoulWeather();
  const rain = precipitation(scene, 720, false);
  const snow = precipitation(scene, 900, true);
  // Night sky: an always-full moon with halo, two twinkling star layers,
  // and a visible sun disc that carries the sunrise/sunset glow.
  const moonHalo = skySprite(radialTexture(256, [
    [0, 'rgba(226,235,255,.85)'], [.32, 'rgba(196,212,248,.34)'], [1, 'rgba(180,200,245,0)']
  ]), 86, THREE.AdditiveBlending);
  const moonDisc = skySprite(moonTexture(), 30);
  const sunHalo = skySprite(radialTexture(256, [
    [0, 'rgba(255,214,150,.95)'], [.3, 'rgba(255,150,70,.42)'], [1, 'rgba(255,110,50,0)']
  ]), 104, THREE.AdditiveBlending);
  const sunDisc = skySprite(radialTexture(256, [
    [0, 'rgba(255,246,220,1)'], [.62, 'rgba(255,205,130,.98)'],
    [.86, 'rgba(255,150,70,.85)'], [1, 'rgba(255,120,55,0)']
  ]), 34, THREE.AdditiveBlending);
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
  const glintDusk = color(0xffc98a);
  const sunDirection = new THREE.Vector3(0, 1, 0);
  // Visible moon sits upper-left in the home view; its light comes from a
  // little higher on the same azimuth so night shadows stay readable.
  const moonDirection = new THREE.Vector3(-.42, .155, -.87).normalize();   // 위 도구 막대에 가리지 않는 높이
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
  let rainOpacity = 0, snowOpacity = 0;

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
    // 12월에는 비가 오지 않는 한 눈발이 날린다. 실제 눈 소식이 있으면 그 세기를 따른다.
    snowOpacity = blend(snowOpacity, Math.max(target.snow, christmas && target.rain < .05 ? .85 : 0), rate);

    blendSky(sky.material.uniforms.top.value, palette.top, night, haze);
    blendSky(sky.material.uniforms.bottom.value, palette.bottom, night, haze);
    const dim = (staged?.dim ?? 0) * k;
    sky.material.uniforms.top.value.lerp(deepTop, dim * .92); sky.material.uniforms.bottom.value.lerp(deepBottom, dim * .88);
    sky.material.uniforms.cloudCover.value = cover * (1 - dim);
    blendSky(ocean.seaColor, palette.sea, night, haze);
    ocean.seaColor.lerp(deepSea, dim * .6);
    ocean.glint.lerpColors(glintDay, glintNight, night).lerp(glintDusk, twilight * .55);
    island.foamTint.lerpColors(foamDay, foamNight, night);
    island.clock.value = reduce ? 0 : time;

    // Sun arc: the directional light (and therefore every building
    // shadow) follows Seoul's real sun azimuth/altitude, warming and
    // lengthening shadows near sunrise/sunset, then handing over to a
    // fixed cool moonlight at night. Altitude is floored so shadows
    // stay readable instead of stretching across the whole island.
    const solar = reading.sun;
    if (solar) {
      const altitude = Math.max(solar.altitude, .12);
      sunDirection.set(
        Math.sin(solar.azimuth) * Math.cos(altitude),
        Math.sin(altitude),
        -Math.cos(solar.azimuth) * Math.cos(altitude)
      ).normalize();
    }
    const place = (target, altitude) => target.set(Math.sin(staged.azimuth) * Math.cos(altitude), Math.sin(altitude), -Math.cos(staged.azimuth) * Math.cos(altitude));
    const stagedAltitude = k ? staged.altitude * Math.PI / 180 : 0;
    visualSun.copy(sunDirection);
    if (k) sunDirection.lerp(place(stagedSun, Math.max(stagedAltitude, .12)), k).normalize();
    sun.position.copy(sunDirection).lerp(moonLightDirection, night).normalize().multiplyScalar(34);
    // The visible sun follows the true altitude (below the horizon at
    // night), while the shadow light above keeps its floored altitude.
    if (solar) {
      const altitude = Math.max(solar.altitude, -.14);
      visualSun.set(
        Math.sin(solar.azimuth) * Math.cos(altitude),
        Math.sin(altitude),
        -Math.cos(solar.azimuth) * Math.cos(altitude)
      ).normalize();
    }
    if (k) visualSun.lerp(place(stagedSun, stagedAltitude), k).normalize();
    if (sky.material.uniforms.sunDirection) {
      sky.material.uniforms.sunDirection.value.copy(visualSun);
      sky.material.uniforms.twilight.value = twilight * (1 - haze * .7);
    }
    // Full moon and stars fade in through twilight; the moon stays bright
    // even under cloud (only slightly dimmed) so the night is never murky.
    const starlight = THREE.MathUtils.smoothstep(night, .35, .92)
      * (1 - cover * .55) * (1 - haze * .75);
    const twinkle = reduce ? .92 : .86 + Math.sin(time * 1.7) * .14;
    starsA.opacity = starlight * twinkle;
    starsB.opacity = starlight * (reduce ? .92 : .86 + Math.sin(time * 1.7 + Math.PI) * .14);
    const moonlight = THREE.MathUtils.smoothstep(night, .18, .8);
    // 세로 화면에서는 왼쪽으로 잘리지 않게 가운데 쪽에 띄운다.
    moonDirection.set(innerWidth < innerHeight * .75 ? -.2 : -.42, .155, -.87).normalize();
    moonDisc.position.copy(moonDirection).multiplyScalar(190);
    moonHalo.position.copy(moonDisc.position);
    // 낮에도 눌러 볼 수 있게 희미한 낮달을 남긴다.
    moonDisc.material.opacity = Math.max(moonlight, .3 * (1 - k)) * (1 - haze * .22) * (1 - dim * .72);
    moonHalo.material.opacity = moonlight * .8 * (1 - haze * .45) * (1 - dim * .9);
    // Sun disc + halo carry the sunrise/sunset moment; they sink with the
    // true sun and are gone once it is well below the horizon.
    const shownAltitude = Math.asin(visualSun.y);
    const sunVisible = solar || k
      ? THREE.MathUtils.smoothstep(shownAltitude, -.1, -.015) * (1 - haze * .55) * (1 - nightfall)
      : 0;
    // 첫 해돋이 때는 수평선 너머에 두어, 떠오르기 전에는 바다에 가려진다
    const farther = k > .5 ? 420 / 190 : 1;
    sunDisc.position.copy(visualSun).multiplyScalar(190 * farther);
    sunHalo.position.copy(sunDisc.position);
    sunDisc.material.opacity = sunVisible * (.35 + twilight * .65);
    sunHalo.material.opacity = sunVisible * twilight * (.9 - .35 * k);
    // 첫 해돋이는 하얗게 번지지 않고 둥근 해가 또렷이 보이게 한다
    sunDisc.material.blending = k > .5 ? THREE.NormalBlending : THREE.AdditiveBlending;
    if (k > .5) sunDisc.material.opacity = sunVisible;
    sunDisc.scale.setScalar((34 - 9 * k) * farther);
    sunHalo.scale.setScalar(104 * farther);
    sun.color.lerpColors(daylight, lowSun, twilight * .85).lerp(moon, night);
    ocean.sunPath?.set(visualSun.x, visualSun.z, sunVisible * k);
    const sunHeight = solar || k ? THREE.MathUtils.clamp(Math.max(visualSun.y, 0) * 2.4, .18, 1) : 1;
    sun.intensity = blend(2.15 * sunHeight, .95, night) * (1 - .56 * haze);
    ambient.color.lerpColors(skyDay, skyDusk, twilight * .6).lerp(skyNight, night);
    ambient.groundColor.lerpColors(groundDay, groundNight, night);
    ambient.intensity = blend(.78, .7, night) + .1 * twilight + .08 * haze;
    if (renderer) renderer.toneMappingExposure = blend(1.08, 1.13, night) + .05 * twilight;
    cloudMaterial.color.lerpColors(cloudDay, cloudNight, night).lerp(overcast, haze * .23);
    cloudMaterial.opacity = cover;
    const power = THREE.MathUtils.smoothstep(night, .22, .78);
    lampMaterial.color.lerpColors(offBulb, onBulb, power);
    lampMaterial.emissiveIntensity = power * 1.9;
    lampGlow.opacity = power * .66;
    for (const material of nightMaterials) material.emissiveIntensity = power * material.userData.nightGlow;

    rain(reduce ? 0 : time, rainOpacity * (reduce ? .42 : 1));
    snow(reduce ? 0 : time, snowOpacity * (reduce ? .48 : 1));
  }, { moon: moonDisc, sky: { get night() { return night; }, get rain() { return rainOpacity; }, get snow() { return snowOpacity; } } });
}
