// 검색어 맞추기: 사람들이 흔히 부르는 직함(서울시장, 국방장관, 헌재소장)과 초성을 알아듣고, 많이 찾는 자리를 앞에 둔다.
// 정식 직함에서 규칙으로 만들어 내므로 자리 주인이 바뀌어도 따로 고칠 것이 없다.

const normalize = value => (value ?? '').normalize('NFKC').toLowerCase();
export const compact = value => normalize(value).replace(/[\s\p{P}]+/gu, '');

const PROVINCES = {
  서울특별시: ['서울'], 부산광역시: ['부산'], 대구광역시: ['대구'], 인천광역시: ['인천'], 광주광역시: ['광주'], 대전광역시: ['대전'],
  울산광역시: ['울산'], 세종특별자치시: ['세종'], 경기도: ['경기'], 강원특별자치도: ['강원'], 충청북도: ['충북'], 충청남도: ['충남'],
  전북특별자치도: ['전북'], 전라남도: ['전남'], 경상북도: ['경북'], 경상남도: ['경남'], 제주특별자치도: ['제주']
};

// [정식 이름, 흔히 줄여 부르는 이름들]
const SHORT = [
  ['재정경제부', '재경부'], ['과학기술정보통신부', '과기정통부', '과기부'], ['행정안전부', '행안부'], ['문화체육관광부', '문체부'],
  ['농림축산식품부', '농식품부', '농림부'], ['산업통상부', '산업부'], ['보건복지부', '복지부'], ['기후에너지환경부', '기후부', '환경부'],
  ['고용노동부', '노동부'], ['성평등가족부', '성평등부', '여성가족부', '여가부'], ['국토교통부', '국토부'], ['해양수산부', '해수부'],
  ['중소벤처기업부', '중기부'], ['국가보훈부', '보훈부'], ['기획예산처', '기획처'],
  ['헌법재판소장', '헌재소장'], ['헌법재판관', '헌재재판관'], ['공정거래위원', '공정위원'], ['국민권익위원', '권익위원'],
  ['개인정보보호위원', '개인정보위원', '개보위원'], ['국가인권위원', '인권위원'], ['중앙선거관리위원', '중앙선관위원', '선관위원'],
  ['대통령비서실장', '비서실장'], ['국가안보실', '안보실'], ['대통령경호처', '경호처'], ['육군참모총장', '육참총장'],
  ['해군참모총장', '해참총장'], ['공군참모총장', '공참총장'], ['방위사업청', '방사청'], ['농촌진흥청', '농진청'], ['질병관리청', '질병청'], ['해양경찰청', '해경청']
];

// 자리 하나를 부르는 여러 이름. 다듬은(compact) 글자로 돌려준다. 첫 번째가 정식 직함이다.
export function roleLabels({ title, organization = '', country, aliases = [] }) {
  const names = new Set([title, ...aliases].map(compact));
  if (country === 'KR') {
    const province = PROVINCES[organization];
    if (province && /^(?:시장|도지사)$/.test(title)) {
      names.add(compact(organization).replace(/[시도]$/, '') + title);
      for (const name of province) for (const end of title === '시장' ? ['시장'] : ['지사', '도지사']) names.add(name + end);
    }
    if (title === '통합특별시장') for (const name of ['광주시장', '전남지사', '전남도지사', '전남광주시장', '광주전남시장']) names.add(name);
    if (/^(?:제\d)?차관$/.test(title)) names.add(compact(organization + title));
    for (const name of [...names]) for (const [full, ...shorts] of SHORT) {
      if (name.includes(full)) for (const short of shorts) names.add(name.replace(full, short));
    }
    for (const name of [...names]) {
      const minister = /([가-힣]{2,})부(장관|(?:제\d)?차관)$/.exec(name);
      if (minister) names.add(minister[1].replace(/^.*(?:부총리겸)/, '') + minister[2]).add(minister[0].replace(/^.*부총리겸/, ''));
      if (/위원장$/.test(name) && !/위원회위원장$/.test(name)) names.add(name.replace(/위원장$/, '위원회위원장'));
    }
  }
  return [...names];
}

// 같은 검색어에 여럿이 걸리면 많이 찾는 자리부터 보여 준다.
function weight({ title, organization = '', country, kind }) {
  const home = country === 'KR' ? 45 : country === 'US' ? 10 : 0;
  if (/직무대행|권한대행/.test(title)) return home + 15;
  if (/^대통령$/.test(title)) return home + 50;
  if (/^(?:국무총리|국회의장|대법원장|헌법재판소장)$/.test(title)) return home + 45;
  if (/부총리/.test(title)) return home + 40;
  if (/장관$/.test(title)) return home + 35;
  if (kind === 'party') return home + (/^(?:당대표|대표|총비서)/.test(title) ? 36 : /원내대표$/.test(title) ? 34 : 20);
  if (title === '통합특별시장' || PROVINCES[organization] && /^(?:시장|도지사)$/.test(title)) return home + 30;
  if (/^대통령비서실장$/.test(title)) return home + 32;
  if (/차관$/.test(title)) return home + (/제2/.test(title) ? 20 : 21);
  return home + (/(?:처장|위원장|실장|청장|원장|총장|총재|의장)$/.test(title) && !/지방|경찰청|의회/.test(organization) ? 25 : 5);
}

const INITIAL = /[\u1100-\u1112]/;
const initial = letter => {
  const index = letter.charCodeAt(0) - 0xAC00;
  return index >= 0 && index < 11172 ? String.fromCharCode(0x1100 + Math.floor(index / 588)) : letter;
};
// 검색어에 초성이 섞였으면 글자마다 맞춰 본다. '강금ㅅ'처럼 아직 다 못 친 이름도 맞는다.
function opens(text, query) {
  if (!INITIAL.test(query)) return text.startsWith(query);
  return text.length >= query.length && [...query].every((letter, index) => letter === text[index] || letter === initial(text[index]));
}

export function roleFields(role) {
  return { labels: roleLabels(role), others: [role.organization, role.country, role.status?.label].map(compact), weight: weight(role) };
}

// 0이면 직함으로는 걸리지 않은 것이다.
export function roleScore({ labels, others, weight }, query) {
  const partial = INITIAL.test(query);
  if (partial && query.length < 3) return 0;
  const whole = label => label.length === query.length && opens(label, query);
  const best = labels[0] === query ? 820
    : labels.includes(query) || others.includes(query) ? 800
      : labels.some(whole) ? (whole(labels[0]) ? 680 : 650)
        : [...labels, ...others].some(label => opens(label, query) || label.endsWith(query)) ? 500
          : !partial && [...labels, ...others].some(label => label.includes(query)) ? 400 : 0;
  return best && best + weight;
}

export function nameScore(names, query) {
  return names.includes(query) ? 1000
    : names.some(name => name.length === query.length && opens(name, query)) ? 900
      : names.some(name => name && opens(name, query)) ? 700 : 0;
}

// 검색 결과 카드에 적을 자리. 검색어와 가장 잘 맞는 것을 고른다.
export function matchedRole(person, q) {
  const query = compact(q);
  const scored = person.roles.map(role => ({ role, score: roleScore(roleFields(role), query) }));
  return scored.sort((a, b) => b.score - a.score)[0]?.role;
}
