// How many times something may happen in a while, and Cloudflare's own check for when it is too many.
import { sign } from './crypto';
import { now, type Env } from './env';
import { network, Refusal } from './http';

/** Counts one more and says how many there were in the period. */
export async function count(env: Env, key: string, seconds: number): Promise<number> {
  const time = now();
  const row = await env.DB.prepare(
    `INSERT INTO limits (key, count, until) VALUES (?1, 1, ?2)
     ON CONFLICT (key) DO UPDATE SET
       count = CASE WHEN until < ?3 THEN 1 ELSE count + 1 END,
       until = CASE WHEN until < ?3 THEN ?2 ELSE until END
     RETURNING count`,
  )
    .bind(key, time + seconds, time)
    .first<{ count: number }>();
  return row?.count ?? 1;
}

export async function limit(env: Env, key: string, max: number, seconds: number): Promise<void> {
  if ((await count(env, key, seconds)) > max) throw new Refusal(429, 'slow_down');
}

/** The connection as a code: the address itself is never written down. */
export const connection = async (env: Env, request: Request): Promise<string> =>
  (await sign(env.SECRET, `ip:${network(request)}`)).slice(0, 22);

export async function human(env: Env, request: Request, token: unknown): Promise<boolean> {
  if (!env.TURNSTILE_SECRET) return true;
  if (typeof token !== 'string' || !token || token.length > 2048) return false;
  const answer = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ secret: env.TURNSTILE_SECRET, response: token, remoteip: request.headers.get('CF-Connecting-IP') ?? undefined }),
  });
  if (!answer.ok) return false;
  const result = (await answer.json()) as { success?: boolean; hostname?: string };
  return result.success === true && result.hostname === new URL(env.ORIGIN).hostname;
}
