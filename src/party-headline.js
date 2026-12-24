// 기사 제목에서 정당 지도부가 새로 정해진 것을 읽는다: '국힘 새 원내대표에 3선 정점식', '김민석, 민주당 새 대표 선출'
import { isPersonName } from './headline-match.js';

export const PARTY_WORDS = { '더불어민주당': '(?:더불어)?민주당?', '국민의힘': '(?:국민의힘|국힘)', '조국혁신당': '(?:조국혁신당|혁신당)', '진보당': '진보당',
  '개혁신당': '개혁신당', '기본소득당': '기본소득당', '사회민주당': '(?:사회민주당|사민당)' };
const ROLES = { '당대표': '당?\\s?대표', '비상대책위원장': '(?:비상대책위원장|비대위원장)', '원내대표': '원내대표', '정책위의장': '정책위의장', '사무총장': '사무총장' };
// 당대표와 비상대책위원장은 같은 자리로 본다.
export const HEADS = ['당대표', '비상대책위원장'];

// 지방의회·시도당·외국 의회, 아직 정해지지 않은 단계, 전당대회·선거 준비 조직의 자리
const OTHER = /의회|시당|도당|지역위|상원|하원|미국|美|영국|대만|청년|대학생|전준위|선관위|선대위|전대\s|창당준비|후보|내정|전망|유력|파전|추대|누구|도전|출마|경선|사퇴한|취소|철회|무효|오보|검토|요구|촉구|예정/;
const DONE = /선출|당선|취임|임명|인선|추인|확정|등극|선임/;
const FRESH = '(?:새|신임|차기)';
const NAME = '([가-힣]{2,4}?)(?:이|가|을|를|은|는)?(?:\\s*(?:국회)?의원)?(?![가-힣])';
const NOTE = `(?:(?:['"‘“][^'"’”]{1,12}['"’”]|[가-힣A-Z·\\s]{0,12}?\\d선|[가-힣]{2,4}파|재선|초선|PK|TK)\\s*){0,3}['"‘“]?`;
const TITLE_END = '(?!\\s*(?:직무|권한)?\\s*(?:대행|대리)|\\s*(?:비서|특보|실장|후보|선거|경선)|[가-힣]*(?:실장|비서))';

export function partyLeadersIn(title) {
  if (OTHER.test(title)) return [];
  const found = [];
  const add = (party, role, name) => {
    if (isPersonName(name) && !found.some(f => f.party === party && f.role === role)) found.push({ party, role, name });
  };
  const parties = Object.entries(PARTY_WORDS).map(([party, word]) => [party, `(?<![가-힣])${word}(?![가-힣])`]);
  const decided = DONE.test(title), fresh = new RegExp(`${FRESH}\\s`).test(title);
  if (!decided && !fresh) return [];
  for (const [party, word] of parties) for (const [role, roleWord] of Object.entries(ROLES)) {
    const post = `${roleWord}${TITLE_END}`;
    const patterns = [
      // 국민의힘(,) 새 원내대표에 당권파 정점식
      `${word}\\s*,?\\s*(?:${FRESH}\\s*)?${post}(?:에|로|으로)?\\s*${NOTE}${NAME}`,
      // 조국혁신당 신장식 대표 선출, 국힘, 임이자 정책위의장 임명
      `${word}\\s*,?\\s*(?<![가-힣])([가-힣]{2,4})\\s*(?:${FRESH}\\s*)?${post}(?:에|로|으로)?\\s*(?:에\\s*)?(?:선출|당선|취임|임명|추인|선임)`,
      // 김민석, 민주당 새 대표 선출
      `(?<![가-힣])([가-힣]{2,4}?)(?:이|가)?(?:\\s*의원)?\\s*,?\\s*(?:'|’)?\\s*${word}\\s*(?:${FRESH}\\s*)?${post}(?:에|로|으로)?\\s*(?:최종\\s*|공식\\s*)?(?:선출|당선|취임|임명|추인|확정|등극|선임)`,
      // 송치용 대한수의사회 정무부회장, 사회민주당 당대표 당선
      `^(?:\\[[^\\]]*\\]\\s*)?([가-힣]{3})\\s[가-힣\\s]{2,20},\\s*${word}\\s*(?:${FRESH}\\s*)?${post}(?:에|로|으로)?\\s*(?:선출|당선|취임)`
    ];
    for (const source of patterns) {
      const match = new RegExp(source).exec(title);
      if (match && isPersonName(match[1])) { add(party, role, match[1]); break; }
    }
  }
  // '민주당 사무총장에 한정애, 정책위의장 권칠승 임명'처럼 당명이 앞에 한 번만 나온 둘째 자리
  const named = parties.filter(([, word]) => new RegExp(word).test(title));
  if (decided && named.length === 1 && found.length) for (const role of ['정책위의장', '사무총장']) {
    const match = new RegExp(`[,·]\\s*${ROLES[role]}${TITLE_END}(?:에|으로)?\\s*${NOTE}${NAME}`).exec(title);
    if (match) add(named[0][0], role, match[1]);
  }
  return found;
}
