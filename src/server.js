import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { isDate, officeholdersOn } from './catalog.js';

const catalog = JSON.parse(await readFile(new URL('../data/catalog.json', import.meta.url)));
const home = await readFile(new URL('./index.html', import.meta.url));

function send(response, status, type, body) {
  response.writeHead(status, { 'Content-Type': type, 'X-Content-Type-Options': 'nosniff' });
  response.end(body);
}

const json = 'application/json; charset=utf-8';
const server = http.createServer((request, response) => {
  const url = new URL(request.url, 'http://localhost');
  if (request.method !== 'GET') {
    return send(response, 405, json, JSON.stringify({ error: 'GET 요청만 지원합니다.' }));
  }
  if (url.pathname === '/') {
    return send(response, 200, 'text/html; charset=utf-8', home);
  }
  if (url.pathname === '/api/officeholders') {
    const date = url.searchParams.get('date');
    if (!isDate(date)) {
      return send(response, 400, json, JSON.stringify({ error: '조회 날짜를 확인해 주세요.' }));
    }
    return send(response, 200, json, JSON.stringify({
      date,
      demo: catalog.demo,
      organizations: catalog.organizations,
      offices: officeholdersOn(catalog, date)
    }));
  }
  send(response, 404, json, JSON.stringify({ error: '페이지를 찾을 수 없습니다.' }));
});

server.listen(process.env.PORT ?? 3000, '127.0.0.1', () => {
  console.log('공직 인물 지도 — http://localhost:' + server.address().port);
});
