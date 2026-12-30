import React, { Suspense, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { STREET_SMART_GUIDE, type GuideCard } from '../data/streetGuide';
import { AbujaHubsDirectory } from '../features/explore/AbujaHubsDirectory';
import { CalloutPhrasebook } from '../features/explore/CalloutPhrasebook';
import { FareCheckTool } from '../features/explore/FareCheckTool';
import { AbujaSchematicMap } from '../features/map/AbujaSchematicMap';
import { useWaka } from '../storage/WakaContext';

const AbujaDistrictMap = React.lazy(() =>
  import('../features/map/AbujaDistrictMap').then((m) => ({ default: m.AbujaDistrictMap }))
);

const GuideDiagram: React.FC<{ type?: GuideCard['diagramType'] }> = ({ type }) => {
  if (!type) return null;

  if (type === 'roadside') {
    return (
      <svg viewBox="0 0 320 96" style={{ width: '100%', maxWidth: 340, height: 'auto', marginBottom: 8 }} role="img" aria-label="Diagram showing pedestrian bridge and facing lane for boarding">
        <rect x="0" y="18" width="320" height="60" rx="6" fill="#E9EFEA" />
        <line x1="0" y1="48" x2="320" y2="48" stroke="#FFFFFF" strokeWidth="2" strokeDasharray="8 6" />
        <rect x="132" y="8" width="56" height="80" rx="4" fill="#123D32" fillOpacity="0.16" stroke="#123D32" strokeWidth="1.5" />
        <text x="160" y="52" textAnchor="middle" fontSize="9" fontWeight="700" fill="#123D32">BRIDGE</text>
        <circle cx="64" cy="30" r="7" fill="#F4D84B" stroke="#123D32" strokeWidth="2" />
        <text x="64" y="13" textAnchor="middle" fontSize="9" fontWeight="700" fill="#123D32">Stand on facing lane →</text>
        <text x="255" y="70" textAnchor="middle" fontSize="9" fill="#5F736B">← Opposite lane</text>
      </svg>
    );
  }

  if (type === 'transfer') {
    return (
      <svg viewBox="0 0 320 84" style={{ width: '100%', maxWidth: 340, height: 'auto', marginBottom: 8 }} role="img" aria-label="Diagram showing alighting, short transfer walk, and boarding next vehicle">
        <line x1="28" y1="42" x2="112" y2="42" stroke="#123D32" strokeWidth="4" strokeLinecap="round" />
        <line x1="124" y1="42" x2="196" y2="42" stroke="#52675E" strokeWidth="3" strokeDasharray="4 4" />
        <line x1="208" y1="42" x2="292" y2="42" stroke="#1E5D8C" strokeWidth="4" strokeLinecap="round" />
        <circle cx="28" cy="42" r="6" fill="#123D32" />
        <circle cx="118" cy="42" r="7" fill="#F4D84B" stroke="#123D32" strokeWidth="2" />
        <circle cx="202" cy="42" r="7" fill="#FFFFFF" stroke="#9A5B13" strokeWidth="2.5" />
        <circle cx="292" cy="42" r="6" fill="#1E5D8C" />
        <text x="70" y="28" textAnchor="middle" fontSize="9" fontWeight="700" fill="#123D32">Leg 1</text>
        <text x="160" y="28" textAnchor="middle" fontSize="9" fontWeight="700" fill="#52675E">Walk 3–5 min</text>
        <text x="250" y="28" textAnchor="middle" fontSize="9" fontWeight="700" fill="#1E5D8C">Leg 2</text>
        <text x="118" y="66" textAnchor="middle" fontSize="9" fill="#43574F">Alight</text>
        <text x="202" y="66" textAnchor="middle" fontSize="9" fill="#43574F">Next bay</text>
      </svg>
    );
  }

  if (type === 'fare') {
    return (
      <svg viewBox="0 0 320 74" style={{ width: '100%', maxWidth: 340, height: 'auto', marginBottom: 8 }} role="img" aria-label="Diagram comparing off-peak and peak fare range">
        <rect x="12" y="14" width="296" height="46" rx="8" fill="#F2F4EF" stroke="#D5E0D8" />
        <rect x="28" y="34" width="120" height="10" rx="5" fill="#123D32" />
        <rect x="148" y="34" width="90" height="10" rx="5" fill="#F4D84B" />
        <text x="88" y="27" textAnchor="middle" fontSize="9" fontWeight="700" fill="#123D32">Off-peak observed</text>
        <text x="193" y="27" textAnchor="middle" fontSize="9" fontWeight="700" fill="#5A4500">Peak / rain surge</text>
      </svg>
    );
  }

  return null;
};

export const ExplorePage: React.FC = () => {
  const { preferences } = useWaka();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = searchParams.get('tab');
  const [tab, setTab] = useState<'map' | 'hubs' | 'farecheck' | 'calls' | 'guide'>(() =>
    initialTab === 'hubs' ||
    initialTab === 'farecheck' ||
    initialTab === 'calls' ||
    initialTab === 'guide'
      ? initialTab
      : 'map'
  );

  const [mapView, setMapView] = useState<'schematic' | 'osm'>('schematic');

  const selectTab = (next: 'map' | 'hubs' | 'farecheck' | 'calls' | 'guide') => {
    setTab(next);
    setSearchParams(next === 'map' ? {} : { tab: next }, { replace: true });
  };

  return (
    <div className="page-container stack-4">
      <header>
        <h1 style={{ fontSize: '1.6rem' }}>Explore Abuja</h1>
        <p className="helper-text" style={{ marginTop: 4 }}>
          Inspect the mapped transit network, browse hub departures, check if a driver’s fare is
          fair, search street calls, or read the Abuja street-smart guide.
        </p>
      </header>

      <div className="tabs-bar" role="tablist" aria-label="Explore sections">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'map'}
          className={`tab-btn${tab === 'map' ? ' active' : ''}`}
          onClick={() => selectTab('map')}
        >
          Network map
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'hubs'}
          className={`tab-btn${tab === 'hubs' ? ' active' : ''}`}
          onClick={() => selectTab('hubs')}
        >
          Hubs &amp; Departures
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'farecheck'}
          className={`tab-btn${tab === 'farecheck' ? ' active' : ''}`}
          onClick={() => selectTab('farecheck')}
        >
          Fare Check
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'calls'}
          className={`tab-btn${tab === 'calls' ? ' active' : ''}`}
          onClick={() => selectTab('calls')}
        >
          Callout Phrasebook
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'guide'}
          className={`tab-btn${tab === 'guide' ? ' active' : ''}`}
          onClick={() => selectTab('guide')}
        >
          Street-smart guide
        </button>
      </div>

      {tab === 'map' && (
        <div className="stack-4">
          <div className="row-wrap" role="group" aria-label="Map view mode" style={{ gap: 8 }}>
            <button
              type="button"
              className={`chip${mapView === 'schematic' ? ' chip--active' : ''}`}
              aria-pressed={mapView === 'schematic'}
              onClick={() => setMapView('schematic')}
            >
              Schematic Transit Map
            </button>
            <button
              type="button"
              className={`chip${mapView === 'osm' ? ' chip--active' : ''}`}
              aria-pressed={mapView === 'osm'}
              onClick={() => setMapView('osm')}
            >
              Abuja Street Map (OSM)
            </button>
          </div>

          {mapView === 'schematic' ? (
            <>
              <AbujaSchematicMap
                dataMode={preferences.dataMode}
                onSelectLocationForPlan={(locId) => navigate(`/?to=${encodeURIComponent(locId)}`)}
              />
              <div className="card card--subtle">
                <h2 style={{ fontSize: '1.05rem', marginBottom: 6 }}>Why a schematic diagram?</h2>
                <p className="helper-text">
                  Verified street-by-street GPS traces have not yet been collected for Abuja’s
                  informal corridors. Rather than drawing invented lines over real streets and
                  pretending they are verified directions, Waka displays an honest schematic transit
                  topology until field geometry is confirmed.
                </p>
              </div>
            </>
          ) : (
            <Suspense
              fallback={
                <div className="card">
                  <p className="helper-text">Loading OpenStreetMap Abuja reference map…</p>
                </div>
              }
            >
              <AbujaDistrictMap
                onSelectLocationForPlan={(locId) => navigate(`/?to=${encodeURIComponent(locId)}`)}
              />
            </Suspense>
          )}
        </div>
      )}

      {tab === 'hubs' && <AbujaHubsDirectory />}

      {tab === 'farecheck' && <FareCheckTool />}

      {tab === 'calls' && <CalloutPhrasebook />}

      {tab === 'guide' && (
        <section aria-label="Abuja street-smart guide" className="grid-2">
          {STREET_SMART_GUIDE.map((card) => (
            <article key={card.id} className="card stack-3">
              <div>
                <h2 style={{ fontSize: '1.12rem', marginBottom: 6 }}>{card.title}</h2>
                <p className="helper-text">{card.summary}</p>
              </div>
              <GuideDiagram type={card.diagramType} />
              <ul style={{ margin: 0, paddingLeft: 20, fontSize: '0.9rem', display: 'flex', flexDirection: 'column', gap: 6 }}>
                {card.points.map((pt) => (
                  <li key={pt}>{pt}</li>
                ))}
              </ul>
              {card.cautionNote && (
                <div className="callout-box" style={{ marginTop: 'auto' }}>
                  <strong>Honesty standard:</strong> {card.cautionNote}
                </div>
              )}
            </article>
          ))}
        </section>
      )}
    </div>
  );
};
