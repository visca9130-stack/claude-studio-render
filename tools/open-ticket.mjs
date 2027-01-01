// Opens the sealed ticket into $RUNNER_TEMP/ticket.json and hides its private values from the log.
import fs from 'node:fs';
import path from 'node:path';
import {unlock} from './padlock.mjs';

const T = process.env.RUNNER_TEMP;
const kind = process.argv[2];
const sealed = path.join(T, 'ticket.locked');
const out = path.join(T, 'ticket.json');
fs.writeFileSync(sealed, Buffer.from(process.env.TICKET, 'base64'));
let t;
try {
  await unlock(sealed, out);
  t = JSON.parse(fs.readFileSync(out, 'utf8'));
} catch {
  console.log('ticket rejected: it could not be opened');
  process.exit(1);
}
fs.rmSync(sealed);
for (const v of [t.repo, t.repo?.split('/')[1], t.episode, t.uploadUrl, t.reviewUrl, t.voiceUrl, t.sourceUrl, t.channelId]) if (v) console.log(`::add-mask::${v}`);

const reject = (why) => { console.log(`ticket rejected: ${why}`); process.exit(1); };
if (t.replyKey && !/^-----BEGIN PUBLIC KEY-----/.test(t.replyKey)) reject('reply key');
const count = (v, max) => Number.isInteger(v) && v >= 1 && v <= max;
if (t.kind !== kind) reject('wrong kind');
if (kind === 'render') {
  if (!/^[\w.-]+\/[\w.-]+$/.test(t.repo ?? '') || !/^[\w-]+$/.test(t.episode ?? '')) reject('repo or episode');
  t.ref ??= 'main';
  if (!/^[\w][\w./-]*$/.test(t.ref)) reject('ref');
  t.machines ??= 19;
  t.resolution ??= '4k';
  if (!count(t.machines, 20)) reject('machine count');
  if (t.voiceRun !== undefined && !count(t.voiceRun, Number.MAX_SAFE_INTEGER)) reject('voice run');
  if (!['4k', 'native'].includes(t.resolution)) reject('resolution');
  if (!['draft', 'standard', 'high', undefined].includes(t.quality)) reject('quality');
} else if (kind === 'voice') {
  if (!/^[\w.-]+\/[\w.-]+$/.test(t.repo ?? '') || !/^[\w-]+$/.test(t.episode ?? '')) reject('repo or episode');
  t.ref ??= 'main';
  if (!/^[\w][\w./-]*$/.test(t.ref)) reject('ref');
  if (t.first !== undefined && !count(t.first, 200)) reject('line count');
  if (t.from !== undefined && t.from !== 0 && !count(t.from, 200)) reject('first line');
  if (!['clone', 'blend', undefined].includes(t.style)) reject('style');
} else if (kind === 'preview') {
  for (const link of [t.sourceUrl, t.reviewUrl]) {
    const u = new URL(link);
    if (u.protocol !== 'https:' || u.hostname !== 'storage.googleapis.com') reject('link');
  }
  if (!count(t.reviewSize, 299e6)) reject('review size');
  if (!['light', 'phone', undefined].includes(t.size)) reject('size');
} else {
  if (!count(t.renderRun, Number.MAX_SAFE_INTEGER)) reject('render run');
  if ([t.test, t.uploadUrl, t.reviewUrl].filter(Boolean).length !== 1) reject('needs one of an upload link, a review link or test mode');
  if (t.voiceUrl && !t.reviewUrl) reject('voice link without a review link');
  if (t.reviewUrl) {
    for (const link of [t.reviewUrl, t.voiceUrl].filter(Boolean)) {
      const u = new URL(link);
      if (u.protocol !== 'https:' || u.hostname !== 'storage.googleapis.com') reject('review link');
    }
    if (!count(t.reviewSize, 299e6)) reject('review size');
  }
  if (t.uploadUrl) {
    const u = new URL(t.uploadUrl);
    if (u.protocol !== 'https:' || !/(^|\.)googleapis\.com$/.test(u.hostname) || !u.pathname.startsWith('/upload/youtube/')) reject('upload link');
    if (!t.channelId) reject('channel');
  }
}
fs.writeFileSync(out, JSON.stringify(t));
console.log('ticket opened');
