// Item L23b: who is asking. The service sits behind Coolify's Traefik, and Traefik behind Cloudflare. Traefik puts the
// address it saw at the end of X-Forwarded-For; when that address is Cloudflare's, the person's address is the one
// Cloudflare gives in CF-Connecting-IP. Anything else did not come through Cloudflare, and the header could be made up.
//
// The address is kept only as a keyed hash, in memory, for the limits per address and per day (no log, no disk); the key
// is new at each start. An IPv6 address counts by its /64, which one person usually has whole.
import { createHmac, randomBytes } from 'node:crypto';
import net from 'node:net';

// https://www.cloudflare.com/ips-v4/ and ips-v6/, read on 2026-12-20.
export const CLOUDFLARE_V4 = ['173.245.48.0/20', '103.21.244.0/22', '103.22.200.0/22', '103.31.4.0/22', '141.101.64.0/18',
    '108.162.192.0/18', '190.93.240.0/20', '188.114.96.0/20', '197.234.240.0/22', '198.41.128.0/17', '162.158.0.0/15',
    '104.16.0.0/13', '104.24.0.0/14', '172.64.0.0/13', '131.0.72.0/22'];
export const CLOUDFLARE_V6 = ['2400:cb00::/32', '2606:4700::/32', '2803:f800::/32', '2405:b500::/32', '2405:8100::/32',
    '2a06:98c0::/29', '2c0f:f248::/32'];

function blockList(v4, v6) {
    const list = new net.BlockList();
    for (const c of v4) { const [a, p] = c.split('/'); list.addSubnet(a, Number(p), 'ipv4'); }
    for (const c of v6) { const [a, p] = c.split('/'); list.addSubnet(a, Number(p), 'ipv6'); }
    return list;
}
const cloudflare = blockList(CLOUDFLARE_V4, CLOUDFLARE_V6);
// Loopback and the private networks (Docker's, where Traefik is).
const inside = blockList(['127.0.0.0/8', '10.0.0.0/8', '172.16.0.0/12', '192.168.0.0/16'], ['::1/128', 'fc00::/7']);

export function plain(address) {
    if (!address) return '';
    const a = String(address).trim();
    return a.startsWith('::ffff:') && net.isIPv4(a.slice(7)) ? a.slice(7) : a;
}

function has(list, address) {
    const type = net.isIPv4(address) ? 'ipv4' : net.isIPv6(address) ? 'ipv6' : null;
    return type ? list.check(address, type) : false;
}

export const isCloudflare = address => has(cloudflare, plain(address));

// { address, viaCloudflare, local }: local is a request made inside the container (Coolify's health check).
//
// Item L28: tunnel, when Cloudflare Tunnel's program (cloudflared) brings the requests from inside the server. The
// service's port is not published there, so only cloudflared, on their own Docker network, reaches it, and Cloudflare
// writes CF-Connecting-IP itself (one sent by a visitor never gets here). X-Forwarded-For says nothing then.
export function clientAddress(socketAddress, headers, tunnel = false) {
    const socket = plain(socketAddress);
    if (tunnel) {
        const given = plain(headers['cf-connecting-ip']);
        const via = has(inside, socket) && net.isIP(given) > 0;
        return { address: via ? given : socket, viaCloudflare: via, local: !via && has(inside, socket) };
    }
    const forwarded = String(headers['x-forwarded-for'] || '').split(',').map(plain).filter(Boolean);
    const behindProxy = has(inside, socket) && forwarded.length > 0;
    const peer = behindProxy ? forwarded[forwarded.length - 1] : socket;
    const local = !behindProxy && has(inside, socket);
    const given = plain(headers['cf-connecting-ip']);
    if (isCloudflare(peer) && net.isIP(given)) return { address: given, viaCloudflare: true, local: false };
    return { address: peer, viaCloudflare: false, local };
}

// The part of the address that counts as one person: the whole IPv4, the /64 of an IPv6.
export function addressPrefix(address) {
    const a = plain(address);
    if (!net.isIPv6(a)) return a;
    let s = a.split('%')[0];
    const v4 = /(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(s);
    if (v4) s = s.slice(0, -v4[0].length) + ((v4[1] << 8) | v4[2]).toString(16) + ':' + ((v4[3] << 8) | v4[4]).toString(16);
    const [h, t] = s.includes('::') ? s.split('::') : [s, null];
    const head = h ? h.split(':') : [];
    const tail = t ? t.split(':') : [];
    const groups = [...head, ...(t === null ? [] : Array(8 - head.length - tail.length).fill('0')), ...tail];
    return groups.slice(0, 4).map(g => parseInt(g, 16).toString(16)).join(':') + '::/64';
}

export function addressKeyer(secret = randomBytes(32)) {
    return address => createHmac('sha256', secret).update(addressPrefix(address)).digest('base64url').slice(0, 22);
}

// Item L28: the same for the number the app sends for its device (leve/src/deviceId.ts); null for anything else.
export function deviceKeyer(secret = randomBytes(32)) {
    return id => (/^[A-Za-z0-9_-]{16,64}$/.test(id ?? '') ? createHmac('sha256', secret).update('device ' + id).digest('base64url').slice(0, 22) : null);
}
