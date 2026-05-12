import {
  Alert,
  Button,
  Content,
  Form,
  FormGroup,
  Page,
  PageSection,
  TextArea,
  TextInput,
  Title,
} from '@patternfly/react-core';
import { useEffect, useState } from 'react';

type Settings = {
  matchPatterns: string[];
  jiraProjectKey: string;
  issueTypeName: string;
};

const DEFAULTS: Settings = {
  matchPatterns: ['https://*.redhat.com/*', 'http://localhost/*'],
  jiraProjectKey: 'CPUX',
  issueTypeName: 'Story',
};

export function OptionsApp() {
  const [patternsText, setPatternsText] = useState('');
  const [jiraProjectKey, setJiraProjectKey] = useState(DEFAULTS.jiraProjectKey);
  const [issueTypeName, setIssueTypeName] = useState(DEFAULTS.issueTypeName);
  const [saved, setSaved] = useState<string | null>(null);

  useEffect(() => {
    void chrome.storage.local.get('settings').then((r) => {
      const s = r.settings as Partial<Settings> | undefined;
      const merged = { ...DEFAULTS, ...s };
      setPatternsText(merged.matchPatterns.join('\n'));
      setJiraProjectKey(merged.jiraProjectKey);
      setIssueTypeName(merged.issueTypeName);
    });
  }, []);

  const save = async () => {
    const lines = patternsText
      .split('\n')
      .map((x) => x.trim())
      .filter(Boolean);
    const settings: Settings = {
      matchPatterns: lines.length ? lines : DEFAULTS.matchPatterns,
      jiraProjectKey: jiraProjectKey.trim() || DEFAULTS.jiraProjectKey,
      issueTypeName: issueTypeName.trim() || DEFAULTS.issueTypeName,
    };
    await chrome.storage.local.set({ settings });
    setSaved('Saved. Reload staging tabs so script injection matches new URL patterns.');
  };

  return (
    <Page>
      <PageSection>
        <Content style={{ padding: 24, maxWidth: 720 }}>
          <Title headingLevel="h1">UX Review extension — Options</Title>
          {saved && <Alert variant="success" title={saved} style={{ marginTop: 16 }} />}
          <Form style={{ marginTop: 24 }}>
            <FormGroup label="Default Jira project key" fieldId="pk">
              <TextInput id="pk" value={jiraProjectKey} onChange={(_e, v) => setJiraProjectKey(v)} />
            </FormGroup>
            <FormGroup label="Issue type name" fieldId="it">
              <TextInput
                id="it"
                value={issueTypeName}
                onChange={(_e, v) => setIssueTypeName(v)}
                validated={issueTypeName.trim() ? 'default' : 'warning'}
              />
            </FormGroup>
            <FormGroup
              label="URL patterns for overlay script (one per line)"
              fieldId="pat"
              helperText="Match patterns like https://*.example.com/* — staging domains where the overlay may run."
            >
              <TextArea id="pat" value={patternsText} onChange={(_e, v) => setPatternsText(v)} rows={6} />
            </FormGroup>
            <Button variant="primary" onClick={() => void save()}>
              Save
            </Button>
          </Form>
        </Content>
      </PageSection>
    </Page>
  );
}
