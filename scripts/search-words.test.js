import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPeopleApi } from '../src/people-api.js';
import { matchedRole, nameScore, roleLabels } from '../src/search-words.js';

const api = await loadPeopleApi();
const first = q => {
  const person = api.search({ q, limit: 1 }).data[0];
  const role = person && matchedRole(person, q);
  return role && `${role.organization} ${role.title}`;
};

// 사람 이름이 아니라 자리로 견준다. 자리 주인이 바뀌어도 시험은 그대로 맞아야 한다.
const everyday = {
  서울시장: '서울특별시 시장', '서울 시장': '서울특별시 시장', 서울특별시장: '서울특별시 시장', 부산시장: '부산광역시 시장', 세종시장: '세종특별자치시 시장',
  경기지사: '경기도 도지사', 경기도지사: '경기도 도지사', 강원지사: '강원특별자치도 도지사', 경남지사: '경상남도 도지사', 제주지사: '제주특별자치도 도지사',
  광주시장: '전남광주통합특별시 통합특별시장', 전남지사: '전남광주통합특별시 통합특별시장',
  국방장관: '국방부 국방부 장관', '국방부 장관': '국방부 국방부 장관', 외교장관: '외교부 외교부 장관', 법무장관: '법무부 법무부 장관',
  '행안부 장관': '행정안전부 행정안전부 장관', 행안장관: '행정안전부 행정안전부 장관', '복지부 장관': '보건복지부 보건복지부 장관',
  '외교부 차관': '외교부 제1차관',
  헌재소장: '사법부 헌법재판소장', 공정위원장: '행정부 공정거래위원장', '공정거래위원회 위원장': '행정부 공정거래위원장', 비서실장: '행정부 대통령비서실장',
  금감원장: '행정부 금융감독원장', 한은총재: '행정부 한국은행 총재', '한국은행 총재': '행정부 한국은행 총재'
};
for (const [q, office] of Object.entries(everyday)) {
  test(`‘${q}’로 찾으면 그 자리가 맨 앞에 나온다`, () => {
    const found = first(q);
    assert.ok(found, `${q}: 결과 없음`);
    assert.equal(found.split(' ').slice(1).join(' '), office.split(' ').slice(1).join(' '));
    if (/시장|지사/.test(q)) assert.equal(found, office);
  });
}

test('초성과 아직 다 치지 못한 이름으로 찾는다', () => {
  assert.equal(nameScore(['정청래'], 'ㅈㅊㄹ'.normalize('NFKC')), 900);
  assert.equal(nameScore(['정청래'], '정청ㄹ'.normalize('NFKC')), 900);
  assert.equal(nameScore(['정청래'], 'ㅈㅊ'.normalize('NFKC')), 700);
  assert.equal(nameScore(['정청래'], 'ㅊㄹ'.normalize('NFKC')), 0);
  assert.match(first('ㄱㅊㅊㅈ'), /경찰청장$/);
});

test('다른 나라 장관에는 우리나라식 줄임말을 붙이지 않는다', () => {
  assert.deepEqual(roleLabels({ title: '국방부 장관', organization: '미국', country: 'US' }), ['국방부장관']);
});
