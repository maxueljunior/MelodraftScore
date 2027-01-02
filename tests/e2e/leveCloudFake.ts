// Google Drive and OneDrive that are not them (item L84c of docs/LEVE.md): the two services' answers, as their own
// documentation has them, given to the page at their real addresses, so that the app's Content-Security-Policy is the one
// that counts. Nothing leaves this computer, and there is no account of anyone's.
import { createHash, randomUUID } from 'node:crypto';
import type { BrowserContext, Page, Route } from '@playwright/test';

export type Service = 'google' | 'microsoft';
export const IDS = { google: { client: 'fake.apps.googleusercontent.com', key: 'fake-key', project: '123456' }, microsoft: { client: '00000000-fake' } };

interface File {
  id: string;
  name: string;
  bytes: Buffer;
  rev: number;
  modified: string;
  gone?: boolean;
  folder?: boolean;
}
/** What is asked for: leave, the list, one file's state, its content, the start of an upload and its bytes */
export type Step = 'token' | 'list' | 'look' | 'read' | 'begin' | 'put';
/** `cut`: no answer, and nothing done; `lost`: done, and the answer does not arrive; a number: that error */
export type Fault = 'cut' | 'lost' | number | (() => Promise<void>);

export class FakeCloud {
  readonly files: File[] = [];
  readonly asked: string[] = [];
  /** The leaves given, all still good: as the real ones, a new one (another tab's) does not end those before */
  private leaves: string[] = [];
  private renewals: string[] = [];
  private challenge = '';
  private code = '';
  private sessions = new Map<string, { id?: string; name?: string; tag?: string; got: Buffer }>();
  private faults: { step: Step; fault: Fault; times: number }[] = [];
  readonly service: Service;
  constructor(service: Service) {
    this.service = service;
  }

  /** The leave given last; '' ends them all */
  get token(): string {
    return this.leaves.at(-1) ?? '';
  }
  set token(token: string) {
    this.leaves = token ? [...this.leaves, token] : [];
  }

  fail(step: Step, fault: Fault, times = 1): void {
    this.faults.push({ step, fault, times });
  }
  private fault(step: Step): Fault | undefined {
    const found = this.faults.find((one) => one.step === step && one.times > 0);
    if (found) found.times -= 1;
    return found?.fault;
  }
  get scores(): File[] {
    return this.files.filter((file) => !file.folder && !file.gone);
  }
  put(name: string, bytes: Buffer, modified = new Date()): File {
    const file = { id: randomUUID(), name, bytes, rev: 1, modified: modified.toISOString() };
    this.files.push(file);
    return file;
  }
  /** Another device saves the file */
  change(file: File, bytes: Buffer): void {
    file.bytes = bytes;
    file.rev += 1;
    file.modified = new Date().toISOString();
  }

  async serve(context: BrowserContext): Promise<void> {
    if (this.service === 'google') {
      await context.route('https://accounts.google.com/**', (route) => this.googleAccounts(route));
      await context.route('https://apis.google.com/**', (route) => route.fulfill({ contentType: 'text/javascript', body: PICKER }));
      await context.route('https://docs.google.com/**', (route) => route.fulfill({ contentType: 'text/html', body: 'picker' }));
      await context.route('https://www.googleapis.com/**', (route) => this.drive(route));
    } else {
      await context.route('https://login.microsoftonline.com/**', (route) => this.microsoftLogin(route));
      await context.route('https://graph.microsoft.com/**', (route) => this.graph(route));
      await context.route('https://up.files.1drv.com/**', (route) => this.oneDriveFiles(route));
    }
  }

  private async json(route: Route, status: number, body: object, headers: Record<string, string> = {}): Promise<void> {
    await route.fulfill({
      status,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*', 'access-control-expose-headers': 'Location', ...headers },
      body: JSON.stringify(body),
    });
  }
  /** Gives the fault asked for this step; true if the answer was given (or cut) */
  private async broken(route: Route, step: Step, work?: () => void): Promise<boolean> {
    this.asked.push(step);
    const fault = this.fault(step);
    if (fault === undefined) return false;
    if (typeof fault === 'function') {
      await fault();
      return false;
    }
    if (fault === 'lost') work?.();
    if (typeof fault === 'string') await route.abort('connectionreset');
    else if (fault === 403 || fault === 507) await this.json(route, this.service === 'google' ? 403 : 507, { error: { code: 403, errors: [{ reason: 'storageQuotaExceeded' }] } });
    else await this.json(route, fault, { error: { code: fault, errors: [{ reason: fault === 401 ? 'authError' : 'backendError' }] } });
    return true;
  }
  private allowed(route: Route): boolean {
    return this.leaves.some((leave) => route.request().headers().authorization === `Bearer ${leave}`);
  }

  // --- Google

  private async googleAccounts(route: Route): Promise<void> {
    const url = new URL(route.request().url());
    if (url.pathname === '/gsi/client') {
      this.asked.push('library');
      return route.fulfill({ contentType: 'text/javascript', body: GSI });
    }
    this.token = `google-${randomUUID()}`;
    return route.fulfill({ contentType: 'text/html', body: `<h1>Google</h1><button id="allow" onclick="opener.postMessage({fake:'${this.token}'},'*');window.close()">Allow</button><button id="refuse" onclick="opener.postMessage({fake:''},'*');window.close()">Refuse</button>` });
  }
  private driveFile = (file: File) => ({ id: file.id, name: file.name, size: String(file.bytes.length), modifiedTime: file.modified, headRevisionId: `rev-${file.rev}`, trashed: !!file.gone });
  private async drive(route: Route): Promise<void> {
    const request = route.request();
    const url = new URL(request.url());
    const method = request.method();
    const session = url.searchParams.get('upload_id');
    if (session) {
      const one = this.sessions.get(session)!;
      const body = request.postDataBuffer() ?? Buffer.alloc(0);
      let file: File | undefined;
      const work = () => {
        file = one.id ? this.files.find(({ id }) => id === one.id)! : this.put(one.name!, body);
        if (one.id) this.change(file, body);
      };
      if (await this.broken(route, 'put', work)) return;
      work();
      return this.json(route, 200, this.driveFile(file!));
    }
    if (!this.allowed(route)) return this.json(route, 401, { error: { code: 401, errors: [{ reason: 'authError' }] } });
    if (url.pathname.startsWith('/upload/')) {
      if (await this.broken(route, 'begin')) return;
      const id = url.pathname.split('/files/')[1];
      if (id && !this.files.some((file) => file.id === id)) return this.json(route, 404, { error: { code: 404, errors: [{ reason: 'notFound' }] } });
      const key = randomUUID();
      this.sessions.set(key, { id, name: (request.postDataJSON() as { name?: string }).name, got: Buffer.alloc(0) });
      return this.json(route, 200, {}, { location: `https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&upload_id=${key}` });
    }
    const id = url.pathname.split('/files/')[1];
    if (id) {
      const file = this.files.find((one) => one.id === id);
      if (await this.broken(route, url.searchParams.get('alt') ? 'read' : 'look')) return;
      if (!file) return this.json(route, 404, { error: { code: 404, errors: [{ reason: 'notFound' }] } });
      if (url.searchParams.get('alt')) return route.fulfill({ headers: { 'access-control-allow-origin': '*' }, contentType: 'application/octet-stream', body: file.bytes });
      return this.json(route, 200, this.driveFile(file));
    }
    if (method === 'POST') {
      const folder = this.put((request.postDataJSON() as { name: string }).name, Buffer.alloc(0));
      folder.folder = true;
      return this.json(route, 200, { id: folder.id });
    }
    if (await this.broken(route, 'list')) return;
    const query = url.searchParams.get('q')!;
    const folders = query.startsWith('mimeType');
    return this.json(route, 200, { files: (folders ? this.files.filter(({ folder }) => folder) : this.scores).map(this.driveFile) });
  }

  // --- Microsoft

  private async microsoftLogin(route: Route): Promise<void> {
    const request = route.request();
    const url = new URL(request.url());
    if (url.pathname.endsWith('/authorize')) {
      const ask = url.searchParams;
      this.challenge = ask.get('code_challenge')!;
      this.code = randomUUID();
      const to = (answer: Record<string, string>) => `${ask.get('redirect_uri')}#${new URLSearchParams({ ...answer, state: ask.get('state')! })}`;
      // (as the real page: no tie between the two windows is left)
      return route.fulfill({
        contentType: 'text/html',
        headers: { 'cross-origin-opener-policy': 'same-origin' },
        body: `<h1>Microsoft</h1><a id="allow" href="${to({ code: this.code }).replace(/&/g, '&amp;')}">Allow</a> <a id="refuse" href="${to({ error: 'access_denied' }).replace(/&/g, '&amp;')}">Refuse</a>`,
      });
    }
    const sent = new URLSearchParams(request.postData() ?? '');
    if (await this.broken(route, 'token')) return;
    const good =
      sent.get('grant_type') === 'refresh_token'
        ? this.renewals.includes(sent.get('refresh_token') ?? '')
        : sent.get('code') === this.code && createHash('sha256').update(sent.get('code_verifier') ?? '').digest('base64url') === this.challenge;
    if (!good || sent.has('client_secret')) return this.json(route, 400, { error: 'invalid_grant' });
    this.token = `microsoft-${randomUUID()}`;
    const renewal = `renewal-${randomUUID()}`;
    this.renewals.push(renewal);
    return this.json(route, 200, { access_token: this.token, refresh_token: renewal, expires_in: 3600 });
  }
  private item = (file: File) => ({ id: file.id, name: file.name, size: file.bytes.length, cTag: `c-${file.rev}`, eTag: `e-${file.rev}`, lastModifiedDateTime: file.modified, file: {} });
  private async graph(route: Route): Promise<void> {
    const request = route.request();
    const url = new URL(request.url());
    const path = decodeURIComponent(url.pathname);
    if (!this.allowed(route)) return this.json(route, 401, { error: { code: 'InvalidAuthenticationToken' } });
    if (path.endsWith('/approot/children')) {
      if (await this.broken(route, 'list')) return;
      return this.json(route, 200, { value: this.scores.map(this.item) });
    }
    const made = /\/approot:\/(.+):\/createUploadSession$/.exec(path);
    const over = /\/items\/([^/]+)\/createUploadSession$/.exec(path);
    const id = over?.[1] ?? /\/items\/([^/]+)$/.exec(path)?.[1];
    const file = this.scores.find((one) => one.id === id);
    if (made || over) {
      if (await this.broken(route, 'begin')) return;
      if (made && this.scores.some(({ name }) => name === made[1])) return this.json(route, 409, { error: { code: 'nameAlreadyExists' } });
      if (over && !file) return this.json(route, 404, { error: { code: 'itemNotFound' } });
      const tag = request.headers()['if-match'];
      if (over && tag !== `e-${file!.rev}`) return this.json(route, 412, { error: { code: 'preconditionFailed' } });
      const key = randomUUID();
      this.sessions.set(key, { id: over?.[1], name: made?.[1], tag, got: Buffer.alloc(0) });
      return this.json(route, 200, { uploadUrl: `https://up.files.1drv.com/session/${key}` });
    }
    if (await this.broken(route, 'look')) return;
    if (!file) return this.json(route, 404, { error: { code: 'itemNotFound' } });
    // (as the real one, seen on 2027-01-01: with $select the address of the bytes is left out, even when it is asked for by name)
    if (new URL(route.request().url()).searchParams.has('$select')) return this.json(route, 200, this.item(file));
    return this.json(route, 200, { ...this.item(file), '@microsoft.graph.downloadUrl': `https://up.files.1drv.com/file/${file.id}` });
  }
  private async oneDriveFiles(route: Route): Promise<void> {
    const request = route.request();
    const [, what, key] = new URL(request.url()).pathname.split('/');
    // (the leave must not be sent to these addresses)
    if (request.headers().authorization) return this.json(route, 401, {});
    if (what === 'file') {
      if (await this.broken(route, 'read')) return;
      const file = this.scores.find(({ id }) => id === key)!;
      return route.fulfill({ headers: { 'access-control-allow-origin': '*' }, contentType: 'application/octet-stream', body: file.bytes });
    }
    const one = this.sessions.get(key)!;
    const total = Number(/\/(\d+)$/.exec(request.headers()['content-range'] ?? '')?.[1]);
    let file: File | undefined;
    const work = () => {
      one.got = Buffer.concat([one.got, request.postDataBuffer() ?? Buffer.alloc(0)]);
      if (one.got.length < total) return;
      file = one.id ? this.files.find(({ id }) => id === one.id)! : this.put(one.name!, one.got);
      if (one.id) this.change(file, one.got);
    };
    if (await this.broken(route, 'put', work)) return;
    work();
    if (!file) return this.json(route, 202, { nextExpectedRanges: [`${one.got.length}-`] });
    return this.json(route, 201, { id: file.id, name: file.name, size: file.bytes.length, file: {} });
  }
}

/** The service's window, where the person answers */
export async function answer(page: Page, what: 'allow' | 'refuse' | 'close', press: () => Promise<unknown>): Promise<void> {
  const [popup] = await Promise.all([page.waitForEvent('popup'), press()]);
  if (what === 'close') {
    await popup.close();
    return;
  }
  // (the press closes the window, sometimes before Playwright hears that it was made: the closing is the proof)
  await Promise.all([popup.waitForEvent('close'), popup.locator(`#${what}`).click().catch(() => {})]);
}

const GSI = `window.google = Object.assign(window.google || {}, { accounts: { oauth2: {
  initTokenClient(options) {
    return { requestAccessToken() {
      const popup = window.open('https://accounts.google.com/fake', '_blank', 'popup,width=500,height=600');
      if (!popup) return setTimeout(() => options.error_callback({ type: 'popup_failed_to_open' }));
      let done = false;
      const heard = (event) => {
        if (event.source !== popup || !('fake' in event.data)) return;
        done = true;
        removeEventListener('message', heard);
        options.callback(event.data.fake ? { access_token: event.data.fake, expires_in: 3599, scope: options.scope } : { error: 'access_denied' });
      };
      addEventListener('message', heard);
      const timer = setInterval(() => {
        if (!popup.closed) return;
        clearInterval(timer);
        setTimeout(() => { if (!done) options.error_callback({ type: 'popup_closed' }); }, 50);
      }, 100);
    } };
  },
  hasGrantedAllScopes: (token, scope) => token.scope === scope,
  revoke: (token, done) => { window.__revoked = token; done(); },
} } });`;
const PICKER = `window.gapi = { load(what, { callback }) {
  const set = {};
  class PickerBuilder {
    constructor() {
      return new Proxy(this, { get: (_, name) => (value) => {
        if (name === 'build') return { setVisible() { window.__picker = set; }, dispose() {} };
        set[name] = value;
        return new PickerBuilder();
      } });
    }
  }
  window.google.picker = { PickerBuilder, DocsView: class { setIncludeFolders() { return this; } } };
  setTimeout(callback);
} };`;
