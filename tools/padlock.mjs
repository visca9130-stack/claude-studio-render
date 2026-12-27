// The padlock. Anyone can lock with padlock.pub.pem; only the private half (a GitHub Secret) unlocks.
//   node padlock.mjs lock <in> <out>
//   node padlock.mjs unlock <in> <out>        needs PADLOCK_PRIVATE_KEY
//   node padlock.mjs ticket <note.json>       prints a sealed ticket
// File layout: "PAD1" | key length (2 bytes) | RSA-OAEP sealed AES key | 12-byte IV | AES-256-GCM data | 16-byte tag
import crypto from 'node:crypto';
import fs from 'node:fs';
import {pipeline} from 'node:stream/promises';
import {fileURLToPath} from 'node:url';

const MAGIC = Buffer.from('PAD1');
const oaep = (key) => ({key, padding: crypto.constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256'});
const publicKey = () => fs.readFileSync(new URL('../padlock.pub.pem', import.meta.url));

export async function lock(input, output, pub = publicKey()) {
  const key = crypto.randomBytes(32);
  const iv = crypto.randomBytes(12);
  const sealed = crypto.publicEncrypt(oaep(pub), key);
  const len = Buffer.alloc(2);
  len.writeUInt16BE(sealed.length);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  fs.writeFileSync(output, Buffer.concat([MAGIC, len, sealed, iv]));
  await pipeline(fs.createReadStream(input), cipher, fs.createWriteStream(output, {flags: 'a'}));
  fs.appendFileSync(output, cipher.getAuthTag());
}

export async function unlock(input, output, priv = process.env.PADLOCK_PRIVATE_KEY) {
  const size = fs.statSync(input).size;
  const fd = fs.openSync(input, 'r');
  const read = (length, position) => {
    const b = Buffer.alloc(length);
    if (fs.readSync(fd, b, 0, length, position) !== length) throw new Error('locked file is too short');
    return b;
  };
  let start, key, iv, tag;
  try {
    if (!read(4, 0).equals(MAGIC)) throw new Error('not a locked file');
    const n = read(2, 4).readUInt16BE();
    key = crypto.privateDecrypt(oaep(priv), read(n, 6));
    iv = read(12, 6 + n);
    start = 18 + n;
    if (size < start + 16) throw new Error('locked file is too short');
    tag = read(16, size - 16);
  } finally {
    fs.closeSync(fd);
  }
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv).setAuthTag(tag);
  const partial = `${output}.partial`;
  try {
    if (size - 16 > start) {
      await pipeline(fs.createReadStream(input, {start, end: size - 17}), decipher, fs.createWriteStream(partial, {mode: 0o600}));
    } else {
      fs.writeFileSync(partial, decipher.final());
    }
    fs.renameSync(partial, output); // only appears once the tag has been checked
  } catch (e) {
    fs.rmSync(partial, {force: true});
    throw e;
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [cmd, a, b] = process.argv.slice(2);
  if (cmd === 'lock') await lock(a, b);
  else if (cmd === 'unlock') await unlock(a, b);
  else if (cmd === 'ticket') {
    JSON.parse(fs.readFileSync(a, 'utf8'));
    const tmp = `${a}.locked`;
    await lock(a, tmp);
    process.stdout.write(fs.readFileSync(tmp).toString('base64'));
    fs.rmSync(tmp);
  } else {
    console.error('usage: padlock.mjs lock|unlock <in> <out> | ticket <note.json>');
    process.exit(2);
  }
}
