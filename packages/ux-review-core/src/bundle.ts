import type { ExportBundle, Finding, ReviewSession } from './types';

export function buildExportBundle(sessions: ReviewSession[], findings: Finding[]): ExportBundle {
  return {
    version: 1,
    exportedAt: Date.now(),
    sessions,
    findings,
  };
}

export function serializeBundle(bundle: ExportBundle): string {
  return JSON.stringify(bundle, null, 2);
}

export function parseBundle(json: string): ExportBundle {
  const data = JSON.parse(json) as ExportBundle;
  if (data.version !== 1 || !Array.isArray(data.sessions) || !Array.isArray(data.findings)) {
    throw new Error('Invalid export file');
  }
  return data;
}
