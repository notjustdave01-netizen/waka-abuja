import type { ConfidenceLevel, JourneyCategory, TransportMode, VerificationStatus } from '../types/transport';

export function formatNaira(amount: number): string {
  return `₦${Math.round(amount).toLocaleString('en-NG')}`;
}

export function formatNairaRange(min: number, max: number): string {
  if (min === max) return formatNaira(min);
  return `${formatNaira(min)} – ${formatNaira(max)}`;
}

export function formatTimeRange(min: number, max: number): string {
  if (min === max) return `${min} min`;
  return `${min}–${max} min`;
}

export function formatDistance(meters?: number): string {
  if (meters === undefined) return 'Walk distance unrecorded';
  if (meters < 1000) return `${Math.round(meters)} m walk`;
  return `${(meters / 1000).toFixed(1)} km walk`;
}

export function modeLabel(mode: TransportMode): string {
  switch (mode) {
    case 'bus':
      return 'Bus';
    case 'shuttle':
      return 'Shuttle';
    case 'keke':
      return 'Keke';
    case 'walking':
      return 'Walk';
    case 'car_hailing':
      return 'Car-hailing';
  }
}

export function categoryLabel(cat: JourneyCategory): string {
  switch (cat) {
    case 'cheapest':
      return 'Cheapest';
    case 'fastest':
      return 'Fastest';
    case 'easiest':
      return 'Easiest';
    case 'balanced':
      return 'Balanced';
  }
}

export function confidenceLabel(level: ConfidenceLevel): string {
  switch (level) {
    case 'high':
      return 'High confidence';
    case 'medium':
      return 'Medium confidence';
    case 'low':
      return 'Low confidence';
    case 'demo':
      return 'Demo estimate';
  }
}

export function statusLabel(status: VerificationStatus): string {
  switch (status) {
    case 'draft':
      return 'Draft';
    case 'submitted_for_review':
      return 'Submitted for review';
    case 'needs_verification':
      return 'Needs verification';
    case 'reviewed':
      return 'Reviewed';
    case 'approved':
      return 'Approved';
    case 'stale':
      return 'Stale';
  }
}

export function formatShortDate(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleDateString('en-NG', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

/**
 * Practical Abuja cash-change helper: suggests smaller Naira notes to hold ready
 * so commuters aren't stuck arguing with drivers/conductors over ₦1,000 change.
 */
export function suggestChangeBreakdown(minNgn: number, maxNgn: number): string {
  const target = Math.max(minNgn, maxNgn);
  if (target <= 0) return '';
  if (target <= 200) {
    return 'Hold ₦100 or ₦200 notes ready — avoid handing over ₦1,000 for a short ride.';
  }
  if (target <= 500) {
    return 'Hold ₦500 or 2×₦200 + ₦100 ready before boarding so you don’t wait for change.';
  }
  if (target <= 900) {
    return 'Hold ₦500 + ₦200 notes (or ₦100s) ready so you can pay exact fare across legs.';
  }
  const thousands = Math.floor(target / 1000);
  const rem = target - thousands * 1000;
  if (rem === 0) {
    return `Hold ${thousands}×₦1,000 plus a few ₦100/₦200 notes if paying per leg.`;
  }
  return `Hold ${thousands}×₦1,000 + smaller notes (₦500 / ₦200 / ₦100) to cover up to ${formatNaira(target)} cleanly.`;
}
