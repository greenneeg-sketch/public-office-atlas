// Keep each label over its building horizontally and find the nearest clear row.
export function placeMapLabels(labels, width, top, bottom, gap = 5) {
  const placed = [];
  for (const label of labels) {
    const half = label.width / 2;
    label.x = Math.max(half + gap, Math.min(width - half - gap, label.anchorX));
    const neighbours = placed.filter(other =>
      Math.abs(label.x - other.x) < half + other.width / 2 + gap);
    const minimum = top + label.height;
    const maximum = Math.max(minimum, bottom);
    const preferred = Math.max(minimum, Math.min(maximum, label.anchorY));
    const options = [preferred];
    for (const other of neighbours) options.push(other.y - other.height - gap, other.y + label.height + gap);
    let closest = Infinity;
    label.y = preferred;
    for (const y of options) {
      if (y < minimum || y > maximum) continue;
      const distance = Math.abs(y - preferred);
      if (distance > closest || (distance === closest && y > label.y)) continue;
      if (neighbours.some(other => y > other.y - other.height - gap && y - label.height < other.y + gap)) continue;
      closest = distance;
      label.y = y;
    }
    placed.push(label);
  }
}
