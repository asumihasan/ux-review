/// <reference types="chrome" />

type OverlayMode = 'inspect' | 'region';

const HOST_ID = 'ux-review-extension-host';

interface CapturePayload {
  pageUrl: string;
  pageTitle: string;
  innerWidth: number;
  innerHeight: number;
  devicePixelRatio: number;
  cropRect: { x: number; y: number; width: number; height: number } | null;
  highlightRects: { x: number; y: number; width: number; height: number }[];
  selectorHint: string;
  pfComponents: string[];
}

let shadow: ShadowRoot | null = null;
let layerEl: HTMLDivElement | null = null;
let toolbarEl: HTMLDivElement | null = null;
let highlightEl: HTMLDivElement | null = null;
let tooltipEl: HTMLDivElement | null = null;
let regionDrawEl: HTMLDivElement | null = null;
let pickedContainer: HTMLDivElement | null = null;

type Rect = { x: number; y: number; width: number; height: number };

let mode: OverlayMode | null = null;
let visible = false;
const picked: Element[] = [];
const drawnRegions: Rect[] = [];

let regionDragging = false;
let regionStart = { x: 0, y: 0 };

function ensureHost(): ShadowRoot {
  if (shadow) return shadow;
  const host = document.createElement('div');
  host.id = HOST_ID;
  host.style.setProperty('all', 'initial');
  host.style.setProperty('position', 'fixed');
  host.style.setProperty('left', '0');
  host.style.setProperty('top', '0');
  host.style.setProperty('width', '100%');
  host.style.setProperty('height', '0');
  host.style.setProperty('z-index', '2147483646');
  host.style.setProperty('pointer-events', 'none');
  document.documentElement.appendChild(host);
  shadow = host.attachShadow({ mode: 'open' });

  const style = document.createElement('style');
  style.textContent = `
    :host { all: initial; }
    #toolbar {
      position: fixed; bottom: 16px; left: 50%; transform: translateX(-50%);
      display: flex; flex-wrap: wrap; gap: 8px; align-items: center;
      padding: 10px 12px; border-radius: 6px;
      background: rgba(21, 21, 21, 0.92); color: #fff;
      font: 13px/1.4 system-ui, sans-serif; pointer-events: auto;
      box-shadow: 0 4px 16px rgba(0,0,0,.35); max-width: 96vw;
      z-index: 2147483647;
    }
    #toolbar.dragging { opacity: 0.85; }
    #dragHandle {
      cursor: grab; padding: 0 4px; margin-right: 2px; user-select: none;
      display: flex; align-items: center; color: #8a8d90;
    }
    #dragHandle:active { cursor: grabbing; }
    #dragHandle svg { width: 14px; height: 14px; fill: currentColor; }
    #toolbar button {
      margin: 0; padding: 6px 10px; border-radius: 4px; border: 1px solid #6a6e73;
      background: #3c3f42; color: #fff; cursor: pointer; font: inherit;
    }
    #toolbar button.active { background: #0066cc; border-color: #0066cc; }
    #toolbar button:hover { filter: brightness(1.08); }
    #layer {
      position: fixed; inset: 0; pointer-events: none; z-index: 2147483646;
    }
    #layer.interactive { pointer-events: auto; cursor: crosshair; }
    #highlight {
      position: fixed; pointer-events: none; border: 2px solid #FF00FF;
      background: rgba(255, 0, 255, 0.03); display: none; z-index: 2147483645;
      transition: left 0.05s, top 0.05s, width 0.05s, height 0.05s;
    }
    #tooltip {
      position: fixed; pointer-events: none; display: none; z-index: 2147483647;
      background: #1b1d21; color: #e0e0e0; font: 11px/1.4 'Red Hat Mono', monospace;
      padding: 4px 8px; border-radius: 4px; max-width: 420px;
      white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
      box-shadow: 0 2px 8px rgba(0,0,0,0.4);
    }
    #regionDraw {
      position: fixed; pointer-events: none; border: 2px dashed #FF00FF;
      background: rgba(255, 0, 255, 0.03); display: none; z-index: 2147483645;
    }
    .hint { font-size: 12px; opacity: 0.85; max-width: 320px; }
    .picked-count { font-size: 11px; opacity: 0.7; }
    .picked-box, .region-box {
      position: fixed; pointer-events: none;
      border: 2px solid #FF00FF; background: rgba(255, 0, 255, 0.03);
      z-index: 2147483644;
    }
    .picked-badge {
      position: absolute; top: -1px; left: -1px;
      background: #FF00FF; color: #fff; font: bold 10px/1 system-ui, sans-serif;
      padding: 2px 5px; border-radius: 0 0 3px 0; pointer-events: none;
    }
  `;
  shadow.appendChild(style);

  toolbarEl = document.createElement('div');
  toolbarEl.id = 'toolbar';
  toolbarEl.innerHTML = `
    <span id="dragHandle" title="Drag to move"><svg viewBox="0 0 16 16"><circle cx="5" cy="3" r="1.5"/><circle cx="11" cy="3" r="1.5"/><circle cx="5" cy="8" r="1.5"/><circle cx="11" cy="8" r="1.5"/><circle cx="5" cy="13" r="1.5"/><circle cx="11" cy="13" r="1.5"/></svg></span>
    <span class="hint">UX Review</span>
    <button type="button" data-act="inspect">Inspect</button>
    <button type="button" data-act="region">Region</button>
    <button type="button" data-act="clear">Clear</button>
    <button type="button" data-act="send">Send to panel</button>
    <button type="button" data-act="clickmode">Click mode</button>
    <span class="picked-count" id="pickedCount"></span>
  `;
  shadow.appendChild(toolbarEl);

  {
    const handle = toolbarEl.querySelector('#dragHandle') as HTMLElement;
    let dragging = false;
    let startX = 0;
    let startY = 0;
    let origLeft = 0;
    let origTop = 0;

    handle.addEventListener('mousedown', (e: MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      dragging = true;
      startX = e.clientX;
      startY = e.clientY;

      toolbarEl!.style.transform = 'none';
      const rect = toolbarEl!.getBoundingClientRect();
      origLeft = rect.left;
      origTop = rect.top;
      toolbarEl!.style.left = `${origLeft}px`;
      toolbarEl!.style.top = `${origTop}px`;
      toolbarEl!.style.bottom = 'auto';
      toolbarEl!.classList.add('dragging');
    });

    const onMove = (e: MouseEvent) => {
      if (!dragging || !toolbarEl) return;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      const newLeft = Math.max(0, Math.min(window.innerWidth - toolbarEl.offsetWidth, origLeft + dx));
      const newTop = Math.max(0, Math.min(window.innerHeight - toolbarEl.offsetHeight, origTop + dy));
      toolbarEl.style.left = `${newLeft}px`;
      toolbarEl.style.top = `${newTop}px`;
    };

    const onUp = () => {
      if (!dragging) return;
      dragging = false;
      toolbarEl?.classList.remove('dragging');
    };

    document.addEventListener('mousemove', onMove, true);
    document.addEventListener('mouseup', onUp, true);
  }

  layerEl = document.createElement('div');
  layerEl.id = 'layer';
  shadow.appendChild(layerEl);

  highlightEl = document.createElement('div');
  highlightEl.id = 'highlight';
  shadow.appendChild(highlightEl);

  tooltipEl = document.createElement('div');
  tooltipEl.id = 'tooltip';
  shadow.appendChild(tooltipEl);

  regionDrawEl = document.createElement('div');
  regionDrawEl.id = 'regionDraw';
  shadow.appendChild(regionDrawEl);

  pickedContainer = document.createElement('div');
  pickedContainer.id = 'pickedContainer';
  shadow.appendChild(pickedContainer);

  toolbarEl.addEventListener('click', (e) => {
    const t = (e.target as HTMLElement).closest('button');
    if (!t) return;
    const act = t.dataset.act;
    if (act === 'inspect') setMode('inspect');
    if (act === 'region') setMode('region');
    if (act === 'clear') clearAll();
    if (act === 'send') void sendToPanel();
    if (act === 'clickmode') enterClickMode();
  });

  layerEl.addEventListener('mousedown', onLayerMouseDown);
  layerEl.addEventListener('mousemove', onLayerMouseMove);
  layerEl.addEventListener('mouseup', onLayerMouseUp);

  document.addEventListener('keydown', (e: KeyboardEvent) => {
    if (e.key === 'Escape' && visible) {
      e.preventDefault();
      e.stopPropagation();
      enterClickMode();
    }
  }, true);

  return shadow;
}

function setMode(m: OverlayMode) {
  if (mode !== m) clearAll();
  mode = m;
  if (layerEl) {
    layerEl.classList.toggle('interactive', true);
    layerEl.style.pointerEvents = 'auto';
  }
  void toolbarEl?.querySelectorAll('button[data-act]').forEach((b) => b.classList.remove('active'));
  toolbarEl?.querySelector(`button[data-act="${m}"]`)?.classList.add('active');
}

function updatePickedCount() {
  const el = shadow?.getElementById('pickedCount');
  if (!el) return;
  const count = picked.length + drawnRegions.length;
  el.textContent = count ? `${count} selected` : '';
}

function renderPickedBoxes() {
  if (!pickedContainer) return;
  pickedContainer.innerHTML = '';
  for (let i = 0; i < picked.length; i++) {
    const r = picked[i].getBoundingClientRect();
    const box = document.createElement('div');
    box.className = 'picked-box';
    box.style.left = `${r.left}px`;
    box.style.top = `${r.top}px`;
    box.style.width = `${r.width}px`;
    box.style.height = `${r.height}px`;
    const badge = document.createElement('span');
    badge.className = 'picked-badge';
    badge.textContent = `${i + 1}`;
    box.appendChild(badge);
    pickedContainer.appendChild(box);
  }
}

function pickTarget(x: number, y: number): Element | null {
  const host = document.getElementById(HOST_ID);
  const stack = document.elementsFromPoint(x, y);
  for (const el of stack) {
    if (el === host || host?.contains(el)) continue;
    if (el.tagName === 'SCRIPT' || el.tagName === 'STYLE') continue;
    return el;
  }
  return null;
}

function onLayerMouseDown(ev: MouseEvent) {
  if (mode === 'inspect') {
    ev.preventDefault();
    ev.stopPropagation();
    if (layerEl) layerEl.style.pointerEvents = 'none';
    const el = pickTarget(ev.clientX, ev.clientY);
    if (layerEl) layerEl.style.pointerEvents = 'auto';
    if (el) {
      const idx = picked.indexOf(el);
      if (idx >= 0) {
        picked.splice(idx, 1);
      } else {
        picked.push(el);
        if (picked.length > 8) picked.shift();
      }
      updatePickedCount();
      renderPickedBoxes();
    }
    return;
  }
  if (mode === 'region') {
    const hit = regionHitTest(ev.clientX, ev.clientY);
    if (hit >= 0 && !ev.shiftKey) {
      drawnRegions.splice(hit, 1);
      updatePickedCount();
      renderRegionBoxes();
      return;
    }
    regionDragging = true;
    regionStart = { x: ev.clientX, y: ev.clientY };
  }
}

function onLayerMouseMove(ev: MouseEvent) {
  if (mode === 'inspect') {
    if (layerEl) layerEl.style.pointerEvents = 'none';
    const el = pickTarget(ev.clientX, ev.clientY);
    if (layerEl) layerEl.style.pointerEvents = 'auto';
    if (el && highlightEl) {
      const r = el.getBoundingClientRect();
      highlightEl.style.display = 'block';
      highlightEl.style.left = `${r.left}px`;
      highlightEl.style.top = `${r.top}px`;
      highlightEl.style.width = `${r.width}px`;
      highlightEl.style.height = `${r.height}px`;

      if (tooltipEl) {
        const hint = simpleSelector(el);
        tooltipEl.textContent = hint;
        tooltipEl.style.display = 'block';
        const tipX = r.left;
        const tipY = r.bottom + 6;
        tooltipEl.style.left = `${Math.min(tipX, window.innerWidth - 440)}px`;
        tooltipEl.style.top = `${Math.min(tipY, window.innerHeight - 30)}px`;
      }
    } else if (tooltipEl) {
      tooltipEl.style.display = 'none';
    }
    return;
  }
  if (mode === 'region' && regionDragging && regionDrawEl) {
    const x = ev.clientX;
    const y = ev.clientY;
    regionDrawEl.style.display = 'block';
    regionDrawEl.style.left = `${Math.min(regionStart.x, x)}px`;
    regionDrawEl.style.top = `${Math.min(regionStart.y, y)}px`;
    regionDrawEl.style.width = `${Math.abs(x - regionStart.x)}px`;
    regionDrawEl.style.height = `${Math.abs(y - regionStart.y)}px`;
  }
}

function onLayerMouseUp(ev: MouseEvent) {
  if (mode === 'region' && regionDragging) {
    regionDragging = false;
    const x = ev.clientX;
    const y = ev.clientY;
    const left = Math.min(regionStart.x, x);
    const top = Math.min(regionStart.y, y);
    const w = Math.abs(x - regionStart.x);
    const h = Math.abs(y - regionStart.y);
    if (w > 4 && h > 4) {
      drawnRegions.push({ x: left, y: top, width: w, height: h });
      if (drawnRegions.length > 8) drawnRegions.shift();
      updatePickedCount();
      renderRegionBoxes();
    }
    if (regionDrawEl) regionDrawEl.style.display = 'none';
  }
}

function regionHitTest(cx: number, cy: number): number {
  for (let i = drawnRegions.length - 1; i >= 0; i--) {
    const r = drawnRegions[i];
    if (cx >= r.x && cx <= r.x + r.width && cy >= r.y && cy <= r.y + r.height) return i;
  }
  return -1;
}

function renderRegionBoxes() {
  if (!pickedContainer) return;
  const existing = pickedContainer.querySelectorAll('.region-box');
  existing.forEach((el) => el.remove());
  for (let i = 0; i < drawnRegions.length; i++) {
    const r = drawnRegions[i];
    const box = document.createElement('div');
    box.className = 'region-box';
    box.style.left = `${r.x}px`;
    box.style.top = `${r.y}px`;
    box.style.width = `${r.width}px`;
    box.style.height = `${r.height}px`;
    const badge = document.createElement('span');
    badge.className = 'picked-badge';
    badge.textContent = `${i + 1}`;
    box.appendChild(badge);
    pickedContainer.appendChild(box);
  }
}

function clearAll() {
  picked.length = 0;
  drawnRegions.length = 0;
  regionDragging = false;
  if (highlightEl) highlightEl.style.display = 'none';
  if (tooltipEl) tooltipEl.style.display = 'none';
  if (regionDrawEl) regionDrawEl.style.display = 'none';
  if (pickedContainer) pickedContainer.innerHTML = '';
  updatePickedCount();
}

function unionRect(elements: Element[]): { x: number; y: number; width: number; height: number } | null {
  if (!elements.length) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const el of elements) {
    const r = el.getBoundingClientRect();
    minX = Math.min(minX, r.left);
    minY = Math.min(minY, r.top);
    maxX = Math.max(maxX, r.right);
    maxY = Math.max(maxY, r.bottom);
  }
  const w = maxX - minX;
  const h = maxY - minY;
  if (w < 2 || h < 2) return null;
  return { x: minX, y: minY, width: w, height: h };
}

function selectorHintFrom(elements: Element[]): string {
  return elements.map((el) => simpleSelector(el)).filter(Boolean).join(' | ');
}

function detectPfComponents(elements: Element[]): string[] {
  const found = new Set<string>();
  for (const root of elements) {
    const walk = [root, ...Array.from(root.querySelectorAll('*'))];
    for (const el of walk) {
      if (typeof el.className !== 'string') continue;
      const classes = el.className.split(/\s+/);
      for (const cls of classes) {
        const m = cls.match(/^pf-v[56]-c-([a-z][a-z0-9-]*)/);
        if (m) found.add(m[1]);
      }
      if (el.hasAttribute('data-pf-component')) {
        const name = el.getAttribute('data-pf-component')!;
        found.add(name.toLowerCase().replace(/\s+/g, '-'));
      }
    }
    let parent: Element | null = root.parentElement;
    for (let i = 0; i < 5 && parent; i++) {
      if (typeof parent.className === 'string') {
        for (const cls of parent.className.split(/\s+/)) {
          const m = cls.match(/^pf-v[56]-c-([a-z][a-z0-9-]*)/);
          if (m) found.add(m[1]);
        }
      }
      parent = parent.parentElement;
    }
  }
  return [...found].sort();
}

function simpleSelector(el: Element): string {
  if (el.id) return `#${CSS.escape(el.id)}`;
  const parts: string[] = [];
  let e: Element | null = el;
  for (let i = 0; i < 5 && e; i++) {
    let bit = e.tagName.toLowerCase();
    const cl = typeof e.className === 'string' ? e.className.trim().split(/\s+/)[0] : '';
    if (cl) bit += `.${CSS.escape(cl)}`;
    parts.unshift(bit);
    e = e.parentElement;
  }
  return parts.join(' > ');
}

function buildPayload(): CapturePayload {
  const elementRects = picked.map((el) => {
    const r = el.getBoundingClientRect();
    return { x: r.left, y: r.top, width: r.width, height: r.height };
  }).filter((r) => r.width > 1 && r.height > 1);

  const regionRects = drawnRegions.filter((r) => r.width > 2 && r.height > 2);
  const allHighlightRects = [...elementRects, ...regionRects];

  return {
    pageUrl: location.href,
    pageTitle: document.title,
    innerWidth: window.innerWidth,
    innerHeight: window.innerHeight,
    devicePixelRatio: window.devicePixelRatio || 1,
    cropRect: null,
    highlightRects: allHighlightRects,
    selectorHint: picked.length ? selectorHintFrom(picked) : '',
    pfComponents: picked.length ? detectPfComponents(picked) : [],
  };
}

async function sendToPanel() {
  const payload = buildPayload();
  const hint = shadow?.querySelector('.hint') as HTMLElement | null;
  try {
    if (hint) hint.textContent = 'Sending…';
    const res = await chrome.runtime.sendMessage({ type: 'CAPTURE_FROM_PAGE', payload });
    if (hint) hint.textContent = res?.ok ? 'Sent! Check side panel.' : `Send failed: ${JSON.stringify(res)}`;
  } catch (e) {
    if (hint) hint.textContent = `Error: ${e instanceof Error ? e.message : String(e)}`;
  }
}

function showOverlay() {
  ensureHost();
  visible = true;
  if (toolbarEl) toolbarEl.style.display = '';
  if (!mode) setMode('inspect');
  if (shadow?.host) {
    (shadow.host as HTMLElement).style.pointerEvents = 'auto';
  }
}

function enterClickMode() {
  mode = null;
  toolbarEl?.querySelectorAll('button[data-act]').forEach((b) => b.classList.remove('active'));
  toolbarEl?.querySelector('[data-act="clickmode"]')?.classList.add('active');
  if (highlightEl) highlightEl.style.display = 'none';
  if (tooltipEl) tooltipEl.style.display = 'none';
  if (layerEl) {
    layerEl.classList.remove('interactive');
    layerEl.style.pointerEvents = 'none';
  }
}

function hideOverlay() {
  visible = false;
  mode = null;
  clearAll();
  toolbarEl?.querySelectorAll('button[data-act]').forEach((b) => b.classList.remove('active'));
  if (toolbarEl) toolbarEl.style.display = 'none';
  if (layerEl) {
    layerEl.classList.remove('interactive');
    layerEl.style.pointerEvents = 'none';
  }
  if (shadow?.host) {
    (shadow.host as HTMLElement).style.pointerEvents = 'none';
  }
}

chrome.runtime.onMessage.addListener((msg, _s, sendResponse) => {
  if (msg?.type === 'START_OVERLAY') {
    showOverlay();
    sendResponse({ ok: true });
    return true;
  }
  if (msg?.type === 'STOP_OVERLAY') {
    hideOverlay();
    sendResponse({ ok: true });
    return true;
  }
  if (msg?.type === 'SET_MODE' && (msg.mode === 'inspect' || msg.mode === 'region')) {
    showOverlay();
    setMode(msg.mode as OverlayMode);
    sendResponse({ ok: true });
    return true;
  }
  if (msg?.type === 'GET_CAPTURE_PAYLOAD') {
    sendResponse(buildPayload());
    return true;
  }
  return false;
});
