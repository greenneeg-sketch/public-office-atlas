// 국회 공개 API에서 의원 본인의 공식 사진을 찾아 사이트 규격으로 줄여 보관한다.
// 확인되지 않으면 아무것도 바꾸지 않으므로, 다음 실행에서 다시 시도한다.
//   node scripts/assembly-photo.js --check   공식 사진을 받아 줄이는 과정만 점검(저장 안 함)
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { districtKey } from './assembly-observations.js';

const api = 'https://open.assembly.go.kr/portal/openapi/';
const folder = './assets/assembly/official/';
const width = 280, height = 350, maxBytes = 15_000_000;
const text = value => String(value ?? '').normalize('NFC').trim().replace(/\s+/gu, ' ');

export function imageType(bytes) {
  if (bytes.length < 1000) return null;
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if (bytes.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]))) return 'image/png';
  return null;
}

export function needsOfficialPhoto(member) {
  return /^[mp]\d+$/.test(member.id) && !member.photoUrl?.startsWith('./');
}

// 현직 명부에는 현재 정당·지역구가 있어 본인을 가릴 수 있다. 사진 자료의 정당은 당선 당시 정당이다.
export function currentMemberCode(payload, member) {
  const rows = (payload.nwvrqwxyaytdsfvhu?.[1]?.row ?? []).filter(row => text(row.HG_NM) === text(member.name)
    && text(row.POLY_NM) === text(member.party)
    && districtKey(text(row.ORIG_NM)) === districtKey(text(member.district)));
  return rows.length === 1 && /^\w+$/.test(rows[0].MONA_CD ?? '') ? rows[0].MONA_CD : null;
}

export function officialPhotoUrl(payload, code) {
  const row = (payload.ALLNAMEMBER?.[1]?.row ?? []).find(row => row.NAAS_CD === code);
  if (!URL.canParse(row?.NAAS_PIC ?? '')) return null;
  const url = new URL(row.NAAS_PIC);
  return url.origin === 'https://www.assembly.go.kr' && url.pathname.startsWith('/static/portal/img/openassm/')
    ? url.href : null;
}

async function get(url, fetcher) {
  const response = await fetcher(url, {
    headers: { 'User-Agent': 'Mozilla/5.0 (compatible; PublicOfficeAtlas/1.0)' },
    signal: AbortSignal.timeout(20_000)
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response;
}

export async function findPhotoUrl(member, fetcher = fetch) {
  const lookup = async (service, field, value) => (await get(
    `${api}${service}?Type=json&pIndex=1&pSize=5&${field}=${encodeURIComponent(value)}`, fetcher)).json();
  const code = currentMemberCode(await lookup('nwvrqwxyaytdsfvhu', 'HG_NM', text(member.name)), member);
  return code ? officialPhotoUrl(await lookup('ALLNAMEMBER', 'NAAS_CD', code), code) : null;
}

async function downloadPhoto(url, fetcher) {
  const bytes = Buffer.from(await (await get(url, fetcher)).arrayBuffer());
  if (!imageType(bytes) || bytes.length > maxBytes) throw new Error('사진 파일이 아닙니다.');
  return bytes;
}

const browsers = [process.env.CHROME_PATH, '/usr/bin/google-chrome', '/usr/bin/chromium',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'];

export const resizePhoto = async bytes => (await inspectPhoto(bytes)).photo;

// GitHub 실행 환경에 이미 있는 크롬으로 줄인다. 증명사진이라 위쪽을 조금 더 남긴다.
// skin은 살빛 화소의 비율이다. 기관이 사진 자리에 로고를 올린 경우를 가리는 데 쓴다.
export async function inspectPhoto(bytes) {
  const browser = browsers.find(path => path && existsSync(path));
  if (!browser) throw new Error('사진을 줄일 크롬이 없습니다.');
  const work = await mkdtemp(join(tmpdir(), 'assembly-photo-'));
  try {
    const page = join(work, 'page.html');
    await writeFile(page, `<!doctype html><img id="i" src="data:${imageType(bytes)};base64,${bytes.toString('base64')}"><script>
onload = () => {
  const i = document.getElementById('i'), w = i.naturalWidth, h = i.naturalHeight, c = document.createElement('canvas');
  const cw = Math.min(w, h * ${width / height}), ch = cw * ${height / width}, x = c.getContext('2d');
  c.width = ${width}; c.height = ${height};
  x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = 'high';
  if (w) x.drawImage(i, (w - cw) / 2, (h - ch) * 0.2, cw, ch, 0, 0, c.width, c.height);
  const d = x.getImageData(0, 0, c.width, c.height).data;
  let skin = 0;
  for (let k = 0; k < d.length; k += 4) {
    const [r, g, b] = [d[k], d[k + 1], d[k + 2]], cb = 128 - .169 * r - .331 * g + .5 * b, cr = 128 + .5 * r - .419 * g - .081 * b;
    if (cb > 77 && cb < 127 && cr > 133 && cr < 173 && r > 60) skin++;
  }
  document.body.innerHTML = w ? '<p>' + [w, h, (skin * 4 / d.length).toFixed(3)].join(' ') + '</p><p>' + c.toDataURL('image/jpeg', 0.85) + '</p>' : '';
};</script>`);
    const { stdout } = await promisify(execFile)(browser, ['--headless=new', '--disable-gpu', '--no-first-run',
      `--user-data-dir=${join(work, 'profile')}`, '--dump-dom', pathToFileURL(page).href],
    { timeout: 40_000, maxBuffer: 50_000_000 });
    const [, w, h, skin, result] = stdout.match(/<p>(\d+) (\d+) ([\d.]+)<\/p><p>data:image\/jpeg;base64,([A-Za-z0-9+/=]+)<\/p>/) ?? [];
    if (!result) throw new Error('사진을 읽을 수 없습니다.');
    return { photo: Buffer.from(result, 'base64'), width: Number(w), height: Number(h), skin: Number(skin) };
  } finally {
    await rm(work, { recursive: true, force: true, maxRetries: 3 });
  }
}

export async function registerOfficialPhotos(roster, {
  root = '.', fetcher = fetch, resize = resizePhoto, dryRun = false, log = console.log
} = {}) {
  const done = [];
  for (const member of roster.members.filter(needsOfficialPhoto)) {
    try {
      const url = await findPhotoUrl(member, fetcher);
      if (!url) { log(`공식 사진 대기: ${member.name} (국회 자료에서 본인 사진을 확인하지 못함)`); continue; }
      const photo = await resize(await downloadPhoto(url, fetcher));
      const path = `${folder}${member.id}.jpg`;
      if (!dryRun) {
        await mkdir(join(root, folder), { recursive: true });
        await writeFile(join(root, path), photo);
      }
      member.photoUrl = path;
      member.assemblyPhotoUrl = url;
      done.push(member.name);
      log(`공식 사진 등록: ${member.name}`);
    } catch (error) {
      log(`공식 사진 대기: ${member.name} (${error.message})`);
    }
  }
  return done;
}

if (process.argv[1] === fileURLToPath(import.meta.url) && process.argv.includes('--check')) {
  const roster = JSON.parse(await readFile('data/assembly-members.json', 'utf8'));
  const { name, party, district } = roster.members[0];
  const sample = { members: [{ id: 'm0', name, party, district }] };
  const done = await registerOfficialPhotos(sample, { dryRun: true });
  console.log(done.length ? '국회 공식 사진 연결 정상'
    : '::warning title=국회 공식 사진::공식 사진을 받지 못했습니다. 새 의원 사진이 등록되지 않을 수 있습니다.');
}
