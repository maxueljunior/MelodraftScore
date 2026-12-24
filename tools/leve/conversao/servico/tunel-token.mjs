// Item L28: closes the tunnel's token (TUNNEL_TOKEN in ~/.config/notavia/tunel-conversor.env, outside the repository) with
// the server's public key, the one compose-tunel.yml's `key` says in its log. What it prints is TOKEN_BOX: only that server
// opens it, so it may go through the panel and the logs.
//   node tools/leve/conversao/servico/tunel-token.mjs <public key>
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const file = path.join(os.homedir(), '.config', 'notavia', 'tunel-conversor.env');
const token = /^TUNNEL_TOKEN=(\S+)$/m.exec(fs.readFileSync(file, 'utf8'))?.[1];
if (!token || !process.argv[2]) throw new Error(token ? 'say the public key' : `no TUNNEL_TOKEN in ${file}`);
const key = crypto.createPublicKey({ key: Buffer.from(process.argv[2], 'base64'), type: 'spki', format: 'der' });
console.log(crypto.publicEncrypt({ key, oaepHash: 'sha256' }, Buffer.from(token)).toString('base64'));
