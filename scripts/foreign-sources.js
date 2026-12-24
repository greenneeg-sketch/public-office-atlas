// 영문 위키백과와 위키데이터에서 해외 직책의 현직자를 읽는다. 문서 50개씩 묶어 요청 수를 줄인다.
import { incumbentOf, termRecord } from '../src/foreign-holders.js';
import { download } from './official-download.js';

const chunks = list => Array.from({ length: Math.ceil(list.length / 40) }, (_, i) => list.slice(i * 40, i * 40 + 40));
const api = async (host, params) => {
  const data = JSON.parse(await download(`https://${host}/w/api.php?${new URLSearchParams({ format: 'json', formatversion: '2', ...params })}`));
  if (data.error) throw new Error(`${host}: ${data.error.info}`);
  return data;
};

async function wikipedia(titles, params) {
  const pages = new Map();
  for (const part of chunks([...new Set(titles)])) {
    const { query } = await api('en.wikipedia.org', { action: 'query', redirects: '1', titles: part.join('|'), ...params });
    const moved = new Map([...(query.normalized ?? []), ...(query.redirects ?? [])].map(r => [r.from, r.to]));
    const found = new Map(query.pages.map(p => [p.title, p]));
    for (const title of part) {
      let name = title;
      for (let i = 0; i < 3 && moved.has(name); i++) name = moved.get(name);
      if (found.get(name) && !found.get(name).missing) pages.set(title, found.get(name));
    }
  }
  return pages;
}

export async function foreignRows(offices, remembered) {
  const articles = await wikipedia(offices.map(o => o.article), { prop: 'revisions', rvprop: 'content', rvslots: 'main', rvsection: '0' });
  const seen = new Map(offices.map(o => [o.officeId, incumbentOf(articles.get(o.article)?.revisions?.[0].slots.main.content ?? '')]));
  const people = await wikipedia([...seen.values()].flatMap(s => s?.article ?? []), { prop: 'pageprops', ppprop: 'wikibase_item' });
  const idOf = article => people.get(article)?.pageprops?.wikibase_item;
  const before = id => remembered[id]?.[0]?.match(/Q\d+$/)?.[0];
  const ids = [...new Set(offices.flatMap(o => [idOf(seen.get(o.officeId)?.article), before(o.officeId)]).filter(Boolean))];
  const entities = {};
  for (const part of chunks(ids)) Object.assign(entities, (await api('www.wikidata.org', { action: 'wbgetentities', ids: part.join('|'),
    props: 'claims|labels|sitelinks', languages: 'ko|en', sitefilter: 'kowiki' })).entities);
  return offices.map(({ officeId, positions }) => {
    const now = seen.get(officeId), no = idOf(now?.article);
    if (!now || (now.article && !entities[no])) return { officeId, unread: true };
    const entity = entities[no];
    const korean = entity && (entity.labels?.ko?.value ?? entity.sitelinks?.kowiki?.title.replace(/ \([^)]*\)$/, ''));
    const english = entity?.labels?.en?.value ?? now.article;
    return { officeId, person: entity ? { name: korean ?? english, no } : null, acting: now.acting, native: english,
      image: entity?.claims?.P18?.find(c => c.rank !== 'deprecated')?.mainsnak.datavalue?.value ?? null,
      record: entity ? termRecord(entity, positions) : null, previousRecord: termRecord(entities[before(officeId)], positions) };
  });
}

// 위키데이터가 그 인물의 사진으로 지정한 파일만 쓰고, 자유 이용 조건이 확인될 때만 붙인다.
export async function commonsPortrait(file) {
  const { query } = await api('commons.wikimedia.org', { action: 'query', titles: `File:${file}`, prop: 'imageinfo', iiprop: 'url|extmetadata', iiurlwidth: '500' });
  const info = query.pages[0]?.imageinfo?.[0];
  const text = key => info?.extmetadata?.[key]?.value?.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
  const rights = text('LicenseShortName') ?? '';
  if (!info || !/^(?:CC|Public domain|OGL|KOGL|Attribution|No restrictions)/i.test(rights)) return null;
  return { url: (info.thumburl ?? info.url).split('?')[0].replace('//thumb.wikimedia.org/', '//upload.wikimedia.org/'), page: info.descriptionurl, rights, licenseUrl: text('LicenseUrl'),
    credit: `${(text('Artist') || '작가 미상').slice(0, 80)} · 위키미디어 공용` };
}
