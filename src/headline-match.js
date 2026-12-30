// 기사 제목에서 '누가 어느 직책에 어떻게 됐는지'를 읽는다.
// 단어가 함께 들어 있는 것만으로는 인정하지 않는다. 이름과 직책이 붙어 있고 그 사람의 일일 때만 읽는다.
const SURNAMES = new Set([...'김이박최정강조윤장임한오서신권황안송류유홍전고문양손배백허남심노하곽성차주우구민진지엄채원천방공현함변염여추도소석선설마길연위표명기반왕금옥육인맹제모탁국어은편용예경봉사부태피감승시']);
const DOUBLE_SURNAMES = ['남궁', '선우', '황보', '제갈', '사공', '독고', '서문'];
const REGIONS = ['서울', '부산', '대구', '인천', '광주', '대전', '울산', '세종', '경기', '강원', '충북', '충남', '전북', '전남',
  '경북', '경남', '제주', '충청', '전라', '경상', '호남', '영남', '수도권', '중부', '남부', '북부', '동해', '서해', '남해'];
const COUNTRIES = ['미국', '중국', '일본', '북한', '러시아', '영국', '프랑스', '독일', '이탈리아', '캐나다', '호주', '인도', '이란',
  '이라크', '이스라엘', '우크라이나', '우크라', '대만', '베트남', '태국', '터키', '튀르키예', '폴란드', '스페인', '브라질',
  '멕시코', '페루', '시리아', '사우디', '이집트', '필리핀', '몽골', '유럽', '트럼프', '한국계'];
const NOT_NAMES = new Set(['대통령', '이대통령', '한국인', '신임장', '임명장', '임명안', '임명식', '이임식', '취임식', '전임자', '후임자',
  '내정자', '후보자', '당선인', '당선자', '여성가', '정부가', '정부는', '정부서', '국회가', '국회서', '국회는', '여야가', '이달말',
  '오늘부', '내년초', '연말께', '최고위', '최종안', '주요국', '차기에', '공직자', '공무원', '공석에', '공식화', '전격적', '전문가',
  '전직원', '현직자', '인사안', '인선안', '인사혁', '지휘부', '지도부', '사무처', '사무국', '위원장', '의원이', '의원을', '장관이',
  '장관은', '장관급', '차관급', '차관이', '부시장', '부군수', '부구청', '부지사', '부교육', '부위원', '정무직', '정무수', '민주당',
  '국민의', '조국당', '진보당', '개혁신', '경찰관', '경찰이', '검찰이', '법원이', '법무부', '국방부', '외교부', '교육부', '통일부',
  '기재부', '재경부', '행안부', '문체부', '산업부', '복지부', '노동부', '국토부', '해수부', '중기부', '보훈부', '기후부',
  '안보실', '경호처', '국정원', '감사원', '방위사', '국세청', '관세청', '조달청', '통계청', '소방청', '경찰청', '육군이', '해군이',
  '공군이', '주미대', '주중대', '주일대', '한달만', '석달만', '일주일', '사상첫', '역대급', '여론조', '임기말', '연임에', '연임안']);

const SHORT_WORDS = new Set(['신임', '전격', '공식', '정식', '최종', '이임', '강행', '임명', '임기', '선임', '조직', '현장', '안보', '전임',
  '현직', '오늘', '내일', '이번', '정부', '정권', '여당', '여야', '국회', '국힘', '국민', '전국', '인사', '인선', '주요', '주말', '지역',
  '지방', '지난', '지명', '연임', '유임', '유력', '한국', '경찰', '검찰', '경찰', '민주', '진보', '조국', '표창', '금융', '기관', '기업',
  '신규', '신설', '차기', '차관', '장관', '총리', '총장', '청장', '원장', '의장', '위원', '의원', '예비', '사상', '사임', '사퇴', '사의',
  '마침', '이어', '이후', '이날', '추가', '공석', '공백', '고위', '도청', '시청', '구청', '시장', '변화', '문책', '정무', '정책', '제청',
  '강조', '강력', '성탄', '연말', '연초', '원내', '전원', '전체', '최초', '최고', '남성', '여성', '육군', '해군', '공군', '해병', '국방',
  '국세', '관세', '방위', '소방', '법원', '법관', '대법', '대통', '대표', '대행', '대신', '대장', '중장', '소장', '준장', '부장', '부산']);

export const cleanTitle = title => title.normalize('NFC').replace(/\s+-\s+[^-]+$/, '').trim();
const escape = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// 두 글자 이름은 일반 낱말과 구분하기 어려워, 아래 낱말을 빼고도 자동 반영하지 않고 사람이 확인한다.
export function isPersonName(name) {
  if (!name || /^(?:선출|임명|취임|당선|지명|내정|보임|사퇴|사임|해임|면직|퇴임|권한|직무|대행|승진|임박|발탁|금명간)/.test(name) || NOT_NAMES.has(name) || COUNTRIES.includes(name)) return false;
  if (REGIONS.some(region => name === region || (name.startsWith(region) && /^(시|도|시청|도청|지방|지역|교육|경찰)/.test(name.slice(region.length))))) return false;
  if (name.length === 4) return DOUBLE_SURNAMES.some(surname => name.startsWith(surname));
  return SURNAMES.has(name[0]) && (name.length === 3 || (name.length === 2 && !SHORT_WORDS.has(name)));
}

const NAME = '([가-힣]{3,4}?|[가-힣]{2})(?:씨|을|를|이|가|은|는)?(?![가-힣])';
const NAME_BEFORE = '(?<![가-힣])([가-힣]{2,4})(?:이|가)?';
const MODIFIERS = '(?:신임|현|초대|제?\\s?\\d{1,3}\\s?대)';
const role = keyword => [...keyword.replace(/\s+/g, '')].map(escape).join('\\s?');
const NOT_ACTING = '(?!\\s*(?:직무|권한)?\\s*(?:대행|대리))';
const START = '(?<![가-힣A-Za-z])';

// 다른 지역·외국의 같은 직책이거나 전직이면 이 직책의 이야기가 아니다.
export function otherOffice(before, keyword) {
  const previous = before.trimEnd();
  if (/(?:^|[^가-힣])(?:전|前|옛)$/.test(previous)) return true;
  if (COUNTRIES.some(country => previous.endsWith(country))) return true;
  // 지방의회·공단·대학의 위원장이나 지사, 정당 대표나 장관의 비서실장
  if (/(?:의회|공단|공사|한전|대학|대학교|협회|재단|병원|은행|노조|연맹)$/.test(previous)) return true;
  if (keyword === '비서실장' && !/대통령$/.test(previous) && /(?:대표|장관|의장|지사|시장|총리|교육감|원장|회장|총장|군수|구청장)$/.test(previous)) return true;
  return !REGIONS.some(region => keyword.startsWith(region)) && /지방$/.test(previous)
    || (!/(시장|군수|구청장|지사|교육감|의장|법원장|지법장|고법장)$/.test(keyword) && REGIONS.some(region => previous.endsWith(region)));
}
// 정규식은 느리므로 제목에 직책 이름이 실제로 있는 것만 자세히 읽는다.
export const compact = text => text.replace(/\s+/g, '');
function mentioned(title, keywords) {
  const joined = compact(title);
  return keywords.filter(keyword => joined.includes(compact(keyword)));
}
export const foreignHeadline = title => COUNTRIES.some(country => new RegExp(`^(?:\\[[^\\]]*\\]\\s*)?${country}(?:[,\\s]|$)`).test(title));

function firstName(title, keyword, patterns) {
  for (const { source, nameGroup = 1 } of patterns) {
    for (const match of title.matchAll(new RegExp(source, 'g'))) {
      const at = match.index + match[0].search(new RegExp(role(keyword)));
      if (otherOffice(title.slice(0, at), keyword)) continue;
      // "법무부 차관에 서정민 서울동부공소청장 임명"에서 뒤의 직책은 전 직책이다.
      if (at > match.index && /[장관사인석령]\s?(?:에|으로|로)\s*(?:신임\s*)?$/.test(title.slice(0, match.index))) continue;
      // "신임 비서실장 임광현 국세청장 임명"도 마찬가지로 앞의 직책에 임명된 것이다.
      if (at > match.index && (/신임\s*[가-힣\s]{1,14}(?:장관|차관|장|수석|비서관|대사|총리|사령관)\s*,?\s*$/.test(title.slice(0, match.index))
        || /(?:장관|차관|[실청처원]장|총장|총재|수석|비서관|대사|총리|사령관)\s+$/.test(title.slice(0, match.index)))) continue;
      if (isPersonName(match[nameGroup])) return match[nameGroup];
    }
  }
  return null;
}

// "비서관에 '해커 출신' 김휘강 교수 임명"의 따옴표 수식어와 "경남경찰청장 직무대리 취임"의 직무대리를 뺀다.
// 시도경찰청장은 승진 절차가 끝날 때까지 직무대리로 취임하는 일이 있어 새 청장으로 본다. 본청장의 직무대리는 대행이다.
export const tidy = title => title.replace(/(에|엔|은|는)\s*['‘’"“”][^'‘’"“”]{1,12}['‘’"“”]\s*(?=[가-힣]{2,4}(?![가-힣]))/g, '$1 ')
  .replace(/국회\s+(?=[가-힣]{2,20}위원장)/g, '')
  // "경기도의회 전반기 의장에 민주당 3선 홍길동 의원 선출"의 전반기·정당·선수
  .replace(/(의회)\s*(?:제?\d+대\s*)?(?:전|후)반기\s*(?=의장)/g, '$1 ')
  .replace(/((?:의장|위원장)(?:에|엔))\s*(?:(?:더불어민주당|민주당?|국민의힘|국힘|조국혁신당|\d선|초선|재선|신임)\s+)+(?=[가-힣]{2,4}(?![가-힣]))/g, '$1 ')
  .replace(/([가-힣]{3})\s의원(?=,?\s[^,…]{0,16}(?:의장|위원장)\s*(?:에\s*)?(?:선출|당선|취임))/g, '$1')
  .replace(/([가-힣]{2,}(?<!본)경찰청장)\s*직무대리(?=\s*(?:공식\s*)?취임)/g, '$1');

// "국방부 차관에 홍길동 전 합참차장 임명", "홍길동 제53대 육군참모총장 취임", "신임 국방부 차관 홍길동" 등에서 이름을 읽는다.
export function appointeeIn(original, keywords, verbs = ['당선', '취임', '보임', '선출', '임명']) {
  const title = tidy(original);
  const present = mentioned(title, keywords);
  if (!present.length || foreignHeadline(title)) return null;
  // '취임 100일'은 새 인사가 아니고 '당선무효'는 당선이 아니다.
  // '임명 취소'와 '임명은 오보'도 임명이 아니다.
  const verb = `(?:${verbs.join('|')})(?!\\s*무효|\\s*안?\\s*(?:을|를|이|은|는)?\\s*(?:재가\\s*)?(?:보도[는가]?\\s*)?(?:전격\\s*)?(?:취소|철회|번복|오보)|\\s*(?:\\d+\\s*(?:일|주년|개월|년|달)|한\\s*달|첫\\s*돌))`;
  for (const keyword of present) {
    const kw = START + role(keyword) + NOT_ACTING;
    const name = firstName(title, keyword, [
      { source: `${kw}\\s*(?:에|으로|로)\\s*(?:${MODIFIERS}\\s*)?(?:[가-힣]{2,8}\\s*출신\\s*)?${NAME}(?=.{0,45}?${verb})` },
      { source: `${kw}\\s+${NAME}(?=\\s*${verb}|\\s*[·,(].{0,45}?${verb})` },
      { source: `${NAME_BEFORE}[,\\s]\\s*(?:${MODIFIERS}\\s*)*${kw}(?:에|으로|로)?(?:\\s*후보자)?(?=\\s*(?:공식|전격|정식|최종|오늘)?\\s*${verb}|\\s*[·,]\\s*${verb}|\\s*[·,]\\s*(?:[가-힣]{3,4}\\s|오늘|공식|\\d+일)[^"“‘]{0,45}?${verb})` },
      { source: `(?:^|[^가-힣])신임\\s*${kw}(?:에)?\\s*${NAME}` },
      { source: `${NAME_BEFORE}\\s*신임\\s*${kw}(?![가-힣])` },
      { source: `${kw}\\s*보궐선거[^가-힣]*${NAME}(?=\\s*(?:당선|취임))` }
    ]);
    if (name) return name;
  }
  return null;
}

// "최은옥 교육부 장관 직무대행", "수원시장 권한대행에 최영희"
export function actingIn(title, keywords) {
  const present = mentioned(title, keywords);
  if (!present.length || foreignHeadline(title)) return null;
  for (const keyword of present) {
    const kw = START + role(keyword) + '\\s*(?:직무|권한)\\s?대행';
    const name = firstName(title, keyword, [
      { source: `${NAME_BEFORE}[,\\s]\\s*${kw}` },
      // 붙여 쓴 "권한대행인데"의 '인데'는 이름이 아니다. 조사나 빈칸 뒤에 오는 것만 이름으로 읽는다.
      { source: `${kw}(?:\\s*(?:에|으로|로)\\s*|\\s+)${NAME}` }
    ]);
    if (name) return name;
  }
  return null;
}

const FAMILY = /부친|모친|장인상|장모|부인|배우자|남편|아들|딸|자녀|시부|시모|빙부|빙모|조모|조부|부고|부음/;
const UNDECIDED = '(?!\\s*["\'”’]?\\s*(?:성명|회견|저지|막아|막자|요구|촉구|압박|하라|하나|해야|안\\b|론|설|위기|여부|기로|반대|거부|일축|시사|검토|의사|임박|가능|전망|예정|공방|논란|철회|청원|건의|주장|선언|권고|추진|될|되나|시\\s|무효|취소|번복|반려|(?:보도[는가]?\\s*)?(?:오보|사실\\s*(?:아냐|아니|무근))))';
const LEAVING = [
  { type: 'suspension', source: `(?:직무\\s?정지)(?!\\s*(?:효력|가처분|취소|기간|무효|해제))${UNDECIDED}` },
  { type: 'death', source: '(?:숙환으로\\s*|지병으로\\s*)?(?:별세|타계|사망|숨져|숨진)(?!\\s*(?:설|보도|소식|은|는)?\\s*(?:오보|사실\\s*(?:아냐|아니|무근)|확산|부인)|설)' },
  { type: 'resignation', source: '(?:면직안|면직|사표|사의|사임안|사직서|사임서)\\s*(?:를|을)?\\s*(?:당일\\s*|전격\\s*)?(?:재가|수리|수용|수락)(?!\\s*(?:않|안|여부|검토|촉구|요구|예정|거부|할|하나))' },
  { type: 'resignation', source: `(?:[\\d가-힣 ]{1,14}만에\\s*)?(?:전격\\s*|자진\\s*|결국\\s*|끝내\\s*)?(?:사임|사퇴|퇴임|이임|면직|해임|파면|경질)(?:했다|됐다|식)?(?=$|[\\s,.…·"'”’(])${UNDECIDED}` }
];

// 등록된 현직자 본인이 물러났거나 직무가 정지됐는지 본다. 가족 부고나 부하 직원 징계는 제외한다.
export function departureIn(title, keywords, holderName) {
  if (!holderName || !title.includes(holderName) || FAMILY.test(title) || foreignHeadline(title)) return null;
  const name = escape(holderName);
  for (const keyword of mentioned(title, keywords)) {
    const kw = role(keyword);
    const holder = `(?:(?<![가-힣])${name}\\s*,?\\s*(?:${MODIFIERS}\\s*)*${kw}|${START}${kw}\\s*${name})(?:이|가)?`;
    for (const { type, source } of LEAVING) {
      const match = new RegExp(`${holder}\\s*,?\\s*${source}`).exec(title);
      if (match && !/(?:^|[^가-힣])(?:전|前)$/.test(title.slice(0, match.index).trimEnd())) return type;
    }
    if (/(시장|군수|구청장|지사|교육감)$/.test(keyword) && new RegExp(
      `${holder}.{0,25}?직\\s*(?:상실|잃)(?!\\s*(?:위기|기로|위험|할|하나|되나|여부|가능|형))`).test(title)
      && !/면해|면했|피해|피했|유지|구형|항소|상고/.test(title)) return 'resignation';
  }
  return null;
}

// "법무부 차관에 서정민 서울동부지방공소청장 임명"처럼 새 직책과 맡고 있던 직책이 함께 적혔는지 본다. 겸직은 제외한다.
export function movedFromIn(title, name, oldKeywords, newKeywords) {
  if (!title.includes(name) || /겸직|겸임|겸\s/.test(title)) return false;
  return mentioned(title, newKeywords).some(next => new RegExp(START + role(next)).test(title))
    && mentioned(title, oldKeywords).some(old => new RegExp(
      `(?<![가-힣])${escape(name)}\\s*(?:現|현)?\\s*(?:靑|청와대|대통령실)?\\s*${role(old)}(?:을|를)?\\s*(?:승진|발탁|전격|파격)?\\s*(?:임명|지명|내정|발탁|후보자|$)`).test(title));
}

// 제목에 이름과 직책이 붙어 있는지. 다른 기관의 같은 직책이나 전직이면 제외한다.
function namedAs(title, keywords, name, after = '') {
  return !foreignHeadline(title) && mentioned(title, keywords).some(keyword => {
    const kw = role(keyword);
    return [`(?<![가-힣])${escape(name)}\\s*(?:${MODIFIERS}\\s*)*(${kw})${after}`, `${START}(${kw})(?:에)?\\s*${escape(name)}${after}`].some(source => {
      const match = new RegExp(source).exec(title);
      if (!match) return false;
      const at = match.index + match[0].search(new RegExp(kw));
      return !otherOffice(title.slice(0, at), keyword);
    });
  });
}

// 자동 반영한 임명이 취소됐거나 오보였는지. 요구·주장·소송 단계는 제외한다.
export function cancelledIn(title, keywords, name) {
  if (!namedAs(title, keywords, name)) return false;
  const act = '(?:임명|발탁|선임|지명|지정|내정|취임|선출|당선)\\s*안?\\s*(?:을|를|이|은|는)?\\s*';
  const revoked = new RegExp(`${act}(?:재가\\s*)?(?:을|를)?\\s*(?:전격\\s*|공식\\s*)?(?:취소|철회|번복)${UNDECIDED}`).test(title);
  const mistaken = new RegExp(`${act}(?:보도[는가]?\\s*)?(?:오보|사실\\s*(?:아냐|아니|무근))${UNDECIDED}`).test(title);
  return (revoked || mistaken) && !/[?？]|요구|촉구|하라|해야|소송|신청|청구|않|없|주장|서명|청원|검토|논의|불가|집회/.test(title);
}

const NOT_DONE = /[?？]|요구|촉구|하라|하나|해야|되나|될까|소송|청구|판결|법원|[12]심|항소|상고|않|없|안\s?(?:해|돼|한|된)|못|주장|서명|청원|검토|논의|불가|불투명|무산|실패|가능|전망|여부|시사|거부|집회/;

// '특허법원장'의 '법원'처럼 직책이나 이름에 든 낱말은 빼고 본다.
const unsettled = (title, keywords, name) => NOT_DONE.test(mentioned(title, keywords).sort((a, b) => b.length - a.length)
  .reduce((text, keyword) => text.replace(new RegExp(role(keyword), 'g'), ' '), title).replaceAll(name, ' '));

// 물러났다는 보도가 없던 일이 됐는지: 사표 반려, 사의 철회, 해임 취소, 오보
export function reinstatedIn(title, keywords, name) {
  if (!namedAs(title, keywords, name) || unsettled(title, keywords, name)) return false;
  const leave = '(?:사의|사표|사직서|사임서|사임|사퇴|퇴임|면직|해임|파면|경질)';
  return new RegExp(`${leave}\\s*(?:의사|표명|안|처분|재가)?\\s*(?:를|을)?\\s*(?:전격\\s*|공식\\s*)?(?:철회|반려|취소|번복)`).test(title)
    || new RegExp(`(?:${leave}|별세|사망|타계)설?\\s*(?:보도|소식)?\\s*(?:은|는)?\\s*(?:오보|사실\\s*(?:아냐|아니|무근))`).test(title);
}

// 직무정지가 풀려 일을 다시 하는지
export function liftedIn(title, keywords, name) {
  if (!namedAs(title, keywords, name) || unsettled(title.replace(/법원(?!장)/g, ''), keywords, name)) return false;
  return /직무\s?정지\s*(?:처분\s*)?(?:(?:효력|집행)\s?정지\s*)?(?:가처분\s*)?(?:신청\s*)?(?:을|를|이)?\s*(?:인용|해제|취소|풀려|풀렸)/.test(title)
    || /(?:직무|업무)(?:에)?\s*(?:즉시\s*|전격\s*|공식\s*)?복귀/.test(title);
}

// 전직이나 고인으로 부르는 제목인지
export const formerIn = (title, keywords, name) => mentioned(title, keywords).some(keyword =>
  new RegExp(`(?<![가-힣])${escape(name)}\\s*(?:전|前)\\s*${role(keyword)}|(?:^|[^가-힣])(?:고|故|전|前)\\s*(?:${escape(name)}\\s*${role(keyword)}|${role(keyword)}\\s*${escape(name)})`).test(title));

// 그 사람을 지금 그 직책에 있는 사람으로 부르는 제목인지
export const servingIn = (title, keywords, name) => !/후보|내정|지명|하마평|거론|취소|철회|오보|물망/.test(title)
  && namedAs(title, keywords, name, '(?!\\s*(?:후보|내정|지명|직무대행|권한대행|출신))');

// 제목이 그 직책에 있는 사람으로 부르는 이름들. 누구인지 모르는 새 사람을 찾을 때 쓴다.
export function holdersIn(title, keywords) {
  const found = mentioned(title, keywords).flatMap(keyword => {
    const kw = START + role(keyword);
    return [`${NAME_BEFORE}\\s*(?:${MODIFIERS}\\s*)*${role(keyword)}`, `${kw}(?:에)?\\s+${NAME}`]
      .flatMap(source => [...title.matchAll(new RegExp(source, 'g'))].map(match => match[1]));
  });
  return [...new Set(found)].filter(name => isPersonName(name) && servingIn(title, keywords, name));
}

// "서울중수청장 최재민·중수청 차장 전종민…광주 임은정(종합)"처럼 직책과 이름만 늘어놓은 인사 제목.
// 다른 말이 섞이면 행사나 대담일 수 있어 읽지 않는다.
const POST_AND_NAME = /^(?:(?:신임|초대|새)\s*)?([가-힣\d][가-힣\d\s]*?(?:장|장관|차관|수석|비서관|대변인|총리|대사|위원))\s+([가-힣]{2,4})$/;
export function listedIn(title, keywords) {
  if (!mentioned(title, keywords).length) return null;
  const body = tidy(title).replace(/^(?:\[(?:속보|단독|[1-9]보|종합\d?|인사)\]\s*)+/, '').replace(/\s*\((?:종합\d?보?|[1-9]보|속보)\)$/, '');
  const parts = body.split(/\s*(?:[·ㆍ,…]|\.{2,})+\s*/).filter(Boolean);
  const pairs = [];
  for (const [index, part] of parts.entries()) {
    // "공소청 첫 인사…중대범죄부장 박진성·공공안전부장 최지석 임명"의 앞머리
    if (index === 0 && parts.length > 2 && /^[가-힣\s]{2,14}\s(?:첫\s?|새\s)?인사(?:\s단행)?$/.test(part)) continue;
    const pair = POST_AND_NAME.exec(part.replace(/\s임명$/, ''));
    if (pair && isPersonName(pair[2])) { pairs.push([compact(pair[1]), pair[2]]); continue; }
    const words = part.split(' ');
    const another = index > 0 && isPersonName(words.at(-1)) && (words.length === 1 || (words.length === 2 && REGIONS.includes(words[0])));
    const ending = index === parts.length - 1 && index > 0 && /^(?:[가-힣]+\s)?(?:첫\s)?인사(?:\s단행)?$|^임명(?:안 재가)?$/.test(part);
    if (!another && !ending) return null;
  }
  if (new Set(pairs.map(([post]) => post)).size < 2) return null;
  const names = new Set(pairs.filter(([post]) => keywords.some(keyword => compact(keyword) === post)).map(([, name]) => name));
  return names.size === 1 ? [...names][0] : null;
}

// "신임 법무장관에 이용철 지명…靑 정무수석 최인호"에서 청와대 참모를 적은 토막만 읽는다. 토막에 다른 말이 섞이면 읽지 않는다.
export function staffIn(title, keywords) {
  if (!mentioned(title, keywords).length || /[?？]|하마평|거론|물망|유력|검토|전망|\[Who|프로필/.test(title)) return null;
  // 인사를 알리는 제목이 아니면 참모가 일하는 이야기다.
  if (/내정/.test(title) || !/임명|발탁|지명|인선|신임|후임|단행|(?:수석|비서관)(?:에|엔)\s/.test(title)) return null;
  const body = tidy(title).replace(/^\[[^\]]*\]\s*/, '').replace(/\s*\((?:종합\d?보?|[1-9]보|속보)\)$/, '');
  const parts = body.split(/\s*(?:[·ㆍ,…]|\.{2,})+\s*/).filter(Boolean);
  const names = new Set(parts.flatMap(part => keywords.map(keyword => new RegExp(
    `^(?:(?:李|이)\\s?대통령\\s*|신임\\s*|새\\s*|후임\\s*|靑\\s*|청와대\\s*|대통령실\\s*)*${role(keyword)}(?:에|엔|에는|은|는)?\\s*(?:[가-힣]{2,8}\\s출신\\s|[가-힣]{2,8}\\s[가-힣]{2,8}\\s출신\\s)?([가-힣]{3,4})(?:\\s전\\s[가-힣\\s]{2,14}|\\s(?:[가-힣\\s]{2,14})?(?:장관|차관|교수|의원|위원|비서관|청장|대사|변호사|행정관))?(?:\\s*(?:전격\\s*)?(?:임명|발탁))?$`)
    .exec(part)?.[1]).filter(name => name && isPersonName(name))));
  return names.size === 1 ? [...names][0] : null;
}
