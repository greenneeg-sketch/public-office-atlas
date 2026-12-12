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
  const cards = root.querySelector('#assembly-member-cards');
  const navigation = root.querySelector('#assembly-members-pagination');
  const previous = root.querySelector('#assembly-members-previous');
  const next = root.querySelector('#assembly-members-next');
  const pageLabel = root.querySelector('#assembly-members-page');
  let page = 0;
  let view;
  let matches = [];
  const districtsByRegion = new Map();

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

  function renderPage() {
    cards.replaceChildren();
    const totalPages = Math.ceil(matches.length / PAGE_SIZE);
    navigation.hidden = totalPages < 2;
    previous.disabled = page === 0;
    next.disabled = page + 1 >= totalPages;
    pageLabel.textContent = `${page + 1} / ${totalPages}`;
    for (const member of matches.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE)) {
      const item = element('li', '', cards);
      const button = element('button', '', item, 'member-card');
      button.type = 'button';
      button.append(memberPortrait(member, snapshot.portraitLayout, 'member-portrait'));
      const details = element('span', '', button, 'member-card-details');
      element('strong', member.name, details);
      element('span', member.party + ' · ' + member.district, details, 'muted');
      button.addEventListener('click', () => openMember(member, snapshot));
    }
  }

  function refresh() {
    const { query, date, latest, assemblyOnly } = view;
    const canUseSnapshot = snapshot && (latest || date === snapshot.asOf);
    const terms = query.toLowerCase().trim().split(/\s+/u).filter(Boolean);
    matches = canUseSnapshot ? snapshot.members.filter(member => {
      const searchable = ['국회', '국회의원', member.name, member.party, member.district, member.committee]
        .join(' ').toLowerCase();
      return (!party.value || member.party === party.value)
        && (!region.value || districtRegion(member.district) === region.value)
        && (!district.value || member.district === district.value)
        && terms.every(term => searchable.includes(term));
    }) : [];
    root.hidden = !assemblyOnly && (!terms.length || !matches.length);
    party.disabled = !canUseSnapshot;
    region.disabled = !canUseSnapshot;
    district.disabled = !canUseSnapshot || !region.value || region.value === PROPORTIONAL;
    if (!snapshot) {
      note.textContent = '국회의원 명부를 불러오지 못했습니다.';
    } else if (!canUseSnapshot) {
      note.textContent = `${snapshot.asOf} 기준 명부를 등록했습니다. 날짜를 비우면 최신 명부를 볼 수 있습니다.`;
    } else {
      note.textContent = `${matches.length}명 / 전체 ${snapshot.members.length}명 · ${snapshot.asOf} 기준 · 사진 대한민국 국회, 제공 이글아이`;
    }
    renderPage();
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
      refresh();
      return matches.length;
    },
    hide() {
      root.hidden = true;
    }
  };
}
