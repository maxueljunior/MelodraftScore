// Google Drive (item L84c of docs/LEVE.md), with the smallest permission there is, drive.file: the page sees only the files it
// made and the ones the person chose in Google's own window (the Picker).
//
// Leave comes from Google Identity Services (the token model, for an app with no server), the library Google asks for; the
// files go by plain requests to the Drive API v3. Nothing here runs, and nothing of Google's is downloaded, before the person
// chooses Google Drive. A leave lasts about an hour, also over a reload of the page (cloudShared.ts), and is asked for again
// in a click: Google gives no other way without a server.
import { cloudIds } from './cloudConfig';
import { CloudError, MARGIN_MS, NO_LEAVE, ask, dropLeave, jsonOf, keepLeave, keptLeave, patiently, tooBusy, type CloudFile, type CloudPlace, type CloudService } from './cloudShared';

const SCOPE = 'https://www.googleapis.com/auth/drive.file';
const API = 'https://www.googleapis.com/drive/v3/files';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files';
const FOLDER = 'application/vnd.google-apps.folder';
const FOLDER_NAME = 'Melodraft';
const MSCZ = 'application/x-musescore';

interface Token {
  access_token?: string;
  expires_in?: number | string;
  error?: string;
}
interface PickerDocs {
  action: string;
  docs?: { id: string }[];
}
interface PickerBuilder {
  setOAuthToken(token: string): PickerBuilder;
  setDeveloperKey(key: string): PickerBuilder;
  setAppId(id: string): PickerBuilder;
  setOrigin(origin: string): PickerBuilder;
  setLocale(locale: string): PickerBuilder;
  addView(view: unknown): PickerBuilder;
  setCallback(done: (data: PickerDocs) => void): PickerBuilder;
  build(): { setVisible(shown: boolean): void; dispose?(): void };
}
interface GoogleWindow {
  google?: {
    accounts?: {
      oauth2: {
        initTokenClient(options: {
          client_id: string;
          scope: string;
          prompt: string;
          callback(token: Token): void;
          error_callback(error: { type?: string }): void;
        }): { requestAccessToken(): void };
        hasGrantedAllScopes(token: Token, scope: string): boolean;
        revoke(token: string, done: () => void): void;
      };
    };
    picker?: {
      PickerBuilder: new () => PickerBuilder;
      DocsView: new () => { setIncludeFolders(on: boolean): unknown };
    };
  };
  gapi?: { load(what: string, done: { callback(): void; onerror(): void }): void };
}
const page = () => window as unknown as GoogleWindow;

interface DriveFile {
  id?: string;
  name?: string;
  size?: string;
  modifiedTime?: string;
  headRevisionId?: string;
  md5Checksum?: string;
  trashed?: boolean;
}
const FIELDS = 'id,name,size,modifiedTime,headRevisionId,md5Checksum,trashed';

const scripts = new Map<string, Promise<void>>();
/** One of Google's scripts, once; one that did not come is asked for again the next time. */
function script(src: string): Promise<void> {
  let loading = scripts.get(src);
  if (!loading) {
    loading = new Promise<void>((resolve, reject) => {
      const el = document.createElement('script');
      el.src = src;
      el.async = true;
      el.onload = () => resolve();
      el.onerror = () => {
        el.remove();
        scripts.delete(src);
        reject(new CloudError('offline'));
      };
      document.head.append(el);
    });
    scripts.set(src, loading);
  }
  return loading;
}

/** Why Drive said no (its `reason`), or '' */
async function reasonOf(response: Response): Promise<string> {
  try {
    const { error } = (await response.clone().json()) as { error?: { errors?: { reason?: string }[] } };
    return error?.errors?.[0]?.reason ?? '';
  } catch {
    return '';
  }
}
const busyGoogle = async (response: Response): Promise<boolean> =>
  tooBusy(response) || (response.status === 403 && /^(user)?rateLimitExceeded$/i.test(await reasonOf(response)));

export class GoogleDrive implements CloudService {
  private token: string;
  private until: number;
  private folder = '';

  constructor() {
    ({ token: this.token, until: this.until } = keptLeave('google'));
  }

  async prepare(): Promise<void> {
    if (page().google?.accounts) return;
    await script('https://accounts.google.com/gsi/client');
    if (!page().google?.accounts) throw new CloudError('busy');
  }

  async ready(): Promise<boolean> {
    if (this.token && Date.now() < this.until - MARGIN_MS) return true;
    this.expire();
    return false;
  }

  connect(signal: AbortSignal): Promise<void> {
    return new Promise((resolve, reject) => {
      const fail = (kind: 'blocked' | 'closed' | 'refused' | 'cancelled' | 'busy') => reject(new CloudError(kind));
      signal.addEventListener('abort', () => fail('cancelled'), { once: true });
      const { oauth2 } = page().google!.accounts!;
      const client = oauth2.initTokenClient({
        client_id: cloudIds().google.client,
        scope: SCOPE,
        // (the person is asked for leave the first time only; later the window closes by itself, where there is one account.
        // With more than one, only "login_hint" would spare the choice, and it takes the person's e-mail or id, which the app
        // neither asks for nor keeps)
        prompt: '',
        callback: (token) => {
          // (given up here: a leave that comes after is not used for something the person cancelled)
          if (signal.aborted) return;
          if (token.error || !token.access_token || !oauth2.hasGrantedAllScopes(token, SCOPE)) return fail('refused');
          this.token = token.access_token;
          this.until = Date.now() + Number(token.expires_in ?? 0) * 1000;
          keepLeave('google', { ...NO_LEAVE, token: this.token, until: this.until });
          resolve();
        },
        error_callback: ({ type }) => fail(type === 'popup_failed_to_open' ? 'blocked' : type === 'popup_closed' ? 'closed' : 'busy'),
      });
      client.requestAccessToken();
    });
  }

  expire(): void {
    this.token = '';
    dropLeave('google');
  }
  forget(): void {
    this.expire();
    this.folder = '';
  }

  async disconnect(): Promise<void> {
    const { token } = this;
    this.forget();
    if (!token) return;
    // (a page loaded again has the leave without having needed the library)
    await this.prepare().catch(() => {});
    const oauth2 = page().google?.accounts?.oauth2;
    if (!oauth2) return;
    await Promise.race([new Promise<void>((resolve) => oauth2.revoke(token, resolve)), new Promise((resolve) => setTimeout(resolve, 5000))]);
  }

  private async call(url: string, init: RequestInit = {}, bytes = 0): Promise<Response> {
    const response = await patiently(() => ask(url, { ...init, headers: { ...init.headers, Authorization: `Bearer ${this.token}` } }, bytes), busyGoogle);
    return this.checked(response);
  }
  private async checked(response: Response): Promise<Response> {
    if (response.ok) return response;
    if (response.status === 401) throw new CloudError('expired');
    if (response.status === 404) throw new CloudError('gone');
    if (response.status === 403) {
      const reason = await reasonOf(response);
      if (/quota/i.test(reason) && !/rate/i.test(reason)) throw new CloudError('full');
      if (reason === 'domainPolicy') throw new CloudError('refused');
      // (a file the app lost the leave to is, for the person, one that is not there)
      if (reason === 'appNotAuthorizedToFile') throw new CloudError('gone');
      if (/insufficient.*permission|cannotModify|fileNotDownloadable/i.test(reason)) throw new CloudError('locked');
    }
    throw new CloudError('busy');
  }

  private fileOf(file: DriveFile): CloudFile {
    if (!file.id) throw new CloudError('busy');
    if (file.trashed) throw new CloudError('gone');
    return {
      service: 'google',
      id: file.id,
      name: file.name ?? '',
      rev: file.headRevisionId ?? file.md5Checksum ?? file.modifiedTime ?? '',
      modified: Date.parse(file.modifiedTime ?? '') || 0,
      size: Number(file.size ?? -1),
    };
  }

  private async search(query: string, order = ''): Promise<DriveFile[]> {
    const found: DriveFile[] = [];
    let next = '';
    do {
      const params = new URLSearchParams({ q: query, pageSize: '200', fields: `nextPageToken,files(${FIELDS})`, ...(order ? { orderBy: order } : {}), ...(next ? { pageToken: next } : {}) });
      const answer = await jsonOf<{ files?: DriveFile[]; nextPageToken?: string }>(await this.call(`${API}?${params}`));
      found.push(...(answer.files ?? []));
      next = answer.nextPageToken ?? '';
    } while (next && found.length < 1000);
    return found;
  }

  async list(): Promise<CloudFile[]> {
    return (await this.search(`trashed = false and mimeType != '${FOLDER}'`, 'modifiedTime desc')).map((file) => this.fileOf(file));
  }

  async look(id: string): Promise<CloudFile> {
    return this.fileOf(await jsonOf<DriveFile>(await this.call(`${API}/${encodeURIComponent(id)}?${new URLSearchParams({ fields: FIELDS, supportsAllDrives: 'true' })}`)));
  }

  async read(id: string): Promise<{ file: CloudFile; bytes: ArrayBuffer }> {
    for (let tries = 0; ; tries += 1) {
      const file = await this.look(id);
      const bytes = await (await this.call(`${API}/${encodeURIComponent(id)}?alt=media&supportsAllDrives=true`, {}, Math.max(0, file.size))).arrayBuffer();
      // (changed there between the two: what came is not what `file` says)
      if (file.size < 0 || bytes.byteLength === file.size) return { file, bytes };
      if (tries) throw new CloudError('busy');
    }
  }

  /** The Melodraft folder: the one this app made, wherever the person put it and whatever they call it now, or a new one. */
  private async home(make: boolean): Promise<string> {
    if (this.folder) return this.folder;
    const [found] = await this.search(`mimeType = '${FOLDER}' and trashed = false and appProperties has { key='melodraft' and value='folder' }`, 'createdTime');
    if (found?.id) return (this.folder = found.id);
    if (!make) return '';
    const made = await jsonOf<DriveFile>(
      await this.call(`${API}?fields=id`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: FOLDER_NAME, mimeType: FOLDER, appProperties: { melodraft: 'folder' } }),
      }),
    );
    if (!made.id) throw new CloudError('busy');
    return (this.folder = made.id);
  }

  async names(): Promise<string[]> {
    const folder = await this.home(false);
    return folder ? (await this.search(`'${folder}' in parents and trashed = false`)).map(({ name }) => name ?? '') : [];
  }

  async create(name: string, bytes: Uint8Array): Promise<CloudFile> {
    // (the folder deleted meanwhile: Drive would put the file in the bin with it, or refuse it)
    const folder = await this.home(true);
    try {
      return await this.send('POST', UPLOAD, { name, mimeType: MSCZ, parents: [folder] }, bytes);
    } catch (error) {
      if (!(error instanceof CloudError) || error.kind !== 'gone') throw error;
      this.folder = '';
      return this.send('POST', UPLOAD, { name, mimeType: MSCZ, parents: [await this.home(true)] }, bytes);
    }
  }

  async replace(place: CloudPlace, bytes: Uint8Array): Promise<CloudFile> {
    return this.send('PATCH', `${UPLOAD}/${encodeURIComponent(place.id)}`, {}, bytes, async () => {
      // Drive has no "only if it is still this version": it is looked at last, right before the content goes. What is changed
      // there in that instant is not lost either: Drive keeps the versions before for 30 days.
      const now = await this.look(place.id);
      if (now.rev !== place.rev) throw new CloudError('changed', now);
    });
  }

  /** A "resumable" upload, the one for files of any size: the file there changes only when the last byte has arrived. */
  private async send(method: 'POST' | 'PATCH', url: string, about: object, bytes: Uint8Array, before?: () => Promise<void>): Promise<CloudFile> {
    const begun = await this.call(`${url}?${new URLSearchParams({ uploadType: 'resumable', supportsAllDrives: 'true', fields: FIELDS })}`, {
      method,
      headers: { 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': MSCZ, 'X-Upload-Content-Length': String(bytes.length) },
      body: JSON.stringify(about),
    });
    const session = begun.headers.get('Location');
    if (!session || new URL(session).origin !== new URL(UPLOAD).origin) throw new CloudError('busy');
    await before?.();
    const response = await patiently(() => ask(session, { method: 'PUT', body: bytes as Uint8Array<ArrayBuffer> }, bytes.length), busyGoogle);
    const file = this.fileOf(await jsonOf<DriveFile>(await this.checked(response)));
    // (never "saved" for a file that is not whole)
    if (file.size !== bytes.length) throw new CloudError('busy');
    return file;
  }

  async choose(language: string): Promise<string | null> {
    await script('https://apis.google.com/js/api.js');
    await new Promise<void>((resolve, reject) => {
      const gapi = page().gapi;
      if (!gapi) return reject(new CloudError('busy'));
      gapi.load('picker', { callback: () => resolve(), onerror: () => reject(new CloudError('offline')) });
    });
    const { picker } = page().google!;
    if (!picker) throw new CloudError('busy');
    const { key, project } = cloudIds().google;
    return new Promise((resolve) => {
      const view = new picker.DocsView();
      view.setIncludeFolders(true);
      const shown = new picker.PickerBuilder()
        .setOAuthToken(this.token)
        .setDeveloperKey(key)
        // (without the project's number, drive.file gives no leave to the file chosen)
        .setAppId(project)
        .setOrigin(location.origin)
        .setLocale(language)
        .addView(view)
        .setCallback(({ action, docs }) => {
          if (action !== 'picked' && action !== 'cancel') return;
          shown.dispose?.();
          resolve(action === 'picked' ? (docs?.[0]?.id ?? null) : null);
        })
        .build();
      shown.setVisible(true);
    });
  }
}
