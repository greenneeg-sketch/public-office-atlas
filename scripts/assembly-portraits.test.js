import test from 'node:test';
import assert from 'node:assert/strict';
import { access, readFile } from 'node:fs/promises';
import { assemblyPhoto } from '../src/people-api.js';

const roster = JSON.parse(await readFile('data/assembly-members.json', 'utf8'));
const base = 'https://example.org/atlas/';

test('사이트에 보관한 의원 사진은 모두 본인 번호의 파일이 있다', async () => {
  const local = roster.members.filter(m => m.photoUrl?.startsWith('./'));
  assert.ok(local.length > 250);
  for (const m of local) {
    assert.equal(m.photoUrl, `./assets/assembly/official/${m.id}.jpg`);
    await access(m.photoUrl);
  }
});

test('공식 사진은 국회 출처만 표시하고 절대 주소로 바뀐다', () => {
  const member = roster.members.find(m => m.photoUrl?.startsWith('./'));
  const photo = assemblyPhoto(member, roster, base);
  assert.equal(photo.imageUrl, `${base}assets/assembly/official/${member.id}.jpg`);
  assert.equal(photo.credit, '대한민국 국회');
  assert.deepEqual(photo.sources.map(s => s.url), [member.assemblyPhotoUrl]);
});

test('새로 등록된 의원은 공식 사진 전까지 외부 사진을 출처와 함께 쓴다', () => {
  const url = 'https://korean-eyes.com/api/member-photo/p999';
  const photo = assemblyPhoto({ id: 'p999', name: '새 의원', photoUrl: url }, roster, base);
  assert.equal(photo.imageUrl, url);
  assert.equal(photo.sprite, null);
  assert.match(photo.credit, /이글아이/);
});
