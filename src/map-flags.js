import * as THREE from 'three';

function star(ctx, x, y, radius) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const angle = -Math.PI / 2 + i * Math.PI / 5;
    const distance = i % 2 ? radius * .382 : radius;
    ctx.lineTo(x + Math.cos(angle) * distance, y + Math.sin(angle) * distance);
  }
  ctx.closePath(); ctx.fill();
}

function circle(ctx, x, y, radius, color) {
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI * 2); ctx.fill();
}

function label(ctx, text, x, y, size, color) {
  ctx.fillStyle = color;
  ctx.font = `700 ${size}px "Apple SD Gothic Neo", "Malgun Gothic", sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y);
}

function institution(ctx, w, h, background, draw) {
  ctx.fillStyle = background; ctx.fillRect(0, 0, w, h);
  ctx.save(); ctx.translate(w / 2, h / 2); ctx.scale(h / 360, h / 360);
  draw(ctx); ctx.restore();
}

function vectorFlag(name, file, fieldColor) {
  const flag = makeFlagDesign(name, (ctx, w, h) => {
    ctx.fillStyle = fieldColor;
    ctx.fillRect(0, 0, w, h);
  });
  const texture = flag.material.map;
  const canvas = texture.image;
  const image = new Image();
  image.addEventListener('load', () => {
    canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
    texture.needsUpdate = true;
  }, { once: true });
  image.src = new URL(`../assets/flags/${file}`, import.meta.url).href;
  return flag;
}

function prosecution(ctx, w, h) {
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h);
  ctx.save(); ctx.translate(w / 2, h * .36); ctx.scale(h / 360, h / 360);
  ctx.rotate(-.42);
  ctx.fillStyle = '#182d51';
  ctx.beginPath(); ctx.arc(0, 0, 66, -.23, 5.7);
  ctx.bezierCurveTo(-13, -45, -50, -6, -19, 19);
  ctx.bezierCurveTo(2, 35, 14, -7, 40, 4); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#cc293b';
  ctx.beginPath(); ctx.moveTo(-53, -51);
  ctx.bezierCurveTo(-1, -101, 81, -76, 72, 11);
  ctx.bezierCurveTo(65, -33, 41, -75, -13, -66);
  ctx.quadraticCurveTo(-36, -62, -53, -51); ctx.fill();
  ctx.restore();
  label(ctx, '공 소 청', w / 2, h * .68, h * .109, '#272d39');
  label(ctx, 'PUBLIC PROSECUTION SERVICE', w / 2, h * .80, h * .047, '#272d39');
}

function american(ctx, w, h) {
  const stripe = h / 13, cantonWidth = w * .4, cantonHeight = stripe * 7;
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#b31942';
  for (let row = 0; row < 13; row += 2) ctx.fillRect(0, stripe * row, w, stripe);
  ctx.fillStyle = '#0a3161'; ctx.fillRect(0, 0, cantonWidth, cantonHeight);
  ctx.fillStyle = '#fff';
  for (let row = 0; row < 9; row++) {
    const offset = row % 2;
    for (let col = 0; col < 6 - offset; col++) {
      star(ctx, cantonWidth * (1 + offset + 2 * col) / 12, cantonHeight * (row + 1) / 10, h * .0308);
    }
  }
}

function powMia(ctx, w, h) {
  institution(ctx, w, h, '#1a1c20', ink => {
    label(ink, 'POW ★ MIA', 0, -96, 47, '#fff');
    circle(ink, 0, -1, 69, '#fff');
    ink.fillStyle = '#15171b';
    ink.beginPath(); ink.moveTo(-56, 43); ink.lineTo(-35, 12); ink.lineTo(-28, -19);
    ink.quadraticCurveTo(-25, -57, 9, -50); ink.quadraticCurveTo(29, -44, 30, -18);
    ink.lineTo(41, -3); ink.lineTo(29, 1); ink.lineTo(26, 14); ink.lineTo(13, 16);
    ink.lineTo(25, 48); ink.quadraticCurveTo(-6, 71, -56, 43); ink.fill();
    label(ink, 'YOU ARE NOT FORGOTTEN', 0, 102, 23, '#fff');
  });
}

export function makeFlagDesign(name, painter, ratio = 1.5) {
  const canvas = document.createElement('canvas');
  canvas.height = 480;
  canvas.width = Math.round(canvas.height * ratio);
  painter(canvas.getContext('2d'), canvas.width, canvas.height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return { name, ratio, material: new THREE.MeshBasicMaterial({ map: texture, side: THREE.DoubleSide, toneMapped: false }) };
}

export function makeBuildingFlags(drawTaegeukgi) {
  return {
    korea: makeFlagDesign('태극기', drawTaegeukgi),
    phoenix: vectorFlag('봉황기', 'presidential-standard.svg', '#006d9d'),
    assembly: vectorFlag('국회기', 'national-assembly.svg', '#0c2b80'),
    court: vectorFlag('법원기', 'korean-courts.svg', '#003478'),
    constitution: vectorFlag('헌법재판소기', 'constitutional-court.svg', '#003478'),
    prosecution: makeFlagDesign('공소청기', prosecution),
    american: makeFlagDesign('성조기', american, 1.9),
    powMia: makeFlagDesign('POW/MIA기', powMia)
  };
}

const flutteringFlags = [];
let lastFlagTime;
export function updateBuildingFlags(time, steady) {
  const phase = steady ? 0 : time;
  if (phase === lastFlagTime) return;
  lastFlagTime = phase;
  for (const { fabric, span, hoist, offset } of flutteringFlags) {
    const { position, uv } = fabric.attributes;
    const gust = steady ? 0 : .63 + .37 * Math.sin(time * .74 + offset);
    for (let i = 0; i < position.count; i++) {
      const u = uv.getX(i), v = uv.getY(i);
      // Keep the edge on the mast fixed and leave the graphic's width intact.
      const wave = phase * 2.4 - u * 6.6 + v * .65 + offset;
      position.setY(i, (v - .5) * hoist - hoist * .032 * u * u + gust * hoist * .027 * u * Math.sin(wave));
      position.setZ(i, span * u ** 1.45 * (.025 * Math.sin(u * 4.8) + .065 * gust * Math.sin(wave)));
    }
    position.needsUpdate = true;
  }
}

const poleMaterial = new THREE.MeshStandardMaterial({ color: 0xa5afb0, roughness: .58, metalness: .26 });
const finialMaterial = new THREE.MeshStandardMaterial({ color: 0xc9a34d, roughness: .57, metalness: .2 });

export function addFlagpole(group, { x, y = 0, z, height, width, flags, gold = true, angle = .12 }) {
  const mast = new THREE.Group();
  mast.name = 'flagpole';
  mast.position.set(x, y, z);
  mast.rotation.y = angle;
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(.018, .024, height, 12), poleMaterial);
  pole.position.y = height / 2;
  const finial = new THREE.Mesh(new THREE.SphereGeometry(.033, 10, 7), gold ? finialMaterial : poleMaterial);
  finial.scale.y = 1.25;
  finial.position.y = height + .017;
  mast.add(pole, finial);
  let top = height - .06;
  for (const [index, flag] of flags.entries()) {
    const span = index === 0 ? width : width * .74;
    const hoist = span / flag.ratio;
    const fabric = new THREE.PlaneGeometry(span, hoist, 16, 6);
    fabric.computeBoundingSphere();
    fabric.boundingSphere.radius += span * .10;
    flutteringFlags.push({ fabric, span, hoist, offset: flutteringFlags.length * .61 });
    const cloth = new THREE.Mesh(fabric, flag.material);
    cloth.name = flag.name;
    cloth.position.set(.016 + span / 2, top - hoist / 2, 0);
    mast.add(cloth);
    top -= hoist + .10;
  }
  group.add(mast);
}
