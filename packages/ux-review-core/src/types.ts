export type FindingType = 'ux_bug' | 'visual_delta' | 'copy' | 'accessibility' | 'functional';

export type Severity = 'blocker' | 'major' | 'minor' | 'polish';

export type FindingStatus = 'open' | 'in_progress' | 'fixed' | 'wont_fix';

export interface DiffArtifact {
  mockupDataUrl: string;
  stagingDataUrl: string;
  diffDataUrl?: string;
  width: number;
  height: number;
  updatedAt: number;
}

/** Optional capture metadata from the browser extension (ignored by web app if absent). */
export interface CaptureMeta {
  selectorHint?: string;
  regionRect?: { x: number; y: number; width: number; height: number };
  circles?: { cx: number; cy: number; r: number }[];
}

export interface Finding {
  id: string;
  sessionId?: string;
  title: string;
  type: FindingType;
  severity: Severity;
  status: FindingStatus;
  stagingUrl: string;
  pageLabel: string;
  figmaUrl: string;
  expectedVsActual: string;
  screenshots: string[];
  patternFlyUrl: string;
  patternFlyNote: string;
  jiraKey: string;
  diff?: DiffArtifact;
  /** DOM selector or human-readable path from UX Review extension */
  selectorHint?: string;
  captureMeta?: CaptureMeta;
  createdAt: number;
  updatedAt: number;
}

export interface ReviewSession {
  id: string;
  name: string;
  product: string;
  sprint: string;
  notes: string;
  createdAt: number;
  updatedAt: number;
}

export interface ExportBundle {
  version: 1;
  exportedAt: number;
  sessions: ReviewSession[];
  findings: Finding[];
}
