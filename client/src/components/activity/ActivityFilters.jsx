import { useRef, useEffect, useState } from 'react';
import { FaChevronDown, FaTimes, FaCalendarAlt, FaSlidersH } from 'react-icons/fa';
import { ALL_ACTIONS, DATE_PRESETS, getDateRange, getActionIcon } from '../../utils/activityUtils';
import MultiSelectFilter from '../ui/MultiSelectFilter';
import { isFilterActive } from '../../utils/filters';

const METHOD_OPTIONS = [
    { value: 'POST', label: 'POST', color: '#10b981' },
    { value: 'PUT', label: 'PUT', color: '#f59e0b' },
    { value: 'DELETE', label: 'DELETE', color: '#ef4444' },
    { value: 'PATCH', label: 'PATCH', color: '#3b82f6' },
];

const ActivityFilters = ({
    searchTerm, setSearchTerm,
    userFilter, setUserFilter,         // { included, excluded } of user ids; omit to hide
    loadUserOptions,                   // async (query, pickedIds) => { options, picked }
    actionFilter, setActionFilter,     // { included, excluded }
    methodFilter, setMethodFilter,
    datePreset, setDatePreset,
    dateFrom, setDateFrom,
    dateTo, setDateTo,
    dateDropdownOpen, setDateDropdownOpen,
    onReset, setPage,
    actions = ALL_ACTIONS,
}) => {
    const dateDropdownRef = useRef(null);
    const [showFilters, setShowFilters] = useState(false);
    const actionOptions = actions.map((a) => ({ value: a, label: a, icon: getActionIcon(a) }));

    useEffect(() => {
        if (!dateDropdownOpen) return;
        const handler = (e) => { if (dateDropdownRef.current && !dateDropdownRef.current.contains(e.target)) setDateDropdownOpen(false); };
        document.addEventListener('mousedown', handler);
        return () => document.removeEventListener('mousedown', handler);
    }, [dateDropdownOpen]);


    const changeActions = (f) => { setActionFilter(f); setPage(1); };
    const changeMethods = (f) => { setMethodFilter(f); setPage(1); };
    const removeAction = (action) => changeActions({
        included: actionFilter.included.filter((a) => a !== action),
        excluded: actionFilter.excluded.filter((a) => a !== action),
    });

    const handleDatePreset = (preset) => {
        setDatePreset(preset);
        if (preset === 'custom') return;
        const range = getDateRange(preset);
        setDateFrom(range.from);
        setDateTo(range.to);
        setDateDropdownOpen(false);
        setPage(1);
    };

    const inputClass = "w-full pl-9 pr-4 py-2 rounded-lg bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 text-zinc-900 dark:text-white placeholder-zinc-400";
    const dropdownBtnClass = (open) => `w-full flex items-center justify-between px-4 py-2 rounded-lg bg-zinc-50 dark:bg-zinc-800 border text-sm transition-colors ${open ? 'border-blue-500 ring-2 ring-blue-500/20' : 'border-zinc-200 dark:border-zinc-700'} text-zinc-900 dark:text-white`;

    const activeCount = (userFilter && isFilterActive(userFilter) ? 1 : 0) + (isFilterActive(actionFilter) ? 1 : 0) + (isFilterActive(methodFilter) ? 1 : 0) + (datePreset && datePreset !== 'all' ? 1 : 0);

    return (
        <div className="flex flex-col gap-3 mb-6 bg-white dark:bg-zinc-900 p-3 sm:p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 sm:sticky sm:top-navbar z-20">
            <div className="flex flex-wrap gap-2 items-center">
                {/* Search Details */}
                <div className="relative flex-1 min-w-[160px]">
                    <svg className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400 w-3.5 h-3.5 pointer-events-none" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-4.35-4.35M16.65 16.65A7.5 7.5 0 1116.65 2a7.5 7.5 0 010 14.65z"/></svg>
                    <input type="text" placeholder="Search details" className={inputClass} value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} />
                </div>

                {/* Mobile: other filters fold behind this button */}
                <button
                    onClick={() => setShowFilters(prev => !prev)}
                    aria-expanded={showFilters}
                    className={`sm:hidden shrink-0 flex items-center gap-2 px-3 py-2 rounded-lg border text-sm font-medium transition-colors ${showFilters ? 'border-zinc-400 dark:border-zinc-500 text-zinc-900 dark:text-white' : 'border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300'} bg-zinc-50 dark:bg-zinc-800`}
                >
                    <FaSlidersH className="text-xs" />
                    Filters
                    {activeCount > 0 && <span className="text-xs px-1.5 rounded-md bg-blue-600 text-white tabular-nums">{activeCount}</span>}
                </button>

                <div className={`${showFilters ? 'grid' : 'hidden'} grid-cols-2 gap-2 w-full sm:contents`}>
                {/* User Filter (admin only) */}
                {setUserFilter && (
                    <MultiSelectFilter
                        className="col-span-2 sm:flex-1 sm:min-w-[200px] sm:max-w-xs"
                        placeholder="All users"
                        searchPlaceholder="Search name or email…"
                        loadOptions={loadUserOptions}
                        value={userFilter}
                        onChange={(f) => { setUserFilter(f); setPage(1); }}
                    />
                )}

                <MultiSelectFilter
                    className="w-full sm:w-52 shrink-0"
                    placeholder="All actions"
                    searchPlaceholder="Search actions…"
                    options={actionOptions}
                    value={actionFilter}
                    onChange={changeActions}
                />

                <MultiSelectFilter
                    className="w-full sm:w-44 shrink-0"
                    placeholder="All methods"
                    options={METHOD_OPTIONS}
                    value={methodFilter}
                    onChange={changeMethods}
                />

                {/* Date Dropdown */}
                <div className="relative w-full sm:w-44 shrink-0" ref={dateDropdownRef}>
                    <button onClick={() => setDateDropdownOpen(prev => !prev)} className={dropdownBtnClass(dateDropdownOpen)}>
                        <span className="flex items-center gap-2 truncate text-sm text-zinc-500 dark:text-zinc-400">
                            <FaCalendarAlt className="text-xs shrink-0" />
                            {DATE_PRESETS.find(p => p.value === datePreset)?.label || 'All time'}
                        </span>
                        <FaChevronDown className={`text-zinc-400 text-xs shrink-0 ml-2 transition-transform ${dateDropdownOpen ? 'rotate-180' : ''}`} />
                    </button>
                    {dateDropdownOpen && (
                        <div className="absolute top-full left-0 right-0 mt-1 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg shadow-xl z-50 overflow-hidden">
                            <div className="py-1">
                                {DATE_PRESETS.map(preset => (
                                    <button key={preset.value} onClick={() => handleDatePreset(preset.value)}
                                        className={`w-full px-3 py-2 text-xs text-left transition-colors ${datePreset === preset.value ? 'bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-300' : 'text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-700'}`}>
                                        {preset.label}
                                    </button>
                                ))}
                            </div>
                            {datePreset === 'custom' && (
                                <div className="border-t border-zinc-100 dark:border-zinc-700 px-3 py-3 space-y-2">
                                    <div>
                                        <label className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">From</label>
                                        <input type="date" value={dateFrom} onChange={e => { setDateFrom(e.target.value); setPage(1); }}
                                            className="w-full mt-1 px-2.5 py-1.5 text-xs rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-600 text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500" />
                                    </div>
                                    <div>
                                        <label className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">To</label>
                                        <input type="date" value={dateTo} onChange={e => { setDateTo(e.target.value); setPage(1); }}
                                            className="w-full mt-1 px-2.5 py-1.5 text-xs rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-600 text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500" />
                                    </div>
                                </div>
                            )}
                        </div>
                    )}
                </div>

                <button onClick={onReset} className="sm:ml-auto px-4 py-2 rounded-lg text-sm font-medium text-zinc-500 hover:text-red-500 dark:text-zinc-400 dark:hover:text-red-400 transition-colors shrink-0 flex items-center justify-center gap-1.5">
                    <FaTimes size={11} /> Reset
                </button>
                </div>
            </div>

            {/* Active chips: included in blue, excluded in red */}
            {isFilterActive(actionFilter) && (
                <div className="flex flex-wrap gap-2">
                    {[...actionFilter.included.map((a) => [a, false]), ...actionFilter.excluded.map((a) => [a, true])].map(([action, excluded]) => (
                        <span key={action} className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium border ${excluded
                            ? 'bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800 line-through decoration-red-400/60'
                            : 'bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800'}`}>
                            {getActionIcon(action)}{action}
                            <button onClick={() => removeAction(action)} aria-label={`Remove ${action}`} className="ml-0.5 opacity-70 hover:opacity-100 transition-opacity"><FaTimes size={9} /></button>
                        </span>
                    ))}
                </div>
            )}
        </div>
    );
};

export default ActivityFilters;
