export function isDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value);
  return Number.isFinite(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}

export function latestOfficeDate(catalog) {
  return catalog.offices.reduce((latest, office) => office.asOf > latest ? office.asOf : latest, catalog.asOf);
}

export function officeholdersOn(catalog, date, latest = false) {
  if (!isDate(date)) throw new RangeError('date must be a valid YYYY-MM-DD date');

  const sources = new Map(catalog.sources.map(source => [source.id, source]));
  const people = new Map(catalog.people.map(person => [person.id, person]));
  const resolveSources = ids => ids.map(id => sources.get(id)).filter(Boolean);
  return catalog.offices.filter(office => !office.structureFrom || office.structureFrom <= (latest ? office.asOf ?? date : date)).map(office => {
    const lookupDate = latest ? office.asOf ?? date : date;
    const records = catalog.terms.filter(term => term.officeId === office.id
      && (term.startsOn ?? term.firstVerifiedOn) <= lookupDate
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
      holders: records.filter(record => !record.term.electionOnly),
      electionRecords: records.filter(record => record.term.electionOnly)
    };
  });
}
