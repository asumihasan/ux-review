import {
  Button,
  Form,
  FormGroup,
  FormSelect,
  FormSelectOption,
  MenuToggle,
  Page,
  Switch,
  PageSection,
  Tab,
  Tabs,
  TabTitleText,
  TextArea,
  TextInput,
  TextInputGroup,
  TextInputGroupMain,
  Title,
} from '@patternfly/react-core';
import { ExternalLinkAltIcon } from '@patternfly/react-icons';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  type Finding,
  type FindingType,
  type Severity,
  allFindingsToMarkdown,
  buildExportBundle,
  createEmptyFinding,
  findingToJiraDescription,
  FINDING_TYPE_LABELS,
  serializeBundle,
  SEVERITY_LABELS,
} from '@ux-review/core';
import { compositeCapture } from '../lib/composite';

const types: FindingType[] = ['ux_bug', 'visual_delta', 'copy', 'accessibility', 'functional'];
const severities: Severity[] = ['blocker', 'major', 'minor', 'polish'];

type CapturePayload = {
  pageUrl: string;
  pageTitle: string;
  innerWidth: number;
  innerHeight: number;
  devicePixelRatio: number;
  cropRect: { x: number; y: number; width: number; height: number } | null;
  highlightRects?: { x: number; y: number; width: number; height: number }[];
  selectorHint: string;
  pfComponents?: string[];
  screenshotDataUrl?: string;
};

type Project = {
  id: string;
  name: string;
  createdAt: number;
};

type ProjectStore = {
  projects: Project[];
  activeProjectId: string;
  findingsByProject: Record<string, Finding[]>;
};

const DEFAULT_PROJECT: Project = { id: 'default', name: 'Default', createdAt: 0 };

function loadStore(): Promise<ProjectStore & { activeProjectId: string | null }> {
  return chrome.storage.local.get(['projectStore', 'extensionFindings']).then((r) => {
    if (r.projectStore) return r.projectStore as ProjectStore & { activeProjectId: string | null };
    const migrated = (r.extensionFindings as Finding[] | undefined) ?? [];
    return {
      projects: [DEFAULT_PROJECT],
      activeProjectId: null as string | null,
      findingsByProject: { default: migrated },
    };
  });
}

function saveStore(store: ProjectStore): void {
  void chrome.storage.local.set({ projectStore: store });
}

async function getActiveTab(): Promise<chrome.tabs.Tab | undefined> {
  const tabs = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  const real = tabs.find((t) => !t.url?.startsWith('chrome'));
  return real ?? tabs[0];
}

export function SidePanelApp() {
  const [projects, setProjects] = useState<Project[]>([DEFAULT_PROJECT]);
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [findingsByProject, setFindingsByProject] = useState<Record<string, Finding[]>>({ default: [] });
  const [draft, setDraft] = useState<Finding>(() => createEmptyFinding());
  const [msg, setMsg] = useState<string | null>(null);
  const [msgVariant, setMsgVariant] = useState<'success' | 'danger' | 'info'>('info');
  const [busy, setBusy] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<string | number>('capture');
  const [projectSelectOpen, setProjectSelectOpen] = useState(false);
  const [projectInputValue, setProjectInputValue] = useState('');
  const [projectFilterValue, setProjectFilterValue] = useState('');
  const [projectFocusedIndex, setProjectFocusedIndex] = useState<number | null>(null);
  const projectTextInputRef = useRef<HTMLInputElement>(undefined);


  const findings = activeProjectId ? (findingsByProject[activeProjectId] ?? []) : [];

  const setFindings = useCallback((updater: Finding[] | ((prev: Finding[]) => Finding[])) => {
    if (!activeProjectId) return;
    setFindingsByProject((prev) => {
      const current = prev[activeProjectId] ?? [];
      const next = typeof updater === 'function' ? updater(current) : updater;
      return { ...prev, [activeProjectId]: next };
    });
  }, [activeProjectId]);

  useEffect(() => {
    void loadStore().then((s) => {
      setProjects(s.projects);
      setActiveProjectId(s.activeProjectId);
      setFindingsByProject(s.findingsByProject);
      if (s.activeProjectId) {
        const proj = s.projects.find((p: Project) => p.id === s.activeProjectId);
        if (proj) setProjectInputValue(proj.name);
      }
    });
  }, []);

  useEffect(() => {
    saveStore({ projects, activeProjectId, findingsByProject });
  }, [projects, activeProjectId, findingsByProject]);

  const flash = useCallback((text: string, variant: 'success' | 'danger' | 'info' = 'info') => {
    setMsg(text);
    setMsgVariant(variant);
    setTimeout(() => setMsg(null), 4000);
  }, []);

  const applyPayload = useCallback(async (payload: CapturePayload) => {
    let raw = payload.screenshotDataUrl;
    if (!raw) {
      raw = await chrome.runtime.sendMessage({ type: 'CAPTURE_VISIBLE_TAB' }) as string | undefined;
    }
    if (!raw || typeof raw !== 'string') {
      flash('Could not capture the visible tab.', 'danger');
      return;
    }
    let shot: string;
    try {
      shot = await compositeCapture(raw, payload.innerWidth, payload.innerHeight, {
        cropRect: payload.cropRect ?? undefined,
        highlightRects: payload.highlightRects ?? [],
      });
    } catch {
      shot = raw;
    }
    const f = createEmptyFinding();
    f.stagingUrl = payload.pageUrl;
    f.pageLabel = payload.pageTitle;
    f.title = payload.pageTitle ? `UX: ${payload.pageTitle}` : 'Untitled finding';
    f.screenshots = [shot];
    f.selectorHint = payload.selectorHint;
    f.captureMeta = {
      selectorHint: payload.selectorHint,
      regionRect: payload.cropRect ?? undefined,
      circles: [],
    };

    const pfComps = payload.pfComponents ?? [];
    if (pfComps.length > 0) {
      const links = pfComps.map(
        (c) => `https://www.patternfly.org/components/${c}`
      );
      f.patternFlyUrl = links.join(' , ');
      f.patternFlyNote = `Detected: ${pfComps.join(', ')}`;
    }

    setDraft(f);
    setActiveTab('capture');
  }, [flash]);

  useEffect(() => {
    const onMessage = (msg: Record<string, unknown>) => {
      if (msg?.type === 'PENDING_CAPTURE_READY' && msg.payload) {
        void chrome.storage.session?.remove('pendingCapture').catch(() => {});
        void applyPayload(msg.payload as CapturePayload);
      }
    };
    chrome.runtime.onMessage.addListener(onMessage);

    void chrome.storage.session?.get('pendingCapture').then((r) => {
      const p = r?.pendingCapture as (CapturePayload & { receivedAt?: number }) | undefined;
      if (p) {
        void chrome.storage.session.remove('pendingCapture');
        void applyPayload(p);
      }
    }).catch(() => {});

    return () => chrome.runtime.onMessage.removeListener(onMessage);
  }, [applyPayload]);

  const update = (patch: Partial<Finding>) => {
    setDraft((prev) => ({ ...prev, ...patch, updatedAt: Date.now() }));
  };

  const sendToTab = async (tabId: number, message: object): Promise<unknown> => {
    try {
      return await chrome.tabs.sendMessage(tabId, message);
    } catch {
      return null;
    }
  };

  const ensureContentScript = async (tabId: number): Promise<boolean> => {
    const inject = await chrome.runtime.sendMessage({ type: 'INJECT_CONTENT_SCRIPT' });
    if (!inject?.ok) return false;
    await new Promise((r) => setTimeout(r, 500));
    const ping = await sendToTab(tabId, { type: 'GET_CAPTURE_PAYLOAD' });
    return ping !== null;
  };

  const getTabOrWarn = async (): Promise<chrome.tabs.Tab | null> => {
    const tab = await getActiveTab();
    if (!tab?.id) {
      flash('No active tab found. Click on your staging tab first, then try again.', 'danger');
      return null;
    }
    if (tab.url?.startsWith('chrome://') || tab.url?.startsWith('chrome-extension://')) {
      flash('Cannot inject into browser internal pages. Focus your staging tab first.', 'danger');
      return null;
    }
    return tab;
  };

  const [overlayActive, setOverlayActive] = useState(true);

  const toggleOverlay = async (on: boolean) => {
    const tab = await getActiveTab();
    if (!tab?.id || tab.url?.startsWith('chrome://') || tab.url?.startsWith('chrome-extension://')) return;
    if (on) {
      let r = await sendToTab(tab.id, { type: 'START_OVERLAY' });
      if (!r) {
        const ok = await ensureContentScript(tab.id);
        if (ok) r = await sendToTab(tab.id, { type: 'START_OVERLAY' });
      }
      if (r) setOverlayActive(true);
    } else {
      await sendToTab(tab.id, { type: 'STOP_OVERLAY' });
      setOverlayActive(false);
    }
  };

  useEffect(() => {
    void toggleOverlay(true);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const saveFinding = () => {
    if (!draft.title.trim()) {
      flash('Title is required.', 'danger');
      return;
    }
    const row = { ...draft, id: draft.id || crypto.randomUUID(), updatedAt: Date.now() };
    setFindings((prev) => {
      const i = prev.findIndex((x) => x.id === row.id);
      if (i >= 0) {
        const next = [...prev];
        next[i] = row;
        return next;
      }
      return [...prev, row];
    });
    setDraft(createEmptyFinding());
    flash('Finding saved.', 'success');
  };

  const sendToOutbox = async () => {
    if (!draft.title.trim()) {
      flash('Title is required.', 'danger');
      return;
    }
    setBusy('Sending to outbox…');
    setMsg(null);
    const res = await chrome.runtime.sendMessage({
      type: 'WRITE_TO_OUTBOX',
      finding: draft,
    });
    setBusy(null);
    if (res?.ok) {
      flash(`Written to ~/ux-review-outbox/${draft.id}/. Run create-jira-from-outbox.sh to create the Jira.`, 'success');
    } else {
      flash(
        res?.error ?? 'Could not write to outbox. Make sure the native messaging host is installed.',
        'danger'
      );
    }
  };

  const copyWiki = async () => {
    await navigator.clipboard.writeText(findingToJiraDescription(draft));
    flash('Jira wiki description copied.', 'info');
  };

  const copyMd = async () => {
    await navigator.clipboard.writeText(allFindingsToMarkdown([draft]));
    flash('Markdown copied.', 'info');
  };

  const exportJson = async () => {
    const data = findings.length > 0 ? findings : [draft];
    const bundle = buildExportBundle([], data);
    const blob = new Blob([serializeBundle(bundle)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ux-review-export-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    flash('Download started.', 'info');
  };

  const activeProject = activeProjectId ? projects.find((p) => p.id === activeProjectId) : null;

  const CREATE_NEW_PROJECT = '__create__';

  const projectSelectOptions: { value: string; children: string }[] = (() => {
    let opts: { value: string; children: string }[] = projects.map((p) => ({
      value: p.id,
      children: p.name,
    }));
    if (projectFilterValue) {
      opts = opts.filter((o) =>
        String(o.children).toLowerCase().includes(projectFilterValue.toLowerCase())
      );
      if (!projects.some((p) => p.name.toLowerCase() === projectFilterValue.toLowerCase())) {
        opts = [...opts, { children: `Create new project "${projectFilterValue}"`, value: CREATE_NEW_PROJECT }];
      }
    }
    return opts;
  })();

  const projectSelectRef = useRef<HTMLDivElement>(null);

  const closeProjectMenu = () => {
    setProjectSelectOpen(false);
    setProjectFocusedIndex(null);
  };

  const selectProject = (id: string, name: string) => {
    setActiveProjectId(id);
    setProjectInputValue(name);
    setProjectFilterValue('');
    closeProjectMenu();
  };

  const onProjectSelect = (_event: React.MouseEvent<Element, MouseEvent> | undefined, value: string | number | undefined) => {
    if (!value) return;
    if (value === CREATE_NEW_PROJECT) {
      const trimmed = projectFilterValue.trim();
      if (!trimmed) return;
      if (projects.some((p) => p.name.toLowerCase() === trimmed.toLowerCase())) {
        flash('A project with that name already exists.', 'danger');
        return;
      }
      const p: Project = { id: crypto.randomUUID(), name: trimmed, createdAt: Date.now() };
      setProjects((prev) => [...prev, p]);
      setFindingsByProject((prev) => ({ ...prev, [p.id]: [] }));
      selectProject(p.id, trimmed);
      flash(`Project "${trimmed}" created.`, 'success');
    } else {
      const opt = projectSelectOptions.find((o) => o.value === value);
      selectProject(String(value), String(opt?.children ?? value));
    }
  };

  useEffect(() => {
    if (!projectSelectOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (projectSelectRef.current && !projectSelectRef.current.contains(e.target as Node)) {
        closeProjectMenu();
      }
    };
    const raf = requestAnimationFrame(() => {
      document.addEventListener('click', handleClickOutside);
    });
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener('click', handleClickOutside);
    };
  }, [projectSelectOpen]);

  const renderProjectSelector = () => (
    <div style={{ marginBottom: 16 }} ref={projectSelectRef}>
      <FormGroup label="Project" fieldId="project-typeahead-input">
        <MenuToggle
          variant="typeahead"
          aria-label="Project select toggle"
          onClick={() => setProjectSelectOpen((prev) => !prev)}
          isExpanded={projectSelectOpen}
          isFullWidth
        >
          <TextInputGroup isPlain>
            <TextInputGroupMain
              value={projectInputValue}
              onClick={(e) => { e.stopPropagation(); setProjectSelectOpen(true); }}
              onChange={(_e, val) => { setProjectInputValue(val); setProjectFilterValue(val); setProjectSelectOpen(true); }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && projectFocusedIndex !== null) {
                  onProjectSelect(undefined, projectSelectOptions[projectFocusedIndex]?.value as string);
                } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                  e.preventDefault();
                  setProjectSelectOpen(true);
                  setProjectFocusedIndex((prev) => {
                    const len = projectSelectOptions.length;
                    if (len === 0) return null;
                    if (prev === null) return 0;
                    return e.key === 'ArrowDown' ? (prev + 1) % len : (prev - 1 + len) % len;
                  });
                }
              }}
              id="project-typeahead-input"
              autoComplete="off"
              innerRef={projectTextInputRef}
              placeholder="Select or type to create a project"
              role="combobox"
              isExpanded={projectSelectOpen}
              aria-controls="project-typeahead-listbox"
            />
          </TextInputGroup>
        </MenuToggle>
        {projectSelectOpen && (
          <div
            id="project-typeahead-listbox"
            role="listbox"
            style={{
              border: '1px solid var(--pf-t--global--border--color--default, #d2d2d2)',
              borderRadius: 'var(--pf-t--global--border--radius--small, 3px)',
              boxShadow: '0 4px 8px rgba(0,0,0,0.12)',
              background: 'var(--pf-t--global--background--color--primary--default, #fff)',
              marginTop: 2,
              maxHeight: 200,
              overflowY: 'auto',
              zIndex: 9999,
              position: 'relative',
            }}
          >
            {projectSelectOptions.map((option, index) => (
              <div
                key={String(option.value)}
                role="option"
                aria-selected={option.value === activeProjectId}
                onClick={() => onProjectSelect(undefined, option.value as string)}
                onMouseEnter={() => setProjectFocusedIndex(index)}
                style={{
                  padding: '10px 16px',
                  cursor: 'pointer',
                  fontSize: 'var(--pf-t--global--font--size--body--default, 14px)',
                  lineHeight: 'var(--pf-t--global--font--line-height--body, 1.5)',
                  background: projectFocusedIndex === index ? 'var(--pf-t--global--background--color--action--plain--hover, #f0f0f0)' : 'transparent',
                  fontWeight: option.value === activeProjectId ? 600 : 400,
                  fontStyle: option.value === CREATE_NEW_PROJECT ? 'italic' : undefined,
                }}
              >
                {option.children}
              </div>
            ))}
            {projectSelectOptions.length === 0 && (
              <div style={{ padding: '10px 16px', fontSize: 'var(--pf-t--global--font--size--body--default, 14px)', color: 'var(--pf-t--global--color--200)', fontStyle: 'italic' }}>
                No projects found
              </div>
            )}
          </div>
        )}
      </FormGroup>
    </div>
  );

  const captureTabContent = (
    <>
      {renderProjectSelector()}

      <div style={{ marginBottom: 12 }}>
        <Switch
          id="overlay-toggle"
          label="Overlay on tab"
          isChecked={overlayActive}
          onChange={(_e, checked) => void toggleOverlay(checked)}
        />
      </div>

      {msg && (
        <p style={{
          fontSize: 'var(--pf-t--global--font--size--sm)',
          color: msgVariant === 'danger'
            ? 'var(--pf-t--global--color--status--danger--default)'
            : msgVariant === 'success'
              ? 'var(--pf-t--global--color--status--success--default)'
              : 'var(--pf-t--global--color--200)',
          marginBottom: 12,
        }}>
          {msg}
        </p>
      )}

      <Form style={{ maxWidth: '100%' }}>
        <FormGroup label="Title" isRequired fieldId="title">
          <TextInput id="title" value={draft.title} onChange={(_e, v) => update({ title: v })} />
        </FormGroup>
        <FormGroup label="Type" fieldId="type">
          <FormSelect id="type" value={draft.type} onChange={(_e, v) => update({ type: v as FindingType })}>
            {types.map((t) => (
              <FormSelectOption key={t} value={t} label={FINDING_TYPE_LABELS[t]} />
            ))}
          </FormSelect>
        </FormGroup>
        <FormGroup label="Severity" fieldId="severity">
          <FormSelect id="severity" value={draft.severity} onChange={(_e, v) => update({ severity: v as Severity })}>
            {severities.map((s) => (
              <FormSelectOption key={s} value={s} label={SEVERITY_LABELS[s]} />
            ))}
          </FormSelect>
        </FormGroup>
        <FormGroup label="Page / screen label" fieldId="pageLabel">
          <TextInput id="pageLabel" value={draft.pageLabel} onChange={(_e, v) => update({ pageLabel: v })} />
        </FormGroup>
        <FormGroup label="Staging URL" fieldId="stagingUrl">
          <TextInput id="stagingUrl" value={draft.stagingUrl} onChange={(_e, v) => update({ stagingUrl: v })} />
        </FormGroup>
        <FormGroup label="Selector hint" fieldId="selectorHint">
          <TextInput id="selectorHint" value={draft.selectorHint ?? ''} onChange={(_e, v) => update({ selectorHint: v })} />
        </FormGroup>
        <FormGroup label="Expected vs actual" fieldId="eva">
          <TextArea id="eva" value={draft.expectedVsActual} onChange={(_e, v) => update({ expectedVsActual: v })} rows={6} />
        </FormGroup>
        <FormGroup label="PatternFly doc links" fieldId="pfu">
          <TextInput id="pfu" value={draft.patternFlyUrl} onChange={(_e, v) => update({ patternFlyUrl: v })} />
          {draft.patternFlyUrl && (
            <div style={{ marginTop: 'var(--pf-t--global--spacer--xs)', display: 'flex', flexWrap: 'wrap', gap: 'var(--pf-t--global--spacer--xs)' }}>
              {draft.patternFlyUrl.split(/\s*,\s*/).filter(Boolean).map((url) => (
                <a key={url} href={url} target="_blank" rel="noopener noreferrer" style={{ fontSize: 'var(--pf-t--global--font--size--xs)' }}>
                  <ExternalLinkAltIcon /> {url.split('/components/')[1] ?? url}
                </a>
              ))}
            </div>
          )}
        </FormGroup>
        {draft.jiraKey && (
          <FormGroup label="Jira key" fieldId="jk">
            <TextInput id="jk" value={draft.jiraKey} readOnly aria-readonly />
          </FormGroup>
        )}
        {draft.screenshots[0] && (
          <FormGroup label="Screenshot" fieldId="prev">
            <img src={draft.screenshots[0]} alt="" style={{ maxWidth: '100%', border: '1px solid var(--pf-t--global--border--color--default)' }} />
          </FormGroup>
        )}
      </Form>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 16, paddingBottom: 32 }}>
        <Button variant="primary" onClick={() => saveFinding()}>
          Save finding
        </Button>
        <Button variant="primary" onClick={() => void sendToOutbox()} isDisabled={!!busy}>
          Create Jira (local)
        </Button>
        <Button variant="secondary" onClick={() => void copyWiki()}>
          Copy Jira wiki
        </Button>
        <Button variant="secondary" onClick={() => void copyMd()}>
          Copy Markdown
        </Button>
      </div>
    </>
  );

  const findingsTabContent = (
    <>
      {renderProjectSelector()}

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
        <Button variant="secondary" onClick={() => void exportJson()}>
          Export JSON bundle
        </Button>
        <Button variant="link" icon={<ExternalLinkAltIcon />} iconPosition="right" onClick={() => chrome.runtime.openOptionsPage()}>
          Options
        </Button>
      </div>

      {findings.length === 0 ? (
        <p style={{ color: 'var(--pf-t--global--color--200)' }}>
          {activeProject ? `No findings in ${activeProject.name} yet.` : 'Select a project to see findings.'}
        </p>
      ) : (
        <ul style={{ maxWidth: '100%', listStyle: 'none', padding: 0 }}>
          {findings.map((f, i) => (
            <li key={f.id} style={{
              padding: '12px 0',
              borderBottom: i < findings.length - 1 ? '1px solid var(--pf-t--global--border--color--default)' : undefined,
            }}>
              <div style={{ fontWeight: 600 }}>{f.title || '(no title)'}</div>
              <div style={{ fontSize: 'var(--pf-t--global--font--size--sm)', color: 'var(--pf-t--global--color--200)', marginTop: 2 }}>
                {FINDING_TYPE_LABELS[f.type]} · {SEVERITY_LABELS[f.severity]}
                {f.jiraKey && (
                  <> · <a href={`https://issues.redhat.com/browse/${f.jiraKey}`} target="_blank" rel="noreferrer">{f.jiraKey}</a></>
                )}
              </div>
              {f.screenshots[0] && (
                <img src={f.screenshots[0]} alt="" style={{ maxWidth: '100%', marginTop: 8, borderRadius: 4, border: '1px solid var(--pf-t--global--border--color--default)' }} />
              )}
              <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                <Button variant="link" isInline onClick={() => { setDraft({ ...f }); setActiveTab('capture'); }}>
                  Edit
                </Button>
                <Button variant="link" isDanger isInline onClick={() => setFindings((prev) => prev.filter((x) => x.id !== f.id))}>
                  Remove
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );

  return (
    <Page>
      <PageSection padding={{ default: 'noPadding' }} style={{ paddingLeft: 16, paddingRight: 16, paddingTop: 12 }}>
        <Title headingLevel="h1" size="lg" style={{ marginBottom: 4 }}>UX Review</Title>
        <p style={{ fontSize: 'var(--pf-t--global--font--size--sm)', color: 'var(--pf-t--global--color--200)', marginBottom: 12 }}>
          Select elements on a staging page, capture screenshots, and file findings.
        </p>
        <Tabs activeKey={activeTab} onSelect={(_e, key) => setActiveTab(key)} isFilled>
          <Tab eventKey="capture" title={<TabTitleText>Capture</TabTitleText>}>
            <div style={{ paddingTop: 16 }}>{captureTabContent}</div>
          </Tab>
          <Tab eventKey="findings" title={<TabTitleText>Findings</TabTitleText>}>
            <div style={{ paddingTop: 16, paddingBottom: 32 }}>{findingsTabContent}</div>
          </Tab>
        </Tabs>
      </PageSection>
    </Page>
  );
}
