// 지도에서 연 인물이나 건물을 주소에 적고 읽는다. 다른 주소 값은 건드리지 않는다.
const KEYS = ['person', 'office', 'building'];

export function atlasLink(href, view = {}) {
  const url = new URL(href);
  for (const key of KEYS) {
    if (view[key]) url.searchParams.set(key, view[key]);
    else url.searchParams.delete(key);
  }
  return url.href;
}

export function linkedView(href) {
  const { searchParams } = new URL(href);
  return Object.fromEntries(KEYS.map(key => [key, searchParams.get(key)]).filter(([, value]) => value && value.length <= 160));
}
