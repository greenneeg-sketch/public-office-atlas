import test from 'node:test';
import assert from 'node:assert/strict';
import { changedPhotos, commonsFile, comparePhotoDates, dateInUrl, electedRounds, renderPhotoReport } from './photo-dates.js';

const today = '2026-12-24';
function catalog({ url, startsOn, terms, photo = {}, sourceUrl = 'https://news.example.com/1' }) {
  return {
    organizations: [{ id: 'police', name: '경찰청' }], offices: [{ id: 'chief', organizationId: 'police', title: '경찰청장' }],
    people: [{ id: 'kim', name: '김종철', photo: { url, sourceId: 's', ...photo } }],
    terms: terms ?? [{ officeId: 'chief', personId: 'kim', startsOn, endsOn: null }],
    sources: [{ id: 's', url: sourceUrl, datedOn: '2026-12-14' }]
  };
}
const compare = (data, modified = {}) => comparePhotoDates(data, new Map(Object.entries(modified)), today);

test('사진 주소에 적힌 날짜를 읽고, 날짜가 아닌 숫자는 읽지 않는다', () => {
  assert.equal(dateInUrl('https://img1.newsis.com/2026/11/06/NISI20261106_0001.jpg', today), '2026-11-06');
  assert.equal(dateInUrl('https://x.com/news/photo/202611/123_456.jpg', today), '2026-11-30');   // 달만 알면 그달 말일로 본다
  assert.equal(dateInUrl('https://x.com/PYH2025070112340001300_P4.jpg', today), '2025-07-01');
  assert.equal(dateInUrl('https://x.com/wp-content/uploads/2026/02/Marco.jpeg', today), '2026-02-28');
  assert.equal(dateInUrl('https://x.com/20261399/8820269912.jpg', today), null);
  assert.equal(dateInUrl('https://x.com/20271101/a.jpg', today), null);   // 앞날은 날짜가 아니다
});

test('기관 누리집에 취임 전부터 있던 파일은 전임자 사진으로 의심한다', () => {
  const url = 'https://www.police.go.kr/chief/chief_n/images/main/quick_2.png';
  const { suspect, earlier } = compare(catalog({ url, startsOn: '2026-11-21', sourceUrl: 'https://www.police.go.kr/chief/intro/intro.do' }), { [url]: '2019-12-05' });
  assert.deepEqual([suspect.length, earlier.length], [1, 0]);
  assert.equal(suspect[0].name, '김종철');
  assert.equal(suspect[0].takenOn, '2019-12-05');
});

test('출처를 확인한 날은 사진 날짜로 치지 않는다', () => {
  const { unknown, suspect } = compare(catalog({ url: 'https://www.police.go.kr/a.png', startsOn: '2026-11-21' }));
  assert.deepEqual([unknown.length, suspect.length], [1, 0]);
});

test('취임 전 언론 사진은 의심이 아니라 참고로 나눈다', () => {
  const { suspect, earlier } = compare(catalog({ url: 'https://img1.newsis.com/2026/11/06/a.jpg', startsOn: '2026-11-21' }));
  assert.deepEqual([suspect.length, earlier.length], [0, 1]);
});

test('여러 날짜가 있으면 가장 이른 날짜로 본다', () => {
  const url = 'https://www.police.go.kr/a.png';
  const { suspect } = compare(catalog({ url, startsOn: '2026-11-21', photo: { capturedOn: '2024-01-02' } }), { [url]: '2026-12-01' });
  assert.equal(suspect[0].takenOn, '2024-01-02');
});

test('같은 직책을 연임했으면 첫 취임일과 비교한다', () => {
  const url = 'https://www.police.go.kr/a.png';
  const again = [{ officeId: 'chief', personId: 'kim', startsOn: '2022-07-01', endsOn: '2026-06-30' }, { officeId: 'chief', personId: 'kim', startsOn: '2026-07-01', endsOn: null }];
  assert.equal(compare(catalog({ url, terms: again }), { [url]: '2023-01-01' }).fine, 1);
});

test('경력에 민선 기수가 이어져 있으면 그 첫 임기부터 센다', () => {
  const url = 'https://www.muju.go.kr/a.png';
  const mayor = career => { const data = catalog({ url, startsOn: '2026-07-01' });
    data.offices[0].title = '무주군수'; data.people[0].bio = { career: [{ title: career }] }; return compare(data, { [url]: '2020-03-03' }); };
  assert.equal(mayor('민선 7·8기 무주군수').fine, 1);
  assert.equal(mayor('민선 8기 무주군수').suspect.length, 1);      // 2022년에 처음 맡았으니 2020년 사진은 이상하다
  assert.equal(mayor('민선 6기 무주군수').suspect.length, 1);      // 이어진 임기가 아니다
  assert.equal(mayor('민선 7·8기 진안군수').suspect.length, 1);    // 다른 자리다
});

test('위키백과 단체장 명단에서 연임을 읽는다', () => {
  const rounds = electedRounds(`| [[부산 강서구청장|강서구청장]] || style="x" | || [[더불어민주당]] || [[박상준 (1981년)|박상준]] || 
|-
| [[무주군수]] || style="x" | || [[무소속]] || [[황인홍]] || 3선<ref>민선 7·8·9기</ref>
|-
| [[평창군수]] || style="x" | || [[국민의힘]] || [[심재국]] || 3선<ref>민선 6·8·9기</ref>`);
  assert.deepEqual([...rounds], [['무주군수 황인홍', [7, 8, 9]], ['평창군수 심재국', [6, 8, 9]]]);
  const url = 'https://www.pc.go.kr/a.png', data = catalog({ url, startsOn: '2026-07-01' });
  data.offices[0].title = '평창군수'; data.people[0].name = '심재국';
  const on = date => comparePhotoDates(data, new Map([[url, date]]), today, null, rounds);
  assert.equal(on('2024-03-13').fine, 1);
  assert.equal(on('2019-03-13').suspect.length, 1);   // 중간에 쉰 때는 전임자가 있었다
});

test('취임을 앞둔 한 달 안에 올라온 기관 사진은 참고로만 본다', () => {
  const url = 'https://www.police.go.kr/a.png', data = catalog({ url, startsOn: '2026-07-01' });
  assert.deepEqual([compare(data, { [url]: '2026-06-12' }).earlier.length, compare(data, { [url]: '2026-05-20' }).suspect.length], [1, 1]);
});

test('위키미디어 파일 이름을 원본과 줄인 그림 주소에서 모두 찾는다', () => {
  assert.equal(commonsFile('https://upload.wikimedia.org/wikipedia/commons/8/81/Sanae_Takaichi_portrait.png'), 'File:Sanae Takaichi portrait.png');
  assert.equal(commonsFile('https://upload.wikimedia.org/wikipedia/commons/thumb/0/0f/Kang_%28cropped%29.jpg/500px-Kang.jpg'), 'File:Kang (cropped).jpg');
  assert.equal(commonsFile('https://example.com/a.jpg'), null);
});

test('취임일을 모르거나 물러난 사람은 비교하지 않는다', () => {
  const url = 'https://www.police.go.kr/a.png';
  assert.equal(compare(catalog({ url }), { [url]: '2019-01-01' }).noStart.length, 1);
  const left = compare(catalog({ url, terms: [{ officeId: 'chief', personId: 'kim', startsOn: '2026-01-01', endsOn: '2026-05-01' }] }), { [url]: '2019-01-01' });
  assert.equal(left.suspect.length + left.unknown.length + left.noStart.length + left.fine, 0);
});

test('새로 넣거나 바꾼 사진만 고를 수 있다', () => {
  const before = catalog({ url: 'https://a/1.jpg' }), after = catalog({ url: 'https://a/2.jpg' });
  assert.deepEqual([...changedPhotos(before, after)], ['kim']);
  assert.deepEqual([...changedPhotos(before, structuredClone(before))], []);
});

test('보고서에 이름, 사진 날짜, 취임일, 확인할 주소가 나온다', () => {
  const url = 'https://www.police.go.kr/a.png';
  const text = renderPhotoReport(compare(catalog({ url, startsOn: '2026-11-21' }), { [url]: '2019-12-05' }));
  for (const part of ['김종철', '경찰청장', '2019-12-05', '2026-11-21', url]) assert.ok(text.includes(part), part);
});
