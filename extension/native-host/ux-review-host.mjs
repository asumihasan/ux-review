#!/usr/bin/env node
/**
 * Chrome Native Messaging host for UX Review extension.
 * Receives a JSON message from the extension (via stdin, length-prefixed)
 * and writes finding files to ~/ux-review-outbox/<id>/.
 *
 * Protocol: 4-byte LE length prefix → JSON → response with same prefix.
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const OUTBOX = process.env.UX_REVIEW_OUTBOX || path.join(os.homedir(), 'ux-review-outbox');

function readMessage() {
  return new Promise((resolve, reject) => {
    const header = Buffer.alloc(4);
    let headerRead = 0;

    function onReadable() {
      while (headerRead < 4) {
        const chunk = process.stdin.read(4 - headerRead);
        if (!chunk) return;
        chunk.copy(header, headerRead);
        headerRead += chunk.length;
      }
      const len = header.readUInt32LE(0);
      if (len === 0 || len > 50 * 1024 * 1024) {
        reject(new Error(`Bad message length: ${len}`));
        return;
      }
      const parts = [];
      let remaining = len;
      function readBody() {
        while (remaining > 0) {
          const chunk = process.stdin.read(remaining);
          if (!chunk) return;
          parts.push(chunk);
          remaining -= chunk.length;
        }
        process.stdin.removeListener('readable', readBody);
        const body = Buffer.concat(parts).toString('utf8');
        try {
          resolve(JSON.parse(body));
        } catch (e) {
          reject(e);
        }
      }
      process.stdin.removeListener('readable', onReadable);
      process.stdin.on('readable', readBody);
      readBody();
    }

    process.stdin.on('readable', onReadable);
    process.stdin.once('end', () => reject(new Error('stdin closed')));
  });
}

function sendMessage(obj) {
  const json = JSON.stringify(obj);
  const buf = Buffer.from(json, 'utf8');
  const header = Buffer.alloc(4);
  header.writeUInt32LE(buf.length, 0);
  process.stdout.write(header);
  process.stdout.write(buf);
}

async function handleMessage(msg) {
  if (msg.type !== 'WRITE_FINDING') {
    return { ok: false, error: 'Unknown message type' };
  }

  const finding = msg.finding;
  if (!finding?.id) {
    return { ok: false, error: 'Missing finding.id' };
  }

  const dir = path.join(OUTBOX, finding.id);
  fs.mkdirSync(dir, { recursive: true });

  const screenshots = finding.screenshots || [];
  const pngPaths = [];
  for (let i = 0; i < screenshots.length; i++) {
    const dataUrl = screenshots[i];
    const match = dataUrl.match(/^data:image\/\w+;base64,(.+)$/);
    if (!match) continue;
    const pngPath = path.join(dir, `screenshot-${i + 1}.png`);
    fs.writeFileSync(pngPath, Buffer.from(match[1], 'base64'));
    pngPaths.push(pngPath);
  }

  const cleanFinding = { ...finding };
  delete cleanFinding.screenshots;
  delete cleanFinding.diff;
  if (msg.projectKey) cleanFinding.projectKey = msg.projectKey;
  if (msg.issueTypeName) cleanFinding.issueTypeName = msg.issueTypeName;

  const jsonPath = path.join(dir, 'finding.json');
  fs.writeFileSync(jsonPath, JSON.stringify(cleanFinding, null, 2));

  return { ok: true, dir, pngCount: pngPaths.length };
}

try {
  const msg = await readMessage();
  const result = await handleMessage(msg);
  sendMessage(result);
} catch (e) {
  sendMessage({ ok: false, error: e.message });
}
