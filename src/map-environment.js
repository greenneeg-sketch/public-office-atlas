import * as THREE from 'three';

const cycle = ['clear', 'cloudy', 'rain', 'clear', 'cloudy', 'snow'];
const weather = {
  clear: { label: '맑음', cover: .48, haze: 0, rain: 0, snow: 0 },
  cloudy: { label: '흐림', cover: .88, haze: .64, rain: 0, snow: 0 },
  rain: { label: '비', cover: 1, haze: .92, rain: .78, snow: 0 },
  snow: { label: '눈', cover: .94, haze: .73, rain: 0, snow: .86 }
};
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

export function createMapEnvironment({ scene, sky, sun, ambient, cloudMaterial, lampMaterial, lampGlow, windowMaterials, controls, reducedMotion }) {
  const timeChoice = controls.querySelector('#map-time');
  const weatherChoice = controls.querySelector('#map-weather');
  const status = controls.querySelector('#map-environment-status');
  const rain = precipitation(scene, 720, false);
  const snow = precipitation(scene, 420, true);
  const color = value => new THREE.Color(value);
  const palette = {
    top: [color(0x9fd3e8), color(0x25375f), color(0x91a5b2), color(0x303d58)],
    bottom: [color(0xeaf5ee), color(0x53668b), color(0xc2cdd3), color(0x465873)],
    fog: [color(0xe6f2ec), color(0x637798), color(0xc0cdd4), color(0x53657f)]
  };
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

  let previous = 0;
  let night = 0, cover = weather.clear.cover, haze = 0, rainOpacity = 0, snowOpacity = 0;
  if (reducedMotion.matches) {
    timeChoice.value = 'day';
    weatherChoice.value = 'clear';
  }
  controls.ownerDocument.addEventListener('pointerdown', event => {
    if (controls.open && !controls.contains(event.target)) controls.open = false;
  });
  controls.addEventListener('keydown', event => {
    if (!controls.open || event.key !== 'Escape') return;
    event.stopPropagation();
    controls.open = false;
    controls.querySelector('summary').focus();
  });

  return time => {
    const reduce = reducedMotion.matches;
    const auto = timeChoice.value === 'auto';
    const hour = auto ? (reduce ? 0 : time % 112) : 0;
    const dark = auto ? THREE.MathUtils.smoothstep(hour, 41, 53) * (1 - THREE.MathUtils.smoothstep(hour, 99, 111))
      : Number(timeChoice.value === 'night');
    const mode = weatherChoice.value === 'auto' ? cycle[reduce ? 0 : Math.floor(time / 34) % cycle.length] : weatherChoice.value;
    const target = weather[mode];
    const delta = THREE.MathUtils.clamp(time - previous, 0, .1);
    const rate = reduce ? 1 : 1 - Math.exp(-delta * 2.1);
    previous = time;
    night = blend(night, dark, rate);
    cover = blend(cover, target.cover, rate);
    haze = blend(haze, target.haze, rate);
    rainOpacity = blend(rainOpacity, target.rain, rate);
    snowOpacity = blend(snowOpacity, target.snow, rate);

    blendSky(sky.material.uniforms.top.value, palette.top, night, haze);
    blendSky(sky.material.uniforms.bottom.value, palette.bottom, night, haze);
    blendSky(scene.fog.color, palette.fog, night, haze);
    scene.fog.near = blend(28, 17, haze);
    scene.fog.far = blend(52, 45, haze);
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
    const label = `${dark >= .5 ? '밤' : '낮'} · ${target.label}`;
    if (status.textContent !== label) status.textContent = label;
  };
}
