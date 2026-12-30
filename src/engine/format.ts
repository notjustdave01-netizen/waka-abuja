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
 * Practical Abuja cash-change helper: calculates an exact mix of smaller Nigerian Naira notes
 * that covers the upper fare bound without forcing a driver to break a single ₦1,000 note.
 */
export function suggestChangeBreakdown(minNgn: number, maxNgn: number): string {
  const target = Math.ceil(Math.max(minNgn, maxNgn) / 50) * 50;
  if (target <= 0) return '';

  // Keep at least ₦500–₦1,000 of the total broken into smaller denominations (₦500/₦200/₦100/₦50)
  const parts: string[] = [];
  let remaining = target;

  if (remaining >= 1200) {
    const kNotes = Math.floor((remaining - 200) / 1000);
    if (kNotes > 0) {
      parts.push(`${kNotes}×₦1,000`);
      remaining -= kNotes * 1000;
    }
  }

  // Break up to ₦1,000 using ₦500 + ₦200 + ₦100 + ₦50 so commuter can pay any amount in [min, max]
  if (remaining >= 700) {
    parts.push('₦500');
    remaining -= 500;
  }
  const twoHundreds = Math.floor(remaining / 200);
  if (twoHundreds > 0) {
    parts.push(twoHundreds === 1 ? '₦200' : `${twoHundreds}×₦200`);
    remaining -= twoHundreds * 200;
  }
  const hundreds = Math.floor(remaining / 100);
  if (hundreds > 0) {
    parts.push(hundreds === 1 ? '₦100' : `${hundreds}×₦100`);
    remaining -= hundreds * 100;
  }
  if (remaining >= 50) {
    parts.push('₦50');
  }

  const mix = parts.join(' + ');
  return `Hold ${mix} (${formatNaira(target)} in smaller notes) so you can pay ${formatNairaRange(
    minNgn,
    maxNgn
  )} without waiting for change.`;
}
