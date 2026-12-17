// The Coolify panel's API, as deploy-coolify.mjs uses it: every request is tried again when the panel does not answer (a
// refused or timed-out connection, a 5xx), and the error says why. A deploy Coolify may have accepted is never asked for
// twice: its list of deployments is read first.

// Before the second and the third try: enough for a short failure. Some of GitHub's machines never reach the server at all
// (seen on 2026-12-17: none of their packets arrives), and there only another machine helps, however long this one waits.
const WAITS = [5_000, 15_000];
const TIMEOUT = 60_000;
const POLL = 5_000;
const POLLS = 60;

// The codes of a connection that was never open, so the panel saw nothing. (Node gives up on a connection after 10 s.)
const NEVER_OPEN = new Set(['UND_ERR_CONNECT_TIMEOUT', 'ETIMEDOUT', 'ECONNREFUSED', 'ENOTFOUND', 'EAI_AGAIN', 'EHOSTUNREACH', 'ENETUNREACH']);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** An error in one line, with its causes: fetch says only "fetch failed", and the reason is in error.cause. */
export function why(error) {
  const said = [];
  for (let e = error; e && said.length < 4; e = e.cause ?? e.errors?.[0]) {
    const message = e.message || e.name || String(e);
    const line = typeof e.code === 'string' && !message.includes(e.code) ? `${message} (${e.code})` : message;
    if (!said.includes(line)) said.push(line);
  }
  return said.join(': ').replace(/\s+/g, ' ').trim();
}

const neverOpen = (error) => {
  const cause = error.cause;
  return NEVER_OPEN.has(cause?.code) || Boolean(cause?.errors?.length && cause.errors.every((e) => NEVER_OPEN.has(e.code)));
};

export function coolify({ url, token, app }) {
  const root = `${url.replace(/\/+$/, '')}/api/v1`;
  // Neither the token nor the resource's identifier is ever shown.
  const hide = (text) => text.replaceAll(token, '***').replaceAll(app, '***');

  /** One request. The error it throws has `again` (worth another try) and `unseen` (the panel did not get it). */
  async function once(method, path, body) {
    let response;
    let text;
    try {
      response = await fetch(root + path, {
        method,
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(TIMEOUT),
      });
      text = await response.text();
    } catch (cause) {
      const unseen = neverOpen(cause);
      throw Object.assign(new Error(unseen ? `no connection to the Coolify panel: ${why(cause)}` : why(cause)), { again: true, unseen });
    }
    if (!response.ok) {
      const again = response.status >= 500 || response.status === 429;
      throw Object.assign(new Error(`Coolify answered ${response.status} ${hide(text).slice(0, 300)}`.trim()), { again });
    }
    return text ? JSON.parse(text) : {};
  }

  const failed = (what, error, tries, unreached = false) =>
    Object.assign(new Error(hide(`${what}: ${why(error)}${tries > 1 ? ` (${tries} tries)` : ''}`)), { unreached });
  async function pause(what, error, tries) {
    const wait = WAITS[tries - 1];
    console.log(hide(`${what}: ${why(error)}; trying again in ${wait / 1000} s`));
    await sleep(wait);
  }

  /** A request that can be repeated without harm. The error it ends with has `unreached` when no try got to the panel. */
  async function api(what, method, path, body) {
    let unreached = true;
    for (let tries = 1; ; tries++) {
      try {
        return await once(method, path, body);
      } catch (error) {
        unreached &&= Boolean(error.unseen);
        if (!error.again || tries > WAITS.length) throw failed(what, error, tries, unreached);
        await pause(what, error, tries);
      }
    }
  }

  const resource = () => api('reading the resource', 'GET', `/applications/${app}`);
  const deployments = async () => {
    const list = await api('reading the deployments', 'GET', `/deployments/applications/${app}`);
    return list.deployments ?? list;
  };

  return {
    resource,

    setTag: (tag) => api('changing the tag', 'PATCH', `/applications/${app}`, { docker_registry_image_tag: tag }),

    /** Asks for a deploy, once. Returns its identifier. */
    async deploy() {
      const what = 'asking for the deploy';
      const known = new Set((await deployments()).map((d) => d.deployment_uuid));
      const started = async () => (await deployments()).find((d) => !known.has(d.deployment_uuid))?.deployment_uuid;
      for (let tries = 1; ; tries++) {
        try {
          // POST since Coolify 4.7 (GET answers 405).
          const answer = await once('POST', `/deploy?uuid=${app}&force=false`);
          const id = answer.deployments?.[0]?.deployment_uuid ?? (await started());
          if (!id) throw new Error(`Coolify started no deployment: ${hide(JSON.stringify(answer)).slice(0, 300)}`);
          return id;
        } catch (error) {
          if (!error.again) throw failed(what, error, tries);
          const last = tries > WAITS.length;
          if (!last) await pause(what, error, tries);
          // The answer was lost, not necessarily the request.
          const id = error.unseen ? undefined : await started();
          if (id) {
            console.log('Coolify had accepted it: following that deployment');
            return id;
          }
          if (last) throw failed(what, error, tries);
        }
      }
    },

    /** Waits for a deployment to end. Returns it, or undefined when it is still going after five minutes. */
    async finished(id) {
      for (let i = 0; i < POLLS; i++) {
        await sleep(POLL);
        const found = (await deployments()).find((d) => d.deployment_uuid === id);
        if (found && ['finished', 'failed', 'cancelled-by-user'].includes(found.status)) return found;
      }
      return undefined;
    },
  };
}
