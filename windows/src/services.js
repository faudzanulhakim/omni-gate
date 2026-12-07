'use strict';

// Daftar layanan: halaman utama + domain yang boleh dibuka di dalam aplikasi
// (termasuk domain login / IdP tiap layanan). Pencocokan bersifat suffix:
// entri 'facebook.com' juga mencakup www./m./l./lm./graph.facebook.com, dst.
// Domain di luar daftar ini DIBLOKIR diam-diam (tidak pernah diteruskan ke
// browser bawaan); domain tracker (doubleclick.net, snapchat.com,
// facebook.net, ...) ada di denylist terpisah di main.js dan tidak boleh
// masuk daftar ini.
const SERVICES = [
  {
    id: 'muse',
    name: 'Muse',
    home: 'https://muse.ai',
    color: '#5B8DEF',
    domains: ['muse.ai', 'meta.com', 'accounts.meta.com', 'facebook.com', 'fb.com',
      'instagram.com', 'accountscenter.meta.com', 'fbcdn.net', 'fbsbx.com', 'meta.ai'],
  },
  {
    id: 'chatgpt',
    name: 'ChatGPT',
    home: 'https://chatgpt.com',
    color: '#0FA47A',
    domains: ['chatgpt.com', 'chat.openai.com', 'openai.com', 'auth.openai.com',
      'accounts.google.com', 'login.microsoftonline.com', 'microsoftonline.com',
      'appleid.apple.com'],
  },
  {
    id: 'gemini',
    name: 'Gemini',
    home: 'https://gemini.google.com',
    color: '#E8710A',
    domains: ['gemini.google.com', 'google.com', 'accounts.google.com',
      'gstatic.com', 'googleapis.com', 'googleusercontent.com'],
  },
  {
    id: 'claude',
    name: 'Claude',
    home: 'https://claude.ai',
    color: '#d97757',
    domains: ['claude.ai', 'anthropic.com', 'accounts.google.com', 'appleid.apple.com'],
  },
  {
    id: 'copilot',
    name: 'Copilot',
    home: 'https://copilot.microsoft.com',
    color: '#2F80ED',
    domains: ['copilot.microsoft.com', 'microsoft.com', 'login.microsoftonline.com',
      'microsoftonline.com', 'live.com'],
  },
  {
    id: 'perplexity',
    name: 'Perplexity',
    home: 'https://www.perplexity.ai',
    color: '#20808d',
    domains: ['perplexity.ai', 'accounts.google.com', 'appleid.apple.com'],
  },
  {
    id: 'deepseek',
    name: 'DeepSeek',
    home: 'https://chat.deepseek.com',
    color: '#4d6bfe',
    domains: ['deepseek.com', 'accounts.google.com', 'appleid.apple.com'],
  },
  {
    id: 'grok',
    name: 'Grok',
    home: 'https://grok.com',
    color: '#888888',
    domains: ['grok.com', 'x.com', 'twitter.com', 'accounts.google.com', 'appleid.apple.com'],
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
