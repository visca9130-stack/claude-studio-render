// Fits <file> to the exact size agreed for the upload (an empty MP4 "free" box fills the rest), then sends it.
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
const t = JSON.parse(fs.readFileSync(`${process.env.RUNNER_TEMP}/ticket.json`, 'utf8'));
const file = process.argv[2];
const spare = t.reviewSize - fs.statSync(file).size;
if (spare < 8) throw new Error('the video is larger than the agreed size');
const head = Buffer.alloc(8);
head.writeUInt32BE(spare, 0);
head.write('free', 4, 'latin1');
fs.appendFileSync(file, head);
fs.truncateSync(file, t.reviewSize);
const args = ['-sS', '--fail', '--retry', '4', '--max-time', '1500', '-X', 'PUT', '-T', file];
for (const [k, v] of Object.entries(t.reviewHeaders)) args.push('-H', `${k}: ${v}`);
execFileSync('curl', [...args, t.reviewUrl], {stdio: 'pipe'});
