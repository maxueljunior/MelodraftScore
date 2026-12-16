// Item L7i: a certificate of this computer's own, so an iPhone on the same network opens the light version on https
// (Safari gives the AudioWorklet, the clipboard and Cache Storage only to a secure page). Made with openssl (Git for
// Windows has one), kept in .cache/leve/https/ (out of Git):
// - ca.crt / ca.key: "Notavia local" (the project's old name, kept: the iPhone already trusts it under this name), an
//   authority made once on this computer. The iPhone installs ca.crt and trusts
//   it (Settings > General > About > Certificate Trust Settings); its key never leaves the computer.
// - server.crt / server.key: this computer's addresses on the network (and localhost), signed by it; made again when
//   the addresses change. As iOS asks: RSA 2048, SHA-256, the addresses in subjectAltName, serverAuth, under 398 days.
//   node tools/leve/https-cert.mjs     makes them if needed and prints the addresses
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cacheDir } from './engine.mjs';

const dir = join(cacheDir, 'https');

/** openssl: on the PATH, or Git for Windows' own. */
function openssl() {
  const candidates = ['openssl'];
  if (process.platform === 'win32') {
    for (const root of [process.env.ProgramFiles, process.env['ProgramFiles(x86)'], process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA, 'Programs')]) {
      if (!root) continue;
      candidates.push(join(root, 'Git', 'usr', 'bin', 'openssl.exe'), join(root, 'Git', 'mingw64', 'bin', 'openssl.exe'));
    }
  }
  for (const command of candidates) {
    try {
      execFileSync(command, ['version'], { stdio: 'ignore' });
      return command;
    } catch {
      // the next one
    }
  }
  throw new Error('openssl not found: install Git for Windows (it brings one) or put openssl on the PATH');
}

/** This computer's IPv4 addresses on its networks (not the link-local 169.254 ones), the home network's first. */
export function lanAddresses() {
  const found = [];
  for (const [name, list] of Object.entries(networkInterfaces())) {
    for (const address of list ?? []) {
      if (address.family !== 'IPv4' || address.internal || address.address.startsWith('169.254.')) continue;
      found.push({ name, address: address.address });
    }
  }
  // 192.168.x.x and 10.x.x.x first (a home Wi-Fi); virtual switches (172.16-31, "vEthernet") last
  const rank = ({ name, address }) => (/^(192\.168|10)\./.test(address) ? 0 : /vEthernet|WSL|Docker|VirtualBox|VMware/i.test(name) ? 2 : 1);
  return found.sort((a, b) => rank(a) - rank(b));
}

/** The certificate for this computer's addresses now: { key, cert, ca (the file to install), addresses }. */
export function httpsCert() {
  mkdirSync(dir, { recursive: true });
  const file = (name) => join(dir, name).replaceAll('\\', '/');
  const tool = openssl();
  const run = (...args) => execFileSync(tool, args, { stdio: ['ignore', 'ignore', 'pipe'] });
  if (!existsSync(file('ca.crt')) || !existsSync(file('ca.key'))) {
    writeFileSync(
      file('ca.cnf'),
      [
        '[req]',
        'distinguished_name = dn',
        'prompt = no',
        'x509_extensions = ext',
        '[dn]',
        'CN = Notavia local',
        'O = Notavia (this computer only)',
        '[ext]',
        'basicConstraints = critical, CA:TRUE, pathlen:0',
        'keyUsage = critical, keyCertSign, cRLSign',
        'subjectKeyIdentifier = hash',
        '',
      ].join('\n'),
    );
    run('req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-sha256', '-days', '3650', '-keyout', file('ca.key'), '-out', file('ca.crt'), '-config', file('ca.cnf'));
  }
  const addresses = lanAddresses().map(({ address }) => address);
  const names = ['localhost', ...addresses, '127.0.0.1'];
  const wanted = names.join(',');
  if (!existsSync(file('server.crt')) || !existsSync(file('server.key')) || (existsSync(file('server.names')) ? readFileSync(file('server.names'), 'utf8') : '') !== wanted) {
    writeFileSync(
      file('server.cnf'),
      [
        '[req]',
        'distinguished_name = dn',
        'prompt = no',
        '[dn]',
        `CN = ${addresses[0] ?? 'localhost'}`,
        '[ext]',
        'basicConstraints = critical, CA:FALSE',
        'keyUsage = critical, digitalSignature, keyEncipherment',
        'extendedKeyUsage = serverAuth',
        `subjectAltName = ${names.map((name) => (/^[\d.]+$/.test(name) ? `IP:${name}` : `DNS:${name}`)).join(', ')}`,
        'authorityKeyIdentifier = keyid',
        '',
      ].join('\n'),
    );
    run('req', '-new', '-newkey', 'rsa:2048', '-nodes', '-sha256', '-keyout', file('server.key'), '-out', file('server.csr'), '-config', file('server.cnf'));
    run(
      'x509', '-req', '-in', file('server.csr'), '-CA', file('ca.crt'), '-CAkey', file('ca.key'), '-CAcreateserial', '-days', '397', '-sha256',
      '-extfile', file('server.cnf'), '-extensions', 'ext', '-out', file('server.crt'),
    );
    writeFileSync(file('server.names'), wanted);
  }
  return { key: readFileSync(file('server.key')), cert: readFileSync(file('server.crt')), ca: readFileSync(file('ca.crt')), addresses };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { addresses } = httpsCert();
  console.log(`certificate in ${dir}, for: ${['localhost', ...addresses].join(', ')}`);
}
