// Include/exclude multi-select filters (shape used by MultiSelectFilter)
export const EMPTY_FILTER = { included: [], excluded: [] };

export const isFilterActive = (f) => f.included.length > 0 || f.excluded.length > 0;

// value may be one value or an array (an item matching several options)
export const matchesFilter = (value, f) => {
    const values = Array.isArray(value) ? value : [value];
    if (f.included.length && !values.some((v) => f.included.includes(v))) return false;
    return !values.some((v) => f.excluded.includes(v));
};

// "All statuses" / "Urgent" / "2 included, 1 excluded"
export const filterLabel = (f, options, placeholder) => {
    if (!isFilterActive(f)) return placeholder;
    if (f.included.length === 1 && f.excluded.length === 0) {
        return options.find((o) => o.value === f.included[0])?.label ?? f.included[0];
    }
    return `${f.included.length} included, ${f.excluded.length} excluded`;
};

// Section importance (course page and instructor curriculum)
export const IMPORTANCE_OPTIONS = [
    { value: 'Very Important', label: 'Critical', color: '#ef4444' },
    { value: 'Important', label: 'Important', color: '#f59e0b' },
    { value: 'Normal', label: 'Normal', color: '#3b82f6' },
    { value: 'Optional', label: 'Optional', color: '#a1a1aa' },
];

// API query params: `name` = included, `name_ex` = excluded (comma-separated)
export const filterParams = (name, f) => ({
    ...(f.included.length ? { [name]: f.included.join(',') } : {}),
    ...(f.excluded.length ? { [`${name}_ex`]: f.excluded.join(',') } : {}),
});
