export function portraitViewBox(crop) {
  if (!Array.isArray(crop) || crop.length !== 4 || !crop.every(value => Number.isInteger(value) && value >= 0 && value < 100)) return '';
  return `inset(${crop.map(value => value + '%').join(' ')})`;
}

export function isDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value);
  return Number.isFinite(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}

const koreaDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' });

export const koreaToday = (now = Date.now()) => koreaDate.format(now);

function appointmentDates(catalog, now) {
  const today = koreaToday(now);
  const dates = new Map();
  for (const { officeId, appointmentAnnouncedOn, startsOn } of catalog.terms) {
    if (appointmentAnnouncedOn && startsOn <= today && startsOn > (dates.get(officeId) ?? '')) {
      dates.set(officeId, startsOn);
    }
  }
  return dates;
}

function officeDate(office, fallback, appointments) {
  const verified = office.asOf ?? fallback;
  const startsOn = appointments.get(office.id);
  return startsOn > verified ? startsOn : verified;
}

export function latestOfficeDate(catalog, now = Date.now()) {
  const appointments = appointmentDates(catalog, now);
  return catalog.offices.reduce((latest, office) => {
    const date = officeDate(office, catalog.asOf, appointments);
    return date > latest ? date : latest;
  }, catalog.asOf);
}

export function officeholdersOn(catalog, date, latest = false, now = Date.now()) {
  if (!isDate(date)) throw new RangeError('date must be a valid YYYY-MM-DD date');

  const sources = new Map(catalog.sources.map(source => [source.id, source]));
  const people = new Map(catalog.people.map(person => [person.id, person]));
  const termsByOffice = new Map();
  for (const term of catalog.terms) {
    if (termsByOffice.has(term.officeId)) termsByOffice.get(term.officeId).push(term);
    else termsByOffice.set(term.officeId, [term]);
  }
  const resolveSources = ids => ids.map(id => sources.get(id)).filter(Boolean);
  const appointments = latest ? appointmentDates(catalog, now) : new Map();
  const dateFor = office => latest ? officeDate(office, date, appointments) : date;
  return catalog.offices.filter(office => (!office.structureFrom || office.structureFrom <= dateFor(office))
    && (!office.structureUntil || dateFor(office) <= office.structureUntil)).map(office => {
    const lookupDate = dateFor(office);
    const terms = termsByOffice.get(office.id) ?? [];
    const records = terms.filter(term => (term.startsOn ?? term.firstVerifiedOn) <= lookupDate
      && lookupDate <= (term.electionOnly ? catalog.asOf : term.endsOn ?? term.lastVerifiedOn))
      .map(term => {
        const person = people.get(term.personId);
        const status = term.status && term.status.startsOn <= lookupDate ? term.status : null;
        return {
          id: person.id,
          name: person.name,
          ...(person.nativeName ? { nativeName: person.nativeName } : {}),
          ...(person.aliases ? { aliases: person.aliases } : {}),
           ...(person.profileUrl ? { profileUrl: person.profileUrl } : {}),
          ...(person.bio ? { bio: person.bio } : {}),
          assemblyMemberId: person.assemblyMemberId ?? null,
          photo: person.photo && {
            ...person.photo,
            source: sources.get(person.photo.sourceId) ?? null
          },
          term: {
            startsOn: term.startsOn ?? null,
            label: term.label ?? null,
            ...(term.firstVerifiedOn ? { firstVerifiedOn: term.firstVerifiedOn } : {}),
            endsOn: term.endsOn,
            ...(term.endsOnEstimated ? { endsOnEstimated: true } : {}),
            lastVerifiedOn: term.lastVerifiedOn,
            electionOnly: term.electionOnly ?? false,
            sources: resolveSources(term.sourceIds),
            verificationSources: resolveSources(term.verificationSourceIds ?? []),
            status: status && {
              label: status.label,
              startsOn: status.startsOn,
              sources: resolveSources(status.sourceIds)
            }
          },
          relatedSources: resolveSources(person.relatedSourceIds)
        };
      });
    return {
      ...office,
      date: lookupDate,
      ...(office.structureSourceIds ? { structureSources: resolveSources(office.structureSourceIds) } : {}),
      upcomingAppointments: terms.filter(term => term.appointmentAnnouncedOn <= lookupDate && lookupDate < term.startsOn)
        .map(term => ({
          name: people.get(term.personId).name,
          startsOn: term.startsOn,
          announcedOn: term.appointmentAnnouncedOn,
          sources: resolveSources(term.sourceIds)
        })),
      holders: records.filter(record => !record.term.electionOnly),
      electionRecords: records.filter(record => record.term.electionOnly)
    };
  });
}
