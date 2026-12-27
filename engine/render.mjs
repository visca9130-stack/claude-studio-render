// The split render, using HyperFrames' distributed primitives.
//   plan            workspace -> $RUNNER_TEMP/plan (sealed afterwards)
//   chunk <i>       one machine's share -> $RUNNER_TEMP/chunk.mp4
//   join <dir>      all chunks -> $RUNNER_TEMP/final.mp4, refusing anything incomplete
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {assembleV2, planV2, readPlanV2Manifest, renderChunkV2} from '@hyperframes/producer/distributed';

const T = process.env.RUNNER_TEMP;
const [cmd, arg] = process.argv.slice(2);
const job = JSON.parse(fs.readFileSync(path.join(T, 'plan/job.json'), 'utf8'));
const planDir = path.join(T, 'plan/hyperframes');

if (cmd === 'plan') {
  const t = JSON.parse(fs.readFileSync(path.join(T, 'ticket.json'), 'utf8'));
  const {width, height, fps} = job;
  const shape = width === height ? 'square' : width > height ? 'landscape' : 'portrait';
  const plan = await planV2(job.workspace, {
    fps, width, height, format: 'mp4', codec: 'h264', quality: t.quality ?? 'high', maxParallelChunks: t.machines, runtimeCap: 'none',
    ...(t.resolution === '4k' && {outputResolution: `${shape}-4k`}),
  }, planDir);
  fs.appendFileSync(process.env.GITHUB_OUTPUT, `chunks=${JSON.stringify([...Array(plan.chunkCount).keys()])}\n`);
} else if (cmd === 'chunk') {
  await renderChunkV2(planDir, Number(arg), path.join(T, 'chunk.mp4'));
} else if (cmd === 'join') {
  const {chunkCount, totalFrames} = readPlanV2Manifest(planDir);
  const chunks = [...Array(chunkCount).keys()].map((i) => path.join(arg, `chunk-${i}`));
  const missing = chunks.filter((f) => !fs.existsSync(f)).length;
  if (missing) throw new Error(`${missing} of ${chunkCount} chunks are missing`);
  const final = path.join(T, 'final.mp4');
  await assembleV2(planDir, chunks, final);
  const {streams} = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-count_packets', '-show_entries',
    'stream=codec_type,width,height,nb_read_packets,duration', '-of', 'json', final], {encoding: 'utf8'}));
  const v = streams.find((s) => s.codec_type === 'video');
  const a = streams.find((s) => s.codec_type === 'audio');
  const seconds = totalFrames / job.fps;
  if (Number(v.nb_read_packets) !== totalFrames) throw new Error(`frame count ${v.nb_read_packets}, expected ${totalFrames}`);
  if (Math.abs(v.duration - seconds) > 1.5 / job.fps) throw new Error(`picture length ${v.duration}, expected ${seconds}`);
  if (a && Math.abs(a.duration - seconds) > 0.15) throw new Error(`sound length ${a.duration}, expected ${seconds}`);
  fs.writeFileSync(path.join(T, 'facts.json'), JSON.stringify({chunkCount, totalFrames, width: v.width, height: v.height, seconds: v.duration, sound: a?.duration}));
} else throw new Error('unknown command');
