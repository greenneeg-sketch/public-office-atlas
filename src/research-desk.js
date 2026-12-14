const selectionKey = record => JSON.stringify([
  record.person.id, record.date, record.reference.id, record.reference.title, record.reference.organization
]);

function append(parent, tag, text, className) {
  const el = document.createElement(tag);
  if (text) el.textContent = text;
  if (className) el.className = className;
  parent.append(el);
  return el;
}

function appendLink(parent, label, url) {
  if (!url || !/^https?:\/\//i.test(url)) return;
  const link = append(parent, 'a', label);
  link.href = url;
}

function appendPortrait(parent, photo, name) {
  if (!photo?.sprite && !photo?.imageUrl) return null;
  const frame = append(parent, 'div', '', 'research-portrait');
  const img = append(frame, 'img');
  img.alt = name + ' 인물 사진';
  const sprite = photo.sprite;
  if (sprite) {
    frame.classList.add('research-portrait-sheet');
    img.src = sprite.url;
    img.style.width = sprite.columns * 100 + '%';
    img.style.height = sprite.rows * 100 + '%';
    img.style.left = -sprite.column * 100 + '%';
    img.style.top = -sprite.row * 100 + '%';
  } else {
    img.src = photo.imageUrl;
  }
  img.addEventListener('error', () => { frame.hidden = true; }, { once: true });
  return img;
}

function termLine({ term, verification }) {
  if (verification === 'election_only') return '선출 기록 · 재임 별도 확인';
  if (!term) return '';
  const start = term.startsOn ?? term.firstVerifiedOn;
  const end = term.endsBefore ? term.endsBefore + ' 전까지'
    : term.endsOn ?? (term.lastVerifiedOn ? term.lastVerifiedOn + '까지 확인' : '');
  return start === term.lastVerifiedOn ? start : [start, end].filter(Boolean).join(' ~ ');
}

function renderRecord(parent, record) {
  const { person, reference, membership, photo } = record;
  const identity = append(parent, 'div', '', 'research-identity');
  const img = appendPortrait(identity, photo, person.name);
  const labels = append(identity, 'div');
  append(labels, 'h3', person.name);
  append(labels, 'p', reference.kind === 'membership'
    ? '제' + reference.assembly + '대 국회의원'
    : reference.title, 'profile-title');
  if (reference.organization) append(labels, 'p', reference.organization);
  if (membership) append(labels, 'p', [membership.party, membership.district].filter(Boolean).join(' · '));

  const facts = append(parent, 'dl', '', 'research-facts');
  const dateLabel = reference.kind === 'membership' ? '의원 명부 기준일' : '직책 확인 기준일';
  for (const [label, value] of [
    [dateLabel, record.date],
    ['재임 기록', termLine(reference)],
    ['직책 상태', reference.status?.label],
    ['사진', photo ? (photo.capturedOn ?? '촬영일 미확인') + ' · ' + (photo.credit ?? '제공처 미확인') : '등록된 사진 없음'],
    ['이용 조건', photo?.license?.label]
  ]) {
    if (!value) continue;
    append(facts, 'dt', label);
    append(facts, 'dd', value);
  }
  const sources = new Map([
    ...(reference.sources ?? []), ...(reference.status?.sources ?? []), ...(photo?.sources ?? []),
    ...(record.relatedSources ?? []).filter(source => /사진/.test(source.title))
  ].filter(source => source.url).map(source => [source.url, source.title]));
  if (sources.size) {
    append(parent, 'h4', '출처');
    const list = append(parent, 'ul', '', 'research-sources');
    for (const [url, label] of sources) appendLink(append(list, 'li'), label, url);
  }
  return img;
}

export function createResearchDesk(detail) {
  const comparison = document.querySelector('#comparison');
  const hint = document.querySelector('#comparison-hint');
  const cards = document.querySelector('#comparison-cards');
  const open = document.querySelector('#compare-open');
  const count = document.querySelector('#compare-count');
  const printCard = document.querySelector('#print-reference');
  let selected = [];
  try {
    const stored = JSON.parse(sessionStorage.getItem('atlas-comparison') ?? '[]');
    if (Array.isArray(stored)) selected = stored.filter(item => item?.person?.id && item?.reference).slice(0, 2);
  } catch {}

  function renderComparison() {
    count.textContent = selected.length ? '(' + selected.length + '/2)' : '';
    hint.textContent = [
      '인물 상세에서 ‘비교에 추가’를 누르면 여기에 표시됩니다.',
      '한 명을 더 추가하면 두 기록을 나란히 볼 수 있습니다.',
      '각 기록의 직책, 확인 시점, 사진과 출처를 비교할 수 있습니다.'
    ][selected.length];
    cards.replaceChildren();
    for (const record of selected) {
      const card = append(cards, 'article', '', 'comparison-card');
      renderRecord(card, record);
      const remove = append(card, 'button', '비교에서 빼기', 'button');
      remove.type = 'button';
      remove.setAttribute('aria-label', record.person.name + ' 비교에서 빼기');
      remove.addEventListener('click', () => {
        selected = selected.filter(item => selectionKey(item) !== selectionKey(record));
        persist();
        comparison.focus();
      });
    }
  }

  function persist() {
    try { sessionStorage.setItem('atlas-comparison', JSON.stringify(selected)); } catch {}
    renderComparison();
  }

  function showComparison() {
    comparison.hidden = false;
    open.setAttribute('aria-expanded', 'true');
    comparison.focus();
  }

  open.addEventListener('click', () => {
    if (comparison.hidden) showComparison();
    else {
      comparison.hidden = true;
      open.setAttribute('aria-expanded', 'false');
    }
  });
  renderComparison();

  return {
    addActions(record, actions, feedback) {
      const compare = append(actions, 'button', '비교에 추가', 'button');
      compare.type = 'button';
      compare.addEventListener('click', () => {
        if (selected.some(item => selectionKey(item) === selectionKey(record))) {
          feedback.textContent = '이미 비교에 추가한 기록입니다.';
          return;
        }
        if (selected.length === 2) {
          feedback.textContent = '비교 목록이 가득 찼습니다. 목록에서 하나를 빼고 추가해 주세요.';
          return;
        }
        selected.push(record);
        persist();
        detail.addEventListener('close', showComparison, { once: true });
        detail.close();
      });

      const print = append(actions, 'button', '참고 카드 인쇄·PDF', 'button');
      print.type = 'button';
      print.addEventListener('click', async () => {
        print.disabled = true;
        try {
          printCard.replaceChildren();
          append(printCard, 'p', '공직 인물 지도', 'print-brand');
          append(printCard, 'h2', '보도 편집용 인물 참고 카드');
          const img = renderRecord(printCard, record);
          if (img) await Promise.race([img.decode().catch(() => { img.parentElement.hidden = true; }),
            new Promise(resolve => setTimeout(resolve, 1800))]);
          window.print();
        } finally {
          print.disabled = false;
        }
      });
    }
  };
}

export function setUpAssemblyPrint(roster, getPhoto) {
  const button = document.querySelector('#print-assembly');
  const status = document.querySelector('#print-assembly-status');
  const sheet = document.querySelector('#print-roster');
  const caption = status.textContent;
  const collator = new Intl.Collator('ko');
  const members = [...roster.members].sort((a, b) =>
    Number(a.district === '비례대표') - Number(b.district === '비례대표') ||
    collator.compare(a.district, b.district) || collator.compare(a.name, b.name));

  async function waitForPhotos(images) {
    let timer;
    try {
      await Promise.race([
        Promise.allSettled(images.map(image => image.decode())),
        new Promise(resolve => { timer = setTimeout(resolve, 8000); })
      ]);
    } finally {
      clearTimeout(timer);
    }
    return images.filter(image => !image.naturalWidth);
  }

  function finish() {
    delete document.body.dataset.printRoster;
    button.disabled = false;
    status.textContent = caption;
  }

  button.disabled = false;
  window.addEventListener('afterprint', () => {
    if (document.body.hasAttribute('data-print-roster')) finish();
  });
  button.addEventListener('click', async () => {
    button.disabled = true;
    status.textContent = '전체 의원 사진을 불러오는 중입니다.';
    try {
      sheet.replaceChildren();
      const header = append(sheet, 'header', '', 'roster-sheet-header');
      append(header, 'h1', '제' + roster.assembly + '대 국회의원 전체 명부').id = 'print-roster-title';
      append(header, 'p', members.length + '명 · ' + roster.asOf + ' 명부 기준');
      const grid = append(sheet, 'ul', '', 'roster-sheet-grid');
      grid.style.setProperty('--roster-columns', Math.ceil(members.length / 20));
      const images = [];
      for (const member of members) {
        const item = append(grid, 'li', '', 'roster-sheet-member');
        const photo = appendPortrait(item, getPhoto(member), member.name);
        if (photo) images.push(photo);
        else append(item, 'span', '사진 없음', 'roster-no-photo');
        const text = append(item, 'div', '', 'roster-sheet-text');
        append(text, 'strong', member.name);
        append(text, 'p', member.district);
      }
      const footer = append(sheet, 'footer', '', 'roster-sheet-footer');
      append(footer, 'span', '공직 인물 지도');
      append(footer, 'span', '명부·사진 출처 대한민국 국회 · 이글아이');
      const unavailable = await waitForPhotos(images);
      for (const photo of unavailable) {
        const original = photo.parentElement;
        const placeholder = document.createElement('span');
        placeholder.className = 'roster-no-photo';
        placeholder.textContent = '사진 없음';
        original.replaceWith(placeholder);
      }
      if (unavailable.length) append(footer, 'span', '사진 미표시 ' + unavailable.length + '명');
      status.textContent = '인쇄 창에서 용지 A3, 가로 방향을 확인해 주세요.';
      document.body.dataset.printRoster = '';
      window.print();
    } catch (error) {
      finish();
      status.textContent = '인쇄 명부를 준비하지 못했습니다. 다시 시도해 주세요.';
      console.error(error);
    }
  });
}
