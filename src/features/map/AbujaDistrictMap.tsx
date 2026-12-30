import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { ABUJA_LOCATIONS } from '../../data/locations';

/**
 * Verified public Abuja district reference centers (OpenStreetMap).
 * Used ONLY to place district reference markers — never to draw invented route polylines.
 */
const ABUJA_DISTRICT_COORDS: Record<string, [number, number]> = {
  lugbe: [8.9834, 7.3775],
  'garki-area-1': [9.0298, 7.4694],
  'wuse-market': [9.0672, 7.4648],
  'berger-junction': [9.0678, 7.4547],
  utako: [9.0668, 7.4418],
  jabi: [9.0637, 7.4235],
  gwarinpa: [9.1088, 7.4053],
  kubwa: [9.1536, 7.3220],
  'central-area': [9.0579, 7.4951],
  maitama: [9.0882, 7.4934],
  asokoro: [9.0479, 7.5162],
  gudu: [9.0079, 7.4728],
  apo: [8.9935, 7.4926],
  lokogoma: [8.9822, 7.4472],
  wuye: [9.0504, 7.4478],
  'life-camp': [9.0772, 7.3941],
  kado: [9.0824, 7.4265],
  katampe: [9.1045, 7.4561],
  mpape: [9.1243, 7.4930],
  kuje: [8.8795, 7.2275],
  banex: [9.0835, 7.4682],
};

interface AbujaDistrictMapProps {
  onSelectLocationForPlan?: (locationId: string) => void;
}

export const AbujaDistrictMap: React.FC<AbujaDistrictMapProps> = ({
  onSelectLocationForPlan,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const map = L.map(el, {
      center: [9.0579, 7.455],
      zoom: 12,
      scrollWheelZoom: false,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 18,
    }).addTo(map);

    for (const loc of ABUJA_LOCATIONS) {
      const coords = ABUJA_DISTRICT_COORDS[loc.id];
      if (!coords) continue;

      const marker = L.circleMarker(coords, {
        radius: loc.hasDemoCoverage ? 9 : 6,
        fillColor: loc.hasDemoCoverage ? '#F4D84B' : '#123D32',
        color: '#082A23',
        weight: 2,
        opacity: 1,
        fillOpacity: 0.92,
      }).addTo(map);

      const popupEl = document.createElement('div');
      popupEl.style.fontFamily = 'inherit';
      popupEl.style.minWidth = '170px';
      popupEl.innerHTML = `
        <strong>${loc.name}</strong><br/>
        <span style="font-size:12px;color:#4a5d54">${loc.district}</span><br/>
        <span style="font-size:11px;color:#123D32">${
          loc.hasDemoCoverage ? 'Pilot corridor candidate' : 'Directory location (not yet surveyed)'
        }</span>
      `;
      if (onSelectLocationForPlan) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.textContent = `Plan to ${loc.name} →`;
        btn.style.marginTop = '8px';
        btn.style.padding = '6px 10px';
        btn.style.borderRadius = '8px';
        btn.style.border = 'none';
        btn.style.background = '#123D32';
        btn.style.color = '#FFFFFF';
        btn.style.fontWeight = '600';
        btn.style.cursor = 'pointer';
        btn.style.fontSize = '12px';
        btn.onclick = () => onSelectLocationForPlan(loc.id);
        popupEl.appendChild(document.createElement('br'));
        popupEl.appendChild(btn);
      }

      marker.bindPopup(popupEl);
    }

    return () => {
      map.remove();
    };
  }, [onSelectLocationForPlan]);

  return (
    <div className="card stack-3">
      <div className="row-between" style={{ flexWrap: 'wrap', gap: 8 }}>
        <div>
          <h2 style={{ fontSize: '1.1rem' }}>Abuja Street Reference Map (OpenStreetMap)</h2>
          <p className="helper-text" style={{ marginTop: 2 }}>
            Yellow markers show the 5 Abuja pilot corridor hubs. Tap any district to plan a route.
          </p>
        </div>
        <span className="badge badge--demo">District reference only</span>
      </div>

      <div
        ref={containerRef}
        role="region"
        aria-label="Interactive OpenStreetMap of Abuja districts"
        style={{
          width: '100%',
          height: 400,
          borderRadius: 'var(--radius-md)',
          overflow: 'hidden',
          border: '1px solid var(--waka-border)',
          zIndex: 1,
        }}
      />

      <p className="helper-text">
        <strong>Honest map note:</strong> Only verified district reference points are plotted here.
        Waka never draws invented route lines over real streets — use the{' '}
        <strong>Schematic Transit Map</strong> for documented connections until stop-level GPS
        geometry is surveyed in the Abuja pilot.
      </p>
    </div>
  );
};
