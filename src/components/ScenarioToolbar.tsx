import { CloudRain, Clock, RotateCcw, Search } from 'lucide-react';
import { HAZARD_TYPES, type HazardType, type SimulationState } from '../types/hazard';

interface ScenarioToolbarProps {
  simulation: SimulationState;
  onChange: (next: SimulationState) => void;
  visibleCount: number;
  totalCount: number;
}

export function ScenarioToolbar({
  simulation,
  onChange,
  visibleCount,
  totalCount,
}: ScenarioToolbarProps) {
  const hasActiveState =
    simulation.simulateMonsoon ||
    simulation.peakEveningTraffic ||
    simulation.hazardTypeFilter !== 'All' ||
    simulation.includeResolved ||
    simulation.searchQuery.trim().length > 0;

  const resetAll = () => {
    onChange({
      simulateMonsoon: false,
      peakEveningTraffic: false,
      hazardTypeFilter: 'All',
      includeResolved: false,
      searchQuery: '',
    });
  };

  return (
    <section
      aria-label="Scenario Simulator and Corridor Filters"
      className="border border-slate-800 bg-[#0f1520] px-4 py-3 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3"
    >
      {/* Left: Scenario Simulator Toggles */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium text-slate-400 mr-1 whitespace-nowrap">
          Scenario
        </span>

        <button
          type="button"
          aria-pressed={simulation.simulateMonsoon}
          onClick={() =>
            onChange({ ...simulation, simulateMonsoon: !simulation.simulateMonsoon })
          }
          className={`inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
            simulation.simulateMonsoon
              ? 'bg-sky-500/15 border-sky-400/70 text-sky-200'
              : 'bg-[#0b0f17] border-slate-700 text-slate-300 hover:border-slate-500 hover:text-slate-100'
          }`}
        >
          <CloudRain className="w-3.5 h-3.5" aria-hidden="true" />
          Simulate Monsoon Rain
          <span className="font-mono text-[11px] opacity-80">1.25×</span>
        </button>

        <button
          type="button"
          aria-pressed={simulation.peakEveningTraffic}
          onClick={() =>
            onChange({
              ...simulation,
              peakEveningTraffic: !simulation.peakEveningTraffic,
            })
          }
          className={`inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
            simulation.peakEveningTraffic
              ? 'bg-amber-500/15 border-amber-400/70 text-amber-200'
              : 'bg-[#0b0f17] border-slate-700 text-slate-300 hover:border-slate-500 hover:text-slate-100'
          }`}
        >
          <Clock className="w-3.5 h-3.5" aria-hidden="true" />
          Peak Evening Traffic (6–10 PM)
        </button>
      </div>

      {/* Right: Filter & Search Controls */}
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 sm:flex-none min-w-[180px]">
          <Search
            className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            aria-label="Search corridor hazards"
            value={simulation.searchQuery}
            onChange={(e) => onChange({ ...simulation, searchQuery: e.target.value })}
            placeholder="Search junction or ID"
            className="w-full bg-[#0b0f17] border border-slate-700 pl-8 pr-3 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-slate-400"
          />
        </div>

        <label className="sr-only" htmlFor="hazard-type-filter">
          Filter by Hazard Type
        </label>
        <select
          id="hazard-type-filter"
          value={simulation.hazardTypeFilter}
          onChange={(e) =>
            onChange({
              ...simulation,
              hazardTypeFilter: e.target.value as 'All' | HazardType,
            })
          }
          className="bg-[#0b0f17] border border-slate-700 px-2.5 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-slate-400 cursor-pointer"
        >
          <option value="All">All hazard types</option>
          {HAZARD_TYPES.map((type) => (
            <option key={type} value={type}>
              {type}
            </option>
          ))}
        </select>

        <label className="inline-flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer select-none whitespace-nowrap shrink-0">
          <input
            type="checkbox"
            checked={simulation.includeResolved}
            onChange={(e) =>
              onChange({ ...simulation, includeResolved: e.target.checked })
            }
            className="accent-emerald-500 w-3.5 h-3.5 cursor-pointer"
          />
          Show resolved
        </label>

        <span className="text-xs text-slate-500 font-mono tabular-nums whitespace-nowrap">
          {visibleCount}/{totalCount}
        </span>

        {hasActiveState && (
          <button
            type="button"
            onClick={resetAll}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs text-slate-300 border border-slate-700 hover:border-slate-500 hover:text-slate-50 cursor-pointer whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3 h-3" aria-hidden="true" />
            Reset
          </button>
        )}
      </div>
    </section>
  );
}
