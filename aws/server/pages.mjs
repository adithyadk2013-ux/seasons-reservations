/* Serves the pages of the app, which aws/build.py puts next to this file.
   With template.yaml, index.mjs uses it. With pages-only.yaml it is the whole program, and the data stays in Firebase. */
import { existsSync, readFileSync } from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';

const SITE = new URL('./site/', import.meta.url), list = existsSync(new URL('files.json', SITE)) ? JSON.parse(readFileSync(new URL('files.json', SITE), 'utf8')) : { files: {} };
const SAFE = { 'strict-transport-security': 'max-age=31536000', 'x-content-type-options': 'nosniff', 'x-frame-options': 'DENY', 'referrer-policy': 'same-origin' };
const setup = (t) => (!process.env.CLIENT_ID ? t : t.replace(/firebase: \{[\s\S]*?\n  \},/, () => `firebase: { projectId: 'aws', aws: ${JSON.stringify({ region: process.env.AWS_REGION, client: process.env.CLIENT_ID })} },`));
export function page(e) {
  let p = e.rawPath; const go = (to) => ({ statusCode: 302, headers: { ...SAFE, location: to, 'cache-control': 'no-store' }, body: '' });
  if (p === '/' && !list.real) return go('/test/');
  if (p === '/test') return go('/test/');
  if (p.endsWith('/')) p += 'index.html';
  const f = Object.hasOwn(list.files, p.slice(1)) ? list.files[p.slice(1)] : null; if (!f) return { statusCode: 404, headers: { ...SAFE, 'content-type': 'text/plain' }, body: 'Not found' };
  const own = p.endsWith('/setup.js'), tag = own ? '' : `"${f.tag}"`, h = { ...SAFE, 'content-type': f.type, 'cache-control': !own && /(^|&)v=/.test(e.rawQueryString || '') ? 'public, max-age=31536000, immutable' : 'no-cache', ...(tag ? { etag: tag } : {}) };
  if (tag && String((e.headers || {})['if-none-match'] || '').replace('W/', '') === tag) return { statusCode: 304, headers: h, body: '' };
  let d = readFileSync(new URL(f.at, SITE)); if (own) d = gzipSync(setup(gunzipSync(d).toString('utf8')));
  return { statusCode: 200, headers: f.gz ? { ...h, 'content-encoding': 'gzip' } : h, isBase64Encoded: true, body: d.toString('base64') };
}
export const handler = async (e) => page(e);
