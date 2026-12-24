// Google 뉴스는 옛 기사를 다시 읽어 오면서 이번 주 날짜를 붙이는 일이 있다(2006년 '유시민 보건복지부 장관 취임'이 2026-12-24 기사로 나왔다).
// 날짜로는 가릴 수 없어, 바꾸기 직전에 같은 일이 예전에도 보도됐는지 거꾸로 찾는다. 새 인사라면 석 달 전 보도가 있을 수 없다.
import { actingIn, appointeeIn, cleanTitle, departureIn, servingIn } from './headline-match.js';
import { HEADS, PARTY_WORDS, partyLeadersIn } from './party-headline.js';

export const OLD_DAYS = 90;
// 널리 알려진 사람은 요즘 기사에 밀려 옛 기사가 검색되지 않아, 1년 전과 3년 전부터도 따로 찾는다.
const WINDOWS = [OLD_DAYS, 365, 1095];
const AWARD = /표창|포상|수상|훈장|포장|감사패|공로패|상장|장관상|장관배|청장상|시장상|위촉/;
// 선거에 나선 사람도 '○○시장 ○○○'이라고 줄여 적는다.
const CAMPAIGN = /출마|후보|선거|경선|도전|공약|매치업|(?<![a-z])vs(?![a-z])|여론조사|지지|출사표|예\.\.\./i;
const dayBefore = (date, days) => new Date(Date.parse(date) - days * 86_400_000).toISOString().slice(0, 10);

// '박찬대 민주당 원내대표', '민주 박홍근 원내대표'처럼 이미 그 자리에 있는 사람으로 부르는 제목
function calledLeader(title, { party, title: post, name }) {
  const word = PARTY_WORDS[party] ?? party;
  if (!new RegExp(`(?<![가-힣])${word}`).test(title)) return false;
  const role = HEADS.includes(post) ? '(?:당\\s?대표|대표|비상대책위원장|비대위원장)' : post;
  return new RegExp(`(?<![가-힣])${name}\\s*(?:신임\\s*)?(?:${word}\\s*)?${role}(?!\\s*(?:직무|권한)?\\s*(?:대행|내정))`).test(title);
}

/** 옛 기사 제목이 이번 변동과 같은 일을 말하는지 */
export function sameEvent(title, change, keywords) {
  const { type, name } = change;
  if (type === 'party-leadership') {
    const kind = role => (HEADS.includes(role) ? 'head' : role);
    if (CAMPAIGN.test(title)) return false;
    return partyLeadersIn(title).some(l => l.party === change.party && l.name === name && kind(l.role) === kind(change.title)) || calledLeader(title, change);
  }
  if (type === 'acting') return actingIn(title, keywords) === name;
  if (type !== 'successor') return departureIn(title, keywords, name) === type;
  return !AWARD.test(title) && !CAMPAIGN.test(title) && (servingIn(title, keywords, name) || appointeeIn(title, keywords) === name);
}

const WORDS = { acting: ['직무대행', '권한대행'], resignation: ['사임', '퇴임'], death: ['별세'], suspension: ['직무정지'] };
export function historyQueries(change, keywords) {
  if (change.type === 'party-leadership') return [`${change.name} ${change.party} ${change.title}`];
  const posts = keywords.slice(0, 2);
  const words = WORDS[change.type];
  return words ? words.map(word => `${change.name} ${posts[0]} ${word}`) : posts.map(post => `${change.name} ${post}`);
}

/** 예전 보도가 있으면 { old: 기사 }, 검색이 실패해 알 수 없으면 { unknown: true }, 새 소식이면 {} */
export async function findOldNews(change, keywords, { search, stats, today }) {
  const missed = stats.failures.length, mine = new Set(historyQueries(change, keywords));
  const limit = dayBefore(today, OLD_DAYS);
  const found = [];
  for (const days of WINDOWS) for (const query of historyQueries(change, keywords)) {
    for (const article of await search(query, `before:${dayBefore(today, days)}`)) {
      if (article.date.toISOString().slice(0, 10) < limit && sameEvent(cleanTitle(article.title), change, keywords)) found.push(article);
    }
    if (found.length) return { old: found.sort((a, b) => a.date - b.date)[0], count: found.length };
  }
  return stats.failures.slice(missed).some(f => mine.has(f.query)) ? { unknown: true } : {};
}

/** 확정된 변동 가운데 옛 기사로 보이는 것을 뺀다. 확인하지 못한 것도 빼고 다음 실행에서 다시 본다. */
export async function dropOldNews(changes, keywordsOf, { search, stats, today, log = console.log }) {
  // 개각 때는 여러 건이 한꺼번에 들어오므로 세 건씩 함께 찾는다.
  const results = [], waiting = [...changes.entries()];
  await Promise.all([0, 1, 2].map(async () => {
    while (waiting.length) { const [i, change] = waiting.shift(); results[i] = await findOldNews(change, keywordsOf(change), { search, stats, today }); }
  }));
  return changes.filter((change, i) => {
    const { old, unknown } = results[i];
    if (old) log(`옛 기사로 보고 반영하지 않음: ${change.title} ${change.name} (${old.date.toISOString().slice(0, 10)} '${old.title}')`);
    else if (unknown) log(`예전 보도를 검색하지 못해 다음 실행에서 다시 확인: ${change.title} ${change.name}`);
    return !old && !unknown;
  });
}
