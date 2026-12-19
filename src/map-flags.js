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

function mugunghwa(ctx, text, petals, center, ink, rays = false) {
  ctx.fillStyle = petals;
  for (let i = 0; i < 5; i++) {
    ctx.save();
    ctx.rotate(i * Math.PI * 2 / 5);
    ctx.beginPath(); ctx.moveTo(0, -17);
    ctx.bezierCurveTo(-39, -34, -51, -87, -22, -91);
    ctx.quadraticCurveTo(-8, -101, 5, -91);
    ctx.bezierCurveTo(33, -100, 48, -66, 21, -35);
    ctx.closePath(); ctx.fill();
    if (rays) { ctx.strokeStyle = '#deaf66'; ctx.lineWidth = 3.3; ctx.stroke(); }
    ctx.restore();
  }
  if (rays) {
    ctx.fillStyle = '#f0c97d';
    for (let i = 0; i < 15; i++) {
      ctx.save(); ctx.rotate(i * Math.PI * 2 / 15);
      ctx.beginPath(); ctx.moveTo(-6, -28); ctx.lineTo(1, -59); ctx.lineTo(5, -29); ctx.fill();
      ctx.restore();
    }
  }
  circle(ctx, 0, 0, 33, center);
  label(ctx, text, 0, 1, 28, ink);
}

function institution(ctx, w, h, background, draw) {
  ctx.fillStyle = background; ctx.fillRect(0, 0, w, h);
  ctx.save(); ctx.translate(w / 2, h / 2); ctx.scale(h / 360, h / 360);
  draw(ctx); ctx.restore();
}

function phoenix(ctx, w, h) {
  institution(ctx, w, h, '#1277ad', ink => {
    for (const side of [-1, 1]) {
      ink.save(); ink.scale(side, 1);
      ink.fillStyle = '#e4c153';
      ink.beginPath(); ink.moveTo(16, -41); ink.quadraticCurveTo(36, -59, 44, -36);
      ink.bezierCurveTo(63, -29, 67, -6, 70, 17);
      ink.quadraticCurveTo(72, 39, 104, 59);
      ink.quadraticCurveTo(75, 63, 53, 41);
      ink.quadraticCurveTo(61, 55, 76, 69);
      ink.quadraticCurveTo(39, 58, 35, 20);
      ink.quadraticCurveTo(21, 3, 30, -26);
      ink.lineTo(13, -29); ink.lineTo(26, -35); ink.closePath(); ink.fill();
      ink.strokeStyle = '#f8df79'; ink.lineWidth = 4;
      for (let i = 0; i < 5; i++) {
        ink.beginPath(); ink.moveTo(41, 6 + i * 4);
        ink.quadraticCurveTo(55 + i * 6, -13 - i * 6, 74 + i * 8, -36 - i * 6); ink.stroke();
      }
      circle(ink, 35, -35, 2.3, '#9c791c');
      ink.restore();
    }
    ink.save(); ink.translate(0, 40); ink.scale(.25, .25);
    mugunghwa(ink, '', '#f3d267', '#e3aa38', '#c39c33'); ink.restore();
  });
}

function court(ctx) {
  ctx.fillStyle = '#eed550';
  for (let i = 0; i < 25; i++) {
    ctx.save(); ctx.rotate(i * Math.PI * 2 / 25);
    ctx.beginPath(); ctx.ellipse(0, i % 5 === 0 ? -61 : -56, i % 5 === 0 ? 11 : 6, i % 5 === 0 ? 32 : 19, 0, 0, Math.PI * 2);
    ctx.fill(); ctx.restore();
  }
  ctx.fillStyle = '#fff9dd';
  ctx.beginPath(); ctx.moveTo(-39, -22); ctx.quadraticCurveTo(-16, -31, 0, -20);
  ctx.quadraticCurveTo(16, -31, 39, -22); ctx.lineTo(39, 23);
  ctx.quadraticCurveTo(15, 15, 0, 25); ctx.quadraticCurveTo(-15, 15, -39, 23); ctx.closePath(); ctx.fill();
  label(ctx, '법원', 0, 1, 31, '#635723');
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
    phoenix: makeFlagDesign('봉황기', phoenix),
    assembly: makeFlagDesign('국회기', (ctx, w, h) => institution(ctx, w, h, '#76bde4', ink =>
      mugunghwa(ink, '국회', '#e3b743', '#f8e7b3', '#6b5422'))),
    court: makeFlagDesign('법원기', (ctx, w, h) => institution(ctx, w, h, '#29266b', court)),
    constitution: makeFlagDesign('헌법재판소기', (ctx, w, h) => institution(ctx, w, h, '#21355f', ink =>
      mugunghwa(ink, '헌법', '#872c2c', '#fff5d2', '#6e2626', true))),
    prosecution: makeFlagDesign('공소청기', prosecution),
    american: makeFlagDesign('성조기', american, 1.9),
    powMia: makeFlagDesign('POW/MIA기', powMia)
  };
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
    const vertices = fabric.attributes.position;
    for (let i = 0; i < vertices.count; i++) {
      const u = fabric.attributes.uv.getX(i), v = fabric.attributes.uv.getY(i);
      vertices.setY(i, vertices.getY(i) - hoist * .085 * u * u);
      vertices.setZ(i, span * .074 * u * Math.sin(u * Math.PI * 3 - v * .7));
    }
    const cloth = new THREE.Mesh(fabric, flag.material);
    cloth.name = flag.name;
    cloth.position.set(.016 + span / 2, top - hoist / 2, 0);
    mast.add(cloth);
    top -= hoist + .10;
  }
  group.add(mast);
}
