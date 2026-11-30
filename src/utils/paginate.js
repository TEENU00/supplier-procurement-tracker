const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;

function parsePagination(query) {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(MAX_LIMIT, Math.max(1, parseInt(query.limit, 10) || DEFAULT_LIMIT));
  const skip = (page - 1) * limit;
  return { page, limit, skip };
}

async function paginate(model, filter, { page, limit, skip }, options = {}) {
  const query = model.find(filter).sort(options.sort || '-createdAt').skip(skip).limit(limit);
  if (options.populate) query.populate(options.populate);

  const [items, total] = await Promise.all([query.exec(), model.countDocuments(filter)]);

  return {
    items,
    meta: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
  };
}

module.exports = { parsePagination, paginate };
