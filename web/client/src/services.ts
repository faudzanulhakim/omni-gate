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
