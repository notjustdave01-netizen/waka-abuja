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
