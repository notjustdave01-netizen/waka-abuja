import React, { useMemo, useState } from 'react';
import { useWaka } from '../../storage/WakaContext';
import type { CorridorAlertCategory } from '../../types/transport';

interface CorridorPulsePanelProps {
  originId: string;
  originName: string;
  destinationId: string;
  destinationName: string;
}

const CATEGORY_LABELS: Record<CorridorAlertCategory, string> = {
  rain_surge: 'Rain surge',
  traffic_holdup: 'Heavy hold-up',
  long_queue: 'Long queue',
  roadblock: 'Roadblock / diversion',
  fare_spike: 'Sudden fare spike',
};

function formatAgo(iso: string): string {
  const diffMin = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000));
  if (diffMin < 1) return 'just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const hrs = Math.floor(diffMin / 60);
  const rem = diffMin % 60;
  return rem > 0 ? `${hrs}h ${rem}m ago` : `${hrs}h ago`;
}

export const CorridorPulsePanel: React.FC<CorridorPulsePanelProps> = ({
  originId,
  originName,
  destinationId,
  destinationName,
}) => {
  const {
    user,
    isPilotAdmin,
    corridorAlerts,
    postCorridorAlert,
    deleteCorridorAlert,
    signInWithGoogle,
  } = useWaka();

  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState<CorridorAlertCategory>('traffic_holdup');
  const [note, setNote] = useState('');
  const [posting, setPosting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const corridorKey = `${originId}->${destinationId}`;
  const matchingAlerts = useMemo(() => {
    const now = Date.now();
    return corridorAlerts.filter(
      (a) => a.corridorKey === corridorKey && a.expiresAtMs > now
    );
  }, [corridorAlerts, corridorKey]);

  const handlePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!note.trim()) return;
    setPosting(true);
    setFeedback(null);
    try {
      const ok = await postCorridorAlert({
        originId,
        destinationId,
        corridorLabel: `${originName} → ${destinationName}`,
        category,
        note: note.trim(),
      });
      if (ok) {
        setNote('');
        setOpen(false);
        setFeedback('Heads-up posted for the next 2 hours. Thank you!');
      }
    } finally {
      setPosting(false);
    }
  };

  return (
    <section
      className="card card--subtle stack-3"
      aria-label="Live Commuter Pulse corridor alerts"
    >
      <div className="row-between" style={{ flexWrap: 'wrap', gap: 8 }}>
        <div>
          <div className="row-wrap" style={{ gap: 6 }}>
            <strong style={{ fontSize: '0.94rem' }}>Live Commuter Pulse</strong>
            <span className="badge badge--muted">
              {matchingAlerts.length > 0
                ? `${matchingAlerts.length} active (2h)`
                : 'Quiet right now'}
            </span>
          </div>
          <p className="helper-text" style={{ marginTop: 2 }}>
            {user
              ? 'Commuter-reported roadside heads-ups for this corridor (auto-expire after 2 hours).'
              : 'Sign in with Google to view and share live 2-hour roadside heads-ups on this corridor.'}
          </p>
        </div>

        {user ? (
          <button
            type="button"
            className="btn btn--outline btn--sm"
            onClick={() => {
              setOpen((p) => !p);
              setFeedback(null);
            }}
          >
            {open ? 'Close' : '+ Post heads-up'}
          </button>
        ) : (
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            onClick={() => void signInWithGoogle()}
          >
            Sign in for Live Pulse
          </button>
        )}
      </div>

      {matchingAlerts.length > 0 && (
        <div className="stack-2">
          {matchingAlerts.map((alert) => (
            <div key={alert.id} className="callout-box stack-2">
              <div className="row-between" style={{ flexWrap: 'wrap', gap: 6 }}>
                <span className="badge badge--demo">{CATEGORY_LABELS[alert.category]}</span>
                <span className="helper-text">
                  {alert.reporterLabel} · {formatAgo(alert.createdAt)}
                </span>
              </div>
              <p style={{ fontSize: '0.9rem' }}>{alert.note}</p>
              {user && (isPilotAdmin || alert.ownerId === user.uid) && (
                <div>
                  <button
                    type="button"
                    className="btn btn--ghost btn--sm"
                    onClick={() => void deleteCorridorAlert(alert.id)}
                  >
                    Remove alert
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {open && user && (
        <form className="stack-3" onSubmit={handlePost}>
          <div className="grid-2">
            <div className="field-group">
              <label htmlFor="pulse-cat" className="field-label">
                WHAT&apos;S HAPPENING?
              </label>
              <select
                id="pulse-cat"
                className="select"
                value={category}
                onChange={(e) => setCategory(e.target.value as CorridorAlertCategory)}
              >
                {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <div className="field-group">
              <label htmlFor="pulse-note" className="field-label">
                SHORT ROADSIDE UPDATE *
              </label>
              <input
                id="pulse-note"
                className="input"
                maxLength={180}
                placeholder="e.g. Rain starting at Lugbe bridge, buses calling ₦600..."
                value={note}
                onChange={(e) => setNote(e.target.value)}
                required
              />
            </div>
          </div>
          <div>
            <button type="submit" className="btn btn--primary btn--sm" disabled={posting}>
              {posting ? 'Posting…' : 'Share 2-hour heads-up'}
            </button>
          </div>
        </form>
      )}

      {feedback && (
        <p className="helper-text" role="status">
          {feedback}
        </p>
      )}
    </section>
  );
};
