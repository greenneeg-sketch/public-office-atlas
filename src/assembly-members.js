const PAGE_SIZE = 24;
const PROPORTIONAL = '비례대표';

function districtRegion(district) {
  return district.startsWith('세종특별자치시') ? '세종' : district.split(/\s+/u)[0];
}

export function districtSearchText(district) {
  return district + ' ' + district.replace(/(?:시|구|군)(?=[갑을병정무기경신임계]$)/u, '');
}

export function assemblyLookupUrl(query, date) {
  const params = new URLSearchParams({ scope: 'assembly', q: query });
  if (date) params.set('date', date);
  return `./classic.html?${params}#assembly-members`;
}

export function assemblyPeople(snapshot) {
  return new Map([...(snapshot?.history?.people ?? []), ...(snapshot?.members ?? [])]
    .map(person => [person.id, person]));
}

export function element(tag, text, parent, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  parent?.append(node);
  return node;
}

export function memberPortrait(member, layout, className) {
  if (member.photo || !member.portrait) {
    const image = element('img', '', null, className);
    image.src = member.photo?.asset ?? member.photo?.url ?? member.photoUrl ?? '';
    image.alt = member.name + ' 의원 사진';
    image.addEventListener('error', () => { image.hidden = true; }, { once: true });
    return image;
  }
  const portrait = element('span', '', null, className);
  portrait.setAttribute('role', 'img');
  portrait.setAttribute('aria-label', member.name + ' 의원 사진');
  const { asset, column, row } = member.portrait;
  portrait.style.backgroundImage = 'url("' + asset + '")';
  portrait.style.backgroundSize = `${layout.columns * 100}% ${layout.rows * 100}%`;
  portrait.style.backgroundPosition = `${column * 100 / (layout.columns - 1)}% ${row * 100 / (layout.rows - 1)}%`;
  return portrait;
}

function includesDate(record, date) {
  return record.startsOn <= date && (record.endsBefore ? date < record.endsBefore : date <= record.lastVerifiedOn);
}

export function historySources(snapshot, sourceIds) {
  return sourceIds.map(id => snapshot.history.sources[id]);
}

export function appendDistrictHistory(parent, snapshot, district) {
  const history = snapshot.history;
  const vacancies = (history?.vacancies ?? []).filter(record => record.district === district);
  if (!vacancies.length) return;
  const section = element('section', '', parent, 'evidence-block');
  element('h3', '선거구 재임 이력', section);
  const list = element('ul', '', section);
  const members = history.memberships.filter(record => record.district === district);
  for (const vacancy of vacancies) {
    const previous = members.find(record => record.endsBefore === vacancy.startsOn);
    const next = members.find(record => record.startsOn === vacancy.endsBefore);
    for (const [name, record] of [[previous?.name, previous], ['공석', vacancy], [next?.name, next]]) {
      if (!record) continue;
      const item = element('li', '', list);
      const link = element('a', `${record.startsOn} · ${name}`, item);
      link.href = assemblyLookupUrl(district, record.startsOn);
    }
  }
}

export function historyForMember(snapshot, memberId) {
  const history = snapshot.history;
  if (!memberId || !history) return [];
  return [...history.memberships, ...history.roles].filter(record => record.memberId === memberId)
    .sort((a, b) => b.startsOn.localeCompare(a.startsOn));
}

export function partyChangesForMember(snapshot, memberId) {
  const records = (snapshot.history?.memberships ?? []).filter(record => record.memberId === memberId);
  return records.filter(record => record.partyChange).flatMap(after => {
    const before = records.find(record => record.endsBefore === after.startsOn && record.party !== after.party);
    if (!before) return [];
    return [{ from: before.party, to: after.party, effectiveOn: after.startsOn,
      label: after.partyChange.label, sources: historySources(snapshot, after.partyChange.sourceIds) }];
  }).sort((a, b) => b.effectiveOn.localeCompare(a.effectiveOn));
}

export function datedMembership(snapshot, assembly, member) {
  // 최신 명부 기준일이 이력 기록의 lastVerifiedOn보다 뒤로 가도(명단 대조로
  // 기준일만 갱신된 경우) 현직 의원의 이력 출처가 사라지지 않게, 종료일이
  // 없는 같은 정당·지역구 기록으로 폴백한다.
  const record = assembly.memberships.find(entry => entry.memberId === member.id
    && entry.party === member.party && entry.district === member.district)
    ?? (assembly.isCurrent
      ? (snapshot.history?.memberships ?? []).find(entry => entry.memberId === member.id
        && entry.party === member.party && entry.district === member.district && !entry.endsBefore)
      : undefined);
  const sources = assembly.isCurrent ? [snapshot.sources.official, snapshot.sources.data, snapshot.sources.crossCheck]
    : assembly.archive ? historySources(snapshot, assembly.archive.sourceIds) : [];
  if (record) sources.push(...historySources(snapshot, record.sourceIds));
  return { record, sources: [...new Map(sources.map(source => [source.url, source])).values()] };
}

export function rosterOn(history, date) {
  const base = history?.baseRoster;
  if (!base || date < base.startsOn) return null;
  const members = new Map(base.members.map(member => [member.id, { ...member }]));
  for (const change of history.changes ?? []) {
    if (change.startsOn > date) continue;
    if (change.kind === 'leave') members.delete(change.memberId);
    else if (change.kind === 'join') members.set(change.member.id, { ...change.member });
    else if (change.kind === 'party' && members.has(change.memberId)) {
      members.get(change.memberId).party = change.party;
    }
  }
  return [...members.values()];
}

export function assemblyOn(snapshot, date, latest) {
  if (!snapshot) return { members: [], roles: [], vacancies: [] };
  const isCurrent = latest || date === snapshot.asOf;
  const selectedDate = isCurrent ? snapshot.asOf : date;
  const history = snapshot.history;
  const computed = !isCurrent && rosterOn(history, selectedDate);
  const archive = !isCurrent && (history?.rosters.find(record => includesDate(record, selectedDate))
    ?? (computed ? { startsOn: history.baseRoster.startsOn, lastVerifiedOn: snapshot.asOf,
        sourceIds: history.baseRoster.sourceIds, members: computed } : undefined));
  const memberships = (history?.memberships ?? []).filter(record => includesDate(record, selectedDate));
  const vacancies = (history?.vacancies ?? []).filter(record => includesDate(record, selectedDate));
  const confirmed = memberships.map(({ memberId, name, party, district }) => ({ id: memberId, name, party, district }));
  const members = isCurrent ? snapshot.members : (archive?.members ?? confirmed);
  const hasCurrentRoles = Boolean(snapshot.leadership) && (isCurrent || selectedDate >= snapshot.leadership.asOf);
  const roles = hasCurrentRoles
    ? Object.entries(snapshot.leadership.parties).flatMap(([party, records]) =>
      records.map(record => ({ ...record, party })))
    : (history?.roles ?? []).filter(record => includesDate(record, selectedDate));
  return { date: selectedDate, isCurrent, archive, members, memberships, roles, vacancies };
}

export function createAssemblyDirectory(root, snapshot, openMember, { partyOnly = false } = {}) {
  const party = root.querySelector('#assembly-party');
  const region = root.querySelector('#assembly-region');
  const district = root.querySelector('#assembly-district');
  const note = root.querySelector('#assembly-members-note');
  const historyIndex = element('details', '', null, 'district-history-index');
  const historyDistricts = [...new Set((snapshot?.history?.vacancies ?? []).map(record => record.district))]
    .sort((a, b) => a.localeCompare(b, 'ko'));
  element('summary', `재임·공석 이력이 있는 지역구 (${historyDistricts.length})`, historyIndex);
  const historyList = element('ul', '', historyIndex);
  const historyLinks = historyDistricts.map(name => element('a', name, element('li', '', historyList)));
  note.before(historyIndex);
  const vacancyResults = element('div', '', null);
  note.after(vacancyResults);
  const leadership = root.querySelector('#assembly-party-leadership');
  const leadershipTitle = root.querySelector('#assembly-party-leadership-title');
  const leadershipCards = root.querySelector('#assembly-party-leadership-cards');
  const cards = root.querySelector('#assembly-member-cards');
  const empty = root.querySelector('#assembly-empty');
  const navigation = root.querySelector('#assembly-members-pagination');
  const previous = root.querySelector('#assembly-members-previous');
  const next = root.querySelector('#assembly-members-next');
  const pageLabel = root.querySelector('#assembly-members-page');
  let page = 0;
  let view;
  let matches = [];
  const districtsByRegion = new Map();
  let dated;
  const peopleById = assemblyPeople(snapshot);

  if (snapshot) {
    const knownMembers = [...snapshot.members, ...(snapshot.history?.memberships ?? []),
      ...(snapshot.history?.rosters ?? []).flatMap(record => record.members)];
    const historicalParties = (snapshot.history?.roles ?? []).map(record => record.party);
    const parties = new Set([...historicalParties, ...Object.keys(snapshot.leadership?.parties ?? {}),
      ...(partyOnly ? [] : knownMembers.map(record => record.party))]);
    for (const name of [...parties].sort((a, b) => a.localeCompare(b, 'ko'))) {
      element('option', name, party).value = name;
    }
    for (const member of knownMembers) {
      const key = districtRegion(member.district);
      if (!districtsByRegion.has(key)) districtsByRegion.set(key, new Set());
      districtsByRegion.get(key).add(member.district);
    }
    const sortedRegions = [...districtsByRegion.keys()].filter(key => key !== PROPORTIONAL)
      .sort((a, b) => a.localeCompare(b, 'ko'));
    if (districtsByRegion.has(PROPORTIONAL)) sortedRegions.push(PROPORTIONAL);
    for (const key of sortedRegions) element('option', key, region).value = key;
  }

  function updateDistrictOptions() {
    district.replaceChildren();
    element('option', '전체 지역구', district).value = '';
    district.value = '';
    if (region.value === PROPORTIONAL) return;
    const districts = [...(districtsByRegion.get(region.value) ?? [])].sort((a, b) => a.localeCompare(b, 'ko'));
    for (const name of districts) element('option', name, district).value = name;
  }

  function addCard(list, member, leader) {
    const item = element('li', '', list);
    const button = element('button', '', item, 'member-card');
    button.type = 'button';
    const photo = peopleById.get(member?.id ?? leader?.memberId);
    if (photo?.portrait || photo?.photo) button.append(memberPortrait(photo, snapshot.portraitLayout, 'member-portrait'));
    const details = element('span', '', button, 'member-card-details');
    if (leader) element('span', leader.title, details, 'member-role');
    element('strong', leader?.name ?? member.name, details);
    element('span', leader?.party ?? member.party, details, 'muted');
    if (leader && !member && dated.isCurrent) element('span', '원외 인사', details, 'muted');
    if (member?.district) element('span', member.district, details, 'muted');
    const context = dated;
    button.addEventListener('click', () => openMember(member, snapshot, leader, context, photo, button));
  }

  function renderVacancies(vacancies) {
    vacancyResults.replaceChildren();
    for (const record of vacancies) {
      const section = element('section', '', vacancyResults, 'evidence-block');
      element('h3', `${record.district} · 공석`, section);
      element('p', record.endsBefore
        ? `${record.startsOn}부터 ${record.endsBefore} 전까지 · ${record.reason}`
        : `${record.startsOn}부터 ${record.lastVerifiedOn}까지 공석 확인 · ${record.reason}`, section, 'muted');
      const sources = element('ul', '', section);
      for (const source of historySources(snapshot, record.sourceIds)) {
        element('a', source.title, element('li', '', sources)).href = source.url;
      }
      appendDistrictHistory(section, snapshot, record.district);
    }
  }

  function renderPage() {
    cards.replaceChildren();
    const totalPages = Math.ceil(matches.length / PAGE_SIZE);
    navigation.hidden = totalPages < 2;
    previous.disabled = page === 0;
    next.disabled = page + 1 >= totalPages;
    pageLabel.textContent = `${page + 1} / ${totalPages}`;
    for (const member of matches.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE)) {
      addCard(cards, member);
    }
  }

  function refresh() {
    const { query, date, latest, assemblyOnly } = view;
    dated = assemblyOn(snapshot, date, latest);
    historyIndex.hidden = !assemblyOnly || Boolean(query) || !historyLinks.length;
    for (const link of historyLinks) link.href = assemblyLookupUrl(link.textContent, latest ? '' : dated.date);
    const terms = query.toLowerCase().trim().split(/\s+/u).filter(Boolean);
    const includesQuery = (...values) => {
      const searchable = values.join(' ').toLowerCase();
      return terms.every(term => searchable.includes(term));
    };
    const membersById = new Map(dated.members.map(member => [member.id, member]));
    if (partyOnly) {
      const parties = new Map();
      for (const role of dated.roles) {
        if (party.value && role.party !== party.value) continue;
        if (!includesQuery('정당 지도부', role.party, role.title, role.name)) continue;
        if (!parties.has(role.party)) parties.set(role.party, []);
        parties.get(role.party).push(role);
      }
      root.hidden = false;
      leadership.hidden = !parties.size;
      leadershipTitle.hidden = true;
      leadershipCards.classList.replace('member-cards', 'party-groups');
      leadershipCards.replaceChildren();
      for (const [name, roles] of parties) {
        const section = element('li', '', leadershipCards, 'party-group');
        element('h3', name, section);
        const list = element('ul', '', section, 'member-cards');
        for (const role of roles) addCard(list, membersById.get(role.memberId), role);
      }
      const count = [...parties.values()].reduce((total, roles) => total + roles.length, 0);
      note.textContent = snapshot ? `${dated.date} 기준 · ${parties.size}개 정당 · ${count}개 직책`
        : '정당 지도부 명단을 불러오지 못했습니다.';
      party.disabled = !snapshot;
      empty.hidden = Boolean(count) || !snapshot;
      return count;
    }
    const withinDistrict = member => (!region.value || (member && districtRegion(member.district) === region.value))
      && (!district.value || member?.district === district.value);
    const rosterMatches = dated.members.filter(member =>
      (!party.value || member.party === party.value)
        && withinDistrict(member)
        && includesQuery('국회', '국회의원', member.name, member.party, districtSearchText(member.district), member.committee)
    );
    const vacancies = party.value ? [] : dated.vacancies.filter(record => withinDistrict(record)
      && includesQuery('국회', '국회의원', '공석', districtSearchText(record.district)));
    renderVacancies(vacancies);
    const partyRoles = assemblyOnly ? [] : party.value ? dated.roles.filter(role => role.party === party.value)
      : terms.length ? dated.roles : [];
    const leaders = partyRoles.map(role => ({ role, member: membersById.get(role.memberId) }))
      .filter(({ role, member }) => withinDistrict(member)
        && includesQuery('정당 지도부', role.party, role.title, role.name,
          member?.district, member?.committee));
    const pinnedIds = new Set(leaders.flatMap(({ member }) => member ? [member.id] : []));
    const rosterCount = new Set([...rosterMatches.map(member => member.id), ...pinnedIds]).size;
    matches = rosterMatches.filter(member => !pinnedIds.has(member.id));
    leadership.hidden = !leaders.length;
    leadershipTitle.textContent = party.value ? party.value + ' 지도부' : '정당 지도부';
    leadershipCards.replaceChildren();
    for (const { role, member } of leaders) addCard(leadershipCards, member, role);
    const resultCount = rosterCount || leaders.length || vacancies.length;
    const hasResults = Boolean(resultCount);
    root.hidden = !assemblyOnly && (!terms.length || !hasResults);
    party.disabled = !snapshot;
    region.disabled = !snapshot;
    district.disabled = !snapshot || !region.value || region.value === PROPORTIONAL;
    if (!snapshot) {
      note.textContent = '국회의원 명부를 불러오지 못했습니다.';
    } else if (dated.isCurrent || dated.archive) {
      const label = dated.isCurrent ? '최신 명부' : '과거 명부';
      note.textContent = `${dated.date} · ${label} · 의원 ${rosterCount}명 / 전체 ${dated.members.length}명`;
      if (dated.archive) {
        const source = historySources(snapshot, dated.archive.sourceIds)[0];
        note.append(' · ');
        element('a', '명부 대조 근거', note).href = source.url;
      }
    } else {
      note.textContent = `${dated.date} · 확인된 의원 ${rosterCount}명 · 일부 이력`;
      const ranges = (snapshot.history?.rosters ?? []).map(record =>
        record.startsOn + ' ~ ' + record.lastVerifiedOn);
      if (ranges.length) note.append(' · 전체 명부 제공 기간 ' + ranges.join(', '));
    }
    if (empty) empty.hidden = hasResults || !snapshot;
    renderPage();
    return resultCount;
  }

  function filterChanged() {
    page = 0;
    refresh();
  }
  party.addEventListener('change', filterChanged);
  district.addEventListener('change', filterChanged);
  region.addEventListener('change', () => {
    updateDistrictOptions();
    filterChanged();
  });
  previous.addEventListener('click', () => {
    page -= 1;
    renderPage();
  });
  next.addEventListener('click', () => {
    page += 1;
    renderPage();
  });

  return {
    update(filters) {
      if (view?.query !== filters.query || view?.date !== filters.date || view?.latest !== filters.latest) page = 0;
      view = filters;
      return refresh();
    },
    hide() {
      root.hidden = true;
    }
  };
}
