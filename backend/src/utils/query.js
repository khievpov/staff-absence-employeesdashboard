// Shared helpers for list endpoints: text search, sorting and pagination.

function matchesSearch(row, term, fields) {
  if (!term) return true;
  const q = String(term).trim().toLowerCase();
  return fields.some((f) => String(row[f] ?? '').toLowerCase().includes(q));
}

function sortRows(rows, sortBy, order, allowed, fallback) {
  const key = allowed.includes(sortBy) ? sortBy : fallback;
  const dir = order === 'asc' ? 1 : -1;
  return [...rows].sort((a, b) => {
    const av = a[key];
    const bv = b[key];
    if (av === bv) return b.id - a.id;
    if (typeof av === 'number' && typeof bv === 'number') return (av - bv) * dir;
    return String(av ?? '').localeCompare(String(bv ?? '')) * dir;
  });
}

function paginate(rows, page, limit) {
  const size = Math.min(Math.max(parseInt(limit, 10) || 10, 1), 100);
  const total = rows.length;
  const pages = Math.max(Math.ceil(total / size), 1);
  const current = Math.min(Math.max(parseInt(page, 10) || 1, 1), pages);
  return {
    data: rows.slice((current - 1) * size, current * size),
    pagination: { page: current, limit: size, total, pages },
  };
}

module.exports = { matchesSearch, sortRows, paginate };
