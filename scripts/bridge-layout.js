// 다리의 길(src/bridge-plan.js)을 블렌더가 읽는 배치표로 옮긴다. 길을 고친 뒤에 실행한다.
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { seaRoads } from '../src/bridge-plan.js';

const round = value => +value.toFixed(3);
// 좌표는 다리 한가운데(middle)에서 잰다
export const layout = () => seaRoads.map(({ id, middle, axis, length, centre, body, high, points, props, piers }) => ({
  id, axis: axis.map(round), length: round(length), centre: round(centre), body, high, piers, props: props.map(({ s, top }) => [round(s), round(top)]),
  points: points.map(({ s, x, y, z, tx, tz }) => [s, x - middle[0], y, z - middle[1], tx, tz].map(round))
}));
export const layoutFile = fileURLToPath(new URL('./blender/sea-bridges-layout.json', import.meta.url));
if (process.argv[1] === fileURLToPath(import.meta.url)) { writeFileSync(layoutFile, JSON.stringify(layout()) + '\n'); console.log(seaRoads.map(({ name, length, body }) => `${name} ${length.toFixed(1)} (본 다리 ${body * 2})`).join(', ')); }
