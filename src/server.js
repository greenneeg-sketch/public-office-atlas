import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { isDate, officeholdersOn } from './catalog.js';

const json = 'application/json; charset=utf-8';
const staticFiles = new Map([
  ['/', { path: '../index.html', type: 'text/html; charset=utf-8' }],
  ['/data/assembly-members.json', { path: '../data/assembly-members.json', type: json }],
  ['/data/catalog.json', { path: '../data/catalog.json', type: json }],
  ['/src/assembly-members.js', { path: './assembly-members.js', type: 'text/javascript; charset=utf-8' }],
  ['/src/catalog.js', { path: './catalog.js', type: 'text/javascript; charset=utf-8' }]
]);
for (const file of staticFiles.values()) {
  file.body = await readFile(new URL(file.path, import.meta.url));
}
const catalog = JSON.parse(staticFiles.get('/data/catalog.json').body);
const roster = JSON.parse(staticFiles.get('/data/assembly-members.json').body);
for (const person of catalog.people) {
  const asset = person.photo?.asset;
  if (!asset || !/^\.\/assets\/[a-z0-9-]+\.(jpg|png)$/.test(asset)) continue;
  staticFiles.set(asset.slice(1), {
    type: asset.endsWith('.png') ? 'image/png' : 'image/jpeg',
    body: await readFile(new URL('.' + asset, import.meta.url))
  });
}
const portraitSheets = new Set(roster.members.map(member => member.portrait.asset));
for (const asset of portraitSheets) {
  if (!/^\.\/assets\/assembly\/portraits-\d+\.jpg$/.test(asset)) continue;
  staticFiles.set(asset.slice(1), {
    type: 'image/jpeg',
    body: await readFile(new URL('.' + asset, import.meta.url))
  });
}

function send(response, status, type, body) {
  response.writeHead(status, { 'Content-Type': type, 'X-Content-Type-Options': 'nosniff' });
  response.end(body);
}

const server = http.createServer((request, response) => {
  const url = new URL(request.url, 'http://localhost');
  if (request.method !== 'GET') {
    return send(response, 405, json, JSON.stringify({ error: 'GET 요청만 지원합니다.' }));
  }
  const file = staticFiles.get(url.pathname);
  if (file) return send(response, 200, file.type, file.body);
  if (url.pathname === '/api/officeholders') {
    const date = url.searchParams.get('date') || catalog.asOf;
    if (!isDate(date)) {
      return send(response, 400, json, JSON.stringify({ error: '조회 날짜를 확인해 주세요.' }));
    }
    return send(response, 200, json, JSON.stringify({
      date,
      demo: catalog.demo,
      asOf: catalog.asOf,
      organizations: catalog.organizations,
      offices: officeholdersOn(catalog, date)
    }));
  }
  send(response, 404, json, JSON.stringify({ error: '페이지를 찾을 수 없습니다.' }));
});

server.listen(process.env.PORT ?? 3000, '127.0.0.1', () => {
  console.log('공직 인물 지도 — http://localhost:' + server.address().port);
});
