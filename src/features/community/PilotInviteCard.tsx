import React, { useState } from 'react';

const PILOT_CORRIDOR_NAMES = [
  'Lugbe ↔ Garki Area 1',
  'Wuse Market ↔ Garki Area 1',
  'Berger Junction ↔ Jabi',
  'Utako ↔ Gwarinpa',
  'Kubwa ↔ Central Area',
];

export const PilotInviteCard: React.FC = () => {
  const [corridor, setCorridor] = useState(PILOT_CORRIDOR_NAMES[0]);
  const [copied, setCopied] = useState(false);

  const appUrl =
    typeof window !== 'undefined' && window.location.origin.startsWith('http')
      ? window.location.origin
      : 'https://waka-abuja.cloud.run';

  const inviteText = `How far! I'm running a small private test for Waka — an Abuja public transport planner that shows exact boarding landmarks, road side, driver callouts, and real fare ranges (no guesswork).\n\nCould you test it on your ${corridor} run and log what you actually paid under Community → Field Scout?\n\nTry it here: ${appUrl}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard?.writeText(inviteText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      // ignore
    }
  };

  const waHref = `https://wa.me/?text=${encodeURIComponent(inviteText)}`;

  return (
    <section className="card card--subtle stack-3" aria-label="Recruit Abuja pilot testers">
      <div>
        <h2 style={{ fontSize: '1.05rem' }}>Invite an Abuja Commuter to Test</h2>
        <p className="helper-text" style={{ marginTop: 2 }}>
          Recruit a friend or colleague who commutes on one of the 5 pilot corridors to log a real
          trip.
        </p>
      </div>

      <div className="field-group">
        <label htmlFor="invite-corridor" className="field-label">
          TARGET PILOT CORRIDOR
        </label>
        <select
          id="invite-corridor"
          className="select"
          value={corridor}
          onChange={(e) => setCorridor(e.target.value)}
        >
          {PILOT_CORRIDOR_NAMES.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
      </div>

      <pre
        style={{
          whiteSpace: 'pre-wrap',
          fontFamily: 'inherit',
          fontSize: '0.85rem',
          padding: 12,
          borderRadius: 'var(--radius-md)',
          background: 'var(--waka-surface)',
          border: '1px solid var(--waka-border)',
          margin: 0,
        }}
      >
        {inviteText}
      </pre>

      <div className="row-wrap" style={{ gap: 8 }}>
        <a
          href={waHref}
          target="_blank"
          rel="noopener noreferrer"
          className="btn btn--primary btn--sm"
        >
          Send on WhatsApp ↗
        </a>
        <button type="button" className="btn btn--outline btn--sm" onClick={handleCopy}>
          {copied ? '✓ Invite copied' : 'Copy invite message'}
        </button>
      </div>
    </section>
  );
};
