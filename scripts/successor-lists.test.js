import assert from 'node:assert/strict';
import test from 'node:test';
import { detectSuccessors, officeTargets } from '../src/extended-autoapply.js';
import { readFileSync } from 'node:fs';

const catalog = JSON.parse(readFileSync(new URL('../data/catalog.json', import.meta.url), 'utf8'));
const targets = officeTargets(catalog).map(t => t.officeId === 'nis-director' ? { ...t, holderName: '강금실', formerNames: [] } : t);
const read = title => {
  const review = [];
  const articles = ['제민일보', '연합뉴스'].map((outlet, i) => ({ title: `${title} - ${outlet}`, link: `https://news.google.com/${i}`, date: new Date('2026-12-24T15:00:00Z') }));
  return { found: detectSuccessors(articles, targets, review).filter(f => f.officeId === 'nis-director').map(f => f.name), review: review.filter(r => r.title === '국가정보원장') };
};

test('앞에 현직자 이름이 붙은 직책은 뒤에 나온 다른 장관의 이름으로 바꾸지 않는다', () => {
  assert.deepEqual(read('강금실 국정원장에 홍익표 통일장관…이 대통령 임명안 재가, 2기 외교안보팀 완성'), { found: [], review: [] });
  assert.deepEqual(read('이 대통령, 강금실 국정원장·홍익표 통일장관 임명안 재가').found, []);
});
test('현직자를 언급해도 후임을 밝힌 제목은 그대로 읽는다', () => {
  assert.deepEqual(read('이 대통령, 국정원장에 김새롬 전 차장 임명안 재가').found, ['김새롬']);
  assert.deepEqual(read('강금실 국정원장 후임에 김새롬 임명안 재가').found.filter(n => n !== '김새롬'), []);
  assert.deepEqual(read('강금실 국정원장 사퇴…신임 국정원장에 김새롬 임명안 재가').found, ['김새롬']);
});
