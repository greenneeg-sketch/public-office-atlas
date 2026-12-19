import * as THREE from 'three';
import { connectSeoulWeather } from './seoul-weather.js?v=single-toolbar';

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

export function createMapEnvironment({ scene, sky, ocean, island, sun, ambient, cloudMaterial, lampMaterial, lampGlow, windowMaterials, reducedMotion }) {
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
  let night = Number(reading.night), cover = reading.weather.cover, haze = reading.weather.haze;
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
    night = blend(night, Number(reading.night), rate);
    cover = blend(cover, target.cover, rate);
    haze = blend(haze, target.haze, rate);
    rainOpacity = blend(rainOpacity, target.rain, rate);
    snowOpacity = blend(snowOpacity, target.snow, rate);

    blendSky(sky.material.uniforms.top.value, palette.top, night, haze);
    blendSky(sky.material.uniforms.bottom.value, palette.bottom, night, haze);
    sky.material.uniforms.cloudCover.value = cover;
    blendSky(ocean.seaColor, palette.sea, night, haze);
    ocean.glint.lerpColors(glintDay, glintNight, night);
    island.foamTint.lerpColors(foamDay, foamNight, night);
    island.clock.value = reduce ? 0 : time;
    sun.color.lerpColors(daylight, moon, night);
    sun.intensity = blend(2.1, .31, night) * (1 - .56 * haze);
    ambient.intensity = blend(.8, .52, night) + .08 * haze;
    cloudMaterial.color.lerpColors(cloudDay, cloudNight, night).lerp(overcast, haze * .23);
    cloudMaterial.opacity = cover;
    const power = THREE.MathUtils.smoothstep(night, .3, .82);
    lampMaterial.color.lerpColors(offBulb, onBulb, power);
    lampMaterial.emissiveIntensity = power * 1.9;
    lampGlow.opacity = power * .66;
    for (const material of windowMaterials) material.emissiveIntensity = power * material.userData.nightGlow;

    rain(reduce ? 0 : time, rainOpacity * (reduce ? .42 : 1));
    snow(reduce ? 0 : time, snowOpacity * (reduce ? .48 : 1));
  };
}
