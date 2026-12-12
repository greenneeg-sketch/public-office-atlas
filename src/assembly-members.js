const PAGE_SIZE = 24;
const PROPORTIONAL = '비례대표';

function districtRegion(district) {
  return district.startsWith('세종특별자치시') ? '세종' : district.split(/\s+/u)[0];
}

export function element(tag, text, parent, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  parent?.append(node);
  return node;
}

export function memberPortrait(member, layout, className) {
  const portrait = element('span', '', null, className);
  portrait.setAttribute('role', 'img');
  portrait.setAttribute('aria-label', member.name + ' 의원 사진');
  const { asset, column, row } = member.portrait;
  portrait.style.backgroundImage = 'url("' + asset + '")';
  portrait.style.backgroundSize = `${layout.columns * 100}% ${layout.rows * 100}%`;
  portrait.style.backgroundPosition = `${column * 100 / (layout.columns - 1)}% ${row * 100 / (layout.rows - 1)}%`;
  return portrait;
}

export function createAssemblyDirectory(root, snapshot, openMember) {
  const party = root.querySelector('#assembly-party');
  const region = root.querySelector('#assembly-region');
  const district = root.querySelector('#assembly-district');
  const note = root.querySelector('#assembly-members-note');
  const leadership = root.querySelector('#assembly-party-leadership');
  const leadershipTitle = root.querySelector('#assembly-party-leadership-title');
  const leadershipCards = root.querySelector('#assembly-party-leadership-cards');
  const cards = root.querySelector('#assembly-member-cards');
  const navigation = root.querySelector('#assembly-members-pagination');
  const previous = root.querySelector('#assembly-members-previous');
  const next = root.querySelector('#assembly-members-next');
  const pageLabel = root.querySelector('#assembly-members-page');
  let page = 0;
  let view;
  let matches = [];
  const districtsByRegion = new Map();
  const membersById = new Map(snapshot?.members.map(member => [member.id, member]));

  if (snapshot) {
    const parties = [...new Set(snapshot.members.map(member => member.party))].sort((a, b) =>
      a.localeCompare(b, 'ko')
    );
    for (const name of parties) element('option', name, party).value = name;
    for (const member of snapshot.members) {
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
    if (member) button.append(memberPortrait(member, snapshot.portraitLayout, 'member-portrait'));
    const details = element('span', '', button, 'member-card-details');
    if (leader) element('span', leader.title, details, 'member-role');
    element('strong', leader?.name ?? member.name, details);
    element('span', member ? member.party + ' · ' + member.district : '원외 인사', details, 'muted');
    button.addEventListener('click', () => openMember(member, snapshot, leader));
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
    const canUseSnapshot = snapshot && (latest || date === snapshot.asOf);
    const terms = query.toLowerCase().trim().split(/\s+/u).filter(Boolean);
    const includesQuery = (...values) => {
      const searchable = values.join(' ').toLowerCase();
      return terms.every(term => searchable.includes(term));
    };
    const withinDistrict = member => (!region.value || (member && districtRegion(member.district) === region.value))
      && (!district.value || member?.district === district.value);
    const rosterMatches = canUseSnapshot ? snapshot.members.filter(member =>
      (!party.value || member.party === party.value)
        && withinDistrict(member)
        && includesQuery('국회', '국회의원', member.name, member.party, member.district, member.committee)
    ) : [];
    const canUseLeadership = canUseSnapshot && snapshot.leadership && (latest || date === snapshot.leadership.asOf);
    const partyRoles = canUseLeadership ? snapshot.leadership.parties[party.value] ?? [] : [];
    const leaders = partyRoles.map(role => ({ role, member: membersById.get(role.memberId) }))
      .filter(({ role, member }) => withinDistrict(member)
        && includesQuery(member ? '국회 국회의원' : '원외 인사', party.value, role.title, role.name,
          member?.district, member?.committee));
    const pinnedIds = new Set(leaders.flatMap(({ member }) => member ? [member.id] : []));
    const rosterCount = new Set([...rosterMatches.map(member => member.id), ...pinnedIds]).size;
    matches = rosterMatches.filter(member => !pinnedIds.has(member.id));
    leadership.hidden = !leaders.length;
    leadershipTitle.textContent = party.value + ' 지도부';
    leadershipCards.replaceChildren();
    for (const { role, member } of leaders) addCard(leadershipCards, member, { ...role, party: party.value });
    const hasResults = Boolean(rosterCount || leaders.length);
    root.hidden = !assemblyOnly && (!terms.length || !hasResults);
    party.disabled = !canUseSnapshot;
    region.disabled = !canUseSnapshot;
    district.disabled = !canUseSnapshot || !region.value || region.value === PROPORTIONAL;
    if (!snapshot) {
      note.textContent = '국회의원 명부를 불러오지 못했습니다.';
    } else if (!canUseSnapshot) {
      note.textContent = `${snapshot.asOf} 기준 명부를 등록했습니다. 날짜를 비우면 최신 명부를 볼 수 있습니다.`;
    } else {
      note.textContent = `의원 ${rosterCount}명 / 전체 ${snapshot.members.length}명 · ${snapshot.asOf} 기준 · 사진 대한민국 국회, 제공 이글아이`;
    }
    renderPage();
    return rosterCount || leaders.length;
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
