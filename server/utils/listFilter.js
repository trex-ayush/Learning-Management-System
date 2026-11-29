// `?name=a,b` (include) + `?name_ex=c` (exclude) -> { $in: [a, b], $nin: [c] }, or null when neither is set
const listFilter = (query, name, map = (v) => v) => {
    const split = (s) => String(s || '').split(',').map((v) => v.trim()).filter((v) => v && v !== 'All').map(map);
    const included = split(query[name]);
    const excluded = split(query[`${name}_ex`]);
    if (!included.length && !excluded.length) return null;
    return {
        ...(included.length ? { $in: included } : {}),
        ...(excluded.length ? { $nin: excluded } : {}),
    };
};

module.exports = listFilter;
