// OneDrive (item L84c of docs/LEVE.md), with the smallest permission there is, Files.ReadWrite.AppFolder: the page sees only
// its own folder (Apps/Melodraft), which Microsoft makes the first time it is used.
//
// Leave is OAuth 2.0's code flow with PKCE, the one for an app with no server: the window of Microsoft's goes back to
// /cloud/ (cloud/index.html), which hands the code to this page (cloudBack.ts) and closes. It is plain requests to the
// identity platform and to Microsoft Graph, without a library. The leave lasts about an hour and is renewed without a window for
// 24 hours at most, counted from the window, also over a reload of the page (cloudShared.ts). A tab duplicated has the same
// renewal, and each one goes on with its own: Microsoft does not end the one before when it gives the next.
import { CLOUD_CHANNEL, type CloudAnswer } from './cloudBack';
import { cloudIds } from './cloudConfig';
import { CloudError, DAY_MS, MARGIN_MS, ask, dropLeave, jsonOf, keepLeave, keptLeave, patiently, type CloudFile, type CloudPlace, type CloudService } from './cloudShared';

const SCOPE = 'Files.ReadWrite.AppFolder offline_access';
const AUTHORITY = 'https://login.microsoftonline.com/common/oauth2/v2.0';
const GRAPH = 'https://graph.microsoft.com/v1.0';
const APP_FOLDER = `${GRAPH}/me/drive/special/approot`;
const FIELDS = 'id,name,size,cTag,eTag,lastModifiedDateTime,file,deleted';
/** The size of each piece of a file sent: a multiple of 320 KiB, and under 60 MiB, as Microsoft Graph asks. */
const PIECE = 32 * 320 * 1024;

interface Token {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number | string;
}
interface Item {
  id?: string;
  name?: string;
  size?: number;
  cTag?: string;
  eTag?: string;
  lastModifiedDateTime?: string;
  file?: object;
  deleted?: object;
  '@microsoft.graph.downloadUrl'?: string;
}

const base64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const random = () => base64url(crypto.getRandomValues(new Uint8Array(32)));
const back = () => `${location.origin}/cloud/`;

export class OneDrive implements CloudService {
  private token: string;
  private until: number;
  private renewal: string;
  private renewalUntil: number;
  /** One more each time the leave is forgotten: an answer on its way then is not kept */
  private turn = 0;
  private renewing: Promise<boolean> | null = null;
  /** The next window's address, made before the click: the window has to open in it */
  private next: { url: string; state: string; verifier: string } | null = null;

  constructor() {
    ({ token: this.token, until: this.until, renewal: this.renewal, renewalUntil: this.renewalUntil } = keptLeave('microsoft'));
  }

  async prepare(): Promise<void> {
    if (this.next) return;
    const verifier = random();
    const state = random();
    const challenge = base64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));
    const params = new URLSearchParams({
      client_id: cloudIds().microsoft.client,
      response_type: 'code',
      redirect_uri: back(),
      // (after the "#", the code is never sent to our site's server)
      response_mode: 'fragment',
      scope: SCOPE,
      state,
      code_challenge: challenge,
      code_challenge_method: 'S256',
    });
    this.next = { url: `${AUTHORITY}/authorize?${params}`, state, verifier };
  }

  async ready(): Promise<boolean> {
    if (this.token && Date.now() < this.until - MARGIN_MS) return true;
    return this.renew();
  }
  private renew(): Promise<boolean> {
    if (!this.renewal || Date.now() >= this.renewalUntil - MARGIN_MS) {
      this.forget();
      return Promise.resolve(false);
    }
    this.renewing ??= this.redeem({ grant_type: 'refresh_token', refresh_token: this.renewal })
      .then(
        () => true,
        (error: unknown) => {
          // (no answer: the leave may still be good)
          if (error instanceof CloudError && error.kind === 'offline') throw error;
          // (too busy to answer: the window may do, and the leave kept is not refused)
          if (!(error instanceof CloudError) || error.kind !== 'busy') this.forget();
          return false;
        },
      )
      .finally(() => (this.renewing = null));
    return this.renewing;
  }
  private async redeem(what: Record<string, string>): Promise<void> {
    const { turn } = this;
    const asked = Date.now();
    const response = await patiently(() => ask(`${AUTHORITY}/token`, { method: 'POST', body: new URLSearchParams({ client_id: cloudIds().microsoft.client, scope: SCOPE, ...what }) }));
    if (!response.ok) throw new CloudError('refused');
    const token = await jsonOf<Token>(response);
    if (!token.access_token) throw new CloudError('refused');
    if (turn !== this.turn) throw new CloudError('refused');
    this.token = token.access_token;
    this.until = Date.now() + Number(token.expires_in ?? 0) * 1000;
    // (a renewal ends with the first one: only the window gives another day)
    if (what.grant_type === 'authorization_code') {
      this.renewal = '';
      this.renewalUntil = asked + DAY_MS;
    }
    this.renewal = token.refresh_token ?? this.renewal;
    // (and nothing of it lasts longer than that day)
    this.until = Math.min(this.until, this.renewalUntil);
    this.keep();
  }
  private keep(): void {
    const { token, until, renewal, renewalUntil } = this;
    keepLeave('microsoft', { token, until, renewal, renewalUntil });
  }

  connect(signal: AbortSignal, away: () => void): Promise<void> {
    const { next } = this;
    this.next = null;
    return new Promise((resolve, reject) => {
      if (!next) return reject(new CloudError('busy'));
      // Microsoft's page cuts the tie between the two windows (Cross-Origin-Opener-Policy): this one can neither see whether
      // the other was closed nor be written to by it. The page it comes back to speaks in a channel of our own address.
      const channel = new BroadcastChannel(CLOUD_CHANNEL);
      const popup = window.open(next.url, '_blank', 'popup,width=520,height=680');
      const end = () => {
        channel.close();
        window.removeEventListener('focus', seen);
      };
      const fail = (kind: 'blocked' | 'refused' | 'cancelled') => {
        end();
        reject(new CloudError(kind));
      };
      const seen = () => away();
      if (!popup) return fail('blocked');
      window.addEventListener('focus', seen);
      signal.addEventListener('abort', () => fail('cancelled'), { once: true });
      channel.onmessage = ({ data }: MessageEvent<CloudAnswer>) => {
        // (another tab's window, or one from before)
        if (data?.state !== next.state) return;
        end();
        if (!data.code) return reject(new CloudError('refused'));
        this.redeem({ grant_type: 'authorization_code', code: data.code, redirect_uri: back(), code_verifier: next.verifier }).then(
          () => {
            if (!signal.aborted) return resolve();
            // (given up here: a leave that comes after is not kept)
            this.forget();
            reject(new CloudError('cancelled'));
          },
          reject,
        );
      };
    });
  }

  /** (call() has tried to renew it already) */
  expire(): void {
    this.forget();
  }
  forget(): void {
    this.token = this.renewal = '';
    this.turn += 1;
    dropLeave('microsoft');
  }

  async disconnect(): Promise<void> {
    this.forget();
  }

  private async call(url: string, init: RequestInit = {}): Promise<Response> {
    const send = () => patiently(() => ask(url, { ...init, headers: { ...init.headers, Authorization: `Bearer ${this.token}` } }));
    let response = await send();
    if (response.status === 401) {
      this.token = '';
      if (!(await this.renew())) throw new CloudError('expired');
      response = await send();
    }
    return this.checked(response);
  }
  private checked(response: Response): Response {
    if (response.ok) return response;
    switch (response.status) {
      case 401:
        throw new CloudError('expired');
      case 403:
        throw new CloudError('locked');
      case 404:
      case 410:
        throw new CloudError('gone');
      case 409:
        throw new CloudError('taken');
      case 412:
        throw new CloudError('changed');
      case 507:
        throw new CloudError('full');
      default:
        throw new CloudError('busy');
    }
  }

  private fileOf(item: Item): CloudFile {
    if (!item.id) throw new CloudError('busy');
    if (item.deleted) throw new CloudError('gone');
    return { service: 'microsoft', id: item.id, name: item.name ?? '', rev: item.cTag ?? item.eTag ?? '', modified: Date.parse(item.lastModifiedDateTime ?? '') || 0, size: item.size ?? -1 };
  }
  private async item(id: string, query = `?${new URLSearchParams({ $select: FIELDS })}`): Promise<Item> {
    return jsonOf<Item>(await this.call(`${GRAPH}/me/drive/items/${encodeURIComponent(id)}${query}`));
  }

  async list(): Promise<CloudFile[]> {
    const found: Item[] = [];
    let url = `${APP_FOLDER}/children?${new URLSearchParams({ $select: FIELDS, $top: '200' })}`;
    while (url && found.length < 1000) {
      const answer = await jsonOf<{ value?: Item[]; '@odata.nextLink'?: string }>(await this.call(url));
      found.push(...(answer.value ?? []));
      url = answer['@odata.nextLink'] ?? '';
      // (the leave is sent to Microsoft Graph, and to nowhere else)
      if (url && !url.startsWith(`${GRAPH}/`)) throw new CloudError('busy');
    }
    return found
      .filter(({ file }) => file)
      .map((item) => this.fileOf(item))
      .sort((a, b) => b.modified - a.modified);
  }

  async names(): Promise<string[]> {
    return (await this.list()).map(({ name }) => name);
  }

  async look(id: string): Promise<CloudFile> {
    return this.fileOf(await this.item(id));
  }

  async read(id: string): Promise<{ file: CloudFile; bytes: ArrayBuffer }> {
    for (let tries = 0; ; tries += 1) {
      // (whole: with $select, OneDrive leaves the address of the bytes out, even when it is asked for by name)
      const item = await this.item(id, '');
      const file = this.fileOf(item);
      const url = item['@microsoft.graph.downloadUrl'];
      if (!url) throw new CloudError('busy');
      // (an address that is good on its own for a short time: the leave does not go with it)
      const bytes = await this.checked(await patiently(() => ask(url, {}, Math.max(0, file.size)))).arrayBuffer();
      if (file.size < 0 || bytes.byteLength === file.size) return { file, bytes };
      if (tries) throw new CloudError('busy');
    }
  }

  async create(name: string, bytes: Uint8Array): Promise<CloudFile> {
    return this.send(`${APP_FOLDER}:/${encodeURIComponent(name)}:/createUploadSession`, 'fail', {}, bytes);
  }

  async replace(place: CloudPlace, bytes: Uint8Array): Promise<CloudFile> {
    const item = await this.item(place.id);
    const now = this.fileOf(item);
    if (now.rev !== place.rev) throw new CloudError('changed', now);
    try {
      // (and Microsoft checks it again by itself: no change can slip in between)
      return await this.send(`${GRAPH}/me/drive/items/${encodeURIComponent(place.id)}/createUploadSession`, 'replace', item.eTag ? { 'If-Match': item.eTag } : {}, bytes);
    } catch (error) {
      if (error instanceof CloudError && error.kind === 'changed') throw new CloudError('changed', await this.look(place.id));
      throw error;
    }
  }

  /** An upload session, the one for files of any size: the file there changes only when the last piece has arrived. */
  private async send(url: string, conflict: 'fail' | 'replace', headers: Record<string, string>, bytes: Uint8Array): Promise<CloudFile> {
    const begun = await this.call(url, {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({ item: { '@microsoft.graph.conflictBehavior': conflict } }),
    });
    const { uploadUrl } = await jsonOf<{ uploadUrl?: string }>(begun);
    if (!uploadUrl?.startsWith('https://')) throw new CloudError('busy');
    for (let at = 0; ; at += PIECE) {
      const piece = bytes.subarray(at, at + PIECE);
      const end = at + piece.length;
      // (the address is good on its own: the leave must not go with it)
      const response = this.checked(
        await patiently(() => ask(uploadUrl, { method: 'PUT', headers: { 'Content-Range': `bytes ${at}-${end - 1}/${bytes.length}` }, body: piece as Uint8Array<ArrayBuffer> }, piece.length)),
      );
      if (end < bytes.length) continue;
      if (response.status === 202) throw new CloudError('busy');
      const { id } = await jsonOf<Item>(response);
      if (!id) throw new CloudError('busy');
      // (the answer does not say which version it is now)
      const file = await this.look(id);
      if (file.size !== bytes.length) throw new CloudError('busy');
      return file;
    }
  }
}
