import React, { useCallback, useEffect, useRef, useState } from 'react';

export const ONBOARDING_KEY = 'waka_v3_onboarded';

export function hasCompletedOnboarding(): boolean {
  try {
    return localStorage.getItem(ONBOARDING_KEY) === '1';
  } catch {
    return true; // If storage is blocked, never trap the user in onboarding
  }
}

export function markOnboardingComplete(): void {
  try {
    localStorage.setItem(ONBOARDING_KEY, '1');
  } catch {
    // ignore
  }
}

export function resetOnboarding(): void {
  try {
    localStorage.removeItem(ONBOARDING_KEY);
  } catch {
    // ignore
  }
}

/* ---------- Illustrations (simple, custom line art in brand colours) ---------- */

const LandmarkArt: React.FC = () => (
  <svg viewBox="0 0 240 140" role="presentation" aria-hidden="true" className="onboard-art">
    <rect x="0" y="96" width="240" height="44" fill="#DDE9E0" />
    <line x1="0" y1="118" x2="240" y2="118" stroke="#F8F7F2" strokeWidth="3" strokeDasharray="12 10" />
    {/* Bus stop shelter */}
    <rect x="34" y="52" width="58" height="6" rx="3" fill="#123D32" />
    <line x1="40" y1="58" x2="40" y2="96" stroke="#123D32" strokeWidth="4" />
    <line x1="86" y1="58" x2="86" y2="96" stroke="#123D32" strokeWidth="4" />
    {/* Commuter */}
    <circle cx="63" cy="70" r="6" fill="#15251F" />
    <path d="M63 77v14M63 91l-5 8M63 91l5 8M63 81l-7 5M63 81l8-6" stroke="#15251F" strokeWidth="3" strokeLinecap="round" />
    {/* Pin */}
    <path d="M170 30c-12 0-20 9-20 20 0 15 20 36 20 36s20-21 20-36c0-11-8-20-20-20z" fill="#F4D84B" stroke="#123D32" strokeWidth="3" />
    <circle cx="170" cy="50" r="7" fill="#123D32" />
    <path d="M110 74h34" stroke="#123D32" strokeWidth="3" strokeLinecap="round" strokeDasharray="2 8" />
  </svg>
);

const FareArt: React.FC = () => (
  <svg viewBox="0 0 240 140" role="presentation" aria-hidden="true" className="onboard-art">
    <rect x="40" y="34" width="160" height="76" rx="14" fill="#FFFFFF" stroke="#123D32" strokeWidth="3" />
    <text x="60" y="66" fontFamily="Plus Jakarta Sans, sans-serif" fontWeight="800" fontSize="22" fill="#15251F">₦300–₦500</text>
    <rect x="60" y="80" width="120" height="8" rx="4" fill="#DDE9E0" />
    <rect x="84" y="80" width="62" height="8" rx="4" fill="#F4D84B" />
    <circle cx="200" cy="34" r="16" fill="#123D32" />
    <path d="M193 34l5 5 9-10" stroke="#F8F7F2" strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const CommunityArt: React.FC = () => (
  <svg viewBox="0 0 240 140" role="presentation" aria-hidden="true" className="onboard-art">
    <path d="M30 100 C 80 40, 160 140, 210 50" stroke="#123D32" strokeWidth="5" fill="none" strokeLinecap="round" />
    <circle cx="30" cy="100" r="9" fill="#F8F7F2" stroke="#123D32" strokeWidth="4" />
    <circle cx="120" cy="88" r="9" fill="#F8F7F2" stroke="#123D32" strokeWidth="4" />
    <circle cx="210" cy="50" r="11" fill="#F4D84B" stroke="#123D32" strokeWidth="4" />
    <rect x="60" y="18" width="78" height="30" rx="10" fill="#DDE9E0" />
    <text x="72" y="38" fontFamily="DM Sans, sans-serif" fontWeight="700" fontSize="13" fill="#123D32">Verified ✓</text>
  </svg>
);

const SLIDES = [
  {
    title: 'Landmarks, not guesswork',
    body: 'Waka shows you where to stand, which side of the road, what to call out to the driver, and where to drop. No more "find a nearby pickup point".',
    Art: LandmarkArt,
  },
  {
    title: 'Fares are ranges, not promises',
    body: 'You see what people have actually paid, with rush-hour and quiet-time prices shown separately. Always confirm the fare before you enter.',
    Art: FareArt,
  },
  {
    title: 'Demo now, verified soon',
    body: 'This private pilot uses clearly labelled demo routes. Help us verify real Abuja routes from the Community tab. Everything stays on your phone, no account needed.',
    Art: CommunityArt,
  },
];

export const Onboarding: React.FC<{ onDone: () => void }> = ({ onDone }) => {
  const [index, setIndex] = useState(0);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const slide = SLIDES[index];
  const isLast = index === SLIDES.length - 1;

  const finish = useCallback(() => {
    markOnboardingComplete();
    onDone();
  }, [onDone]);

  useEffect(() => {
    headingRef.current?.focus();
  }, [index]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') finish();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [finish]);

  return (
    <div className="onboard-backdrop">
      <div
        className="onboard-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="onboard-title"
        aria-describedby="onboard-body"
      >
        <div className="row-between">
          <span className="helper-text">
            {index + 1} of {SLIDES.length}
          </span>
          {!isLast && (
            <button type="button" className="btn btn--ghost btn--sm" onClick={finish}>
              Skip
            </button>
          )}
        </div>
        <slide.Art />
        <h2 id="onboard-title" ref={headingRef} tabIndex={-1} className="onboard-title">
          {slide.title}
        </h2>
        <p id="onboard-body" className="onboard-body">
          {slide.body}
        </p>
        <div className="onboard-dots" aria-hidden="true">
          {SLIDES.map((s, i) => (
            <span key={s.title} className={`onboard-dot${i === index ? ' onboard-dot--active' : ''}`} />
          ))}
        </div>
        <div className="row-between" style={{ gap: 'var(--space-3)' }}>
          {index > 0 ? (
            <button type="button" className="btn btn--outline" onClick={() => setIndex(index - 1)}>
              Back
            </button>
          ) : (
            <span />
          )}
          <button
            type="button"
            className="btn btn--primary"
            onClick={() => (isLast ? finish() : setIndex(index + 1))}
          >
            {isLast ? "Let's waka" : 'Next'}
          </button>
        </div>
      </div>
    </div>
  );
};
