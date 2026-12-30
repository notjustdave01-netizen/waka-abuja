import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ModeIcon } from '../components/Icons';
import { buildGuidedSteps } from '../engine/guidedSteps';
import {
  formatNairaRange,
  formatTimeRange,
  modeLabel,
  suggestChangeBreakdown,
} from '../engine/format';
import { useWaka } from '../storage/WakaContext';

export const GuidedTripPage: React.FC = () => {
  const navigate = useNavigate();
  const {
    preferences,
    activeGuidedTrip,
    updateGuidedTripStep,
    exitGuidedTrip,
    saveJourneyOffline,
    isJourneySaved,
    submitIssueReport,
    logPilotEvent,
    submitTripFeedback,
  } = useWaka();

  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [issueOpen, setIssueOpen] = useState(false);
  const [issueText, setIssueText] = useState('');
  const [issueSaved, setIssueSaved] = useState(false);
  const [showCallCard, setShowCallCard] = useState(false);
  const [stepDir, setStepDir] = useState<'next' | 'prev'>('next');

  // Offline Voice Reader (Web Speech API)
  const [isSpeaking, setIsSpeaking] = useState(false);
  const speechSupported =
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof SpeechSynthesisUtterance !== 'undefined';

  // Personal Safety Check-In ("I've Boarded" WhatsApp share)
  const [safetyOpen, setSafetyOpen] = useState(false);
  const [plateNumber, setPlateNumber] = useState('');
  const [vehicleColor, setVehicleColor] = useState('');
  const [safetyNotice, setSafetyNotice] = useState<string | null>(null);

  // Post-trip pilot feedback state
  const [clarity, setClarity] = useState<1 | 2 | 3 | 4 | 5>(5);
  const [fareAccuracy, setFareAccuracy] = useState<'lower' | 'in_range' | 'higher' | 'not_sure'>('in_range');
  const [actualPaid, setActualPaid] = useState('');
  const [feedbackNote, setFeedbackNote] = useState('');
  const [feedbackSubmitted, setFeedbackSubmitted] = useState(false);
  const [boardChecks, setBoardChecks] = useState<Record<string, boolean>>({});

  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const stopSpeech = () => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
  };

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
  const currentLeg = journey.legs[currentStep.legIndex];

  const handleConfirmStep = async () => {
    stopSpeech();
    setStepDir('next');
    const nextIdx = Math.min(steps.length - 1, clampedIndex + 1);
    const finishingNow = clampedIndex === steps.length - 1;
    await updateGuidedTripStep(nextIdx, clampedIndex);
    setShowCallCard(false);
    if (finishingNow) {
      const startedMs = Date.parse(activeGuidedTrip.startedAt);
      void logPilotEvent('guided_completed', {
        corridor: `${journey.origin.name} → ${journey.destination.name}`,
        dataMode: journey.dataset,
        durationMs: Number.isFinite(startedMs) ? Math.max(0, Date.now() - startedMs) : undefined,
      });
    }
  };

  const handlePrev = async () => {
    stopSpeech();
    setStepDir('prev');
    setShowCallCard(false);
    await updateGuidedTripStep(Math.max(0, clampedIndex - 1));
  };

  const handleNext = async () => {
    stopSpeech();
    setStepDir('next');
    setShowCallCard(false);
    await updateGuidedTripStep(Math.min(steps.length - 1, clampedIndex + 1));
  };

  const handleSpeakStep = () => {
    if (!speechSupported) return;
    if (isSpeaking) {
      stopSpeech();
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(
      `Step ${clampedIndex + 1}. ${currentStep.title}. ${currentStep.instruction}`
    );
    utterance.rate = 0.96;
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);
    setIsSpeaking(true);
    window.speechSynthesis.speak(utterance);
  };

  const sendSafetyCheckIn = async (kind: 'boarded' | 'arrived') => {
    const contactPhone = (preferences.trustedContactPhone ?? '').replace(/[^\d]/g, '');
    const vehicleDetail = [
      currentLeg ? modeLabel(currentLeg.mode) : 'public transport',
      vehicleColor.trim(),
      plateNumber.trim() ? `Plate: ${plateNumber.trim().toUpperCase()}` : '',
    ]
      .filter(Boolean)
      .join(' · ');

    const text =
      kind === 'boarded'
        ? `Waka Safety Check-In: I just boarded ${vehicleDetail} at ${currentLeg?.boardingLandmark ?? journey.origin.name}, heading from ${journey.origin.name} to ${journey.destination.name}. Expected trip time: ${formatTimeRange(journey.totalTimeMin, journey.totalTimeMax)}.`
        : `Waka Safety Check-In: I have arrived safely at ${journey.destination.name}!`;

    if (contactPhone.length >= 10) {
      const waUrl = `https://wa.me/${contactPhone}?text=${encodeURIComponent(text)}`;
      window.open(waUrl, '_blank', 'noopener,noreferrer');
      setSafetyNotice(
        `Opened WhatsApp check-in for ${preferences.trustedContactName || contactPhone}.`
      );
      return;
    }

    try {
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        await navigator.share({ title: 'Waka Safety Check-In', text });
        setSafetyNotice('Safety check-in shared.');
        return;
      }
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        setSafetyNotice(
          'Safety check-in copied! Paste in WhatsApp or SMS (add a trusted WhatsApp number in Profile for 1-tap send).'
        );
        return;
      }
    } catch {
      // ignore
    }
    setSafetyNotice(text);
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

  const handleFeedbackSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedPaid = actualPaid.trim() ? Number(actualPaid) : null;
    const ok = await submitTripFeedback({
      corridor: `${journey.origin.name} → ${journey.destination.name}`,
      journeySignature: journey.signature,
      dataMode: journey.dataset,
      reachedDestination: true,
      stepClarity: clarity,
      fareAccuracy,
      actualFarePaidNgn: parsedPaid !== null && Number.isFinite(parsedPaid) && parsedPaid >= 0 ? parsedPaid : null,
      comment: feedbackNote.trim(),
    });
    if (ok) setFeedbackSubmitted(true);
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
              if (!isComplete) {
                void logPilotEvent('guided_exited', {
                  corridor: `${journey.origin.name} → ${journey.destination.name}`,
                  dataMode: journey.dataset,
                  meta: { exitedAtStep: clampedIndex + 1, totalSteps: steps.length },
                });
              }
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
          <div className="stack-3 guided-arrive-pop">
            <h2>You’ve arrived at {journey.destination.name}!</h2>
            <p style={{ color: 'var(--waka-on-dark-muted)' }}>
              Manual journey completed. Let your trusted contact know you arrived safely, or share a
              quick 10-second pilot rating below.
            </p>
            <div className="row-wrap">
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                onClick={() => void sendSafetyCheckIn('arrived')}
              >
                Send &ldquo;I&apos;ve arrived safely&rdquo;
              </button>
            </div>

            {feedbackSubmitted ? (
              <div className="callout-box" style={{ background: 'rgba(255,255,255,0.1)', color: 'var(--waka-on-dark)' }} role="status">
                <strong>Thanks for the feedback!</strong> Saved locally for the pilot evaluation pack.
              </div>
            ) : (
              <form className="stack-3" onSubmit={handleFeedbackSubmit} style={{ background: 'rgba(255,255,255,0.08)', padding: 'var(--space-4)', borderRadius: 'var(--radius-md)' }}>
                <div>
                  <span style={{ fontSize: '0.82rem', fontWeight: 700, display: 'block', marginBottom: 6 }}>
                    HOW CLEAR WERE THE STEPS? (1 = CONFUSING, 5 = CRYSTAL CLEAR)
                  </span>
                  <div className="row-wrap">
                    {([1, 2, 3, 4, 5] as const).map((n) => (
                      <button
                        key={n}
                        type="button"
                        className={`btn btn--sm ${clarity === n ? 'btn--primary' : 'btn--secondary'}`}
                        onClick={() => setClarity(n)}
                        aria-pressed={clarity === n}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid-2">
                  <div className="field-group">
                    <label htmlFor="fb-fare-acc" style={{ fontSize: '0.78rem', fontWeight: 700 }}>
                      WAS THE FARE ACCURATE?
                    </label>
                    <select
                      id="fb-fare-acc"
                      className="select"
                      value={fareAccuracy}
                      onChange={(e) =>
                        setFareAccuracy(e.target.value as 'lower' | 'in_range' | 'higher' | 'not_sure')
                      }
                    >
                      <option value="in_range">Inside the range</option>
                      <option value="lower">Cheaper than shown</option>
                      <option value="higher">More expensive than shown</option>
                      <option value="not_sure">Not sure / didn’t travel</option>
                    </select>
                  </div>
                  <div className="field-group">
                    <label htmlFor="fb-paid" style={{ fontSize: '0.78rem', fontWeight: 700 }}>
                      ACTUAL FARE PAID (₦, OPTIONAL)
                    </label>
                    <input
                      id="fb-paid"
                      className="input"
                      type="number"
                      min={0}
                      inputMode="numeric"
                      placeholder="e.g. 500"
                      value={actualPaid}
                      onChange={(e) => setActualPaid(e.target.value)}
                    />
                  </div>
                </div>

                <div className="field-group">
                  <label htmlFor="fb-note" style={{ fontSize: '0.78rem', fontWeight: 700 }}>
                    ANYTHING CONFUSING? (OPTIONAL)
                  </label>
                  <input
                    id="fb-note"
                    className="input"
                    placeholder="e.g. Bridge stop moved 50m ahead..."
                    value={feedbackNote}
                    onChange={(e) => setFeedbackNote(e.target.value)}
                  />
                </div>

                <div>
                  <button type="submit" className="btn btn--primary btn--sm">
                    Save pilot feedback
                  </button>
                </div>
              </form>
            )}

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
          <div
            key={clampedIndex}
            className={`stack-3 ${stepDir === 'prev' ? 'guided-step-prev' : 'guided-step-next'}`}
          >
            <h2 style={{ fontSize: '1.45rem' }}>{currentStep.title}</h2>
            <p style={{ fontSize: '1.02rem', lineHeight: 1.55 }}>{currentStep.instruction}</p>
            {currentStep.subDetail && (
              <p style={{ fontSize: '0.88rem', color: 'var(--waka-on-dark-muted)' }}>
                {currentStep.subDetail}
              </p>
            )}
            {currentStep.phase === 'call_and_fare' && currentLeg && (
              <div className="stack-2">
                <p style={{ fontSize: '0.84rem', color: 'var(--waka-yellow)' }}>
                  <strong>Cash tip:</strong>{' '}
                  {suggestChangeBreakdown(currentLeg.fareMinNgn, currentLeg.fareMaxNgn)}
                </p>
                <div
                  role="group"
                  aria-label="Before you board checklist"
                  className="row-wrap"
                  style={{ gap: 6 }}
                >
                  {[
                    { key: 'call', label: 'Confirmed callout' },
                    { key: 'fare', label: 'Agreed fare first' },
                    { key: 'change', label: 'Small change ready' },
                  ].map((item) => {
                    const checkKey = `${clampedIndex}-${item.key}`;
                    const checked = Boolean(boardChecks[checkKey]);
                    return (
                      <button
                        key={item.key}
                        type="button"
                        aria-pressed={checked}
                        className={`chip${checked ? ' chip--active' : ''}`}
                        style={
                          checked
                            ? undefined
                            : {
                                background: 'rgba(255,255,255,0.1)',
                                color: '#FFFFFF',
                                borderColor: 'rgba(255,255,255,0.24)',
                              }
                        }
                        onClick={() =>
                          setBoardChecks((prev) => ({ ...prev, [checkKey]: !prev[checkKey] }))
                        }
                      >
                        {checked ? '✓ ' : '○ '}
                        {item.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="row-wrap">
              {currentStep.phase === 'call_and_fare' && currentLeg?.destinationCall && (
                <button
                  type="button"
                  className="btn btn--secondary btn--sm"
                  onClick={() => setShowCallCard((p) => !p)}
                >
                  {showCallCard ? 'Hide callout card' : 'Show big destination call card'}
                </button>
              )}
              {speechSupported && (
                <button
                  type="button"
                  className="btn btn--secondary btn--sm"
                  onClick={handleSpeakStep}
                >
                  {isSpeaking ? 'Stop reading' : 'Read step aloud'}
                </button>
              )}
            </div>

            {showCallCard && currentLeg?.destinationCall && (
              <div className="callout-flashcard" role="region" aria-label="Destination call flashcard">
                <span className="callout-flashcard-label">CALL OUT TO DRIVER / CONDUCTOR</span>
                <strong className="callout-flashcard-phrase">
                  &ldquo;{currentLeg.destinationCall}&rdquo;
                </strong>
                <span className="callout-flashcard-fare tabular">
                  Expected: {formatNairaRange(currentLeg.fareMinNgn, currentLeg.fareMaxNgn)}
                </span>
              </div>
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

      {/* Offline Save, Safety Check-In & Issue Report Controls */}
      <div className="row-wrap">
        <button
          type="button"
          className="btn btn--secondary"
          onClick={() => setSafetyOpen((p) => !p)}
        >
          {safetyOpen ? 'Hide Safety Check-In' : 'Safety Check-In ("I\'ve boarded")'}
        </button>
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

      {safetyOpen && (
        <section className="safety-panel stack-3" aria-label="Personal safety check-in">
          <div>
            <h3 style={{ fontSize: '1rem' }}>Send &ldquo;I&apos;ve Boarded&rdquo; Safety Check-In</h3>
            <p className="helper-text" style={{ marginTop: 2 }}>
              Share your corridor, boarding landmark, and optional plate number / vehicle color with{' '}
              <strong>{preferences.trustedContactName || 'a trusted contact'}</strong> via WhatsApp
              or SMS.
            </p>
          </div>
          <div className="grid-2">
            <div className="field-group">
              <label htmlFor="safety-plate" className="field-label">
                PLATE NUMBER (OPTIONAL)
              </label>
              <input
                id="safety-plate"
                className="input"
                maxLength={20}
                placeholder="e.g. ABC-123-XY"
                value={plateNumber}
                onChange={(e) => setPlateNumber(e.target.value)}
              />
            </div>
            <div className="field-group">
              <label htmlFor="safety-color" className="field-label">
                VEHICLE COLOR / DESCRIPTION (OPTIONAL)
              </label>
              <input
                id="safety-color"
                className="input"
                maxLength={40}
                placeholder="e.g. Green painted shuttle"
                value={vehicleColor}
                onChange={(e) => setVehicleColor(e.target.value)}
              />
            </div>
          </div>
          <div className="row-wrap">
            <button
              type="button"
              className="btn btn--primary btn--sm"
              onClick={() => void sendSafetyCheckIn('boarded')}
            >
              Send &ldquo;I&apos;ve boarded&rdquo; check-in
            </button>
            <button
              type="button"
              className="btn btn--outline btn--sm"
              onClick={() => void sendSafetyCheckIn('arrived')}
            >
              Send &ldquo;I&apos;ve arrived safely&rdquo;
            </button>
          </div>
          {safetyNotice && (
            <p className="helper-text" role="status">
              {safetyNotice}
            </p>
          )}
        </section>
      )}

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
