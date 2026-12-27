// node render.mjs picture|sound <index> : renders this machine's share into $RUNNER_TEMP/out, with a note saying what it is.
import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';

export function share(total, fps, kind, machines, i) {
  // Sound is cut on whole seconds so every piece holds an exact number of samples.
  const step = kind === 'sound' ? fps : 1;
  const units = Math.ceil(total / step);
  const from = Math.floor((i * units) / machines) * step;
  const to = Math.min(total, Math.floor(((i + 1) * units) / machines) * step) - 1;
  return to >= from ? [from, to] : null;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [kind, index] = process.argv.slice(2);
  const i = Number(index);
  const T = process.env.RUNNER_TEMP;
  const t = JSON.parse(fs.readFileSync(path.join(T, 'ticket.json'), 'utf8'));
  const root = path.resolve('content');
  const need = createRequire(path.join(root, 'package.json'));
  const {bundle} = need('@remotion/bundler');
  const {renderMedia, selectComposition} = need('@remotion/renderer');
  const inputProps = t.props ?? {};
  const serveUrl = await bundle({entryPoint: path.join(root, 'src/index.ts'), publicDir: path.join(root, 'public'), rootDir: root});
  const composition = await selectComposition({serveUrl, id: t.episode, inputProps, logLevel: 'error'});
  const {durationInFrames: total, fps} = composition;
  if (!Number.isInteger(fps)) throw new Error('fps must be a whole number');
  const scale = t.scale ?? 2;
  const out = path.join(T, 'out');
  fs.mkdirSync(out, {recursive: true});
  const range = share(total, fps, kind, t[kind], i);
  const note = {kind, i, machines: t[kind], total, fps, width: composition.width * scale, height: composition.height * scale, range};
  if (range) {
    const common = {composition, serveUrl, inputProps, frameRange: range, timeoutInMilliseconds: 120000, logLevel: 'error', concurrency: '100%'};
    if (kind === 'picture') await renderMedia({...common, codec: 'h264', crf: t.crf ?? 20, scale, muted: true, colorSpace: 'bt709', outputLocation: path.join(out, 'piece.mp4')});
    else await renderMedia({...common, codec: 'wav', outputLocation: path.join(out, 'piece.wav')});
  }
  fs.writeFileSync(path.join(out, 'note.json'), JSON.stringify(note));
}
