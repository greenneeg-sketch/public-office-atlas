import { isDate, latestOfficeDate, officeholdersOn } from './catalog.js?v=structure-until';
import { assemblyOn, assemblyPeople, datedMembership, districtSearchText, historySources } from './assembly-members.js';

const root = new URL('../', import.meta.url);
const normalize = value => (value ?? '').normalize('NFKC').toLowerCase();
const compact = value => normalize(value).replace(/[\s\p{P}]+/gu, '');

function requireQuery(condition, field, message) {
  if (!condition) throw new RangeError(field + ' · ' + message);
}

function pageValue(value, field, fallback, maximum) {
  if (value == null) return fallback;
  const number = Number(value);
  requireQuery(/^\d+$/.test(String(value)) && Number.isSafeInteger(number)
    && number > 0 && number <= maximum, field, '허용 범위의 양의 정수를 입력해 주세요.');
  return number;
}

function termDates(record) {
  return {
    startsOn: record.startsOn ?? null,
    ...(record.label ? { label: record.label } : {}),
    ...(record.firstVerifiedOn ? { firstVerifiedOn: record.firstVerifiedOn } : {}),
    endsOn: record.endsOn ?? null,
    ...(record.endsOnEstimated ? { endsOnEstimated: true } : {}),
    endsBefore: record.endsBefore ?? null,
    lastVerifiedOn: record.lastVerifiedOn ?? null
  };
}

function uniqueSources(sources) {
  return [...new Map(sources.filter(source => source?.url).map(source => [source.url, source])).values()];
}

function catalogPhoto(person, baseUrl) {
  const photo = person.photo;
  if (!photo) return null;
  return {
    imageUrl: photo.asset ? new URL(photo.asset, baseUrl).href : photo.url,
    ...(photo.crop ? { crop: photo.crop } : {}),
    originalUrl: photo.url,
    credit: photo.credit,
    license: { label: photo.rights, url: photo.licenseUrl },
    capturedOn: photo.capturedOn ?? null,
    sources: uniqueSources([photo.source])
  };
}

export function assemblyPhoto(member, roster, baseUrl) {
  if (member?.photo) return catalogPhoto(member, baseUrl);
  if (!member?.portrait && !member?.photoUrl) return null;
  // 국회 공식 사진을 사이트에 보관해 쓴다. 새로 등록된 의원만 외부 사진을 임시로 쓴다.
  const imageUrl = member.photoUrl ? new URL(member.photoUrl, baseUrl).href : null;
  const official = !/^https?:/.test(member.photoUrl ?? '');
  const { asset, column, row } = member.portrait ?? {};
  const { columns, rows, cellWidth, cellHeight } = roster.portraitLayout;
  return {
    imageUrl,
    originalUrl: member.assemblyPhotoUrl ?? imageUrl,
    credit: official ? '대한민국 국회' : '대한민국 국회 · 제공 이글아이',
    license: { label: roster.sources.rights.title, url: roster.sources.rights.url },
    capturedOn: null,
    sources: [
      ...(official ? [] : [{ title: '이글아이 · 표시 사진', url: imageUrl }]),
      ...(member.assemblyPhotoUrl ? [{ title: '대한민국 국회 · 공개 프로필 사진', url: member.assemblyPhotoUrl }] : [])
    ],
    sprite: member.portrait ? {
      url: new URL(asset, baseUrl).href, column, row, columns, rows,
      crop: cellWidth && cellHeight
        ? { x: column * cellWidth, y: row * cellHeight, width: cellWidth, height: cellHeight } : null
    } : null
  };
}

function rank(person, q) {
  if (!q) return 0;
  const query = compact(q);
  const tokens = normalize(q).trim().split(/\s+/u).map(compact).filter(Boolean);
  const membership = person.membership;
  const names = [person.name, person.nativeName, ...(person.aliases ?? [])];
  const personFields = [...names, membership?.title, membership?.party, membership?.committee,
    ...(membership ? [districtSearchText(membership.district)] : [])];
  const roleFields = role => [role.title, role.organization, role.country, ...(role.aliases ?? []), role.status?.label];
  if (names.some(name => compact(name) === query)) return 3;
  if (person.roles.some(role => roleFields(role).some(field => compact(field) === query))) return 2;
  const groups = [personFields, ...person.roles.map(role => [...personFields, ...roleFields(role)])];
  return groups.some(fields => tokens.every(token => fields.some(field => compact(field).includes(token)))) ? 1 : 0;
}

export function createPeopleApi(catalog, roster, baseUrl) {
  const organizations = new Map(catalog.organizations.map(org => [org.id, org]));
  const assemblyMembers = assemblyPeople(roster);
  const officeAsOf = latestOfficeDate(catalog);
  const maxDate = roster?.asOf > officeAsOf ? roster.asOf : officeAsOf;

  return {
    search({ q = '', id = '', date = '', page, limit } = {}) {
      q = q.trim();
      id = id.trim();
      requireQuery(q.length <= 120 && (!q || compact(q)), 'q', '이름 또는 직책을 120자 이내로 입력해 주세요.');
      requireQuery(id.length <= 160, 'id', '인물 ID가 너무 깁니다.');
      requireQuery(!date || (isDate(date) && date <= maxDate), 'date', '등록된 최신 기준일 이내의 YYYY-MM-DD 날짜를 입력해 주세요.');
      page = pageValue(page, 'page', 1, 10000);
      limit = pageValue(limit, 'limit', 20, 100);

      const officeDate = date || catalog.asOf;
      const assembly = assemblyOn(roster, date, !date);
      const people = new Map();

      function getPerson(id, name) {
        if (!people.has(id)) {
          const portrait = assemblyMembers.get(id);
          people.set(id, {
            id, name, catalogId: null, assemblyMemberId: portrait?.id ?? null,
            profileUrl: portrait?.profileUrl ?? null,
            membership: null, roles: [],
            photo: assemblyPhoto(portrait, roster, baseUrl), relatedSources: []
          });
        }
        return people.get(id);
      }

      for (const member of assembly.members) {
        const person = getPerson(member.id, member.name);
        person.assemblyMemberId = member.id;
        const { record, sources } = datedMembership(roster, assembly, member);
        person.membership = {
          title: '국회의원', country: 'KR', assembly: roster.assembly, date: assembly.date,
          party: member.party, district: member.district, committee: member.committee ?? null,
          committeeRole: member.committeeRole ?? null,
          term: record ? termDates(record) : null, sources,
          ...(record?.label ? { termNote: record.label } : {})
        };
      }

      for (const office of officeholdersOn(catalog, officeDate, !date)) {
        const organization = organizations.get(office.organizationId);
        for (const entry of [...office.holders, ...office.electionRecords]) {
          const person = getPerson(entry.assemblyMemberId ?? entry.id, entry.name);
          person.catalogId = entry.id;
          person.assemblyMemberId ??= entry.assemblyMemberId;
          if (entry.nativeName) person.nativeName = entry.nativeName;
          if (entry.aliases) person.aliases = entry.aliases;
          if (entry.profileUrl) person.profileUrl = entry.profileUrl;
          if (entry.bio) person.bio = entry.bio;
          person.photo = catalogPhoto(entry, baseUrl) ?? person.photo;
          person.relatedSources = entry.relatedSources;
          person.roles.push({
            id: office.id, kind: organization.kind === 'party' ? 'party' : 'office',
            title: office.title, organization: organization.name, country: organization.country, aliases: office.aliases ?? [],
            date: office.date, verification: entry.term.electionOnly ? 'election_only' : 'verified',
            term: termDates(entry.term), status: entry.term.status,
            sources: uniqueSources([...entry.term.sources, ...entry.term.verificationSources])
          });
        }
      }

      for (const role of assembly.roles) {
        const person = getPerson(role.memberId ?? `party:${role.party}:${role.name}`, role.name);
        person.assemblyMemberId ??= role.memberId ?? null;
        const sources = role.sourceIds ? historySources(roster, role.sourceIds) : [roster.leadership.sources[role.sourceId]];
        const existing = person.roles.find(item => item.kind === 'party'
          && item.title === role.title && item.organization === role.party);
        if (existing && existing.verification === 'verified') {
          existing.sources = uniqueSources([...existing.sources, ...sources]);
          if (existing.date < assembly.date) {
            existing.date = assembly.date;
            if (!existing.term.endsOn && !existing.term.endsBefore) existing.term.lastVerifiedOn = assembly.date;
          }
          continue;
        }
        person.roles.push({
          id: null, kind: 'party', title: role.title, organization: role.party, country: 'KR', aliases: [],
          date: assembly.date, verification: 'verified', term: termDates(role), status: null,
          sources: uniqueSources(sources)
        });
      }

      const results = [...people.values()]
        .filter(person => !id || [person.id, person.catalogId, person.assemblyMemberId].includes(id))
        .map(person => ({ person, score: rank(person, q) }))
        .filter(result => !q || result.score > 0)
        .sort((a, b) => b.score - a.score || a.person.name.localeCompare(b.person.name, 'ko')
          || a.person.id.localeCompare(b.person.id));
      const offset = (page - 1) * limit;
      const assemblyVacancies = id ? [] : assembly.vacancies.filter(record => normalize(q).split(/\s+/u)
        .every(token => compact(`국회 국회의원 공석 ${districtSearchText(record.district)}`).includes(compact(token))))
        .map(({ district, startsOn, endsBefore, lastVerifiedOn, reason, sourceIds }) => ({
          district, startsOn, endsBefore: endsBefore ?? null, lastVerifiedOn: lastVerifiedOn ?? null,
          reason, sources: historySources(roster, sourceIds)
        }));
      return {
        data: results.slice(offset, offset + limit).map(result => result.person),
        meta: {
          apiVersion: 'v1',
          requestedDate: date || null,
          officesAsOf: officeAsOf, officesDate: officeDate,
          assemblyAsOf: roster?.asOf ?? null, assemblyDate: assembly.date ?? null,
          assemblyCoverage: !roster ? 'unavailable' : assembly.isCurrent ? 'current' : assembly.archive ? 'archived' : 'partial',
          assemblyVacancies,
          demo: catalog.demo, page, limit, total: results.length,
          nextPage: offset + limit < results.length ? page + 1 : null
        }
      };
    }
  };
}

const publicPages = 'https://greenneeg-sketch.github.io/public-office-atlas/';
const publicData = 'https://raw.githubusercontent.com/greenneeg-sketch/public-office-atlas/main/';

export async function loadAtlasData(path, base = root) {
  const published = new URL(path, base);
  if (published.href.startsWith(publicPages)) {
    // A commit from the scheduled workflow is available on main before Pages republishes.
    const latest = new URL(path, publicData);
    latest.searchParams.set('v', Math.floor(Date.now() / 60_000));
    try {
      const response = await fetch(latest, { signal: AbortSignal.timeout(3000) });
      if (response.ok) return await response.json();
    } catch {
      // Fall back to the deployed copy when the upstream snapshot is unavailable.
    }
  }
  const response = await fetch(published, { cache: 'no-cache' });
  if (!response.ok) throw new Error('자료를 불러오지 못했습니다. ' + path + ' · HTTP ' + response.status);
  return response.json();
}

export async function loadPeopleApi(baseUrl = root) {
  const base = new URL(baseUrl);
  const load = base.protocol === 'file:'
    ? async path => {
        const [{ readFile }, { fileURLToPath }] = await Promise.all([
          import('node:fs/promises'), import('node:url')
        ]);
        return JSON.parse(await readFile(fileURLToPath(new URL(path, base)), 'utf8'));
      }
    : path => loadAtlasData(path, base);
  const [catalog, roster] = await Promise.all([load('data/catalog.json'), load('data/assembly-members.json')]);
  return createPeopleApi(catalog, roster, base);
}
