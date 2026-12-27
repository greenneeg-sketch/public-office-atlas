// 공직 인물 뉴스 화면. 기사는 지도와 같은 자료(data/catalog.json)에서 바로 만들어, 인사가 반영되면 함께 바뀐다.
import { articlesFrom, koreanDate, leadOf, openSeats, SECTIONS } from '../src/news-articles.js';
import { WATCH_RUNS, watchText } from '../src/update-check.js';

const main = document.querySelector('#main'), nav = document.querySelector('#sections');
const today = new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);
const FIRST = 12;
let section = '전체', showAll = false, articles = [], seats = [], press = [], catalog;

const esc = value => String(value ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const safe = url => (/^https?:\/\//.test(url ?? '') ? esc(url) : '#');
const load = async path => { const r = await fetch(path, { cache: 'no-cache' }); if (!r.ok) throw new Error(`${path} ${r.status}`); return r.json(); };

function face(person, className = 'face', eager = false) {
  const photo = person.photo, url = photo?.asset ? photo.asset.replace(/^\./, '..') : photo?.url;
  const crop = Array.isArray(photo?.crop) ? ` data-crop="${photo.crop.join(',')}"` : '';
  return `<span class="${className}"><b aria-hidden="true">${esc(person.name[0])}</b>${url ? `<img src="${esc(url)}" alt=""${crop}${eager ? '' : ' loading="lazy"'}>` : ''}</span>`;
}
// 여러 명이 있거나 옆으로 긴 사진은 등록해 둔 얼굴 부분만 틀에 맞춘다(지도 화면과 같은 방식).
function fit(img) {
  const [t, r, b, l] = img.dataset.crop.split(',').map(Number), frame = img.parentElement;
  if (!img.naturalWidth || !frame.clientHeight) return;
  const aspect = frame.clientWidth / frame.clientHeight, w = 100 - l - r, h = 100 - t - b;
  const width = Math.max(10000 / w, 10000 / h * (img.naturalWidth / img.naturalHeight) / aspect), height = width * aspect * img.naturalHeight / img.naturalWidth;
  const clamp = (v, size) => Math.min(0, Math.max(100 - size, v));
  img.style.cssText = `position:absolute;max-width:none;object-fit:fill;width:${width}%;height:${height}%;left:${clamp(50 - (l + w / 2) * width / 100, width)}%;top:${clamp(50 - (t + h / 2) * height / 100, height)}%`;
}
main.addEventListener('load', e => { if (e.target.dataset?.crop) fit(e.target); }, true);
main.addEventListener('error', e => { if (e.target.matches?.('.face img')) e.target.remove(); }, true);
addEventListener('resize', () => main.querySelectorAll('img[data-crop]').forEach(fit));

const about = a => (a.members ? a.members.slice(0, 4).map(m => m.person.name).join(', ') + (a.members.length > 4 ? ` 외 ${a.members.length - 4}명` : '')
  : a.previous ? `전임 ${a.previous.name}` : a.org && !a.title.startsWith(a.org) ? a.org : a.section);
const open = a => `#${encodeURIComponent(a.id)}`;

function leadView(a) {
  return `<section class="lead" aria-label="머리기사">
    <div class="handover${a.previous ? '' : ' alone'}">
      ${a.previous ? face(a.previous, 'face past', true) : ''}${face(a.person, 'face now', true)}
      <div class="super">${a.previous ? `<p class="was">전임<strong>${esc(a.previous.name)}</strong></p>` : ''}<p class="is">${esc(a.title ?? a.org)}<strong>${esc(a.person.name)}</strong></p></div>
    </div>
    <div class="lead-text"><h1><a href="${open(a)}">${esc(a.headline)}</a></h1><p>${esc(a.body.join(' '))}</p></div>
  </section>`;
}

function frontView() {
  const list = section === '전체' ? articles : articles.filter(a => a.section === section);
  const lead = leadOf(list), rest = list.filter(a => a !== lead), shown = showAll ? rest : rest.slice(0, FIRST);
  const days = Map.groupBy(shown, a => a.date);
  const busy = Object.entries(Object.groupBy(articles.filter(a => a.section !== '북한·해외'), a => a.org)).map(([org, l]) => [org, l.length]).filter(([, n]) => n > 1).sort((a, b) => b[1] - a[1]).slice(0, 5);
  main.innerHTML = `${lead ? leadView(lead) : ''}
    <div class="columns"><div>
      <section><h2>최근 인사</h2>
        ${[...days].map(([date, l]) => `<div class="day"><h3>${koreanDate(date)}</h3><ul>${l.map(a => `<li class="item">${face(a.person)}<a href="${open(a)}"><strong>${esc(a.headline)}</strong><span class="about">${esc(about(a))}</span></a></li>`).join('')}</ul></div>`).join('')
          || `<p class="none">${lead ? '이 분야의 다른 인사는 없습니다.' : `최근 45일 동안 확인된 ${esc(section)} 인사가 없습니다.`}</p>`}
        ${rest.length > shown.length ? `<button class="more" type="button">인사 ${rest.length - shown.length}건 더 보기</button>` : ''}
      </section>
      ${press.length ? `<section class="press"><h2>언론 보도</h2><ul>${press.map(p => `<li><a href="${safe(p.link)}" target="_blank" rel="noopener noreferrer">${esc(p.title)}</a><span>${esc(p.outlet)}, ${koreanDate(new Date(Date.parse(p.date) + 9 * 3600_000).toISOString().slice(0, 10))}</span></li>`).join('')}</ul></section>` : ''}
    </div>
    <aside>
      <a class="map-link" href="../"><img src="./map.jpg" width="800" height="460" alt="청와대와 국회의사당, 대법원이 있는 3D 지도"><span><strong>공직 인물 지도 열기</strong>건물을 눌러 조직도와 지금 그 자리에 있는 사람을 찾아보세요.</span></a>
      ${seats.length ? `<section class="seats"><h2>비어 있는 자리</h2><ul>${seats.map(s => `<li>${esc(s.title)}${s.acting ? `<span>대행 ${esc(s.acting.name)}</span>` : '<span class="empty">공석</span>'}</li>`).join('')}</ul></section>` : ''}
      ${busy.length ? `<section class="busy"><h2>최근 45일 많이 바뀐 곳</h2><ul>${busy.map(([org, n]) => `<li>${esc(org)}<span>${n}명</span><i style="width:${n / busy[0][1] * 100}%"></i></li>`).join('')}</ul></section>` : ''}
    </aside></div>`;
}

function storyView(a) {
  const mapLink = `../classic.html?${new URLSearchParams({ q: a.person.name })}`, career = a.members ? [] : (a.person.bio?.career ?? []).slice(-5).reverse();
  const years = c => (c.from || c.to ? ` (${[c.from, c.to].filter(Boolean).filter((y, i, l) => l.indexOf(y) === i).join('~')}${c.from && !c.to ? '~' : ''})` : c.on ? ` (${c.on})` : '');
  const [year] = a.date.split('-');
  main.innerHTML = `<article class="story${a.members ? ' many' : ''}"><a class="back" href="#">목록으로</a>
    ${a.members ? '' : `<figure style="margin:0">${face(a.person, 'face', true)}${a.person.photo?.credit ? `<figcaption class="credit">사진 ${esc(a.person.photo.credit)}</figcaption>` : ''}</figure>`}
    <div><h1>${esc(a.headline)}</h1><time datetime="${a.date}">${year}년 ${koreanDate(a.date)}</time>
      <div class="text">${[...a.body, a.note].filter(Boolean).map(p => `<p>${esc(p)}</p>`).join('')}</div>
      ${a.members ? `<h2>바뀐 사람</h2><ul class="group">${a.members.map(m => `<li>${face(m.person)}<span><strong>${esc(m.person.name)}</strong>${esc(m.titles.join(', '))}</span></li>`).join('')}</ul>` : ''}
      ${career.length ? `<h2>주요 이력</h2><ul class="facts">${career.map(c => `<li>${esc(c.title + years(c))}</li>`).join('')}</ul>` : ''}
      ${a.sources.length ? `<h2>근거 자료</h2><ul class="facts">${a.sources.map(s => `<li><a href="${safe(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.title.replace(/ \(자동 (?:반영|확인)\)$/, ''))}</a></li>`).join('')}</ul>` : ''}
      ${a.members ? '' : `<h2>더 보기</h2><ul class="facts"><li><a href="${esc(mapLink)}">${esc(a.person.name)} 인물 정보 보기</a></li></ul>`}
    </div></article>`;
}

function draw(moved = false) {
  nav.innerHTML = ['전체', ...SECTIONS].map(name => `<button type="button" aria-pressed="${name === section}">${name}</button>`).join('');
  const story = articles.find(a => a.id === decodeURIComponent(location.hash.slice(1)));
  document.title = story ? `${story.headline} | 공직 인물 뉴스` : '공직 인물 뉴스';
  if (story) storyView(story); else frontView();
  if (moved) { scrollTo(0, 0); main.focus({ preventScroll: true }); }
}
nav.addEventListener('click', e => {
  const button = e.target.closest('button');
  if (!button) return;
  section = button.textContent; showAll = false;
  if (location.hash.length > 1) history.pushState(null, '', location.pathname);
  draw();
  nav.querySelector('[aria-pressed="true"]').focus();
});
main.addEventListener('click', e => { if (e.target.closest('.more')) { showAll = true; draw(); } });
addEventListener('hashchange', () => draw(true));
addEventListener('popstate', () => draw(true));

document.querySelector('#today').textContent = new Intl.DateTimeFormat('ko-KR', { month: 'long', day: 'numeric', weekday: 'long', timeZone: 'Asia/Seoul' }).format(new Date());
fetch(WATCH_RUNS, { signal: AbortSignal.timeout(6000) }).then(r => (r.ok ? r.json() : null)).then(runs => {
  const state = watchText(runs?.workflow_runs?.[0]?.updated_at, Date.now());
  if (state) Object.assign(document.querySelector('#watch'), { textContent: state.text, className: state.stopped ? 'stopped' : '' });
}).catch(() => {});

try {
  [catalog, press] = await Promise.all([load('../data/catalog.json'), load('../data/press-headlines.json').then(p => p.items).catch(() => [])]);
  articles = articlesFrom(catalog, { today });
  seats = openSeats(catalog);
  draw();
} catch {
  main.innerHTML = '<p class="none">인사 자료를 불러오지 못했습니다. 인터넷 연결을 확인하고 새로고침해 주세요.</p>';
}
