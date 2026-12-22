// Item L23u of docs/LEVE.md: a certificate made here, in memory, for a server of the tests that has to answer at an https
// address of the app's (leveConvert.spec.ts plays https://converter.melodraft.com on this computer). Nothing signs it but
// itself, so only a browser told to ignore certificate errors takes it. No openssl: the few fields it needs, in DER.
import { generateKeyPairSync, randomBytes, sign } from 'node:crypto';

const der = (tag: number, ...parts: Buffer[]): Buffer => {
  const body = Buffer.concat(parts);
  const size = body.length < 128 ? Buffer.from([body.length]) : Buffer.from([0x82, body.length >> 8, body.length & 255]);
  return Buffer.concat([Buffer.from([tag]), size, body]);
};
const seq = (...parts: Buffer[]) => der(0x30, ...parts);
const oid = (...bytes: number[]) => der(0x06, Buffer.from(bytes));

export function localCert(host: string): { key: string; cert: string } {
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const algorithm = seq(oid(0x2a, 0x86, 0x48, 0xce, 0x3d, 0x04, 0x03, 0x02)); // ecdsa-with-SHA256
  const name = seq(der(0x31, seq(oid(0x55, 0x04, 0x03), der(0x0c, Buffer.from(host)))));
  const time = (days: number) => der(0x17, Buffer.from(new Date(Date.now() + days * 864e5).toISOString().replace(/^..|[-:T]|\..*$/g, '') + 'Z'));
  const altName = seq(oid(0x55, 0x1d, 0x11), der(0x04, seq(der(0x82, Buffer.from(host)))));
  const body = seq(
    der(0xa0, der(0x02, Buffer.from([2]))),
    der(0x02, Buffer.concat([Buffer.from([1]), randomBytes(8)])),
    algorithm, name, seq(time(-1), time(30)), name,
    publicKey.export({ type: 'spki', format: 'der' }),
    der(0xa3, seq(altName)),
  );
  const whole = seq(body, algorithm, der(0x03, Buffer.from([0]), sign('sha256', body, privateKey)));
  return {
    key: privateKey.export({ type: 'pkcs8', format: 'pem' }) as string,
    cert: `-----BEGIN CERTIFICATE-----\n${whole.toString('base64').replace(/.{64}/g, '$&\n')}\n-----END CERTIFICATE-----\n`,
  };
}
