// 기관 공식 페이지에서 그 직책에 있는 사람의 사진을 고른다. 하나라도 어긋나면 고르지 않는다.
// 기관이 이름만 바꾸고 사진은 전임자 것을 그대로 두는 일이 있어(2026-12-24 경찰청장), 사진 날짜가 취임 무렵이어야 쓴다.
const DAY = 86_400_000;
const EARLY_DAYS = 31;   // 취임을 앞두고 미리 올린 사진
const DECORATION = /(?:^|[/_.-])(?:text|txt|name|sign|logo|icon|ico|btn|bg|banner|ci|qr|main-visual)(?=[\d/_.-])/i;
const ROLE = '(?:[가-힣]*(?:부총리|장관|차관|청장|처장|의장|의장님|법원장|재판관|위원장|검사장|지검장|고검장|지청장|본부장|총장|총재|사령관|원장))';
const compact = text => text.normalize('NFC').replace(/&nbsp;|&#160;|\s/g, '');
const clean = html => html.replace(/<!--[\s\S]*?-->/g, ' ').replace(/<(script|style|noscript)\b[\s\S]*?<\/\1>/gi, ' ');
const attribute = (tag, name) => new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i').exec(tag)?.slice(1).find(v => v != null) ?? '';

export function pageImages(html, base) {
  const seen = new Map();
  for (const [tag] of clean(html).matchAll(/<img\b(?:"[^"]*"|'[^']*'|[^'">])*>/gi)) {
    const src = attribute(tag, 'src').replace(/&amp;/g, '&').trim();
    if (!src || src.startsWith('data:') || !URL.canParse(src, base)) continue;
    const url = new URL(src, base).href, alt = compact(attribute(tag, 'alt'));
    if (!/^https?:/.test(url)) continue;
    if (!seen.has(url) || (alt && !seen.get(url).alt)) seen.set(url, { url, alt });
  }
  return [...seen.values()];
}

const decoded = url => { try { return decodeURIComponent(url); } catch { return url; } };
// '제21대 남재헌 차관 사진'처럼 이름과 직함뿐인 설명. 행사 사진 설명에는 다른 말이 더 있다.
const PLAIN = new RegExp(`^(?:제?\\d+대|${ROLE}|[가-힣]+(?:부|처|청|원|의회|법원)|겸|제[1-3]|현직|\\(.*?\\)|님|의|사진|프로필|이미지|인물)*$`);
const POST = new RegExp(`^(?:제?\\d+대)?(?:[가-힣]*(?:부|처|청|원|의회)|공소청\\d*대?)?(?:${ROLE}(?:\\(.*?\\))?님?(?:프로필)?(?:사진)?|제?[12]차관|사진)$`);
const POST_FILE = /(?:minister|chairman|chief|leader|director)[^/]*$/i;

/** 페이지 안의 사진 가운데 이 사람의 것. single: 이 페이지가 한 직책만 소개하는지, previous: 전임자 이름들 */
export function findPortrait(html, base, { name, single, previous = [] }) {
  const text = compact(clean(html).replace(/<[^>]+>/g, ' '));
  const images = pageImages(html, base).filter(i => !DECORATION.test(decoded(new URL(i.url).pathname)));
  const named = images.filter(({ url, alt }) => (alt.includes(name) && PLAIN.test(alt.replace(name, '')))
    || compact(decoded(url)).includes(name));
  // 역대 기관장 목록처럼 칸마다 사진 한 장과 이름이 있으면 그 칸의 사진을 쓴다.
  const listed = clean(html).split(/<li\b/i).slice(1).map(cell => cell.split(/<\/li>/i)[0]).filter(cell => {
    const words = compact(cell.replace(/<[^>]+>/g, ' '));
    return words.length <= 120 && words.includes(name) && !previous.some(old => words.includes(old));
  }).map(cell => ({ now: /~\s*현재/.test(cell.replace(/<[^>]+>/g, ' ')), list: pageImages(cell, base) }))
    .filter(({ list }) => list.length === 1 && images.some(i => i.url === list[0].url));
  // 같은 사람이 두 번 나오면 '현재'라고 적힌 칸만 본다.
  const cells = (listed.length > 1 && listed.some(c => c.now) ? listed.filter(c => c.now) : listed).map(c => c.list);
  if (named.length !== 1 && new Set(cells.map(([i]) => i.url)).size === 1) return { url: cells[0][0].url, by: 'list' };
  if (named.length === 1) {
    // 설명은 새 사람인데 파일 이름은 전임자이거나 그 반대면 어느 쪽인지 알 수 없다.
    const both = named[0].alt + compact(decoded(named[0].url));
    return previous.some(old => both.includes(old)) ? { reason: '사진 설명에 전임자 이름이 함께 있음' } : { url: named[0].url, by: 'name' };
  }
  if (named.length) return { reason: '이름이 붙은 사진이 여러 장임' };
  if (!text.includes(name)) return { reason: '공식 페이지에 아직 이름이 없음' };
  if (!single) return { reason: '여러 사람을 소개하는 페이지라 누구 사진인지 알 수 없음' };
  if (previous.some(old => text.includes(old))) return { reason: '공식 페이지에 전임자 이름이 남아 있음' };
  const post = images.filter(({ url, alt }) => POST.test(alt) || new URL(url).pathname.includes('/chiefcourt/') || (!alt && POST_FILE.test(new URL(url).pathname)));
  return post.length === 1 ? { url: post[0].url, by: 'post' } : { reason: post.length ? '직책 사진이 여러 장임' : '공식 페이지에서 사진을 찾지 못함' };
}

/** 주소에 적힌 올린 날짜(연월일 또는 밀리초). 없으면 null */
export function uploadedOn(url, today) {
  const path = decoded(url), found = [];
  for (const [, y, m, d] of path.matchAll(/(?<!\d)(20[12]\d)[._/-]?(0[1-9]|1[0-2])[._/-]?(0[1-9]|[12]\d|3[01])(?=\d{4,10}(?!\d)|(?!\d))/g)) found.push(`${y}-${m}-${d}`);
  for (const [ms] of path.matchAll(/(?<!\d)1[5-9]\d{11}(?!\d)/g)) found.push(new Date(Number(ms) + 9 * 3600_000).toISOString().slice(0, 10));
  return found.filter(date => date <= today && !Number.isNaN(Date.parse(date))).sort()[0] ?? null;
}

/** 사진 날짜로 새 사람의 사진인지 판정. 문제가 없으면 null, 있으면 이유. previousStart: 전임자의 취임일 */
export function dateProblem(dates, startsOn, previousStart = null) {
  const known = dates.filter(Boolean).sort();
  if (!known.length) return '사진을 올린 날짜를 확인하지 못함';
  if (!startsOn) return '취임일을 몰라 사진 날짜와 견줄 수 없음';
  // 전임자가 얼마 전에 취임했다면, 취임 직전에 올라온 사진은 전임자 것일 수 있다.
  const early = previousStart && Date.parse(startsOn) - Date.parse(previousStart) < 3 * EARLY_DAYS * DAY ? 0 : EARLY_DAYS;
  return Date.parse(known[0]) < Date.parse(startsOn) - early * DAY ? `사진이 취임 전(${known[0]})에 올라온 것임` : null;
}

/** 로고, 가로로 긴 장면, 너무 작은 그림을 거른다. 2026-12-24 공식 사진 128장으로 재 보니 얼굴 사진의 살빛은 10% 이상, 로고는 1% 이하였다. */
export function shapeProblem({ width, height, skin }) {
  if (Math.min(width, height) < 80) return '사진이 너무 작음';
  if (width / height > 1.25 || width / height < 0.45) return '인물 사진 비율이 아님';
  return skin < 0.05 ? '얼굴이 없는 그림(로고 등)으로 보임' : null;
}

/** 의원이 임명됐다고 두 매체 이상이 '○○○ 의원'으로 적었는지. 이름만 같은 의원과 섞이지 않게 한다. */
export function namedAsMember(articles, name, keywords, outletOf) {
  const outlets = articles.filter(({ title }) => new RegExp(`${name}\\s*(?:[가-힣]*(?:당|선)\\s*)*(?:국회)?의원|(?:현역|초선|재선|[3-9]선)\\s*(?:의원\\s*)?${name}`).test(title) && keywords.some(k => title.includes(k))
    && /지명|내정|임명|발탁|취임/.test(title) && !/반대|비판|촉구|질의|논란|전 의원/.test(title)).map(({ title }) => outletOf(title)).filter(Boolean);
  return new Set(outlets).size >= 2;
}

/** 위키백과 첫 문단이 그 직책을 말할 때만 정보 상자의 사진 파일 이름을 돌려준다. */
export function wikiPortrait(wikitext, keywords) {
  const text = compact(wikitext.replace(/[[\]']/g, ''));
  if (!keywords.some(k => text.includes(compact(k)))) return null;
  return /\|\s*(?:그림|사진|이미지|image)\s*=\s*(?:\[\[)?(?:파일:|그림:|File:|Image:)?([^|\]\n]+\.(?:jpe?g|png|webp))/i.exec(wikitext)?.[1].trim() ?? null;
}

/** 누리집을 다시 올리면 옛 사진의 파일 날짜도 새로 바뀐다. 주소에 날짜가 없는 사진은 전임자 때 본 사진(memory)과 달라야 쓴다. */
export function memoryProblem(url, hash, name, memory, today) {
  if (memory && memory.name !== name && memory.hash === hash) return '전임자 때와 같은 사진임';
  if (uploadedOn(url, today)) return null;
  return memory ? null : '전임자 때의 사진을 본 적이 없어 새 사진인지 알 수 없음';
}
