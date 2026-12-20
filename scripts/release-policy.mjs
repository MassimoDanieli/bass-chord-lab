// Release policy. Keep this independent of application dependencies.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, lstatSync } from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';

const root = 'public';
const origin = 'https://chords.massimodanieli.com';
const live = process.argv.includes('--live');
const read = path => readFileSync(path, 'utf8');
const policy = read('public/_headers').trim().replaceAll('\r\n', '\n');
const baseline = {
  "Content-Security-Policy": "default-src 'none'; base-uri 'none'; object-src 'none'; frame-ancestors 'none'; form-action 'none'; script-src 'self'; script-src-attr 'none'; style-src 'self'; style-src-attr 'none'; img-src 'self' data:; connect-src 'self'; media-src 'self'",
  "Strict-Transport-Security": "max-age=31536000",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(), midi=()"
};
const expected = Object.entries(baseline);
assert.equal(policy, ['/*', ...expected.map(([name, value]) => '  ' + name + ': ' + value)].join('\n') + "\n\n/samples/*\n  Cache-Control: public, max-age=604800",
  'Review the browser policy and its tests together');

const pages = [["/", "index.html", "text/html"],
  ["/app.js", "app.js", "text/javascript"],
  ["/songs.js", "songs.js", "text/javascript"],
  ["/samples/piano/69-1.mp3", "samples/piano/69-1.mp3", "audio/mpeg"]];
function checkHtml(html, url) {
  assert.match(html, /<title>Bass Chord Lab/);
  for (const m of html.matchAll(/<(?:script|link)\b[^>]*?\s(?:src|href)=["']([^"']+)["']/gi)) {
    const asset = new URL(m[1], origin + url);
    if (asset.protocol === 'data:' && asset.href.startsWith('data:image/')) continue;
    assert.equal(asset.origin, origin, 'Page resources must be local');
  }
}

function checkSource() {
  for (const name of readdirSync('.github/workflows').filter(n => /\.ya?ml$/.test(n))) {
    const yaml = read('.github/workflows/' + name);
    for (const match of yaml.matchAll(/^\s*(?:-\s*)?uses:\s*(\S+)/gm))
      assert.match(match[1], /^[\w./-]+@[0-9a-f]{40}$/, 'Pin actions to full commit IDs');
    assert.doesNotMatch(yaml, /^\s*pull_request_target\s*:/m);
  }
  const pkg = JSON.parse(read('package.json'));
  assert.equal(Object.keys(pkg.dependencies || {}).length, 0, 'Review new runtime dependencies');
  function checkFiles(dir) {
    for (const file of readdirSync(dir)) {
      const path = dir + '/' + file;
      const stat = lstatSync(path);
      assert(!stat.isSymbolicLink() && !file.startsWith('.'), 'No links or hidden files in the site');
      if (stat.isDirectory()) checkFiles(path);
      else assert(file === '_headers' || /\.(?:html|js|css|mp3|txt|md|json)$/i.test(file), 'Unexpected asset type: ' + file);
    }
  }
  checkFiles(root);
  for (const [url, file] of pages) {
    const data = readFileSync(root + '/' + file);
    assert(data.length > 0);
    if (file.endsWith('.html')) checkHtml(data.toString(), url);
  }
  assert.equal(read(root + '/_headers').trim().replaceAll('\r\n', '\n'), policy);
  console.log('Release policy passed: assets, workflow pins and browser rules');
}

async function checkLive() {
  for (const [url, file, mime] of pages) {
    const response = await fetch(origin + url, { redirect: 'error', signal: AbortSignal.timeout(12000) });
    assert.equal(response.status, 200, url);
    for (const [name, value] of expected) assert.equal(response.headers.get(name), value, name + ' on ' + url);
    assert.equal(response.headers.get('content-type')?.split(';')[0], mime, url);
    const body = Buffer.from(await response.arrayBuffer());
    assert(body.length > 0);
    if (mime === 'text/html') checkHtml(body.toString(), url);
    if (mime === 'audio/mpeg') assert.equal(response.headers.get('cache-control'), 'public, max-age=604800');
    assert(body.equals(readFileSync('public/' + file)), 'Release mismatch: ' + url);
    console.log('Verified HTTPS', url, response.status);
  }
}

if (!live) checkSource();
else {
  for (let attempt = 1; ; attempt++) {
    try { await checkLive(); break; }
    catch (e) {
      // Workers Builds publishes independently of this read-only GitHub job.
      const attempts = process.env.GITHUB_EVENT_NAME === "push" ? 33 : 10;
      if (attempt >= attempts) throw e;
      console.warn('Waiting for deployment', attempt);
      await delay(15000);
    }
  }
}
