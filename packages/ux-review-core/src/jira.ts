import type { Finding } from './types';
import { FINDING_TYPE_LABELS, SEVERITY_LABELS, STATUS_LABELS } from './labels';

function block(title: string, body: string): string {
  const t = body.trim();
  return t ? `h3. ${title}\n${t}\n` : '';
}

export function findingToJiraDescription(f: Finding): string {
  const lines: string[] = [];
  lines.push(`*Summary:* ${f.title}`);
  lines.push(`*Type:* ${FINDING_TYPE_LABELS[f.type]}`);
  lines.push(`*Severity:* ${SEVERITY_LABELS[f.severity]}`);
  lines.push(`*Status (design):* ${STATUS_LABELS[f.status]}`);
  if (f.jiraKey) lines.push(`*Linked Jira:* ${f.jiraKey}`);
  lines.push('');
  lines.push(block('Environment', f.pageLabel ? `Page/screen: ${f.pageLabel}\nStaging: ${f.stagingUrl || '—'}` : f.stagingUrl || '—'));
  if (f.selectorHint) {
    lines.push(block('Element / selector hint', f.selectorHint));
  }
  lines.push(block('Figma reference', f.figmaUrl || '—'));
  if (f.patternFlyUrl || f.patternFlyNote) {
    const pf = [f.patternFlyUrl && `URL: ${f.patternFlyUrl}`, f.patternFlyNote && `Note: ${f.patternFlyNote}`]
      .filter(Boolean)
      .join('\n');
    lines.push(block('PatternFly reference', pf));
  }
  lines.push(block('Expected vs actual', f.expectedVsActual || '—'));
  if (f.screenshots.length) {
    lines.push(`h3. Screenshots\n_${f.screenshots.length} attached via UX Review._\n`);
  }
  if (f.diff?.diffDataUrl) {
    lines.push('h3. Visual diff\n_Semi-automated diff generated in UX Review — attach exported diff image if needed._\n');
  }
  return lines.join('\n').trim() + '\n';
}

/** Atlassian Document Format for Jira Cloud `fields.description` (plain lines as paragraphs). */
export function findingToAdfDescription(f: Finding): {
  type: 'doc';
  version: 1;
  content: Array<{ type: string; content?: unknown[] }>;
} {
  const wiki = findingToJiraDescription(f);
  const lines = wiki.split('\n');
  const content = lines.map((line) => ({
    type: 'paragraph',
    content: [{ type: 'text', text: line || ' ' }],
  }));
  if (content.length === 0) {
    return { type: 'doc', version: 1, content: [{ type: 'paragraph', content: [{ type: 'text', text: ' ' }] }] };
  }
  return { type: 'doc', version: 1, content };
}
