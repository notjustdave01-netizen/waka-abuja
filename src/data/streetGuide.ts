export interface GuideCard {
  id: string;
  category: 'boarding' | 'fares' | 'transfers' | 'modes' | 'terminology' | 'gestures' | 'waka';
  title: string;
  summary: string;
  points: string[];
  diagramType?: 'roadside' | 'modes' | 'transfer' | 'fare';
  cautionNote?: string;
}

export const STREET_SMART_GUIDE: GuideCard[] = [
  {
    id: 'boarding-points',
    category: 'boarding',
    title: 'How to spot the right boarding point',
    summary:
      'Abuja routes rely on recognised landmarks — pedestrian bridges, market gates, and under-bridge lay-bys — rather than numbered bus stops.',
    diagramType: 'roadside',
    points: [
      'Check which side of the dual carriageway faces your destination before crossing.',
      'Use pedestrian bridges on expressways (Airport Road, Kubwa Express, Wuse Market) instead of crossing fast lanes.',
      'Stand where commuters are already waiting in a visible lay-by, not on a blind bend.',
    ],
  },
  {
    id: 'confirming-fares',
    category: 'fares',
    title: 'Confirm your fare before you enter',
    summary:
      'Informal fares shift with peak traffic, rain, fuel prices, and whether you are riding shared ("along") or chartering ("drop").',
    diagramType: 'fare',
    points: [
      'State your exact alighting landmark and ask "How much?" before sitting down.',
      'Carry smaller notes (₦100, ₦200, ₦500) so you are not stranded waiting for change.',
      'During morning/evening rush or heavy rain, expect the upper end of observed fare ranges.',
    ],
  },
  {
    id: 'transfer-hubs',
    category: 'transfers',
    title: 'Recognising major transfer hubs',
    summary:
      'If no direct vehicle serves your route, Abuja trips usually connect through a major interchange like Berger Junction, Area 1 Roundabout, or Wuse Market.',
    diagramType: 'transfer',
    points: [
      'At Berger Junction, the loading bay changes depending on whether you face Utako/Jabi (west), Wuse/CBD (east), or Kubwa Express (north).',
      'At Area 1, Airport Road buses load near the roundabout bridge while Wuse/CBD vehicles load outside Area 1 Shopping Centre.',
      'Give yourself 3–5 minutes to walk safely between bays using walkways or pedestrian bridges.',
    ],
  },
  {
    id: 'modes-compared',
    category: 'modes',
    title: 'Bus vs Shuttle vs Keke',
    summary:
      'Each vehicle type serves a different part of Abuja’s road network. Never assume every mode runs in every district.',
    diagramType: 'modes',
    points: [
      'Bus: Lowest per-person fare on major corridors (Airport Road, Kubwa Express, Wuse–Area 1). Slower due to frequent stops.',
      'Shuttle: Faster shared cars or minivans running "along" major roads. Moderate fare, shorter wait.',
      'Keke (tricycle): Short inner-district feeder trips (e.g., inside Jabi, Utako, or estate links). Restricted from major expressways.',
      'Car-hailing: Separate per-vehicle door-to-door option via external apps (Bolt, Uber, inDrive). Waka shows estimates only and does not book rides.',
    ],
  },
  {
    id: 'local-terminology',
    category: 'terminology',
    title: 'Abuja street transport vocabulary',
    summary: 'Knowing a few everyday words helps you confirm the right vehicle quickly.',
    points: [
      '"Along": Sharing a shuttle or car with other passengers heading the same corridor (per-person fare).',
      '"Drop": Chartering the whole vehicle straight to your destination (higher, per-vehicle fare).',
      '"Last stop": The final major bus stop on that vehicle’s run before it turns around.',
      '"Under-bridge": The shaded loading area beneath a flyover, especially at Berger Junction.',
      '"Park": A formal or semi-formal motor park (e.g., Jabi Park, Utako Park).',
    ],
  },
  {
    id: 'gestures-and-calls',
    category: 'gestures',
    title: 'Destination calls & driver hand gestures',
    summary:
      'Drivers and conductors often call out landmarks or use quick hand signals as they slow down in traffic.',
    points: [
      'Always confirm verbally ("Area One?", "Jabi Park?") even if you recognise a hand gesture.',
      'Waka only publishes specific hand gesture meanings once they have been directly observed and verified by Abuja field contributors.',
      'If a driver does not slow down cleanly at a safe lay-by, let the vehicle pass and wait for the next one.',
    ],
    cautionNote:
      'Waka never invents gesture meanings, safety ratings, or local transport restrictions. Help document verified calls in the Community tab.',
  },
  {
    id: 'how-to-use-waka',
    category: 'waka',
    title: 'How to use Waka 3.0',
    summary: 'Built for one-handed use at a bus stop, even when your connection drops.',
    points: [
      'Enter where you are and where you are heading, then compare Cheapest, Fastest, Easiest, and Balanced options.',
      'Tap a route to inspect the exact boarding landmark, side of the road, destination call, and fare range.',
      'Tap "Start journey" for manual step-by-step guidance — mark each step as you board and alight.',
      'Save regular runs offline so you can read every landmark and fare range with zero signal.',
    ],
  },
];
