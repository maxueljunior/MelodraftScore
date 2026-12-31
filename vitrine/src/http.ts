// Cookies, headers and answers.
import type { Env } from './env';

export class Refusal extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    readonly fields?: Record<string, string>,
  ) {
    super(code);
  }
}

export function cookies(request: Request): Map<string, string> {
  const jar = new Map<string, string>();
  for (const pair of (request.headers.get('Cookie') ?? '').split(';')) {
    const at = pair.indexOf('=');
    if (at > 0) jar.set(pair.slice(0, at).trim(), pair.slice(at + 1).trim());
  }
  return jar;
}

export const SESSION = '__Host-s';
export const BROWSER = '__Host-v';
export const OAUTH = '__Host-o';
export const LANGUAGE = '__Host-l';

export const cookie = (name: string, value: string, seconds: number, site: 'Lax' | 'None' = 'Lax'): string =>
  `${name}=${value}; Path=/; Max-Age=${seconds}; Secure; HttpOnly; SameSite=${site}`;

/** The Analytics property, or nothing when it is not one. */
export const analytics = (env: Env): string => (/^G-[A-Z0-9]{4,20}$/.test(env.GA_ID ?? '') ? env.GA_ID! : '');

// Google's addresses are the ones the site allows (landing/scripts/csp.mjs), and nothing is asked of them before the yes.
const csp = (google: boolean) => [
  "default-src 'none'",
  `script-src 'self' https://challenges.cloudflare.com${google ? ' https://www.googletagmanager.com/gtag/js' : ''}`,
  "style-src 'self'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  `connect-src 'self'${google ? ' https://*.google-analytics.com https://www.google.com/g/collect' : ''}`,
  'frame-src https://challenges.cloudflare.com',
  "form-action 'self'",
  "base-uri 'none'",
  "frame-ancestors 'none'",
].join('; ');

export function secure(response: Response, env: Env): Response {
  const out = new Response(response.body, response);
  const set = (name: string, value: string) => {
    if (!out.headers.has(name)) out.headers.set(name, value);
  };
  set('Content-Security-Policy', csp(!!analytics(env)));
  set('Strict-Transport-Security', 'max-age=31536000');
  set('X-Content-Type-Options', 'nosniff');
  set('X-Frame-Options', 'DENY');
  set('Referrer-Policy', 'strict-origin-when-cross-origin');
  set('Cross-Origin-Opener-Policy', 'same-origin');
  set('Cross-Origin-Resource-Policy', 'same-origin');
  set(
    'Permissions-Policy',
    'camera=(), microphone=(), geolocation=(), payment=(), usb=(), publickey-credentials-get=(self), publickey-credentials-create=(self)',
  );
  if (env.INDEX !== '1') set('X-Robots-Tag', 'noindex, nofollow');
  return out;
}

export const page = (body: string, status = 200, headers: Record<string, string> = {}): Response =>
  new Response(body, {
    status,
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'private, no-store', ...headers },
  });

export const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });

export const redirect = (to: string, status = 303): Response =>
  new Response(null, { status, headers: { Location: to, 'Cache-Control': 'no-store' } });

/** What was sent, read only as far as it may go: the size a request says it has is only what it says. */
export async function sent(request: Request, most: number): Promise<Response> {
  const parts: Uint8Array<ArrayBuffer>[] = [];
  let size = 0;
  const over = () => new Refusal(413, 'fields', { photo: 'photo' });
  if (Number(request.headers.get('Content-Length') ?? 0) > most) throw over();
  const reader = request.body?.getReader();
  for (let next = await reader?.read(); next && !next.done; next = await reader!.read()) {
    size += next.value.byteLength;
    if (size > most) {
      await reader!.cancel().catch(() => {});
      throw over();
    }
    parts.push(next.value as Uint8Array<ArrayBuffer>);
  }
  return new Response(new Blob(parts), { headers: { 'Content-Type': request.headers.get('Content-Type') ?? '' } });
}
/** The same as a form; what is not one is refused, and is no fault of ours. */
export const formOf = async (request: Request, most: number): Promise<FormData> => {
  const body = await sent(request, most);
  return body.formData().catch(() => {
    throw new Refusal(400, 'general');
  });
};

/** The browser's address as a kept code can be: an IPv6 house has a whole /64, so only that part counts. */
export function network(request: Request): string {
  const ip = request.headers.get('CF-Connecting-IP') ?? '0.0.0.0';
  if (!ip.includes(':')) return ip;
  const [head = '', tail] = ip.split('::');
  const left = head.split(':').filter(Boolean);
  if (tail !== undefined) {
    const right = tail.split(':').filter(Boolean);
    while (left.length + right.length < 8) left.push('0');
    left.push(...right);
  }
  return left.slice(0, 4).join(':');
}
