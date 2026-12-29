import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { LOCATION_BY_ID } from '../../data/locations';
import { searchLocations } from '../../engine/search';
import type { DataMode } from '../../types/transport';

interface LocationAutocompleteProps {
  id: string;
  label: string;
  placeholder: string;
  valueLocationId: string;
  dataMode: DataMode;
  onSelectLocation: (locationId: string) => void;
}

export const LocationAutocomplete: React.FC<LocationAutocompleteProps> = ({
  id,
  label,
  placeholder,
  valueLocationId,
  dataMode,
  onSelectLocation,
}) => {
  const selectedLoc = LOCATION_BY_ID.get(valueLocationId);
  const [query, setQuery] = useState(selectedLoc?.name ?? '');
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const wrapRef = useRef<HTMLDivElement>(null);
  const listboxId = useId();

  useEffect(() => {
    setQuery(selectedLoc?.name ?? '');
  }, [selectedLoc?.name, valueLocationId]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(event.target as Node)) {
        setOpen(false);
        if (selectedLoc) {
          setQuery(selectedLoc.name);
        }
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [selectedLoc]);

  const results = useMemo(() => searchLocations(query, dataMode, 8), [query, dataMode]);

  const pick = (locId: string, name: string) => {
    onSelectLocation(locId);
    setQuery(name);
    setOpen(false);
  };

  return (
    <div className="autocomplete-wrap" ref={wrapRef}>
      <label htmlFor={id} className="field-label" style={{ display: 'block', marginBottom: 4 }}>
        {label}
      </label>
      <input
        id={id}
        type="text"
        className="input"
        role="combobox"
        aria-expanded={open}
        aria-controls={listboxId}
        aria-autocomplete="list"
        aria-activedescendant={
          open && results[activeIndex] ? `${listboxId}-opt-${activeIndex}` : undefined
        }
        placeholder={placeholder}
        value={query}
        onFocus={() => {
          setOpen(true);
          setActiveIndex(0);
        }}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
          setActiveIndex(0);
        }}
        onKeyDown={(e) => {
          if (!open && (e.key === 'ArrowDown' || e.key === 'Enter')) {
            setOpen(true);
            return;
          }
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setActiveIndex((i) => Math.min(results.length - 1, i + 1));
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setActiveIndex((i) => Math.max(0, i - 1));
          } else if (e.key === 'Enter' && open && results[activeIndex]) {
            e.preventDefault();
            pick(results[activeIndex].location.id, results[activeIndex].location.name);
          } else if (e.key === 'Escape') {
            setOpen(false);
            if (selectedLoc) setQuery(selectedLoc.name);
          }
        }}
      />

      {open && (
        <ul id={listboxId} role="listbox" className="autocomplete-list" aria-label={`${label} suggestions`}>
          {results.length === 0 ? (
            <li
              role="presentation"
              style={{ padding: '10px 12px', fontSize: '0.86rem', color: 'var(--waka-ink-muted)' }}
            >
              No Abuja place matched &ldquo;{query}&rdquo;. Try a district, market, or junction name.
            </li>
          ) : (
            results.map((item, idx) => (
              <li
                key={item.location.id}
                id={`${listboxId}-opt-${idx}`}
                role="option"
                aria-selected={idx === activeIndex}
                className="autocomplete-item"
                onMouseEnter={() => setActiveIndex(idx)}
                onMouseDown={(e) => {
                  e.preventDefault();
                  pick(item.location.id, item.location.name);
                }}
              >
                <span style={{ minWidth: 0 }}>
                  <span className="autocomplete-name">{item.location.name}</span>
                  <span className="autocomplete-sub">
                    {item.location.district} · {item.location.publicLandmarks[0]}
                    {item.matchedAlias ? ` (matches "${item.matchedAlias}")` : ''}
                  </span>
                </span>
                <span
                  className={`badge ${
                    item.hasActiveCoverage ? 'badge--balanced' : 'badge--muted'
                  }`}
                  style={{ flex: 'none' }}
                >
                  {item.hasActiveCoverage
                    ? dataMode === 'demo'
                      ? 'Demo route'
                      : 'Verified'
                    : 'No routes yet'}
                </span>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
};
