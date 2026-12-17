// What tools/exposed/check.mjs looks for. Each rule has a name, a pattern and a made-up example: check.test.mjs puts the
// example in a repository and expects the command to find it. The examples are put together from pieces, so that neither
// this command nor GitHub takes this file for a leak. A new rule without an example fails the test.

const a = (n) => 'a1B2c3D4e5'.repeat(Math.ceil(n / 10)).slice(0, n);

/** Secrets: looked for everywhere, in Git, in its history and in what the sites serve. */
export const SECRETS = [
  ['private key', /-----BEGIN (?:[A-Z]+ )*PRIVATE KEY(?: BLOCK)?-----/, `-----BEGIN RSA ${'PRIVATE'} KEY-----`],
  ['GitHub token', /\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{40,})/, `ghp_${a(36)}`],
  ['GitLab token', /\bglpat-[A-Za-z0-9_-]{20,}/, `glpat-${a(20)}`],
  ['Docker Hub token', /\bdckr_(?:pat|oat)_[A-Za-z0-9_-]{20,}/, `dckr_pat_${a(27)}`],
  ['npm token', /\bnpm_[A-Za-z0-9]{36}\b/, `npm_${a(36)}`],
  ['Cloudflare token', /\bcf(?:ut|at|k)_[A-Za-z0-9_-]{30,}/, `cfut_${a(40)}`],
  ['Coolify token', /\b\d{1,4}\|[A-Za-z0-9]{40,}\b/, `12|${a(48)}`],
  ['AWS key', /\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/, `AKIA${a(16).toUpperCase()}`],
  ['Google API key', /\bAIza[A-Za-z0-9_-]{35}(?![A-Za-z0-9_-])/, `AIza${a(35)}`],
  ['Google sign-in secret', /\b(?:ya29\.[A-Za-z0-9_-]{30,}|GOCSPX-[A-Za-z0-9_-]{20,})/, `GOCSPX-${a(28)}`],
  ['OpenAI or Anthropic key', /\bsk-(?:ant-|proj-)?[A-Za-z0-9_-]{32,}/, `sk-ant-${a(40)}`],
  ['Hugging Face token', /\bhf_[A-Za-z0-9]{34}\b/, `hf_${a(34)}`],
  ['Slack token', /\bxox[abeoprs]-[A-Za-z0-9-]{20,}/, `xoxb-${a(30)}`],
  ['Slack or Discord webhook', /\bhooks\.slack\.com\/services\/\w+\/\w+\/\w+|\bdiscord(?:app)?\.com\/api\/webhooks\/\d+\/[\w-]{20,}/, `hooks.slack.com/${'services'}/T${a(8)}/B${a(8)}/${a(24)}`],
  ['Stripe key', /\b[sr]k_live_[A-Za-z0-9]{20,}/, `sk_live_${a(24)}`],
  ['SendGrid key', /\bSG\.[A-Za-z0-9_-]{16,}\.[A-Za-z0-9_-]{30,}/, `SG.${a(22)}.${a(43)}`],
  ['Telegram bot token', /\b\d{8,10}:AA[A-Za-z0-9_-]{33}(?![A-Za-z0-9_-])/, `123456789:AA${a(33)}`],
  ['JSON Web Token', /\beyJ[A-Za-z0-9_-]{15,}\.eyJ[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{10,}/, `eyJ${a(20)}.eyJ${a(20)}.${a(20)}`],
  ['password in an address', /\b[a-z][a-z0-9+]{1,14}:\/\/[^\s:@\/'"`$<>{}\\]{1,80}:[^\s@\/'"`$<>{}\\]{4,80}@[\w[]/, `postgres://me:${a(9)}@example.com/db`],
  ['authorization header', /\bauthorization["']?\s*[:=,]\s*["'`]?(?:bearer|basic|token)\s+[A-Za-z0-9._~+/|=-]{16,}/i, `Authorization: ${'Bearer'} ${a(40)}`],
  ['npm sign-in', /\b_(?:authToken|auth|password)\s*=\s*[A-Za-z0-9+/=_-]{12,}/, `//registry.npmjs.org/:_${'authToken'}=${a(36)}`],
  ['secret in a variable', /(?:TOKEN|SECRET|PASSWORD|PASSWD|SENHA|API_?KEY|ACCESS_KEY|PRIVATE_KEY)[A-Z0-9_]{0,30}["']?\s{0,4}[=:]\s{0,4}["']?[A-Za-z0-9|_\-/+]{20,}/, `MY_${'TOKEN'}=${a(30)}`],
  ['secret in quotes', /(?:token|secret|api[_-]?key|access[_-]?key|private[_-]?key)["']?\s{0,4}[=:]\s{0,4}["'`](?=[A-Za-z_\-/+.=|]{0,99}\d)(?=[\d_\-/+.=|]{0,99}[A-Za-z])[\w|\-/+.=]{20,}["'`]/i, `"api${'Key'}": "${a(24)}"`],
  ['password in quotes', /(?:password|passwd|senha)["']?\s{0,4}[=:]\s{0,4}(["'`])[^"'`\s$<>{}]{8,64}\1/i, `pass${'word'}: "${a(10)}"`],
];

/** Looked for only in what the sites serve: in the repository's notes these are normal. */
export const SERVED = [
  // (/home/runner is GitHub's own machine, the same for everybody: the engine built there has it inside)
  ['path of a computer', /\b[A-Za-z]:[\\/]{1,2}Users[\\/]{1,2}\w+|\/home\/(?!runner\/)[a-z]\w+\/|\/Users\/\w+\//, 'C:\\Users\\somebody\\x'],
  ['address of a local server', /\bhttps?:\/\/(?:localhost|127\.0\.0\.1|192\.168\.\d+\.\d+)\b/, 'http://localhost:4321/'],
  ['source map', /[#@]\s*sourceMappingURL=/, '//# sourceMappingURL=app.js.map'],
  ['address of the server panel', /\bcoolify\b|\bsslip\.io\b|\bhstgr\.cloud\b/i, 'https://coolify.example.com'],
];

/** Files that should not be there, by their path. */
export const SECRET_FILES = [
  ['settings file', /(?:^|\/)\.env(?!\.(?:example|sample)$)(?:\.[^/]*)?$|\.env$/i, 'deploy/.env.production'],
  ['key file', /\.(?:pem|p12|pfx|jks|keystore|kdbx|ppk)$|(?:^|\/)id_(?:rsa|dsa|ecdsa|ed25519)$/i, 'deploy/id_ed25519'],
  ['sign-in file', /(?:^|\/)(?:\.netrc|\.pgpass|\.htpasswd|\.git-credentials|\.docker\/config\.json|credentials\.json|settings\.local\.json)$/i, '.claude/settings.local.json'],
  // The supporter's material, in the repository's root on the user's computer and nowhere else
  ['private file of the user', /(?:^|\/)alvaro_(?:resume|logo)\.\w+$/i, 'alvaro_resume.txt'],
];

export const SERVED_FILES = [
  ['source map', /\.map$/i, 'assets/app.js.map'],
  ['Git folder', /(?:^|\/)\.git(?:\/|$|ignore$)/, '.git/HEAD'],
  ['file of the project', /(?:^|\/)(?:package(?:-lock)?\.json|tsconfig\.json|Dockerfile|Caddyfile|wrangler\.\w+|\.DS_Store|Thumbs\.db|[^/]+\.(?:ts|astro|md|log|bak|orig|sql|sh|ps1))$/i, 'docs/LANDING.md'],
];
