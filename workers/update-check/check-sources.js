import { parseEyes, parseModu, publishedRoster, reviewObservation, sources } from '../../scripts/assembly-observations.js';
import { checkDirectPersonnelNews, checkPersonnelNews } from '../../src/personnel-observations.js';

const repository = 'greenneeg-sketch/public-office-atlas';
const pages = 'https://greenneeg-sketch.github.io/public-office-atlas/';
const catalogPath = 'data/catalog.json';
const rosterPath = 'data/assembly-members.json';

async function getText(url, fetcher = fetch) {
  const response = await fetcher(url, {
    headers: { 'user-agent': 'PublicOfficeAtlas/1.0', 'cache-control': 'no-cache' },
    signal: AbortSignal.timeout(6500)
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.text();
}

async function checkRoster(published, now, fetcher) {
  const [eyes, modu, document] = await Promise.all([
    getText(sources.eyes.url, fetcher).then(json => parseEyes(JSON.parse(json))),
    getText(sources.modu.url, fetcher).then(parseModu),
    published.then(json => publishedRoster(JSON.parse(json)))
  ]);
  const report = reviewObservation(eyes, modu, document, document, new Date(now));
  return report.status === 'matched'
    ? { status: 'checked', date: report.snapshot.date, changes: report.differencesFromPublished.length }
    : { status: 'review', dates: [eyes.date, modu.date] };
}

async function publicationDate(path, published, fetcher) {
  const history = new URL(`https://api.github.com/repos/${repository}/commits`);
  history.searchParams.set('path', path);
  history.searchParams.set('per_page', '1');
  const [document, commits] = await Promise.all([published, getText(history, fetcher).then(JSON.parse)]);
  const commit = commits[0];
  if (!/^[a-f0-9]{40}$/.test(commit?.sha ?? '')) throw new Error('게시 커밋 확인 불가');
  const committed = await getText(`https://raw.githubusercontent.com/${repository}/${commit.sha}/${path}`, fetcher);
  if (committed !== document) throw new Error('공개 데이터와 저장소 최신 버전이 다릅니다');
  const time = Date.parse(commit.commit.committer.date);
  if (!Number.isFinite(time)) throw new Error('게시 시각 확인 불가');
  return time;
}

export async function checkSources(now, fetcher = fetch) {
  const published = getText(pages + rosterPath, fetcher);
  const [roster, news, assemblyPublication, catalogPublication] = await Promise.allSettled([
    checkRoster(published, now, fetcher),
    checkPersonnelNews(now, fetcher),
    publicationDate(rosterPath, published, fetcher),
    publicationDate(catalogPath, getText(pages + catalogPath, fetcher), fetcher)
  ]);
  const personnel = news.status === 'fulfilled' && news.value.checkedQueries
    ? { status: news.value.errors.length ? 'partial' : 'checked', articles: news.value.items.length }
    : await checkDirectPersonnelNews(now, fetcher);
  return {
    roster: roster.status === 'fulfilled' ? roster.value : { status: 'unavailable' },
    personnel,
    publishedAt: assemblyPublication.status === 'fulfilled' && catalogPublication.status === 'fulfilled'
      ? Math.max(assemblyPublication.value, catalogPublication.value) : null
  };
}
