// Joins unlocked pieces from <dir> into <dir>/final.mp4 and refuses anything incomplete.
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';

const dir = path.resolve(process.argv[2]);
const run = (cmd, args) => execFileSync(cmd, args, {encoding: 'utf8', maxBuffer: 1 << 26});
const notes = fs.readdirSync(dir).filter((d) => fs.existsSync(path.join(dir, d, 'note.json')))
  .map((d) => ({d: path.join(dir, d), ...JSON.parse(fs.readFileSync(path.join(dir, d, 'note.json'), 'utf8'))}));
if (!notes.length) throw new Error('no pieces');
const {total, fps, width, height} = notes[0];

const lists = {};
for (const [kind, file] of [['picture', 'piece.mp4'], ['sound', 'piece.wav']]) {
  const all = notes.filter((n) => n.kind === kind).sort((a, b) => a.i - b.i);
  if (!all.length || all.length !== all[0].machines) throw new Error(`${kind} pieces missing`);
  let next = 0;
  const used = [];
  for (const n of all) {
    if (n.total !== total || n.fps !== fps || n.width !== width || n.height !== height) throw new Error('pieces do not match');
    if (!n.range) continue;
    if (n.range[0] !== next) throw new Error(`gap in ${kind}`);
    next = n.range[1] + 1;
    used.push(path.join(n.d, file));
  }
  if (next !== total) throw new Error(`${kind} is incomplete`);
  lists[kind] = path.join(dir, `${kind}.txt`);
  fs.writeFileSync(lists[kind], used.map((f) => `file '${f}'`).join('\n'));
}

const final = path.join(dir, 'final.mp4');
run('ffmpeg', ['-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', lists.picture, '-f', 'concat', '-safe', '0', '-i', lists.sound,
  '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '320k', '-ar', '48000', '-movflags', '+faststart', final]);

const {streams} = JSON.parse(run('ffprobe', ['-v', 'error', '-count_packets', '-show_entries',
  'stream=codec_type,width,height,nb_read_packets,duration', '-of', 'json', final]));
const v = streams.find((s) => s.codec_type === 'video');
const a = streams.find((s) => s.codec_type === 'audio');
const seconds = total / fps;
if (Number(v.nb_read_packets) !== total) throw new Error(`frame count ${v.nb_read_packets}, expected ${total}`);
if (v.width !== width || v.height !== height) throw new Error('wrong size');
if (Math.abs(v.duration - seconds) > 1 / fps + 0.001) throw new Error(`picture length ${v.duration}, expected ${seconds}`);
if (Math.abs(a.duration - seconds) > 0.1) throw new Error(`sound length ${a.duration}, expected ${seconds}`);
