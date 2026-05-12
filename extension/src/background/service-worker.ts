const CONTENT_SCRIPT_ID = 'ux-review-overlay';

export interface ExtensionSettings {
  matchPatterns: string[];
  jiraProjectKey: string;
  issueTypeName: string;
}

const DEFAULT_SETTINGS: ExtensionSettings = {
  matchPatterns: ['https://*.redhat.com/*', 'http://localhost/*'],
  jiraProjectKey: 'CPUX',
  issueTypeName: 'Story',
};

async function getSettings(): Promise<ExtensionSettings> {
  const { settings } = await chrome.storage.local.get<{ settings?: Partial<ExtensionSettings> }>('settings');
  return { ...DEFAULT_SETTINGS, ...settings };
}

async function registerOverlayScripts() {
  const { matchPatterns } = await getSettings();
  try {
    await chrome.scripting.unregisterContentScripts({ ids: [CONTENT_SCRIPT_ID] });
  } catch {
    /* noop */
  }
  try {
    await chrome.scripting.registerContentScripts([
      {
        id: CONTENT_SCRIPT_ID,
        matches: matchPatterns.length ? matchPatterns : DEFAULT_SETTINGS.matchPatterns,
        js: ['content.js'],
        runAt: 'document_idle',
      },
    ]);
  } catch (e) {
    console.error('registerContentScripts failed', e);
  }
}

chrome.runtime.onInstalled.addListener(() => {
  void (async () => {
    const { settings } = await chrome.storage.local.get<{ settings?: Partial<ExtensionSettings> }>('settings');
    if (settings?.matchPatterns) {
      const fixed = settings.matchPatterns.map((p: string) =>
        p.replace('http://localhost:*/*', 'http://localhost/*')
      );
      if (JSON.stringify(fixed) !== JSON.stringify(settings.matchPatterns)) {
        await chrome.storage.local.set({ settings: { ...settings, matchPatterns: fixed } });
      }
    }
    await registerOverlayScripts();
  })();
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.settings) {
    void registerOverlayScripts();
  }
});

chrome.runtime.onMessage.addListener((msg: Record<string, unknown>, _sender, sendResponse) => {
  if (msg?.type === 'INJECT_CONTENT_SCRIPT') {
    void (async () => {
      try {
        const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
        const tabId = tabs[0]?.id;
        if (!tabId) {
          sendResponse({ ok: false, error: 'No active tab.' });
          return;
        }
        await chrome.scripting.executeScript({
          target: { tabId },
          files: ['content.js'],
        });
        sendResponse({ ok: true });
      } catch (e) {
        sendResponse({ ok: false, error: e instanceof Error ? e.message : String(e) });
      }
    })();
    return true;
  }

  if (msg?.type === 'CAPTURE_FROM_PAGE') {
    void (async () => {
      try {
        const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
        const w = tabs[0]?.windowId;
        let screenshotDataUrl = '';
        if (w !== undefined) {
          screenshotDataUrl = await chrome.tabs.captureVisibleTab(w, { format: 'png' });
        }
        const bundle = {
          ...(msg.payload as object),
          screenshotDataUrl,
          receivedAt: Date.now(),
        };
        await chrome.storage.session.set({ pendingCapture: bundle });
        await chrome.runtime.sendMessage({
          type: 'PENDING_CAPTURE_READY',
          payload: bundle,
        }).catch(() => {});
        sendResponse({ ok: true });
      } catch (e) {
        sendResponse({ ok: false, error: e instanceof Error ? e.message : String(e) });
      }
    })();
    return true;
  }

  if (msg?.type === 'CAPTURE_VISIBLE_TAB') {
    void (async () => {
      const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
      const w = tabs[0]?.windowId;
      if (w === undefined) {
        sendResponse('');
        return;
      }
      const dataUrl = await chrome.tabs.captureVisibleTab(w, { format: 'png' });
      sendResponse(dataUrl);
    })();
    return true;
  }

  if (msg?.type === 'WRITE_TO_OUTBOX') {
    void (async () => {
      try {
        const settings = await getSettings();
        const payload = {
          type: 'WRITE_FINDING',
          finding: msg.finding,
          projectKey: settings.jiraProjectKey,
          issueTypeName: settings.issueTypeName,
        };
        const response = await chrome.runtime.sendNativeMessage('com.redhat.ux_review', payload);
        sendResponse(response);
      } catch (e) {
        sendResponse({ ok: false, error: e instanceof Error ? e.message : String(e) });
      }
    })();
    return true;
  }

  return false;
});

chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});

void registerOverlayScripts();
