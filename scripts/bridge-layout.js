// 다리의 길(src/bridge-plan.js)을 블렌더가 읽는 배치표로 옮긴다. 길을 고친 뒤에 실행한다.
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { coastRoads, lead, seaRoads } from '../src/bridge-plan.js';

const round = value => +value.toFixed(3);
// 좌표는 다리 한가운데(middle)에서 잰다
export const layout = () => seaRoads.map(({ id, middle, axis, length, centre, body, high, points, props, piers }) => {
  const skip = Math.round(lead / length * (points.length - 1)), from = points[skip].s;      // 어귀는 섬의 길이 맡고 모형은 그 다음부터 시작한다
  return { id, axis: axis.map(round), length: round(length - from * 2), centre: round(centre - from), body, high, piers, props: props.map(({ s, top }) => [round(s - from), round(top)]),
    points: points.slice(skip, -skip).map(({ s, x, y, z, tx, tz }) => [s - from, x - middle[0], y, z - middle[1], tx, tz].map(round)) };
});
export const coast = () => coastRoads.map(line => line.map(at => at.map(round)));
export const coastFile = fileURLToPath(new URL('./blender/coast-roads.json', import.meta.url));
export const layoutFile = fileURLToPath(new URL('./blender/sea-bridges-layout.json', import.meta.url));
if (process.argv[1] === fileURLToPath(import.meta.url)) { writeFileSync(layoutFile, JSON.stringify(layout()) + '\n'); writeFileSync(coastFile, JSON.stringify(coast()) + '\n'); console.log(seaRoads.map(({ name, length, body }) => `${name} ${length.toFixed(1)} (본 다리 ${body * 2})`).join(', ')); }
