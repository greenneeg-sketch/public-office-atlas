import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { currentMemberCode, imageType, needsOfficialPhoto, officialPhotoUrl, registerOfficialPhotos } from './assembly-photo.js';

const pic = 'https://www.assembly.go.kr/static/portal/img/openassm/new/abc123.jpg';
const current = extra => ({
  HG_NM: '김새봄', POLY_NM: '국민의힘', ORIG_NM: '대구 동구군위군을', MONA_CD: 'ABC1234D', ...extra
});
const roll = (...rows) => ({ nwvrqwxyaytdsfvhu: [{ head: [{ list_total_count: rows.length }] }, { row: rows }] });
// 사진 자료의 정당은 당선 당시 정당이라 현재 정당과 다를 수 있다.
const row = extra => ({ NAAS_CD: 'ABC1234D', NAAS_NM: '김새봄', PLPT_NM: '국민의미래', NAAS_PIC: pic, ...extra });
const payload = (...rows) => ({ ALLNAMEMBER: [{ head: [{ list_total_count: rows.length }] }, { row: rows }] });
const member = extra => ({
  id: 'm900', name: '김새봄', party: '국민의힘', district: '대구 동구군위군을',
  photoUrl: 'https://korean-eyes.com/api/member-photo/m900', ...extra
});
const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(5000)]);

test('현직 명부에서 이름·정당·지역구가 모두 맞는 한 사람의 고유번호를 찾는다', () => {
  const other = current({ ORIG_NM: '비례대표', MONA_CD: 'ZZZ9999Z' });
  assert.equal(currentMemberCode(roll(other, current()), member()), 'ABC1234D');
});

test('동명이인이거나 한 사람으로 정해지지 않으면 고유번호를 정하지 않는다', () => {
  assert.equal(currentMemberCode(roll(current({ ORIG_NM: '비례대표' })), member()), null);
  assert.equal(currentMemberCode(roll(current({ POLY_NM: '더불어민주당' })), member()), null);
  assert.equal(currentMemberCode(roll(current(), current({ MONA_CD: 'ZZZ9999Z' })), member()), null);
  assert.equal(currentMemberCode({ RESULT: { CODE: 'INFO-200' } }, member()), null);
});

test('고유번호가 같은 사람의 사진 주소만 쓴다', () => {
  const other = row({ NAAS_CD: 'ZZZ9999Z', NAAS_PIC: pic.replace('abc', 'def') });
  assert.equal(officialPhotoUrl(payload(other, row()), 'ABC1234D'), pic);
  assert.equal(officialPhotoUrl(payload(other), 'ABC1234D'), null);
});

test('국회 누리집의 사진 주소가 아니거나 자료가 없으면 쓰지 않는다', () => {
  for (const NAAS_PIC of [null, '', 'https://evil.example/static/portal/img/openassm/a.jpg',
    'http://www.assembly.go.kr/static/portal/img/openassm/a.jpg', 'https://www.assembly.go.kr/portal/a.jpg']) {
    assert.equal(officialPhotoUrl(payload(row({ NAAS_PIC })), 'ABC1234D'), null);
  }
  assert.equal(officialPhotoUrl({ RESULT: { CODE: 'INFO-200' } }, 'ABC1234D'), null);
});

test('사진 대신 온 안내 페이지를 사진으로 보지 않는다', () => {
  assert.equal(imageType(jpeg), 'image/jpeg');
  assert.equal(imageType(Buffer.from('<!DOCTYPE html><html>')), null);
});

test('공식 사진을 보관하지 않은 의원만 대상이 된다', () => {
  assert.equal(needsOfficialPhoto(member()), true);
  assert.equal(needsOfficialPhoto(member({ photoUrl: undefined })), true);
  assert.equal(needsOfficialPhoto(member({ photoUrl: './assets/assembly/official/m900.jpg' })), false);
});

const setup = async t => {
  const root = await mkdtemp(join(tmpdir(), 'photo-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  return root;
};
const online = async url => {
  if (String(url).includes('/nwvrqwxyaytdsfvhu?')) return Response.json(roll(current()));
  if (String(url).includes('/ALLNAMEMBER?')) return Response.json(payload(row()));
  return new Response(jpeg);
};

test('새 의원의 공식 사진을 보관하고 명부를 바꾼다', async t => {
  const root = await setup(t);
  const roster = { members: [member()] };
  const done = await registerOfficialPhotos(roster, { root, fetcher: online, resize: async () => jpeg, log() {} });
  assert.deepEqual(done, ['김새봄']);
  assert.equal(roster.members[0].photoUrl, './assets/assembly/official/m900.jpg');
  assert.equal(roster.members[0].assemblyPhotoUrl, pic);
  assert.deepEqual(await readFile(join(root, 'assets/assembly/official/m900.jpg')), jpeg);
});

test('사진을 받지 못하면 명부를 그대로 두고 다음 의원을 계속한다', async t => {
  const root = await setup(t);
  const roster = { members: [member({ id: 'm901', name: '없는이' }), member()] };
  const before = structuredClone(roster.members[0]);
  const fetcher = async url => {
    if (String(url).includes(encodeURIComponent('없는이'))) throw new Error('연결 실패');
    return online(url);
  };
  const done = await registerOfficialPhotos(roster, { root, fetcher, resize: async () => jpeg, log() {} });
  assert.deepEqual(done, ['김새봄']);
  assert.deepEqual(roster.members[0], before);
});

test('시험 실행은 파일을 만들지 않는다', async t => {
  const root = await setup(t);
  const roster = { members: [member()] };
  await registerOfficialPhotos(roster, { root, fetcher: online, resize: async () => jpeg, dryRun: true, log() {} });
  await assert.rejects(readFile(join(root, 'assets/assembly/official/m900.jpg')), { code: 'ENOENT' });
});
