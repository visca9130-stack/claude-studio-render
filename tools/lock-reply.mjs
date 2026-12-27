// Locks a file for whoever sealed the ticket, with the one-time public key the ticket carries.
import fs from 'node:fs';
import {lock} from './padlock.mjs';
const [input, output] = process.argv.slice(2);
await lock(input, output, JSON.parse(fs.readFileSync(`${process.env.RUNNER_TEMP}/ticket.json`, 'utf8')).replyKey);
