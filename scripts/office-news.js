// 전체 조직도 확인에서 '검토할 뉴스'를 고른다. 자동 교체가 읽을 수 있는 제목은 늘 남기고,
// 읽지 못한 제목 가운데 이 직책의 사람이 바뀐 소식이 아닌 것이 분명한 것만 뺀다.
import { aboutOffice, readsChange } from '../src/extended-autoapply.js';
import { foreignHeadline, otherOffice } from '../src/headline-match.js';

const LEAVING = /사의|사임|사퇴|사직|퇴임|이임|면직|해임|파면|경질|별세|사망|타계|직무\s?정지|(?:시장|군수|구청장|지사|교육감)직\s*(?:상실|잃)/;
// 요구나 재판 단계이거나 피한 이야기
const NOT_LEFT = /촉구|요구|저지|반대|성명|서명운동|논란|하라|압박|면해|면했|피해|피했|구형|공판|재판|벌금|가처분|우려|탄핵\s?소추/;
// 행사, 취임 뒤의 활동, 상장, 피한 당선무효
const CEREMONY = /이\s?[·ㆍ.]?\s?취임식|취임식|취임\s*(?:후|뒤|첫|\d|반년|한\s?달|당시|초)|임명\s*(?:전|후|뒤)|표창|수상|축사|당선\s?무효|초청|부고|\d+표\s?차\s?당선/g;
const CHANGE = /임명|재가|취임|선출|당선|사임|사퇴|해임|파면|별세|직무정지|권한대행|인사이동/;
const NORTH = /북한|北|조선|김정은|노동당|평양/;
const escape = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const spaced = term => [...term.replace(/\s+/g, '')].map(escape).join('\\s?');

// 직책 이름이 전직·다른 기관·회의 이름이 아닌 뜻으로 한 번이라도 나오는지
const namesOffice = (title, terms) => terms.some(term => [...title.matchAll(new RegExp(spaced(term), 'gi'))]
  .some(m => !otherOffice(title.slice(0, m.index).replace(/(?:청와대|대통령실|대통령)\s*$/, ''), term) && !/^\s?(?:회의|상\b|배\b|표창|실서|후보)/.test(title.slice(m.index + m[0].length))));

export function needsReview(target, title) {
  if (!/[가-힣]/.test(title) || !target.holders) return true;
  if (target.auto && readsChange(target.auto, title)) return true;
  if (target.country === 'KP' ? !NORTH.test(title) : target.country === 'KR' && foreignHeadline(title)) return false;
  if (target.auto && !aboutOffice(target.auto, title)) return false;
  if (!namesOffice(title, target.terms)) return false;
  if (target.holders.some(holder => title.includes(holder.name))) {
    const text = target.suspended ? title.replace(/직무\s?정지/g, '') : title;
    return LEAVING.test(text) && !NOT_LEFT.test(text);
  }
  if ([...target.serving ?? []].some(name => title.includes(name))) return false;
  const text = title.replace(CEREMONY, ' ');
  return CHANGE.test(NOT_LEFT.test(text) ? text.replace(new RegExp(LEAVING, 'g'), ' ') : text);
}
