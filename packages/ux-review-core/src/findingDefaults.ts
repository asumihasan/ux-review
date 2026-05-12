import type { Finding, ReviewSession } from './types';

export function createEmptyFinding(sessionId?: string): Finding {
  const now = Date.now();
  return {
    id: crypto.randomUUID(),
    sessionId,
    title: '',
    type: 'ux_bug',
    severity: 'major',
    status: 'open',
    stagingUrl: '',
    pageLabel: '',
    figmaUrl: '',
    expectedVsActual: '',
    screenshots: [],
    patternFlyUrl: '',
    patternFlyNote: '',
    jiraKey: '',
    createdAt: now,
    updatedAt: now,
  };
}

export function createEmptySession(): ReviewSession {
  const now = Date.now();
  return {
    id: crypto.randomUUID(),
    name: '',
    product: '',
    sprint: '',
    notes: '',
    createdAt: now,
    updatedAt: now,
  };
}
