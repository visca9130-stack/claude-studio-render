// Sends <file> through the one-time upload link in the ticket. Never prints the link or the video ID.
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';

const CHUNK = 64 * 1024 * 1024; // must be a multiple of 256 KiB

export async function upload(file, url, {chunk = CHUNK, wait = 2000, tries = 8} = {}) {
  const size = fs.statSync(file).size;
  const fd = fs.openSync(file, 'r');
  let at = 0, failures = 0, ask = false;
  try {
    for (;;) {
      let res;
      try {
        if (ask) {
          res = await fetch(url, {method: 'PUT', headers: {'Content-Range': `bytes */${size}`}, redirect: 'manual'});
        } else {
          const body = Buffer.alloc(Math.min(chunk, size - at));
          fs.readSync(fd, body, 0, body.length, at);
          res = await fetch(url, {method: 'PUT', body, redirect: 'manual', headers: {'Content-Type': 'video/mp4', 'Content-Range': `bytes ${at}-${at + body.length - 1}/${size}`}});
        }
      } catch { res = {status: 0}; }
      if (res.status === 200 || res.status === 201) return await res.json();
      if (res.status === 308) {
        const got = res.headers.get('range');
        const now = got ? Number(got.split('-')[1]) + 1 : 0;
        if (now > at) failures = 0;
        else if (!ask && ++failures > tries) throw new Error('upload made no progress');
        at = now;
        ask = false;
        continue;
      }
      if (res.status !== 0 && res.status !== 429 && res.status < 500) throw new Error(`upload refused with status ${res.status}`);
      if (++failures > tries) throw new Error('upload kept failing');
      await new Promise((r) => setTimeout(r, wait * 2 ** Math.min(failures - 1, 5)));
      ask = true; // find out how much arrived before sending more
    }
  } finally {
    fs.closeSync(fd);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const t = JSON.parse(fs.readFileSync(path.join(process.env.RUNNER_TEMP, 'ticket.json'), 'utf8'));
  const video = await upload(process.argv[2], t.uploadUrl);
  if (!video.id) throw new Error('no video came back');
  if (video.snippet?.channelId !== t.channelId) throw new Error('the video arrived, but its channel could not be confirmed');
}
