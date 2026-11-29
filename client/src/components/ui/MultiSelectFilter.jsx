import { useEffect, useRef, useState } from 'react';
import { FaCheck, FaChevronDown, FaMinus, FaSearch } from 'react-icons/fa';
import { filterLabel, isFilterActive } from '../../utils/filters';

/**
 * Optional loadOptions(query, pickedValues) => Promise<{ options, picked }> fetches options from the server
 * as the user types (debounced), so a long list is never loaded whole.
 *
 * Multi-select filter where each option is off, included (blue tick) or excluded (red minus).
 * The Include/Exclude switch only decides what the NEXT click does; it never changes picks already made.
 * value / onChange use { included: [], excluded: [] }.
 */
const MultiSelectFilter = ({
    label,
    placeholder,
    allLabel,
    options,
    value,
    onChange,
    search = true,
    searchPlaceholder = 'Search…',
    className = '',
    triggerClassName,   // replaces the default bordered trigger (e.g. inside a search bar)
    loadOptions,        // async mode; `options` is then ignored
}) => {
    const [open, setOpen] = useState(false);
    const [mode, setMode] = useState('include');
    const [query, setQuery] = useState('');
    const ref = useRef(null);
    const empty = !isFilterActive(value);

    // async mode: current results, plus every option ever seen so picked ones keep their labels
    const [remote, setRemote] = useState([]);
    const [loading, setLoading] = useState(false);
    const known = useRef(new Map());
    const loadRef = useRef(loadOptions);
    const valueRef = useRef(value);
    useEffect(() => { loadRef.current = loadOptions; valueRef.current = value; });

    useEffect(() => {
        if (!open || !loadRef.current) return undefined;
        let stale = false;
        const timer = setTimeout(async () => {
            setLoading(true);
            try {
                const v = valueRef.current;
                const res = await loadRef.current(query.trim(), [...v.included, ...v.excluded]);
                if (stale) return;
                [...res.options, ...(res.picked || [])].forEach((o) => known.current.set(o.value, o));
                setRemote(res.options);
            } catch { if (!stale) setRemote([]); } finally { if (!stale) setLoading(false); }
        }, query ? 300 : 0);
        return () => { stale = true; clearTimeout(timer); };
    }, [open, query]);

    // picked options that are not in the current results stay on top, so they can be un-picked
    const pickedOptions = loadOptions
        ? [...value.included, ...value.excluded].map((v) => known.current.get(v)).filter(Boolean)
        : [];
    const listed = loadOptions
        ? [...pickedOptions, ...remote.filter((o) => !pickedOptions.some((p) => p.value === o.value))]
        : options;
    const labelOptions = loadOptions ? [...known.current.values()] : options;

    useEffect(() => {
        if (!open) return undefined;
        const onDown = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
        const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
        document.addEventListener('mousedown', onDown);
        document.addEventListener('keydown', onKey);
        return () => {
            document.removeEventListener('mousedown', onDown);
            document.removeEventListener('keydown', onKey);
        };
    }, [open]);

    // into the bucket the switch points at, or out of it if already there
    const toggle = (v) => {
        const bucket = mode === 'include' ? 'included' : 'excluded';
        const had = value[bucket].includes(v);
        const next = {
            included: value.included.filter((x) => x !== v),
            excluded: value.excluded.filter((x) => x !== v),
        };
        if (!had) next[bucket] = [...next[bucket], v];
        onChange(next);
    };

    const shown = loadOptions ? listed : listed.filter((o) => o.label.toLowerCase().includes(query.trim().toLowerCase()));
    const segBtn = (m, active) => `flex-1 py-1.5 text-xs font-semibold rounded-md transition-colors ${active
        ? (m === 'include' ? 'bg-blue-600 text-white' : 'bg-red-600 text-white')
        : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200'}`;

    return (
        <div className={`relative ${className}`} ref={ref}>
            {label && <span className="block mb-1 text-xs font-medium text-zinc-500 dark:text-zinc-400">{label}</span>}
            <button
                type="button"
                onClick={() => { setOpen((o) => !o); setQuery(''); }}
                aria-haspopup="listbox"
                aria-expanded={open}
                className={triggerClassName ?? `w-full flex items-center justify-between px-4 py-2 rounded-lg bg-zinc-50 dark:bg-zinc-800 border text-sm transition-colors ${open ? 'border-blue-500 ring-2 ring-blue-500/20' : 'border-zinc-200 dark:border-zinc-700'}`}
            >
                <span className={`truncate ${empty ? 'text-zinc-500 dark:text-zinc-400' : 'text-zinc-900 dark:text-white font-medium'}`}>
                    {filterLabel(value, labelOptions, placeholder)}
                </span>
                <FaChevronDown className={`text-zinc-400 text-xs shrink-0 ml-2 transition-transform ${open ? 'rotate-180' : ''}`} />
            </button>

            {open && (
                <div className="absolute top-full left-0 mt-1 w-full min-w-[220px] bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg shadow-xl z-50 overflow-hidden">
                    <div className="p-2 space-y-2 border-b border-zinc-100 dark:border-zinc-800">
                        <div className="flex gap-1 p-1 rounded-lg bg-zinc-100 dark:bg-zinc-800" role="group" aria-label="Click adds to">
                            <button type="button" onClick={() => setMode('include')} aria-pressed={mode === 'include'} className={segBtn('include', mode === 'include')}>Include</button>
                            <button type="button" onClick={() => setMode('exclude')} aria-pressed={mode === 'exclude'} className={segBtn('exclude', mode === 'exclude')}>Exclude</button>
                        </div>
                        {search && (
                            <div className="relative">
                                <FaSearch className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400 text-[11px] pointer-events-none" />
                                <input
                                    type="text"
                                    value={query}
                                    onChange={(e) => setQuery(e.target.value)}
                                    placeholder={searchPlaceholder}
                                    autoFocus
                                    className="w-full pl-7 pr-2.5 py-1.5 text-xs rounded-md bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-900 dark:text-white placeholder-zinc-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
                                />
                            </div>
                        )}
                    </div>

                    <div className="max-h-64 overflow-y-auto py-1" role="listbox" aria-multiselectable="true">
                        <button
                            type="button"
                            onClick={() => onChange({ included: [], excluded: [] })}
                            className={`w-full px-3 py-2 text-xs text-left font-medium transition-colors ${empty ? 'bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-300' : 'text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800'}`}
                        >
                            {allLabel ?? placeholder}
                        </button>
                        <div className="my-1 border-t border-zinc-100 dark:border-zinc-800" />
                        {shown.map((o) => {
                            const inc = value.included.includes(o.value);
                            const exc = value.excluded.includes(o.value);
                            return (
                                <button
                                    key={o.value}
                                    type="button"
                                    role="option"
                                    aria-selected={inc || exc}
                                    onClick={() => toggle(o.value)}
                                    className="w-full flex items-center gap-2.5 px-3 py-2 text-xs text-left text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors"
                                >
                                    <span className={`w-3.5 h-3.5 rounded border flex items-center justify-center shrink-0 transition-colors ${inc ? 'bg-blue-600 border-blue-600' : exc ? 'bg-red-600 border-red-600' : 'border-zinc-300 dark:border-zinc-600'}`}>
                                        {inc && <FaCheck className="text-white text-[8px]" />}
                                        {exc && <FaMinus className="text-white text-[8px]" />}
                                    </span>
                                    {o.color && <span className="w-2 h-2 rounded-full shrink-0" style={{ background: o.color }} />}
                                    {o.icon}
                                    <span className={`truncate ${exc ? 'line-through decoration-red-500/60' : ''}`}>{o.label}</span>
                                    {o.count != null && <span className="ml-auto pl-2 text-[11px] text-zinc-400 tabular-nums">{o.count}</span>}
                                </button>
                            );
                        })}
                        {shown.length === 0 && <p className="px-3 py-2 text-xs text-zinc-400">{loading ? 'Searching…' : 'No results found'}</p>}
                    </div>
                </div>
            )}
        </div>
    );
};

export default MultiSelectFilter;
