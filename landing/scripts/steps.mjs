// What the two publishing scripts (deploy-pages.mjs, deploy-coolify.mjs) say: the step they are in, and the failure.

let step = '';

/** The step that starts now: printed, and named by a failure. */
export const startStep = (name) => {
  step = name;
  console.log(name);
};

// process.exit() right after a fetch trips a libuv assertion on Windows (Node 24, "UV_HANDLE_CLOSING"):
// set the exit code and return instead.
// On GitHub the message is also an annotation, which is read on the run's page without signing in.
export const fail = (message, code = 1) => {
  const text = step ? `step ${step}: ${message}` : message;
  console.error(text);
  if (process.env.GITHUB_ACTIONS) {
    console.log(`::error title=Landing not published::${text.replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A')}`);
  }
  process.exitCode = code;
};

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
