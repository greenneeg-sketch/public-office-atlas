// 모형 파일마다 내용으로 만든 표를 index.html에 적는다. 모형이 바뀌면 주소가 달라져 브라우저에 남은 옛 모형을 쓰지 않는다.
//   node scripts/model-versions.js        표를 다시 적는다(모형을 새로 구운 뒤에 한 번)
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const folder = new URL('../assets/models/', import.meta.url), page = new URL('../index.html', import.meta.url);
const block = /(<script type="application\/json" id="model-versions">)(.*?)(<\/script>)/s;

export const modelVersions = () => Object.fromEntries(readdirSync(folder).filter(file => file.endsWith('.glb')).sort()
  .map(file => [file, createHash('sha256').update(readFileSync(new URL(file, folder))).digest('hex').slice(0, 8)]));
export const writtenVersions = () => JSON.parse(readFileSync(page, 'utf8').match(block)[2]);

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const html = readFileSync(page, 'utf8'), next = html.replace(block, (_, open, __, close) => open + JSON.stringify(modelVersions()) + close);
  if (next !== html) writeFileSync(page, next);
  console.log(next === html ? '바뀐 모형이 없습니다.' : '모형 표를 새로 적었습니다.');
}
