'use strict';

// Service list: home page + domains allowed to open inside the app
// (including each service's login / IdP domains). Matching is suffix-based:
// an entry 'facebook.com' also covers www./m./l./lm./graph.facebook.com, etc.
// Domains outside this list are BLOCKED silently (never forwarded to the
// default browser); tracker domains (doubleclick.net, snapchat.com,
// facebook.net, ...) live in a separate denylist in main.js and must not
// be added to this list.
const SERVICES = [
  {
    id: 'muse',
    name: 'Muse · Meta',
    home: 'https://muse.ai',
    color: '#5B8DEF',
    domains: ['muse.ai', 'meta.com', 'accounts.meta.com', 'facebook.com', 'fb.com',
      'instagram.com', 'accountscenter.meta.com', 'fbcdn.net', 'fbsbx.com', 'meta.ai'],
  },
];

function serviceById(id) {
  return SERVICES.find((s) => s.id === id) || SERVICES[0];
}

function hostAllowed(service, urlString) {
  let url;
  try {
    url = new URL(urlString);
  } catch {
    return false;
  }
  if (url.protocol === 'about:' || url.protocol === 'data:' || url.protocol === 'blob:') {
    return true;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return false;
  const host = url.hostname.toLowerCase();
  return service.domains.some((d) => host === d || host.endsWith('.' + d));
}

module.exports = { SERVICES, serviceById, hostAllowed };
