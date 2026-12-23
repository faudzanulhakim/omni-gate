'use strict';
/* Real self-update against the public GitHub Releases API.
   Check: GET repos/faudzanulhakim/omni-gate/releases/latest, compare
   tag_name with the running version. Download: the portable exe asset,
   streamed with progress, size + SHA-256 verified when the API gives a
   digest. Install: the running portable exe cannot overwrite itself,
   so a small PowerShell helper waits for this process to exit, swaps
   the new file over the old one (same folder + name, taskbar pin
   survives), and relaunches. Nothing downloads without a user click.
   OMNI_UPDATE_API_URL overrides the API endpoint for local tests only
   (loopback); production always talks to api.github.com. */
const fs = require('fs');
const path = require('path');
const http = require('http');
const https = require('https');
const crypto = require('crypto');
const { spawn } = require('child_process');

const RELEASE_API = 'https://api.github.com/repos/faudzanulhakim/omni-gate/releases/latest';
const EXE_ASSET = 'Omni-Gate-Portable.exe';
const APK_ASSET = 'omni-gate.apk';

function parseVersion(v) {
  const m = String(v || '').trim().replace(/^v/i, '').match(/^(\d+)\.(\d+)\.(\d+)/);
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}
function compareVersions(a, b) {
  const pa = parseVersion(a); const pb = parseVersion(b);
  if (!pa || !pb) return 0;
  for (let i = 0; i < 3; i++) if (pa[i] !== pb[i]) return pa[i] > pb[i] ? 1 : -1;
  return 0;
}
function apiUrl() {
  const override = process.env.OMNI_UPDATE_API_URL || '';
  if (override && /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//.test(override)) return override;
  return RELEASE_API;
}
function assetUrlOk(url) {
  try {
    const u = new URL(url);
    if (u.protocol === 'https:' && /(^|\.)github\.com$|(^|\.)githubusercontent\.com$/.test(u.hostname)) return true;
    // Local test stub only.
    return u.protocol === 'http:' && (u.hostname === '127.0.0.1' || u.hostname === 'localhost')
      && !!process.env.OMNI_UPDATE_API_URL;
  } catch { return false; }
}
function request(url, headers, redirects) {
  return new Promise((resolve, reject) => {
    let u;
    try { u = new URL(url); } catch { reject(new Error('bad-url')); return; }
    const lib = u.protocol === 'http:' ? http : https;
    const req = lib.request(u, { method: 'GET', headers }, (res) => {
      if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location) {
        res.resume();
        if ((redirects || 0) >= 6) { reject(new Error('too-many-redirects')); return; }
        resolve(request(new URL(res.headers.location, u).toString(), headers, (redirects || 0) + 1));
        return;
      }
      resolve(res);
    });
    req.setTimeout(30000, () => req.destroy(new Error('timeout')));
    req.on('error', reject);
    req.end();
  });
}
async function fetchJson(url) {
  const res = await request(url, {
    'User-Agent': 'OmniGate-Updater', Accept: 'application/vnd.github+json',
  });
  const chunks = [];
  for await (const c of res) chunks.push(c);
  const text = Buffer.concat(chunks).toString('utf8');
  if (res.statusCode !== 200) {
    const err = new Error('HTTP ' + res.statusCode);
    err.code = 'http-' + res.statusCode;
    throw err;
  }
  return JSON.parse(text);
}

/* -> { ok, current, latest, updateAvailable, notes, htmlUrl,
        asset:{name,size,digest,url}|null, apk:{...}|null }
   or { ok:false, current, error } */
async function checkForUpdate(currentVersion) {
  let rel;
  try {
    rel = await fetchJson(apiUrl());
  } catch (e) {
    return { ok: false, current: currentVersion, error: e.code || e.message || 'network' };
  }
  const latest = String(rel.tag_name || '').replace(/^v/i, '');
  if (!parseVersion(latest)) {
    return { ok: false, current: currentVersion, error: 'bad-release-data' };
  }
  const pick = (name) => {
    const a = (rel.assets || []).find((x) => x && x.name === name);
    if (!a || !assetUrlOk(a.browser_download_url || '')) return null;
    return {
      name: a.name,
      size: Number(a.size) || 0,
      digest: typeof a.digest === 'string' ? a.digest.replace(/^sha256:/i, '') : '',
      url: a.browser_download_url,
    };
  };
  return {
    ok: true,
    current: currentVersion,
    latest,
    updateAvailable: compareVersions(latest, currentVersion) > 0,
    notes: String(rel.body || '').slice(0, 4000),
    htmlUrl: typeof rel.html_url === 'string' ? rel.html_url : '',
    asset: pick(EXE_ASSET),
    apk: pick(APK_ASSET),
    checkedAt: new Date().toISOString(),
  };
}

/* Stream the asset to destPath, reporting {received,total,percent}.
   Verifies size and SHA-256 when known; deletes the file on mismatch. */
async function downloadAsset(asset, destPath, onProgress) {
  const res = await request(asset.url, { 'User-Agent': 'OmniGate-Updater' });
  if (res.statusCode !== 200) {
    res.resume();
    const err = new Error('HTTP ' + res.statusCode); err.code = 'http-' + res.statusCode;
    throw err;
  }
  const total = Number(res.headers['content-length']) || asset.size || 0;
  const hash = crypto.createHash('sha256');
  let received = 0;
  const out = fs.createWriteStream(destPath);
  try {
    for await (const chunk of res) {
      received += chunk.length;
      hash.update(chunk);
      if (!out.write(chunk)) await new Promise((r) => out.once('drain', r));
      if (onProgress) onProgress({ received, total, percent: total ? Math.floor(received * 100 / total) : 0 });
    }
    await new Promise((resolve, reject) => { out.end(resolve); out.on('error', reject); });
  } catch (e) {
    out.destroy();
    try { fs.unlinkSync(destPath); } catch { /* already gone */ }
    throw e;
  }
  const sha256 = hash.digest('hex');
  if (asset.size && received !== asset.size) {
    try { fs.unlinkSync(destPath); } catch { /* ignore */ }
    const err = new Error('size-mismatch'); err.code = 'size-mismatch'; throw err;
  }
  if (asset.digest && sha256.toLowerCase() !== asset.digest.toLowerCase()) {
    try { fs.unlinkSync(destPath); } catch { /* ignore */ }
    const err = new Error('hash-mismatch'); err.code = 'hash-mismatch'; throw err;
  }
  return { path: destPath, size: received, sha256 };
}

function psQuote(s) { return "'" + String(s).replace(/'/g, "''") + "'"; }
/* Helper script: wait for the app pid to exit, swap new over old with
   retries (the portable extractor may hold the file briefly), relaunch. */
function helperScript(pid, sourcePath, targetPath) {
  return [
    '$ErrorActionPreference = "SilentlyContinue"',
    'try { Wait-Process -Id ' + Number(pid) + ' -Timeout 120 } catch {}',
    'Start-Sleep -Milliseconds 600',
    '$src = ' + psQuote(sourcePath),
    '$dst = ' + psQuote(targetPath),
    'for ($i = 0; $i -lt 40; $i++) {',
    '  try { Move-Item -LiteralPath $src -Destination $dst -Force -ErrorAction Stop; break }',
    '  catch { Start-Sleep -Milliseconds 500 }',
    '}',
    'if (Test-Path -LiteralPath $dst) { Start-Process -FilePath $dst }',
    'Remove-Item -LiteralPath $PSCommandPath -Force',
    '',
  ].join('\r\n');
}
function spawnInstallHelper(pid, sourcePath, targetPath, helperDir) {
  const scriptPath = path.join(helperDir, 'omni-gate-update-helper.ps1');
  fs.writeFileSync(scriptPath, helperScript(pid, sourcePath, targetPath), 'utf8');
  const child = spawn('powershell.exe',
    ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-File', scriptPath],
    { detached: true, stdio: 'ignore', windowsHide: true });
  child.unref();
  return scriptPath;
}
/* The swap itself, factored out so tests can prove it on any OS. */
function swapInPlace(sourcePath, targetPath) {
  fs.renameSync(sourcePath, targetPath);
  return targetPath;
}
function dirWritable(dir) {
  try {
    const probe = path.join(dir, '.omni-gate-write-test-' + process.pid);
    fs.writeFileSync(probe, 'x');
    fs.unlinkSync(probe);
    return true;
  } catch { return false; }
}

module.exports = {
  RELEASE_API, EXE_ASSET, APK_ASSET,
  parseVersion, compareVersions, checkForUpdate, downloadAsset,
  helperScript, spawnInstallHelper, swapInPlace, dirWritable,
};
