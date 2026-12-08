// Reference catalog of the built-in AI services. This is fixed reference
// data (names, official homepages, brand colors, login hints) — not user
// records. The user's own accounts live in the database; services they add
// themselves come back from the `listAccounts` action as custom services.

export interface ServiceDef {
  key: string;
  name: string;
  provider: string;
  url: string;
  color: string;
  loginHint: string;
  loginHintEn?: string;
  builtin: boolean;
}

export const BUILTIN_SERVICES: ServiceDef[] = [
  {
    key: "muse",
    name: "Muse",
    provider: "Meta",
    url: "https://muse.ai",
    color: "#7c5cff",
    loginHint: "Login pakai akun Meta / Facebook / Instagram",
    loginHintEn: "Sign in with a Meta / Facebook / Instagram account",
    builtin: true,
  },
  {
    key: "chatgpt",
    name: "ChatGPT",
    provider: "OpenAI",
    url: "https://chatgpt.com",
    color: "#10a37f",
    loginHint: "Login pakai email, Google, Microsoft, atau Apple",
    loginHintEn: "Sign in with email, Google, Microsoft, or Apple",
    builtin: true,
  },
  {
    key: "gemini",
    name: "Gemini",
    provider: "Google",
    url: "https://gemini.google.com",
    color: "#2f7df6",
    loginHint: "Login pakai akun Google",
    loginHintEn: "Sign in with a Google account",
    builtin: true,
  },
  {
    key: "claude",
    name: "Claude",
    provider: "Anthropic",
    url: "https://claude.ai",
    color: "#d97757",
    loginHint: "Login pakai email atau Google",
    loginHintEn: "Sign in with email or Google",
    builtin: true,
  },
  {
    key: "copilot",
    name: "Copilot",
    provider: "Microsoft",
    url: "https://copilot.microsoft.com",
    color: "#0f6cbd",
    loginHint: "Login pakai akun Microsoft",
    loginHintEn: "Sign in with a Microsoft account",
    builtin: true,
  },
  {
    key: "perplexity",
    name: "Perplexity",
    provider: "Perplexity AI",
    url: "https://www.perplexity.ai",
    color: "#20808d",
    loginHint: "Login pakai email, Google, atau Apple",
    loginHintEn: "Sign in with email, Google, or Apple",
    builtin: true,
  },
  {
    key: "deepseek",
    name: "DeepSeek",
    provider: "DeepSeek",
    url: "https://chat.deepseek.com",
    color: "#4d6bfe",
    loginHint: "Login pakai email atau Google",
    loginHintEn: "Sign in with email or Google",
    builtin: true,
  },
  {
    key: "grok",
    name: "Grok",
    provider: "xAI",
    url: "https://grok.com",
    color: "#3f4348",
    loginHint: "Login pakai akun X, Google, atau Apple",
    loginHintEn: "Sign in with an X, Google, or Apple account",
    builtin: true,
  },
];

export const CUSTOM_COLOR_CHOICES = [
  "#64748b",
  "#dc2626",
  "#ea580c",
  "#ca8a04",
  "#16a34a",
  "#0d9488",
  "#2563eb",
  "#7c3aed",
  "#db2777",
];
