import '@testing-library/jest-dom/vitest';
import 'fake-indexeddb/auto';

import { beforeEach } from 'vitest';
// Skip first-run onboarding in tests unless a test explicitly removes this flag.
beforeEach(() => {
  try {
    localStorage.setItem('waka_v3_onboarded', '1');
  } catch {
    // ignore
  }
});
