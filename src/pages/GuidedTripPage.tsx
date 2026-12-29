import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ModeIcon } from '../components/Icons';
import { buildGuidedSteps } from '../engine/guidedSteps';
import { formatNairaRange, modeLabel } from '../engine/format';
import { useWaka } from '../storage/WakaContext';

export const GuidedTripPage: React.FC = () => {
  const navigate = useNavigate();
  const {
    activeGuidedTrip,
    updateGuidedTripStep,
    exitGuidedTrip,
    saveJourneyOffline,
    isJourneySaved,
    submitIssueReport,
  } = useWaka();

  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [issueOpen, setIssueOpen] = useState(false);
  const [issueText, setIssueText] = useState('');
  const [issueSaved, setIssueSaved] = useState(false);

  const steps = useMemo(
    () => (activeGuidedTrip ? buildGuidedSteps(activeGuidedTrip.journey) : []),
    [activeGuidedTrip]
  );

  if (!activeGuidedTrip || steps.length === 0) {
    return (
      <div className="page-container">
        <div className="empty-state">
          <h1>No active journey</h1>
          <p className="helper-text">
            Pick a route from Plan and tap &ldquo;Start journey&rdquo; to enter manual step-by-step
            guidance.
          </p>
          <div>
            <button type="button" className="btn btn--primary" onClick={() => navigate('/')}>
              Go to Plan
            </button>
          </div>
        </div>
      </div>
    );
  }

  const { journey, currentStepIndex, completedStepIndices } = activeGuidedTrip;
  const clampedIndex = Math.min(currentStepIndex, steps.length - 1);
  const currentStep = steps[clampedIndex];
  const nextStep = steps[clampedIndex + 1] ?? null;
  const isComplete = completedStepIndices.includes(steps.length - 1);
  const progressPct = Math.round(((clampedIndex + (isComplete ? 1 : 0)) / steps.length) * 100);
  const savedRecord = isJourneySaved(journey.signature);

  const handleConfirmStep = async () => {
    const nextIdx = Math.min(steps.length - 1, clampedIndex + 1);
    await updateGuidedTripStep(nextIdx, clampedIndex);
  };

  const handlePrev = async () => {
    await updateGuidedTripStep(Math.max(0, clampedIndex - 1));
  };

  const handleNext = async () => {
    await updateGuidedTripStep(Math.min(steps.length - 1, clampedIndex + 1));
  };

  const handleSaveOffline = async () => {
    const ok = await saveJourneyOffline(journey);
    if (ok) setSavedNotice('Complete journey itinerary saved on this device for offline use.');
  };

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!issueText.trim()) return;
    const ok = await submitIssueReport({
      category: 'confusing_directions',
      corridorOrStop: `${journey.origin.name} → ${journey.destination.name} (Step ${clampedIndex + 1})`,
      details: issueText.trim(),
      journeyId: journey.id,
    });
    if (ok) {
      setIssueSaved(true);
      setIssueText('');
    }
  };

  return (
    <div className="page-container stack-4" style={{ maxWidth: 740 }}>
      <div className="row-between">
        <div>
          <span className="helper-text">Manual Guided Trip · No simulated GPS</span>
          <h1 style={{ fontSize: '1.35rem', marginTop: 2 }}>
            {journey.origin.name} → {journey.destination.name}
          </h1>
        </div>
        <div className="row-wrap">
          <button
            type="button"
            className="btn btn--outline btn--sm"
            onClick={() => navigate('/')}
          >
            Pause &amp; exit
          </button>
          <button
            type="button"
            className="btn btn--danger btn--sm"
            onClick={async () => {
              await exitGuidedTrip(true);
              navigate('/');
            }}
          >
            End trip
          </button>
        </div>
      </div>

      {/* Active Step Hero Card */}
      <section className="guided-card" aria-live="polite">
        <div className="row-between">
          <span style={{ fontSize: '0.84rem', color: 'var(--waka-on-dark-muted)', fontWeight: 700 }}>
            Step {clampedIndex + 1} of {steps.length} · Budget{' '}
            {formatNairaRange(journey.totalFareMinNgn, journey.totalFareMaxNgn)}
          </span>
          {currentStep.mode && (
            <span className="status-pill status-pill--verified">
              <ModeIcon mode={currentStep.mode} size={14} /> {modeLabel(currentStep.mode)}
            </span>
          )}
        </div>

        <div className="progress-track" role="progressbar" aria-valuenow={progressPct} aria-valuemin={0} aria-valuemax={100}>
          <div className="progress-fill" style={{ width: `${progressPct}%` }} />
        </div>

        {isComplete ? (
          <div className="stack-3">
            <h2>You’ve arrived at {journey.destination.name}!</h2>
            <p style={{ color: 'var(--waka-on-dark-muted)' }}>
              Manual journey completed. If any fare or landmark differed from what you experienced,
              record it in Community so the pilot gets sharper.
            </p>
            <div className="row-wrap">
              <button
                type="button"
                className="btn btn--primary"
                onClick={async () => {
                  await exitGuidedTrip(true);
                  navigate('/community');
                }}
              >
                Log actual fare in Community
              </button>
              <button
                type="button"
                className="btn btn--secondary"
                onClick={async () => {
                  await exitGuidedTrip(true);
                  navigate('/');
                }}
              >
                Finish &amp; return to Plan
              </button>
            </div>
          </div>
        ) : (
          <div className="stack-3">
            <h2 style={{ fontSize: '1.45rem' }}>{currentStep.title}</h2>
            <p style={{ fontSize: '1.02rem', lineHeight: 1.55 }}>{currentStep.instruction}</p>
            {currentStep.subDetail && (
              <p style={{ fontSize: '0.88rem', color: 'var(--waka-on-dark-muted)' }}>
                {currentStep.subDetail}
              </p>
            )}

            <button
              type="button"
              className="btn btn--primary btn--full"
              onClick={handleConfirmStep}
            >
              {currentStep.ctaLabel} →
            </button>

            <div className="row-between">
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                disabled={clampedIndex === 0}
                onClick={handlePrev}
              >
                ← Previous step
              </button>
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                disabled={clampedIndex === steps.length - 1}
                onClick={handleNext}
              >
                Next step →
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Up Next Preview */}
      {nextStep && !isComplete && (
        <div className="card card--subtle">
          <span className="field-label">NEXT ACTION</span>
          <strong style={{ display: 'block', marginTop: 4 }}>{nextStep.title}</strong>
          <p className="helper-text" style={{ marginTop: 4 }}>
            {nextStep.instruction}
          </p>
        </div>
      )}

      {/* Offline Save & Issue Report Controls */}
      <div className="row-wrap">
        <button type="button" className="btn btn--outline" onClick={handleSaveOffline}>
          {savedRecord ? '★ Saved for offline use' : '☆ Save journey offline'}
        </button>
        <button
          type="button"
          className="btn btn--outline"
          onClick={() => {
            setIssueOpen((p) => !p);
            setIssueSaved(false);
          }}
        >
          Report incorrect info
        </button>
      </div>

      {savedNotice && (
        <p className="helper-text" role="status">
          {savedNotice}
        </p>
      )}

      {issueOpen && (
        <form className="card stack-3" onSubmit={handleReportSubmit}>
          <h3 style={{ fontSize: '1rem' }}>Flag an issue on Step {clampedIndex + 1}</h3>
          <textarea
            className="textarea"
            placeholder="Describe what changed (landmark moved, higher fare, different call)..."
            value={issueText}
            onChange={(e) => setIssueText(e.target.value)}
            required
          />
          <div className="row-wrap">
            <button type="submit" className="btn btn--forest btn--sm">
              Save draft report
            </button>
            {issueSaved && (
              <span className="helper-text" role="status">
                Saved locally in Community review queue.
              </span>
            )}
          </div>
        </form>
      )}

      {/* Step Checklist Overview */}
      <div className="card stack-2">
        <h3 style={{ fontSize: '1rem' }}>All journey steps</h3>
        {steps.map((s, idx) => {
          const done = completedStepIndices.includes(idx);
          const active = idx === clampedIndex && !isComplete;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => updateGuidedTripStep(idx)}
              style={{
                textAlign: 'left',
                padding: '10px 12px',
                minHeight: '44px',
                borderRadius: 'var(--radius-sm)',
                border: active
                  ? '2px solid var(--waka-forest)'
                  : '1px solid var(--waka-border)',
                background: done ? 'var(--waka-success-bg)' : 'var(--waka-surface)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
              }}
            >
              <span style={{ fontWeight: active ? 700 : 500, fontSize: '0.88rem' }}>
                {idx + 1}. {s.title}
              </span>
              <span className="helper-text">{done ? 'Done' : active ? 'Now' : ''}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
