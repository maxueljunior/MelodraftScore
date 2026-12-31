// The e-mails: reports and new profiles to whoever takes care of the Vitrine, and the code to who signs in.
import { same, sign } from './crypto';
import { DAY, now, type Env } from './env';
import { Refusal } from './http';

/** Never breaks what the person was doing: a report counts even when its e-mail does not go. */
export async function tell(env: Env, subject: string, text: string): Promise<void> {
  if (!env.EMAIL || !env.MAIL_TO || !env.MAIL_FROM) return;
  try {
    await env.EMAIL.send({ from: { email: env.MAIL_FROM, name: 'Vitrine Melodraft' }, to: env.MAIL_TO, subject, text });
  } catch (error) {
    console.error('mail', error instanceof Error ? error.message : 'failed');
  }
}

export async function sendCode(env: Env, to: string, subject: string, text: string): Promise<void> {
  const answer = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: `Vitrine Melodraft <${env.MAIL_FROM}>`, to: [to], subject, text }),
  });
  if (!answer.ok) throw new Refusal(503, 'mail');
}

const signature = (env: Env, profile: string, expires: number) => sign(env.SECRET, `decide:${profile}:${expires}`);

export async function decisionLink(env: Env, profile: string): Promise<string> {
  const expires = now() + 60 * DAY;
  return `${env.ORIGIN}/decidir?p=${profile}&e=${expires}&s=${await signature(env, profile, expires)}`;
}

export async function decisionAllowed(env: Env, query: URLSearchParams | FormData): Promise<string> {
  const profile = String(query.get('p') ?? '');
  const expires = Number(query.get('e'));
  if (!profile || !(expires > now()) || !same(String(query.get('s') ?? ''), await signature(env, profile, expires)))
    throw new Refusal(403, 'link_old');
  return profile;
}
