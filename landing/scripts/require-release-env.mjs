// The release build (`npm run build:release`, the one that is published) refuses to run unless the three addresses are
// said, not assumed: PUBLIC_SOURCE_URL (the GPL source link), SITE_URL (canonical, hreflang and og URLs) and
// PUBLIC_APP_URL (the main button). `npm run build` keeps the defaults for local work and the checks.
const required = ['SITE_URL', 'PUBLIC_APP_URL', 'PUBLIC_SOURCE_URL'];
const problems = [];
for (const name of required) {
  const value = (process.env[name] || '').trim();
  if (!value) {
    problems.push(`${name} is not set`);
    continue;
  }
  let url;
  try {
    url = new URL(value);
  } catch {
    problems.push(`${name} is not a URL: ${value}`);
    continue;
  }
  if (url.protocol !== 'https:') problems.push(`${name} must be https: ${value}`);
  if (/\.example$|^localhost$|^127\./.test(url.hostname)) problems.push(`${name} is a placeholder or local: ${value}`);
}
if (problems.length) {
  console.error(`Release build stopped:\n  ${problems.join('\n  ')}`);
  process.exit(1);
}
console.log(`Release build for ${process.env.SITE_URL} (app ${process.env.PUBLIC_APP_URL}, source ${process.env.PUBLIC_SOURCE_URL})`);
