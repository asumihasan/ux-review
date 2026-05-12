import type { FindingStatus, FindingType, Severity } from './types';

export const FINDING_TYPE_LABELS: Record<FindingType, string> = {
  ux_bug: 'UX bug',
  visual_delta: 'Visual delta',
  copy: 'Copy',
  accessibility: 'Accessibility',
  functional: 'Functional (QE)',
};

export const SEVERITY_LABELS: Record<Severity, string> = {
  blocker: 'Blocker',
  major: 'Major',
  minor: 'Minor',
  polish: 'Polish',
};

export const STATUS_LABELS: Record<FindingStatus, string> = {
  open: 'Open',
  in_progress: 'In progress',
  fixed: 'Fixed',
  wont_fix: "Won't fix",
};
