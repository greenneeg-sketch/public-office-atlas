import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { loadFigure } from './figures.js?v=year';
import { joints } from './crew-pose.js?v=stairs';

// 기자단 한 사람을 뼈대 하나에 묶어 한 번에 그린다. 피부·머리카락·눈의 윤기는 점마다 담는다.
const crewFigure = loadFigure('reporters.glb');
const roughness = { skin: .58, hair: .5, eye: .1, gloss: .32 };
/** 촬영 카메라 위의 조명. 밤에 렌즈 앞에 선 사람만 밝힌다. 지도 전체의 조명 수가 늘지 않아 다른 재질은 그대로다. */
export const cameraLamp = { value: 0 };
/** 건물 안의 실내등. 하늘섬 안을 걷는 동안에만 켠다. */
export const roomLamp = { value: 0 };
// lamp를 따로 주면 그 사람만 실내등을 받는다
function makeCloth(lamp, glow) {
const cloth = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .86 });
cloth.onBeforeCompile = shader => {
  shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float sheen;\nvarying float vSheen;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSheen = sheen;');
  shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vSheen;')
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vSheen;');
  shader.uniforms.cameraLamp = cameraLamp; shader.uniforms.roomLamp = lamp;
  if (glow) { shader.uniforms.screenGlow = glow; shader.defines = { ...shader.defines, SCREEN_GLOW: '' }; }
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nuniform float cameraLamp, roomLamp;\n#ifdef SCREEN_GLOW\nuniform vec4 screenGlow;\n#endif')
    .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(1., .96, .89) * roomLamp * (.62 + .38 * inverseTransformDirection(normal, viewMatrix).y);
      reflectedLight.directDiffuse += diffuseColor.rgb * vec3(1., .93, .82) * cameraLamp
        * saturate(dot(normal, normalize(vViewPosition))) / (1. + .22 * dot(vViewPosition, vViewPosition));
      #ifdef SCREEN_GLOW
        vec3 toScreen = (viewMatrix * vec4(screenGlow.xyz, 1.)).xyz + vViewPosition;
        reflectedLight.directDiffuse += diffuseColor.rgb * vec3(.52, .74, 1.) * screenGlow.w * saturate(dot(normal, normalize(toScreen)) * .85 + .15) / (1. + 14. * dot(toScreen, toScreen));
      #endif`);
};
if (glow) cloth.customProgramCacheKey = () => 'screen-glow';
return cloth;
}
const cloth = makeCloth(roomLamp);
// 작은 화면에서는 기자단 그림자를 그리지 않아 부담을 줄인다.
const shadows = Math.min(innerWidth, innerHeight) >= 600;
const warn = error => console.warn('기자단 모델을 불러오지 못해 간단한 모양을 보여줍니다.', error);

const [shoulderX, shoulderY] = joints.shoulder, [hipX, hipY] = joints.hip;
// 모형은 머리가 큰 4등신이다. 다리를 늘이고 머리를 줄여 5.7등신으로 보여준다. crew-pose.js의 자세 계산은 그대로 쓴다.
const lift = .05, legLong = (hipY + lift) / hipY, headSize = .83, neckY = .778;
const headY = neckY + (joints.head - neckY) * headSize + lift, kneeY = joints.knee * legLong, thighLong = hipY + lift - kneeY;
// 뼈: 몸통, 머리, 오른팔(위·아래·손), 왼팔, 오른다리(위·아래), 왼다리
const rests = [[0, 0, 0], [0, headY, 0],
  ...[-1, 1].flatMap(side => [shoulderY, joints.elbow, joints.wrist].map(y => [side * shoulderX, y + lift, 0])),
  ...[-1, 1].flatMap(side => [hipY + lift, kneeY].map(y => [side * hipX, y, 0]))];
const [body, head, armBone, legBone] = [0, 1, 2, 8];
const holding = {
  camera: ['handR-cup', 'handL-open'], microphone: ['handR-grip', 'handL-open'],
  notebook: ['handR-pen', 'handL-hold'], speaker: ['handR-open', 'handL-open']
};
const { smoothstep } = THREE.MathUtils;

// 조각 이름과 높이로 어느 뼈를 따라 움직일지 정한다: [뼈, 다음 뼈, 다음 뼈의 몫]
function follow(name, y) {
  if (/^(head|hair|glasses|headset)/.test(name)) return [head, head, 0];
  const left = /^(arm|hand|leg|foot)L/.test(name) ? 1 : 0;
  if (name.startsWith('hand')) return [armBone + left * 3 + 2, 0, 0];
  if (name.startsWith('arm')) return [armBone + left * 3, armBone + left * 3 + 1, 1 - smoothstep(y, joints.elbow - .026, joints.elbow + .026)];
  if (name.startsWith('foot')) return [legBone + left * 2 + 1, 0, 0];
  if (name.startsWith('leg')) return [legBone + left * 2, legBone + left * 2 + 1, 1 - smoothstep(y, joints.knee - .032, joints.knee + .032)];
  return [body, body, 0];
}

function gather(parts, names, tones, skinned) {
  const shapes = names.flatMap(name => (parts.get(name) ?? []).map(({ look, geometry: source }) => {
    const geometry = source.clone(), { position, color } = geometry.attributes, tone = tones[look];
    const count = position.count, sheen = new Float32Array(count).fill(roughness[look] ?? .86);
    for (let i = 0; tone && i < count; i++) color.setXYZ(i, color.getX(i) * tone.r, color.getY(i) * tone.g, color.getZ(i) * tone.b);
    geometry.setAttribute('sheen', new THREE.BufferAttribute(sheen, 1));
    if (skinned) {
      const bones = new Uint16Array(count * 4), weights = new Float32Array(count * 4);
      const top = /^(head|hair|glasses|headset)/.test(name), leg = /^(leg|foot)/.test(name);
      for (let i = 0; i < count; i++) {
        const [bone, next, share] = follow(name, position.getY(i));
        bones.set([bone, next], i * 4);
        weights.set([1 - share, share], i * 4);
        position.setY(i, leg ? position.getY(i) * legLong : position.getY(i) + (top ? headY : lift));
      }
      geometry.setAttribute('skinIndex', new THREE.BufferAttribute(bones, 4));
      geometry.setAttribute('skinWeight', new THREE.BufferAttribute(weights, 4));
    }
    return geometry;
  }));
  const geometry = mergeGeometries(shapes);
  for (const shape of shapes) shape.dispose();
  return geometry;
}

const gears = new Map();
export function wearGear(group, name) {
  crewFigure.then(parts => {
    if (!gears.has(name)) gears.set(name, gather(parts, [name], {}, false));
    const mesh = new THREE.Mesh(gears.get(name), cloth);
    mesh.castShadow = shadows;
    mesh.receiveShadow = true;
    group.add(mesh);
  }).catch(() => {});
}

const down = new THREE.Vector3(0, -1, 0), way = new THREE.Vector3();
const axes = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], turn = new THREE.Matrix4();

/** wear: 모델 조각 이름들. 마지막 'shoe'나 'sneaker'는 신발이다. 나머지는 재질마다의 색이다. */
export function createFigure({ role, wear, name = '', jacket, lapel = jacket, sleeve = jacket, shirt = 0xf1eee5, pants, skin, hair, lamp, glow }) {
  const person = new THREE.Group();
  person.name = name;
  const bones = rests.map(at => {
    const bone = new THREE.Bone();
    bone.position.set(...at);
    person.add(bone);
    return bone;
  });
  bones[head].scale.setScalar(headSize);
  const equipment = new THREE.Group();
  person.add(equipment);
  if (role !== 'speaker') wearGear(equipment, role);

  const tones = Object.fromEntries(Object.entries({ jacket, lapel, sleeve, shirt, pants, skin, hair }).map(([look, color]) => [look, new THREE.Color(color)]));
  tones.skin.multiplyScalar(1.12);
  tones.hair.multiplyScalar(1.5);
  const cut = wear.includes('body-puffer') ? 'puffer' : 'suit', shoe = wear.at(-1);
  const names = ['neck', ...wear.slice(0, -1), ...['R', 'L'].flatMap(side => [`arm${side}-${cut}`, `leg${side}`, `foot${side}-${shoe}`]), ...holding[role]];
  crewFigure.then(parts => {
    const mesh = new THREE.SkinnedMesh(gather(parts, names, tones, true), lamp ? makeCloth(lamp, glow) : cloth);
    mesh.bind(new THREE.Skeleton(bones, rests.map(([x, y, z]) => new THREE.Matrix4().makeTranslation(-x, -y, -z))), new THREE.Matrix4());
    mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, .5, 0), .75);
    mesh.castShadow = shadows;
    mesh.receiveShadow = true;
    person.add(mesh);
  }).catch(error => {
    warn(error);
    const coat = new THREE.Mesh(new THREE.CapsuleGeometry(.12, .45, 4, 10), new THREE.MeshStandardMaterial({ color: jacket }));
    const face = new THREE.Mesh(new THREE.SphereGeometry(.09, 14, 10), new THREE.MeshStandardMaterial({ color: skin }));
    coat.position.y = .36; face.position.y = headY;
    person.add(coat, face);
  });

  function apply({ arms, legs, gear }) {
    for (const [i, { shoulder, elbow, wrist, fingers, palm, thumb, side }] of arms.entries()) {
      const [upper, fore, hand] = bones.slice(armBone + i * 3, armBone + i * 3 + 3);
      upper.quaternion.setFromUnitVectors(down, way.fromArray(elbow).sub(upper.position.fromArray(shoulder)).normalize());
      upper.position.y += lift;
      fore.quaternion.setFromUnitVectors(down, way.fromArray(wrist).sub(fore.position.fromArray(elbow)).normalize());
      fore.position.y += lift;
      hand.position.fromArray(wrist);
      hand.position.y += lift;
      axes[0].fromArray(palm).multiplyScalar(-side); axes[1].fromArray(fingers).negate(); axes[2].fromArray(thumb);
      hand.quaternion.setFromRotationMatrix(turn.makeBasis(...axes));
    }
    for (const [i, { hip, knee }] of legs.entries()) {
      const thigh = bones[legBone + i * 2], shin = bones[legBone + i * 2 + 1];
      thigh.rotation.x = hip;
      shin.position.set(thigh.position.x, hipY + lift - thighLong * Math.cos(hip), -thighLong * Math.sin(hip));
      shin.rotation.x = hip + knee;
    }
    if (gear) {
      equipment.position.fromArray(gear.at);
      equipment.position.y += lift;
      axes[1].fromArray(gear.up); axes[2].fromArray(gear.front); axes[0].crossVectors(axes[1], axes[2]);
      equipment.quaternion.setFromRotationMatrix(turn.makeBasis(...axes));
    }
  }
  return { person, head: bones[head], bones, hands: [bones[armBone + 2], bones[armBone + 5]], equipment, apply, camera: role === 'camera', microphone: role === 'microphone', notebook: role === 'notebook' };
}
