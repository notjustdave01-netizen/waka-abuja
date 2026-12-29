import { ABUJA_LOCATIONS } from '../data/locations';
import type { DataMode, LocationEntry } from '../types/transport';

export interface LocationSearchResult {
  location: LocationEntry;
  matchedAlias?: string;
  hasActiveCoverage: boolean;
  score: number;
}

function normalize(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Intelligent Abuja location autocomplete supporting districts, markets, junctions,
 * terminals, landmarks, and alternate spellings (e.g. "Area 1", "Gwarimpa", "CBD", "PW").
 */
export function searchLocations(
  query: string,
  dataMode: DataMode,
  limit = 10
): LocationSearchResult[] {
  const q = normalize(query);

  const scored: LocationSearchResult[] = [];

  for (const loc of ABUJA_LOCATIONS) {
    const hasActiveCoverage =
      dataMode === 'demo' ? loc.hasDemoCoverage : loc.hasVerifiedCoverage;

    if (!q) {
      scored.push({
        location: loc,
        hasActiveCoverage,
        score: hasActiveCoverage ? 100 : 10,
      });
      continue;
    }

    const nameNorm = normalize(loc.name);
    const districtNorm = normalize(loc.district);
    let score = 0;
    let matchedAlias: string | undefined;

    if (nameNorm === q) {
      score = 1000;
    } else if (nameNorm.startsWith(q)) {
      score = 800;
    } else if (nameNorm.includes(q)) {
      score = 600;
    }

    for (const alias of loc.aliases) {
      const aliasNorm = normalize(alias);
      if (aliasNorm === q && score < 950) {
        score = 950;
        matchedAlias = alias;
      } else if (aliasNorm.startsWith(q) && score < 750) {
        score = 750;
        matchedAlias = alias;
      } else if (aliasNorm.includes(q) && score < 550) {
        score = 550;
        matchedAlias = alias;
      }
    }

    for (const landmark of loc.publicLandmarks) {
      const lmNorm = normalize(landmark);
      if (lmNorm.includes(q) && score < 500) {
        score = 500;
        matchedAlias = landmark;
      }
    }

    if (districtNorm.includes(q) && score < 400) {
      score = 400;
    }

    // Token-level partial matching for multi-word queries like "garki shopping"
    if (score === 0) {
      const tokens = q.split(' ').filter(Boolean);
      const haystack = [
        nameNorm,
        districtNorm,
        ...loc.aliases.map(normalize),
        ...loc.publicLandmarks.map(normalize),
      ].join(' ');
      if (tokens.length > 0 && tokens.every((t) => haystack.includes(t))) {
        score = 300;
      }
    }

    if (score > 0) {
      // Slightly boost covered locations when text match is equal
      scored.push({
        location: loc,
        matchedAlias,
        hasActiveCoverage,
        score: score + (hasActiveCoverage ? 25 : 0),
      });
    }
  }

  return scored
    .sort((a, b) => b.score - a.score || a.location.name.localeCompare(b.location.name))
    .slice(0, limit);
}
