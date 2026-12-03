// Helpers for building list queries: WHERE clauses, ORDER BY and paging.

/** Collects WHERE conditions with numbered $n parameters. */
class Where {
  constructor() {
    this.parts = [];
    this.params = [];
  }

  /** add('department = ?', value) — each ? becomes the next $n. Skips empty values. */
  add(sql, ...values) {
    if (values.some((v) => v === undefined || v === null || v === '')) return this;
    let i = 0;
    this.parts.push(sql.replace(/\?/g, () => {
      this.params.push(values[i++]);
      return `$${this.params.length}`;
    }));
    return this;
  }

  /** Case-insensitive "contains" search across several columns. */
  search(term, columns) {
    if (!term || !String(term).trim()) return this;
    const like = `%${String(term).trim().replace(/[\\%_]/g, '\\$&')}%`;
    this.params.push(like);
    const n = this.params.length;
    this.parts.push(`(${columns.map((c) => `${c}::text ILIKE $${n}`).join(' OR ')})`);
    return this;
  }

  toString() {
    return this.parts.length ? `WHERE ${this.parts.join(' AND ')}` : '';
  }
}

/** ORDER BY from a whitelist (api field -> SQL column), so user input never reaches SQL. */
function orderBy(sortBy, order, columns, fallback, defaultOrder = 'asc', idColumn = 'id') {
  const col = columns[sortBy] || columns[fallback];
  const dir = (order || defaultOrder) === 'asc' ? 'ASC' : 'DESC';
  return `ORDER BY ${col} ${dir}, ${idColumn} DESC`;
}

function paging(page, limit) {
  const size = Math.min(Math.max(parseInt(limit, 10) || 10, 1), 100);
  const current = Math.max(parseInt(page, 10) || 1, 1);
  return { size, current, offset: (current - 1) * size };
}

/** Runs a count + page query and returns { data, pagination }. */
async function paginated(db, { from, where, order, page, limit, select }) {
  const { size, current } = paging(page, limit);
  const countRow = await db.one(`SELECT COUNT(*) AS total ${from} ${where}`, where.params);
  const total = countRow.total;
  const pages = Math.max(Math.ceil(total / size), 1);
  const pageNo = Math.min(current, pages);
  const params = [...where.params, size, (pageNo - 1) * size];
  const data = await db.query(
    `SELECT ${select} ${from} ${where} ${order} LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params,
  );
  return { data, pagination: { page: pageNo, limit: size, total, pages } };
}

module.exports = { Where, orderBy, paginated };
