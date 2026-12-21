import * as THREE from 'three';
import { connectSeoulWeather } from './seoul-weather.js?v=sun-arc-1221';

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
    ? new THREE.PointsMaterial({ ...options, color: 0xf6fbff, map: snowTexture(), size: .13 })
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

export function createMapEnvironment({ scene, sky, ocean, island, sun, ambient, cloudMaterial, lampMaterial, lampGlow, nightMaterials, reducedMotion, renderer }) {
  const seoulWeather = connectSeoulWeather();
  const rain = precipitation(scene, 720, false);
  const snow = precipitation(scene, 420, true);
  const color = value => new THREE.Color(value);
  const palette = {
    top: [color(0x69b0dc), color(0x142844), color(0x829faf), color(0x192c49)],
    bottom: [color(0xb7dbe4), color(0x476887), color(0x9fbbc7), color(0x3b5471)],
    sea: [color(0x328ba6), color(0x18465f), color(0x417a90), color(0x1f435a)]
  };
  const glintDay = color(0xa2d7dd), glintNight = color(0x4f8194);
  const foamDay = color(0xd8eeea), foamNight = color(0x709ca4);
  const moon = color(0xa8bff7);
  const daylight = sun.color.clone();
  const lowSun = color(0xff9a4d);          // sunrise / sunset warmth
  const skyDay = color(0xffffff), skyDusk = color(0xffd9b0), skyNight = color(0x8fa8cc);
  const groundDay = color(0x9fc6ba), groundNight = color(0x33505c);
  const glintDusk = color(0xffc98a);
  const sunDirection = new THREE.Vector3(0, 1, 0);
  const moonDirection = new THREE.Vector3(-.42, .72, .55).normalize();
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

  return time => {
    const now = Date.now();
    if (now >= nextReading) {
      reading = seoulWeather(now);
      nextReading = now + 1000;
    }
    const reduce = reducedMotion.matches;
    const target = reading.weather;
    const delta = THREE.MathUtils.clamp(time - previous, 0, .1);
    const rate = reduce ? 1 : 1 - Math.exp(-delta * 2.1);
    previous = time;
    // Continuous daylight from the sun's altitude: dawn and dusk now
    // fade through twilight instead of flipping day/night at once.
    night = blend(night, 1 - (reading.sun?.daylight ?? Number(!reading.night)), rate);
    twilight = blend(twilight, reading.sun?.twilight ?? 0, rate);
    cover = blend(cover, target.cover, rate);
    haze = blend(haze, target.haze, rate);
    rainOpacity = blend(rainOpacity, target.rain, rate);
    snowOpacity = blend(snowOpacity, target.snow, rate);

    blendSky(sky.material.uniforms.top.value, palette.top, night, haze);
    blendSky(sky.material.uniforms.bottom.value, palette.bottom, night, haze);
    sky.material.uniforms.cloudCover.value = cover;
    blendSky(ocean.seaColor, palette.sea, night, haze);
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
    sun.position.copy(sunDirection).lerp(moonDirection, night).normalize().multiplyScalar(34);
    if (sky.material.uniforms.sunDirection) {
      sky.material.uniforms.sunDirection.value.copy(sunDirection);
      sky.material.uniforms.twilight.value = twilight * (1 - haze * .7);
    }
    sun.color.lerpColors(daylight, lowSun, twilight * .85).lerp(moon, night);
    const sunHeight = solar ? THREE.MathUtils.clamp(Math.sin(Math.max(solar.altitude, 0)) * 2.4, .18, 1) : 1;
    sun.intensity = blend(2.15 * sunHeight, .3, night) * (1 - .56 * haze);
    ambient.color.lerpColors(skyDay, skyDusk, twilight * .6).lerp(skyNight, night);
    ambient.groundColor.lerpColors(groundDay, groundNight, night);
    ambient.intensity = blend(.78, .5, night) + .1 * twilight + .08 * haze;
    if (renderer) renderer.toneMappingExposure = blend(1.08, 1.0, night) + .05 * twilight;
    cloudMaterial.color.lerpColors(cloudDay, cloudNight, night).lerp(overcast, haze * .23);
    cloudMaterial.opacity = cover;
    const power = THREE.MathUtils.smoothstep(night, .22, .78);
    lampMaterial.color.lerpColors(offBulb, onBulb, power);
    lampMaterial.emissiveIntensity = power * 1.9;
    lampGlow.opacity = power * .66;
    for (const material of nightMaterials) material.emissiveIntensity = power * material.userData.nightGlow;

    rain(reduce ? 0 : time, rainOpacity * (reduce ? .42 : 1));
    snow(reduce ? 0 : time, snowOpacity * (reduce ? .48 : 1));
  };
}
