// Fits <file> to the exact size agreed for the upload (an empty MP4 "free" box fills the rest), then sends it.
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
const t = JSON.parse(fs.readFileSync(`${process.env.RUNNER_TEMP}/ticket.json`, 'utf8'));
const file = process.argv[2];
const link = t[process.argv[3] ?? 'reviewUrl'];
const spare = t.reviewSize - fs.statSync(file).size;
if (spare < 8) throw new Error('the video is larger than the agreed size');
const head = Buffer.alloc(8);
head.writeUInt32BE(spare, 0);
head.write('free', 4, 'latin1');
fs.appendFileSync(file, head);
fs.truncateSync(file, t.reviewSize);
// Google's resumable upload: open a session, then send the whole file, again from the start if it breaks.
const curl = (...a) => execFileSync('curl', ['-sS', '--fail', '--connect-timeout', '30', ...a], {encoding: 'utf8', stdio: 'pipe'});
let error;
for (let n = 0; n < 4; n++) {
  try {
    const answer = curl('-m', '60', '-o', '/dev/null', '-D', '-', '-X', 'POST', '-H', 'x-goog-resumable: start', '-H', 'x-upload-content-type: video/mp4',
      '-H', `x-upload-content-length: ${t.reviewSize}`, '-H', 'Content-Length: 0', link);
    const session = /^location:\s*(\S+)/im.exec(answer)?.[1];
    if (!session) throw new Error('no upload session');
    curl('-m', '900', '-o', '/dev/null', '-T', file, session);
    process.exit(0);
  } catch (e) { error = e; }
}
throw error;
