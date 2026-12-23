'use strict';

// Public proxy helpers: built-in presets handed over by the user, the
// ProxyScrape free-list API shape, and strict parsing of its text list.
// Pure module (no Electron) so it can be unit-tested with plain Node.
//
// Public proxies are third-party endpoints: they die quickly and the
// operator can see connection metadata. Nothing here ever activates
// one by itself; the user picks/tests explicitly in the UI.

const API_HOST = 'api.proxyscrape.com';

// Countries offered in the finder. Codes are the API's `country`
// parameter values; labels are shown as-is (country codes, no prose).
const COUNTRIES = [
  { code: 'us', label: 'US' },
  { code: 'jp', label: 'JP' },
  { code: 'sg', label: 'SG' },
  { code: 'de', label: 'DE' },
  { code: 'nl', label: 'NL' },
  { code: 'gb', label: 'GB' },
  { code: 'fr', label: 'FR' },
  { code: 'ca', label: 'CA' },
  { code: 'au', label: 'AU' },
  { code: 'kr', label: 'KR' },
  { code: 'hk', label: 'HK' },
  { code: 'id', label: 'ID' },
];

// Built-in public SOCKS5 presets (given by the user 2026-12-18).
// Stable ids so a deleted built-in stays deleted (hidden list) and
// test stats survive restarts.
const BUILTIN_PUBLIC_PROXIES = [
  { id: 'pub-us-68-71-247-130-4145', country: 'US', host: '68.71.247.130', port: 4145 },
  { id: 'pub-us-212-58-131-208-1080', country: 'US', host: '212.58.131.208', port: 1080 },
  { id: 'pub-us-34-229-190-39-47993', country: 'US', host: '34.229.190.39', port: 47993 },
  { id: 'pub-jp-43-133-21-24-3001', country: 'JP', host: '43.133.21.24', port: 3001 },
  { id: 'pub-sg-212-58-132-5-1080', country: 'SG', host: '212.58.132.5', port: 1080 },
];

function builtinPreset(entry) {
  return {
    id: entry.id,
    name: entry.country + ' · ' + entry.host + ':' + entry.port,
    type: 'socks5',
    host: entry.host,
    port: entry.port,
    username: '',
    password: '',
    config: '',
    endpoint: '',
    builtin: true,
    public: true,
    country: entry.country,
  };
}

function isCountryCode(code) {
  return COUNTRIES.some((c) => c.code === code);
}

// The one and only URL shape the finder may fetch (allowlist by
// construction: fixed host/path, country from the table above).
function apiUrl(country) {
  if (!isCountryCode(country)) return null;
  return 'https://' + API_HOST + '/v4/free-proxy-list/get'
    + '?request=display_proxies&proxy_format=protocolipport'
    + '&format=text&country=' + country + '&protocol=socks5';
}

function isValidIpv4(host) {
  if (typeof host !== 'string') return false;
  const parts = host.split('.');
  if (parts.length !== 4) return false;
  return parts.every((part) => /^\d{1,3}$/.test(part)
    && Number(part) <= 255
    && String(Number(part)) === part);
}

// Strict candidate validation: dotted IPv4 + port 1-65535 only.
// Hostnames are refused on purpose (the API returns IPs; anything
// else in the list is not trusted enough to dial).
function parseCandidate(raw) {
  if (typeof raw !== 'string') return null;
  const text = raw.trim();
  const match = text.match(/^(?:socks5:\/\/)?(\d{1,3}(?:\.\d{1,3}){3}):(\d{1,5})$/i);
  if (!match) return null;
  const host = match[1];
  const port = Number(match[2]);
  if (!isValidIpv4(host) || port < 1 || port > 65535) return null;
  return { host, port, key: host + ':' + port };
}

// Parse the API text list: one `socks5://ip:port` per line. Invalid
// lines are skipped, duplicates removed, order preserved.
function parseProxyList(text) {
  const seen = new Set();
  const out = [];
  for (const line of String(text || '').split(/\r?\n/)) {
    const candidate = parseCandidate(line);
    if (!candidate || seen.has(candidate.key)) continue;
    seen.add(candidate.key);
    out.push(candidate);
  }
  return out;
}

// Pick which candidates to test: skip endpoints already saved as
// presets or already known dead in this run, cap the count so a huge
// list never turns into an unbounded scan.
function pickCandidates(candidates, options) {
  const opts = options || {};
  const limit = Number.isInteger(opts.limit) && opts.limit > 0 ? opts.limit : 40;
  const skip = new Set(opts.skipKeys || []);
  const out = [];
  for (const candidate of candidates || []) {
    if (!candidate || skip.has(candidate.key)) continue;
    out.push(candidate);
    if (out.length >= limit) break;
  }
  return out;
}

function publicPresetName(countryLabel, host, port) {
  return String(countryLabel || '').toUpperCase() + ' publik · ' + host + ':' + port;
}

module.exports = {
  API_HOST,
  COUNTRIES,
  BUILTIN_PUBLIC_PROXIES,
  builtinPreset,
  isCountryCode,
  apiUrl,
  isValidIpv4,
  parseCandidate,
  parseProxyList,
  pickCandidates,
  publicPresetName,
};
