// Item L84c of docs/LEVE.md: Google Drive and OneDrive without a browser's window: which services show, the names of the files,
// the two services' requests and every answer that can go wrong, and the page Microsoft's window comes back to.
// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { handBack } from '../../leve/src/cloudBack';
import { cloudIds, cloudNames, setUsedCloud, usedClouds } from '../../leve/src/cloudConfig';
import { GoogleDrive } from '../../leve/src/cloudGoogle';
import { OneDrive } from '../../leve/src/cloudMicrosoft';
import { CloudError, DAY_MS, NO_LEAVE, dropLeave, freeName, keepLeave, keptLeave, safeName, type CloudPlace, type CloudService } from '../../leve/src/cloudShared';
import { CLOUD_TEXTS } from '../../leve/src/cloudTexts';

const none = { google: { client: '', key: '', project: '' }, microsoft: { client: '' } };
const all = { google: { client: 'a', key: 'b', project: '1' }, microsoft: { client: 'c' } };
const give = (ids: object | undefined) => Object.assign(globalThis, { leveCloudIds: ids });

interface Asked {
  method: string;
  url: string;
  headers: Record<string, string>;
  body: BodyInit | null | undefined;
}
let asked: Asked[] = [];
/** Answers each request with the first rule that fits it */
type Rule = [string | RegExp, (request: Asked) => Response | 'cut'];
function serve(...rules: Rule[]): void {
  asked = [];
  vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
    const request = { method: init.method ?? 'GET', url, headers: { ...(init.headers as Record<string, string>) }, body: init.body };
    asked.push(request);
    const rule = rules.find(([match]) => `${request.method} ${url}`.match(match));
    if (!rule) throw new Error(`not expected: ${request.method} ${url}`);
    const answer = rule[1](request);
    if (answer === 'cut') throw new TypeError('Failed to fetch');
    return answer;
  });
}
const json = (body: object, status = 200, headers: Record<string, string> = {}) => new Response(JSON.stringify(body), { status, headers });
const kind = async (work: Promise<unknown>) => {
  const error = await work.then(
    () => null,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(CloudError);
  return (error as CloudError).kind;
};
/** A service that has leave already */
function allowed<T extends CloudService>(service: T): T {
  return Object.assign(service, { token: 'SECRET', until: Date.now() + 3_600_000 });
}
const bytes = (size: number) => new Uint8Array(size).fill(7);

beforeEach(() => give(all));
afterEach(() => {
  give(undefined);
  localStorage.clear();
  vi.unstubAllGlobals();
  sessionStorage.clear();
  vi.useRealTimers();
});

describe('which services show', () => {
  it('only those with all of their ids', () => {
    expect(cloudNames(none)).toEqual([]);
    expect(cloudNames(all)).toEqual(['google', 'microsoft']);
    expect(cloudNames({ ...all, google: { ...all.google, project: ' ' } })).toEqual(['microsoft']);
  });
  it('and everyone sees both, with the ids of the app (item L84d)', () => {
    give(undefined);
    expect(cloudNames()).toEqual(['google', 'microsoft']);
    expect(cloudIds().google.key).toHaveLength(39);
    expect(cloudIds().google.client.startsWith(`${cloudIds().google.project}-`)).toBe(true);
  });
  it('remembers which were used, and nothing else', () => {
    setUsedCloud('microsoft', true);
    setUsedCloud('google', true);
    expect({ ...localStorage }).toEqual({ 'leve.cloud': 'microsoft google' });
    expect(usedClouds()).toEqual(['google', 'microsoft']);
    setUsedCloud('google', false);
    expect(usedClouds()).toEqual(['microsoft']);
    give(none);
    expect(usedClouds()).toEqual([]);
    give(all);
    setUsedCloud('microsoft', false);
    expect(localStorage.length).toBe(0);
  });
});

describe('the names', () => {
  it('are ones both services take, and free', () => {
    expect(safeName('a/b: "c"?')).toBe('a-b- -c--');
    expect(safeName(' . ')).toBe('Melodraft');
    expect(freeName('Ode', [])).toBe('Ode.mscz');
    expect(freeName('Ode', ['ode.MSCZ', 'Ode 2.mscz'])).toBe('Ode 3.mscz');
    expect(freeName('Canção', ['Canção.mscz'.normalize('NFD')])).toBe('Canção 2.mscz');
  });
});

describe('the texts', () => {
  it('have the same places to fill in every language, and never promise a synchronisation', () => {
    const places = (text: string) => [...new Set(text.match(/%[so1]/g) ?? [])].sort();
    for (const [lang, texts] of Object.entries(CLOUD_TEXTS)) {
      for (const [key, text] of Object.entries(texts)) {
        expect(text.trim(), `${lang} ${key}`).not.toBe('');
        expect(places(text), `${lang} ${key}`).toEqual(places(CLOUD_TEXTS.en[key as keyof typeof texts]));
        // (a2 is the one that says it is not a synchronization)
        expect(text, `${lang} ${key}`).not.toMatch(key === 'a2' ? /MuseScore/i : /sync|sincroni|synchron|同期|同步|MuseScore/i);
      }
    }
  });
});

describe('the leave kept in the tab (item L86)', () => {
  const HOUR = 3_600_000;
  const key = 'leve.cloudLeave.microsoft';
  const leave = (more = {}) => ({ token: 'T', until: Date.now() + HOUR, renewal: 'R', renewalUntil: Date.now() + DAY_MS, ...more });
  const write = (more: object) => sessionStorage.setItem(key, JSON.stringify({ client: 'c', ...leave(), ...more }));
  beforeEach(() => setUsedCloud('microsoft', true));

  it('comes back as it was, from sessionStorage alone', () => {
    const given = leave();
    keepLeave('microsoft', given);
    expect(keptLeave('microsoft')).toEqual(given);
    expect(JSON.stringify({ ...localStorage })).toBe('{"leve.cloud":"microsoft"}');
    expect(keptLeave('google')).toEqual(NO_LEAVE);
    dropLeave('microsoft');
    expect(sessionStorage.length).toBe(0);
  });
  it('is thrown away when it is over, broken, of another registration or of a service turned off', () => {
    for (const more of [{ until: 1, renewalUntil: 1 }, { client: 'x' }, { token: 7, renewal: null }, { token: 'a b', renewal: '' }, { until: Date.now() + 9 * DAY_MS, renewalUntil: '1' }]) {
      write(more);
      expect(keptLeave('microsoft'), JSON.stringify(more)).toEqual(NO_LEAVE);
      expect(sessionStorage.length).toBe(0);
    }
    for (const text of ['', '{', 'null', '[]', '3']) {
      sessionStorage.setItem(key, text);
      expect(keptLeave('microsoft'), text).toEqual(NO_LEAVE);
      expect(sessionStorage.length).toBe(0);
    }
    write({});
    setUsedCloud('microsoft', false);
    expect(keptLeave('microsoft')).toEqual(NO_LEAVE);
    expect(sessionStorage.length).toBe(0);
  });
  it('renews in the page loaded again, for a day counted from the window and no longer', async () => {
    write({ until: 1 });
    const end = (JSON.parse(sessionStorage.getItem(key)!) as { renewalUntil: number }).renewalUntil;
    serve([/token$/, () => json({ access_token: 'NEW', refresh_token: 'R2', expires_in: 3600 })]);
    expect(await new OneDrive().ready()).toBe(true);
    expect(keptLeave('microsoft')).toMatchObject({ token: 'NEW', renewal: 'R2', renewalUntil: end });
    // (a duplicated tab goes on with the renewal it has)
    write({ until: 1, renewalUntil: 1 });
    serve();
    expect(await new OneDrive().ready()).toBe(false);
    expect(asked).toHaveLength(0);
    expect(sessionStorage.length).toBe(0);
  });
  it('goes when the renewal is refused, stays when there is no answer, and does not come back after it is turned off', async () => {
    write({ until: 1 });
    serve([/token$/, () => 'cut']);
    expect(await kind(new OneDrive().ready())).toBe('offline');
    expect(keptLeave('microsoft').renewal).toBe('R');
    let answer = (_: Response) => {};
    vi.stubGlobal('fetch', () => new Promise<Response>((resolve) => (answer = resolve)));
    const one = new OneDrive();
    const renewed = one.ready();
    await one.disconnect();
    answer(json({ access_token: 'LATE', refresh_token: 'R9', expires_in: 3600 }));
    expect(await renewed).toBe(false);
    expect(sessionStorage.length).toBe(0);
    write({ until: 1 });
    serve([/token$/, () => json({ error: 'invalid_grant' }, 400)]);
    expect(await new OneDrive().ready()).toBe(false);
    expect(sessionStorage.length).toBe(0);
  });
  it('without storage is in the memory of the page alone', () => {
    vi.stubGlobal('sessionStorage', undefined);
    expect(() => keepLeave('google', leave())).not.toThrow();
    expect(keptLeave('google')).toEqual(NO_LEAVE);
  });
});

describe('Google Drive', () => {
  const META = { id: 'f', name: 'Ode.mscz', size: '5', modifiedTime: '2027-01-01T10:00:00Z', headRevisionId: 'r1' };
  const place: CloudPlace = { service: 'google', id: 'f', name: 'Ode.mscz', rev: 'r1', modified: 0 };
  const session = 'https://www.googleapis.com/upload/drive/v3/files?upload_id=u';
  const begin: Rule = [/^PATCH/, () => json({}, 200, { Location: session })];
  const look = (more = {}): Rule => [/^GET .*files\/f\?/, () => json({ ...META, ...more })];
  const put = (answer: () => Response | 'cut' = () => json({ ...META, headRevisionId: 'r2' })): Rule => [/^PUT/, answer];

  it('writes over the same file, looking at its version right before the content goes', async () => {
    serve(begin, look(), put());
    const saved = await allowed(new GoogleDrive()).replace(place, bytes(5));
    expect(saved).toMatchObject({ id: 'f', rev: 'r2' });
    expect(asked.map(({ method }) => method)).toEqual(['PATCH', 'GET', 'PUT']);
    expect(asked.every(({ url }) => !url.includes('SECRET'))).toBe(true);
  });
  it('sends nothing over another version, a deleted file or an address that is not its own', async () => {
    for (const [rules, why] of [
      [[begin, look({ headRevisionId: 'r9' })], 'changed'],
      [[begin, look({ trashed: true })], 'gone'],
      [[[/^PATCH/, () => json({}, 200, { Location: 'https://elsewhere.example/u' })] as Rule], 'busy'],
      [[[/^PATCH/, () => json({}, 404)] as Rule], 'gone'],
    ] as [Rule[], string][]) {
      serve(...rules);
      expect(await kind(allowed(new GoogleDrive()).replace(place, bytes(5)))).toBe(why);
      expect(asked.some(({ method }) => method === 'PUT')).toBe(false);
    }
  });
  it('tells apart what can go wrong, and never takes a piece of a file for the file', async () => {
    const refused = (status: number, reason: string) => () => json({ error: { errors: [{ reason }] } }, status);
    for (const [answer, why] of [
      [() => 'cut' as const, 'offline'],
      [refused(401, 'authError'), 'expired'],
      [refused(403, 'storageQuotaExceeded'), 'full'],
      [refused(403, 'insufficientFilePermissions'), 'locked'],
      [refused(403, 'appNotAuthorizedToFile'), 'gone'],
      [refused(403, 'domainPolicy'), 'refused'],
      [() => json({ ...META, size: '4' }), 'busy'],
      [() => new Response('<html>'), 'busy'],
    ] as [() => Response | 'cut', string][]) {
      serve(begin, look(), put(answer));
      expect(await kind(allowed(new GoogleDrive()).replace(place, bytes(5)))).toBe(why);
    }
  });
  it('waits and asks again when it is too busy, and gives up in the end', async () => {
    vi.useFakeTimers();
    let times = 0;
    serve(begin, look(), put(() => ((times += 1) < 3 ? json({ error: { errors: [{ reason: 'userRateLimitExceeded' }] } }, 403) : json(META))));
    const saved = allowed(new GoogleDrive()).replace(place, bytes(5));
    await vi.runAllTimersAsync();
    expect((await saved).id).toBe('f');
    serve(begin, look(), put(() => json({}, 503)));
    const failed = kind(allowed(new GoogleDrive()).replace(place, bytes(5)));
    await vi.runAllTimersAsync();
    expect(await failed).toBe('busy');
    expect(asked.filter(({ method }) => method === 'PUT')).toHaveLength(4);
  });
  it('makes its folder once, finds it again by its mark, and puts a new file in it', async () => {
    let folders: object[] = [];
    serve(
      [/^GET .*files\?/, () => json({ files: folders })],
      [/^POST .*drive\/v3\/files\?fields=id/, () => json({ id: 'folder' })],
      [/^POST .*upload/, () => json({}, 200, { Location: session })],
      put(),
    );
    const one = allowed(new GoogleDrive());
    await one.create('Ode.mscz', bytes(5));
    await one.create('Ode.mscz', bytes(5));
    expect(asked.filter(({ url }) => /fields=id$/.test(url)).length).toBe(1);
    folders = [{ id: 'renamed' }];
    await allowed(new GoogleDrive()).create('Ode.mscz', bytes(5));
    expect(JSON.parse(String(asked.filter(({ url }) => url.includes('/upload/') && url.includes('uploadType')).at(-1)!.body))).toMatchObject({ parents: ['renamed'] });
  });
});

describe('OneDrive', () => {
  const ITEM = { id: 'f', name: 'Ode.mscz', size: 5, cTag: 'c1', eTag: 'e1', lastModifiedDateTime: '2027-01-01T10:00:00Z', file: {} };
  const place: CloudPlace = { service: 'microsoft', id: 'f', name: 'Ode.mscz', rev: 'c1', modified: 0 };
  const begin: Rule = [/createUploadSession/, () => json({ uploadUrl: 'https://x.1drv.com/u' })];

  it('sends a large file in pieces, without the leave, and only over the version it knows', async () => {
    const size = 25 * 1024 * 1024 + 3;
    let sent = 0;
    serve(
      begin,
      [/^GET .*items\/f/, () => json({ ...ITEM, size: sent || 5, cTag: sent ? 'c2' : 'c1' })],
      [/^PUT/, ({ body }) => json(((sent += (body as Uint8Array).length) < size ? {} : { id: 'f' }), sent < size ? 202 : 200)],
    );
    const saved = await allowed(new OneDrive()).replace(place, bytes(size));
    expect(saved).toMatchObject({ rev: 'c2', size });
    const puts = asked.filter(({ method }) => method === 'PUT');
    expect(puts.map(({ headers }) => headers['Content-Range'])).toEqual([`bytes 0-10485759/${size}`, `bytes 10485760-20971519/${size}`, `bytes 20971520-${size - 1}/${size}`]);
    expect((10 * 1024 * 1024) % (320 * 1024)).toBe(0);
    expect(puts.some(({ headers }) => 'Authorization' in headers)).toBe(false);
    expect(asked.find(({ url }) => url.includes('createUploadSession'))!.headers['If-Match']).toBe('e1');
  });
  it('a piece that does not arrive is not a save', async () => {
    let puts = 0;
    serve(begin, [/^GET/, () => json(ITEM)], [/^PUT/, () => ((puts += 1) === 1 ? json({}, 202) : 'cut')]);
    expect(await kind(allowed(new OneDrive()).replace(place, bytes(12 * 1024 * 1024)))).toBe('offline');
  });
  it('tells apart what can go wrong', async () => {
    for (const [status, why] of [[403, 'locked'], [404, 'gone'], [409, 'taken'], [507, 'full'], [400, 'busy']] as const) {
      serve([/createUploadSession/, () => json({}, status)], [/^GET/, () => json(ITEM)]);
      expect(await kind(allowed(new OneDrive()).replace(place, bytes(5)))).toBe(why);
    }
    // Changed in the instant between the look and the sending
    let looks = 0;
    serve([/createUploadSession/, () => json({}, 412)], [/^GET/, () => json({ ...ITEM, cTag: (looks += 1) > 1 ? 'c2' : 'c1' })]);
    const error = await allowed(new OneDrive()).replace(place, bytes(5)).catch((e: CloudError) => e);
    expect(error).toMatchObject({ kind: 'changed', file: { rev: 'c2' } });
  });
  it('renews the leave by itself once, and asks for it again when it cannot', async () => {
    const renewable = () => Object.assign(allowed<CloudService>(new OneDrive()), { renewal: 'R1', renewalUntil: Date.now() + DAY_MS });
    let good = false;
    const rules: Rule[] = [
      [/token$/, () => (good = true, json({ access_token: 'NEW', refresh_token: 'R2', expires_in: 3600 }))],
      [/^GET .*items\/f/, ({ headers }) => (good && headers.Authorization === 'Bearer NEW' ? json(ITEM) : json({}, 401))],
    ];
    serve(...rules);
    const one = renewable();
    expect((await one.look('f')).rev).toBe('c1');
    expect(String(asked.find(({ url }) => url.endsWith('token'))!.body)).not.toContain('secret');
    serve([/token$/, () => json({ error: 'invalid_grant' }, 400)], [/^GET/, () => json({}, 401)]);
    expect(await kind(renewable().look('f'))).toBe('expired');
  });
  it('sends the leave to Microsoft Graph alone', async () => {
    serve([/^GET/, () => json({ value: [ITEM], '@odata.nextLink': 'https://elsewhere.example/more' })]);
    expect(await kind(allowed(new OneDrive()).list())).toBe('busy');
    expect(asked).toHaveLength(1);
  });
});

describe('the page that Microsoft’s window comes back to', () => {
  it('hands the answer over, out of the address', async () => {
    const posted: unknown[] = [];
    vi.stubGlobal('BroadcastChannel', class {
      postMessage(data: unknown) {
        posted.push(data);
      }
      close() {}
    });
    document.body.innerHTML = '<p></p>';
    history.replaceState(null, '', '/cloud/#code=abc&state=xyz');
    handBack();
    expect(posted).toEqual([{ code: 'abc', state: 'xyz' }]);
    expect(location.hash).toBe('');
    expect(document.querySelector('p')!.textContent).toContain('Melodraft');
  });
});
