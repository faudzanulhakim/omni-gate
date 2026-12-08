import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { setFailureNoticeText } from "@hatch/space-sdk/client";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";
import { api, type ApiResponse } from "./api";
import { BUILTIN_SERVICES, CUSTOM_COLOR_CHOICES, type ServiceDef } from "./services";
import { getStoredLocale, LocaleContext, translate, useT, type Locale } from "./i18n";
import {
  ArrowDownToLine, ArrowUpFromLine, Check, Copy, ExternalLink, LayoutGrid,
  Moon, Pencil, Plus, RefreshCw, Search, Sun, Trash2, X,
} from "lucide-react";

setFailureNoticeText(() => translate(getStoredLocale(), "error.saveFailed"));
const FIELDS = actionFields<typeof Actions>();

type Data = ApiResponse<typeof api, "listAccounts">;
type Account = Data["accounts"][number];
type ThemeChoice = "system" | "dark" | "light";
type Sheet =
  | { kind: "add-account"; serviceKey: string }
  | { kind: "edit-account"; account: Account }
  | { kind: "add-service" }
  | { kind: "delete-account"; account: Account }
  | { kind: "delete-service"; service: ServiceDef }
  | null;

// Server-side messages arrive in English (server/src/actions.ts); map the
// known ones back to Indonesian when the UI locale is Indonesian.
const SERVER_ERROR_ID: Record<string, string> = {
  "Account label is required": "Label akun wajib diisi",
  "Service name is required": "Nama layanan wajib diisi",
  "URL must start with http:// or https://": "URL harus diawali http:// atau https://",
  "Sync file is too large (max 1 MB).": "File sinkronisasi terlalu besar (maksimal 1 MB).",
  "Sync file is not valid JSON.": "File sinkronisasi bukan JSON yang valid.",
  "Sync file must be a single JSON object.": "File sinkronisasi harus berupa satu objek JSON.",
  'Unknown sync file format (format must be "omni-gate-sync").': 'Format file tidak dikenal (format harus "omni-gate-sync").',
  "Unsupported sync file version (must be version 1).": "Versi file sinkronisasi tidak didukung (harus versi 1).",
  "Corrupt sync file: accounts and services must be arrays.": "File sinkronisasi rusak: accounts dan services harus berupa array.",
};

function friendlyError(error: unknown): string {
  const issues = (error as { issues?: { message?: string }[] } | null | undefined)?.issues;
  const first = issues?.find((i) => typeof i?.message === "string")?.message;
  const locale = getStoredLocale();
  if (first) return locale === "id" ? (SERVER_ERROR_ID[first] ?? first) : first;
  return translate(locale, "error.saveFailed");
}
function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const first = words[0]?.charAt(0) ?? "?";
  const second = words.length > 1 ? (words[1]?.charAt(0) ?? "") : "";
  return (first + second).toUpperCase();
}
function pad2(n: number): string { return String(n).padStart(2, "0"); }
function hostOf(url: string): string {
  try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return url; }
}


function IconStar({ filled, size = 17 }: { filled: boolean; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinejoin="miter" aria-hidden="true">
      <path d="M12 2.5 15.09 8.76 22 9.77 17 14.64 18.18 21.5 12 18.27 5.82 21.5 7 14.64 2 9.77 8.91 8.76Z" />
    </svg>
  );
}

function ServiceChip({ service, size = 44 }: { service: ServiceDef; size?: number }) {
  return (
    <span aria-hidden="true" className="flex shrink-0 items-center justify-center font-mono font-bold text-white"
      style={{ width: size, height: size, backgroundColor: service.color, fontSize: Math.round(size * 0.34), borderRadius: 8, boxShadow: "inset 0 0 0 1px rgba(0,0,0,.18)" }}>
      {initials(service.name)}
    </span>
  );
}

function StickerTag({ children, tone = "accent" }: { children: ReactNode; tone?: "accent" | "ink" | "paper" }) {
  const cls = tone === "accent" ? "bg-[var(--accent)] text-[var(--accent-ink)]" : tone === "ink" ? "bg-[var(--text)] text-[var(--bg)]" : "bg-[var(--surface)] text-[var(--text)]";
  return <span className={`inline-flex -rotate-2 items-center gap-1 rounded border border-[var(--border)] px-2 py-0.5 font-mono text-xs font-bold uppercase tracking-wide ${cls}`}>{children}</span>;
}

function SheetShell({ title, subtitle, onClose, children }: { title: string; subtitle?: string; onClose: () => void; children: ReactNode }) {
  const { t } = useT();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-5" role="dialog" aria-modal="true" aria-label={title}>
      <button type="button" aria-label={t("sheet.closeDialog")} onClick={onClose} className="absolute inset-0 cursor-default bg-black/65" />
      <div className="og-sheet relative max-h-[92dvh] w-full max-w-lg overflow-y-auto border-2 border-[var(--border)] bg-[var(--surface)] p-5 pb-safe shadow-[var(--shadow-hard-lg)] sm:rounded-[var(--radius-lg)] rounded-t-[var(--radius-lg)]">
        <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-[var(--line)] sm:hidden" aria-hidden="true" />
        <div className="mb-5 flex items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-extrabold tracking-tight text-[var(--text)]">{title}</h2>
            {subtitle ? <p className="mt-0.5 text-sm text-[var(--dim)]">{subtitle}</p> : null}
          </div>
          <button type="button" onClick={onClose} aria-label={t("sheet.close")} className="btn-hard flex h-9 w-9 shrink-0 items-center justify-center bg-[var(--surface)] text-[var(--text)]"><X size={18} /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

const inputCls = "w-full rounded-[var(--radius-sm)] border-2 border-[var(--line)] bg-[var(--bg)] px-3.5 py-2.5 text-base text-[var(--text)] outline-none placeholder:text-[var(--dim)] focus:border-[var(--border)] focus:bg-[var(--surface)]";
const labelCls = "mb-1.5 block font-mono text-xs font-bold uppercase tracking-[0.08em] text-[var(--dim)]";
const submitCls = "btn-hard flex w-full items-center justify-center gap-2 bg-[var(--accent)] px-4 py-3 text-base font-bold text-[var(--accent-ink)] disabled:opacity-50 hover:bg-[var(--accent-hover)]";

interface AccountFormValues { serviceId: string; label: string; loginHint: string; plan: string; note: string; }

function AccountForm({ services, initial, lockService, pending, error, submitLabel, onSubmit }: {
  services: ServiceDef[]; initial: AccountFormValues; lockService: boolean; pending: boolean; error: string | null; submitLabel: string; onSubmit: (v: AccountFormValues) => void;
}) {
  const { t } = useT();
  const [serviceId, setServiceId] = useState(initial.serviceId);
  const [label, setLabel] = useState(initial.label);
  const [loginHint, setLoginHint] = useState(initial.loginHint);
  const [plan, setPlan] = useState(initial.plan);
  const [note, setNote] = useState(initial.note);
  const [labelError, setLabelError] = useState<string | null>(null);
  const selected = services.find((s) => s.key === serviceId);
  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!label.trim()) { setLabelError(t("form.labelRequired")); return; }
    setLabelError(null);
    onSubmit({ serviceId, label: label.trim(), loginHint: loginHint.trim(), plan: plan.trim(), note: note.trim() });
  }
  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label htmlFor="acc-service" className={labelCls}>{t("form.service")}</label>
        <div className="flex items-center gap-2.5">
          {selected ? <ServiceChip service={selected} size={40} /> : null}
          <select id="acc-service" aria-label={t("form.service")} className={`${inputCls} flex-1`} value={serviceId} disabled={lockService} onChange={(e) => setServiceId(e.target.value)}>
            {services.map((s) => <option key={s.key} value={s.key}>{s.name}</option>)}
          </select>
        </div>
      </div>
      <div>
        <label htmlFor="acc-label" className={labelCls}>{t("form.label")}</label>
        <input id="acc-label" aria-label={t("form.label")} {...FIELDS.addAccount.label} className={inputCls} value={label} onChange={(e) => setLabel(e.target.value)} placeholder={t("form.labelPlaceholder")} autoFocus />
        {labelError ? <p className="mt-1.5 text-sm font-medium text-[var(--danger)]">{labelError}</p> : null}
      </div>
      <div>
        <label htmlFor="acc-login" className={labelCls}>{t("form.loginHint")}</label>
        <input id="acc-login" aria-label={t("form.loginHint")} {...FIELDS.addAccount.loginHint} className={inputCls} value={loginHint} onChange={(e) => setLoginHint(e.target.value)} placeholder={t("form.loginHintPlaceholder")} />
        <p className="mt-1.5 text-xs leading-relaxed text-[var(--dim)]">{t("form.loginHintNote")}</p>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="acc-plan" className={labelCls}>{t("form.plan")}</label>
          <input id="acc-plan" aria-label={t("form.plan")} {...FIELDS.addAccount.plan} className={inputCls} value={plan} onChange={(e) => setPlan(e.target.value)} placeholder={t("form.planPlaceholder")} />
        </div>
        <div>
          <label htmlFor="acc-note" className={labelCls}>{t("form.note")}</label>
          <input id="acc-note" aria-label={t("form.note")} {...FIELDS.addAccount.note} className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} placeholder={t("form.notePlaceholder")} />
        </div>
      </div>
      {error ? <p className="rounded-[var(--radius-sm)] bg-[var(--danger-bg)] px-3 py-2 text-sm font-medium text-[var(--danger)]">{error}</p> : null}
      <button type="submit" disabled={pending} className={submitCls}>{pending ? t("form.saving") : submitLabel}</button>
    </form>
  );
}

function CustomServiceForm({ pending, error, onSubmit }: { pending: boolean; error: string | null; onSubmit: (v: { name: string; url: string; color: string }) => void }) {
  const { t } = useT();
  const [name, setName] = useState("");
  const [url, setUrl] = useState("https://");
  const [color, setColor] = useState<string>(CUSTOM_COLOR_CHOICES[5] ?? "#0d9488");
  const [formError, setFormError] = useState<string | null>(null);
  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) { setFormError(t("form.serviceNameRequired")); return; }
    if (!/^https?:\/\/.+/i.test(url.trim())) { setFormError(t("form.urlRequired")); return; }
    setFormError(null);
    onSubmit({ name: name.trim(), url: url.trim(), color });
  }
  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label htmlFor="svc-name" className={labelCls}>{t("form.serviceName")}</label>
        <input id="svc-name" aria-label={t("form.serviceName")} {...FIELDS.addCustomService.name} className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder={t("form.serviceNamePlaceholder")} autoFocus />
      </div>
      <div>
        <label htmlFor="svc-url" className={labelCls}>{t("form.serviceUrl")}</label>
        <input id="svc-url" aria-label={t("form.serviceUrl")} {...FIELDS.addCustomService.url} className={inputCls} value={url} onChange={(e) => setUrl(e.target.value)} inputMode="url" placeholder="https://…" />
        {url.trim().length > 8 ? <p className="mt-1.5 font-mono text-xs text-[var(--dim)]">{hostOf(url.trim())}</p> : null}
      </div>
      <div>
        <span className={labelCls}>{t("form.color")}</span>
        <div className="flex flex-wrap items-center gap-2.5">
          <span aria-hidden="true" className="flex h-11 w-11 items-center justify-center rounded-lg font-mono text-sm font-bold text-white" style={{ backgroundColor: color }}>{initials(name || "Baru")}</span>
          {CUSTOM_COLOR_CHOICES.map((c) => (
            <button key={c} type="button" aria-label={t("form.colorAria", { color: c })} aria-pressed={color === c} onClick={() => setColor(c)} className="h-9 w-9 rounded-lg border-2 border-[var(--border)]" style={{ backgroundColor: c, outline: color === c ? "3px solid var(--accent)" : "none", outlineOffset: 2 }} />
          ))}
        </div>
      </div>
      {formError ? <p className="text-sm font-medium text-[var(--danger)]">{formError}</p> : null}
      {error ? <p className="text-sm font-medium text-[var(--danger)]">{error}</p> : null}
      <button type="submit" disabled={pending} className={submitCls}>{pending ? t("form.saving") : t("form.addService")}</button>
    </form>
  );
}

function ConfirmSheet({ title, body, error, pending, onClose, onConfirm }: { title: string; body: ReactNode; error: string | null; pending: boolean; onClose: () => void; onConfirm: () => void }) {
  const { t } = useT();
  return (
    <SheetShell title={title} onClose={onClose}>
      <p className="text-base leading-relaxed">{body}</p>
      {error ? <p className="mt-3 text-sm font-medium text-[var(--danger)]">{error}</p> : null}
      <div className="mt-6 flex gap-3">
        <button type="button" onClick={onClose} className="btn-hard flex-1 bg-[var(--surface)] px-4 py-2.5 font-semibold">{t("confirm.cancel")}</button>
        <button type="button" disabled={pending} onClick={onConfirm} className="btn-hard flex-1 bg-[var(--danger)] px-4 py-2.5 font-bold text-white disabled:opacity-50">{pending ? t("confirm.deleting") : t("confirm.delete")}</button>
      </div>
    </SheetShell>
  );
}

function AccountCard({ account, service, index, dark = false, onToggleFavorite, onEdit, onDelete }: {
  account: Account; service: ServiceDef; index: number; dark?: boolean;
  onToggleFavorite: () => void; onEdit: () => void; onDelete: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const { t } = useT();
  async function copyHint() {
    if (!account.loginHint) return;
    try { await navigator.clipboard.writeText(account.loginHint); setCopied(true); window.setTimeout(() => setCopied(false), 1400); } catch { /* clipboard unavailable */ }
  }
  const metaColor = dark ? "text-[#a8a392]" : "text-[var(--dim)]";
  return (
    <article className={`group relative flex gap-3 px-3.5 py-3.5 sm:px-4 ${dark ? "" : "hover:bg-[var(--surface-alt)]/60"}`}>
      <span aria-hidden="true" className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border font-mono text-[13px] font-bold ${account.favorite ? "border-transparent bg-[var(--accent)] text-[var(--accent-ink)]" : dark ? "border-[#3a3a42] bg-[#222228] text-[#f4f1e8]" : "border-[var(--border)] bg-[var(--surface)] text-[var(--text)]"}`}>{pad2(index + 1)}</span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <h3 className="truncate text-base font-bold leading-tight">{account.label}</h3>
          {account.plan ? <span className={`rounded border px-1.5 py-px font-mono text-xs font-bold uppercase tracking-wide ${dark ? "border-[#3a3a42] text-[#f4f1e8]" : "border-[var(--border)] bg-[var(--bg)]"}`}>{account.plan}</span> : null}
        </div>
        <div className={`mt-0.5 flex min-w-0 items-center gap-1.5 font-mono text-xs ${metaColor}`}>
          <span className="truncate">{account.loginHint || t("card.noLoginHint")}</span>
          {account.loginHint ? (
            <button type="button" onClick={copyHint} aria-label={t("card.copyHintAria", { label: account.label })} className={`flex h-6 w-6 shrink-0 items-center justify-center rounded ${dark ? "hover:bg-white/15" : "hover:bg-black/10"}`} title={t("card.copyHint")}>
              {copied ? <Check size={13} /> : <Copy size={13} />}
            </button>
          ) : null}
          {copied ? <span role="status" className="text-xs font-semibold">{t("card.copied")}</span> : null}
        </div>
        {account.note ? <p className={`mt-1 line-clamp-2 text-[13px] leading-snug ${metaColor}`}>{account.note}</p> : null}
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          <a href={service.url} target="_blank" rel="noopener noreferrer" aria-label={t("card.openAria", { service: service.name, label: account.label })} className="btn-hard inline-flex items-center gap-1.5 bg-[var(--accent)] px-3.5 py-1.5 text-sm font-bold text-[var(--accent-ink)] hover:bg-[var(--accent-hover)]">{t("card.open")} <ExternalLink size={14} /></a>
          <button type="button" onClick={onToggleFavorite} aria-label={account.favorite ? t("card.removeFavAria", { label: account.label }) : t("card.addFavAria", { label: account.label })} aria-pressed={account.favorite} className={`inline-flex h-8 w-8 items-center justify-center rounded-md ${account.favorite ? "text-[var(--accent)]" : metaColor} ${dark ? "hover:bg-white/15" : "hover:bg-black/10"}`}><IconStar filled={account.favorite} /></button>
          <button type="button" onClick={onEdit} aria-label={t("card.editAria", { label: account.label })} className={`inline-flex h-8 w-8 items-center justify-center rounded-md ${metaColor} ${dark ? "hover:bg-white/15" : "hover:bg-black/10"}`}><Pencil size={16} /></button>
          <button type="button" onClick={onDelete} aria-label={t("card.deleteAria", { label: account.label })} className={`inline-flex h-8 w-8 items-center justify-center rounded-md ${metaColor} ${dark ? "hover:bg-white/15" : "hover:bg-black/10"} hover:text-[var(--danger)]`}><Trash2 size={16} /></button>
        </div>
      </div>
    </article>
  );
}

export function App() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<string>("all");
  const [sheet, setSheet] = useState<Sheet>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [syncResult, setSyncResult] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [syncBusy, setSyncBusy] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const syncRef = useRef<HTMLElement>(null);
  const [noteDismissed, setNoteDismissed] = useState(() => typeof window !== "undefined" && window.localStorage.getItem("multi-ai-akun-note") === "dismissed");
  const [theme, setTheme] = useState<ThemeChoice>(() => {
    if (typeof window === "undefined") return "system";
    const saved = window.localStorage.getItem("multi-ai-akun-theme");
    return saved === "dark" || saved === "light" ? saved : "system";
  });
  const [locale, setLocale] = useState<Locale>(() => getStoredLocale());
  const t = (key: string, vars?: Record<string, string | number>) => translate(locale, key, vars);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === "system") { root.removeAttribute("data-theme"); window.localStorage.removeItem("multi-ai-akun-theme"); }
    else { root.setAttribute("data-theme", theme); window.localStorage.setItem("multi-ai-akun-theme", theme); }
  }, [theme]);
  useEffect(() => {
    document.documentElement.lang = locale;
    window.localStorage.setItem("multi-ai-akun-locale", locale);
  }, [locale]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); searchRef.current?.focus(); searchRef.current?.select(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const data = useQuery({ queryKey: ["accounts"], queryFn: () => api.listAccounts({}) });
  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["accounts"] });

  const addAccount = useMutation({
    mutationFn: async (v: AccountFormValues) => await api.addAccount({ serviceId: v.serviceId, label: v.label, loginHint: v.loginHint, plan: v.plan, note: v.note }),
    onSuccess: () => { invalidate(); setSheet(null); setFormError(null); },
    onError: (e) => setFormError(friendlyError(e)),
  });
  const updateAccount = useMutation({
    mutationFn: async (v: AccountFormValues & { id: number }) => await api.updateAccount({ id: v.id, label: v.label, loginHint: v.loginHint, plan: v.plan, note: v.note }),
    onSuccess: () => { invalidate(); setSheet(null); setFormError(null); },
    onError: (e) => setFormError(friendlyError(e)),
  });
  const deleteAccount = useMutation({
    mutationFn: async (id: number) => await api.deleteAccount({ id }),
    onSuccess: () => { invalidate(); setSheet(null); },
    onError: (e) => setFormError(friendlyError(e)),
  });
  const toggleFavorite = useMutation({
    mutationFn: async (v: { id: number; favorite: boolean }) => await api.toggleFavorite(v),
    onSuccess: invalidate,
    onError: (e) => setFormError(friendlyError(e)),
  });
  const addService = useMutation({
    mutationFn: async (v: { name: string; url: string; color: string }) => await api.addCustomService(v),
    onSuccess: () => { invalidate(); setSheet(null); setFormError(null); },
    onError: (e) => setFormError(friendlyError(e)),
  });
  const deleteService = useMutation({
    mutationFn: async (id: number) => await api.deleteCustomService({ id }),
    onSuccess: () => { invalidate(); setSheet(null); },
    onError: (e) => setFormError(friendlyError(e)),
  });

  async function handleExportSync() {
    setSyncError(null); setSyncResult(null); setSyncBusy(true);
    try {
      const res = await api.exportSync({});
      const blob = new Blob([res.json], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a"); a.href = url; a.download = res.fileName; a.click(); URL.revokeObjectURL(url);
      setSyncResult(t("sync.exported"));
    } catch (e) { setSyncError(friendlyError(e)); } finally { setSyncBusy(false); }
  }
  async function handleImportFile(file: File) {
    setSyncError(null); setSyncResult(null); setSyncBusy(true);
    try {
      const text = await file.text();
      const s = await api.importSync({ json: text });
      setSyncResult(t("sync.summary", { added: s.added, updated: s.updated, deleted: s.deleted, conflicts: s.conflicts, skipped: s.skipped, servicesAdded: s.servicesAdded, servicesUpdated: s.servicesUpdated, servicesDeleted: s.servicesDeleted }));
      invalidate();
    } catch (e) { setSyncError(friendlyError(e)); } finally { setSyncBusy(false); }
  }

  const services: ServiceDef[] = useMemo(() => {
    const custom: ServiceDef[] = (data.data?.customServices ?? []).map((s) => ({ key: s.key, name: s.name, provider: t("service.providerCustom"), url: s.url, color: s.color, loginHint: "", loginHintEn: "", builtin: false }));
    return [...BUILTIN_SERVICES, ...custom];
  }, [data.data, locale]);
  const serviceByKey = useMemo(() => { const m = new Map<string, ServiceDef>(); for (const s of services) m.set(s.key, s); return m; }, [services]);
  const serviceLoginHint = (s: ServiceDef) => (locale === "en" ? (s.loginHintEn || s.loginHint) : s.loginHint);
  // Accounts of a service that no longer exists (e.g. a removed built-in
  // service) stay in the database but are never listed, counted, or opened.
  const accounts = (data.data?.accounts ?? []).filter((a) => serviceByKey.has(a.serviceId));
  const accountsByService = useMemo(() => {
    const map = new Map<string, Account[]>();
    for (const a of accounts) { const list = map.get(a.serviceId) ?? []; list.push(a); map.set(a.serviceId, list); }
    for (const list of map.values()) list.sort((x, y) => Number(y.favorite) - Number(x.favorite) || x.id - y.id);
    return map;
  }, [accounts]);
  const favorites = useMemo(() => accounts.filter((a) => a.favorite), [accounts]);
  const query = search.trim().toLowerCase();
  const matches = (a: Account, s: ServiceDef | undefined) => !query || a.label.toLowerCase().includes(query) || a.loginHint.toLowerCase().includes(query) || a.note.toLowerCase().includes(query) || a.plan.toLowerCase().includes(query) || (s?.name.toLowerCase().includes(query) ?? false);
  const visibleServices = services.filter((s) => {
    if (filter === "fav") return false;
    if (filter !== "all" && filter !== s.key) return false;
    const list = accountsByService.get(s.key) ?? [];
    if (query) return list.some((a) => matches(a, s)) || s.name.toLowerCase().includes(query);
    return true;
  });
  const visibleFavorites = filter === "all" || filter === "fav" ? favorites.filter((a) => matches(a, serviceByKey.get(a.serviceId))) : [];
  const openSheet = (next: Sheet) => { setFormError(null); setSheet(next); };
  const themeLabel = theme === "system" ? t("theme.system") : theme === "dark" ? t("theme.dark") : t("theme.light");
  const cycleTheme = () => setTheme((t) => (t === "system" ? "dark" : t === "dark" ? "light" : "system"));
  const rowProps = (a: Account) => ({
    onToggleFavorite: () => toggleFavorite.mutate({ id: a.id, favorite: !a.favorite }),
    onEdit: () => openSheet({ kind: "edit-account", account: a }),
    onDelete: () => openSheet({ kind: "delete-account", account: a }),
  });
  const servicesInUse = services.filter((s) => (accountsByService.get(s.key)?.length ?? 0) > 0).length;
  const filterTabs = [
    { key: "all", label: t("filter.all"), count: accounts.length },
    { key: "fav", label: t("filter.fav"), count: favorites.length },
    ...services.map((s) => ({ key: s.key, label: s.name, count: accountsByService.get(s.key)?.length ?? 0 })),
  ];

  return (
    <LocaleContext.Provider value={{ locale, t }}>
    <div className="min-h-dvh overflow-x-clip bg-[var(--bg)] text-[var(--text)]">
      <header className="sticky top-0 z-40 border-b-2 border-[var(--border)] bg-[var(--bg)]/95 pt-safe backdrop-blur-[2px]">
        <div className="mx-auto flex w-full max-w-6xl items-center gap-2 px-4 py-3 sm:gap-3 lg:px-6">
          <span aria-hidden="true" className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-lg border-2 border-[var(--border)] bg-[var(--accent)] font-mono text-sm font-bold text-[var(--accent-ink)] min-[420px]:flex">OG</span>
          <div className="relative min-w-0 flex-1">
            <Search size={17} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--dim)]" />
            <input ref={searchRef} type="search" aria-label={t("header.searchAria")} className="w-full rounded-[var(--radius-sm)] border-2 border-[var(--line)] bg-[var(--surface)] py-2.5 pl-9 pr-14 text-base outline-none placeholder:text-[var(--dim)] focus:border-[var(--border)]" placeholder={t("header.searchPlaceholder")} value={search} onChange={(e) => setSearch(e.target.value)} />
            <kbd aria-hidden="true" className="pointer-events-none absolute right-2.5 top-1/2 hidden -translate-y-1/2 rounded border border-[var(--line)] bg-[var(--bg)] px-1.5 py-0.5 font-mono text-xs text-[var(--dim)] sm:block">Ctrl K</kbd>
          </div>
          <button type="button" onClick={() => setLocale(locale === "id" ? "en" : "id")} aria-label={t("locale.aria")} title={t("locale.title")} className="btn-hard flex h-10 shrink-0 items-center justify-center bg-[var(--surface)] px-3 font-mono text-sm font-bold">{locale === "id" ? "ID" : "EN"}</button>
        <button type="button" onClick={cycleTheme} aria-label={t("theme.aria", { label: themeLabel })} title={themeLabel} className="btn-hard flex h-10 w-10 shrink-0 items-center justify-center bg-[var(--surface)]">{theme === "light" ? <Sun size={18} /> : <Moon size={18} />}</button>
          <button type="button" onClick={() => openSheet({ kind: "add-account", serviceKey: services[0]?.key ?? "muse" })} className="btn-hard flex shrink-0 items-center gap-1.5 bg-[var(--accent)] px-3.5 py-2 font-bold text-[var(--accent-ink)] hover:bg-[var(--accent-hover)]"><Plus size={16} /><span className="hidden sm:inline">{t("header.addAccount")}</span><span className="sm:hidden">{t("header.addAccountShort")}</span></button>
        </div>
        <nav aria-label={t("nav.filterServices")} className="no-scrollbar mx-auto flex w-full max-w-6xl snap-x gap-1.5 overflow-x-auto px-4 pb-3 lg:px-6">
          {filterTabs.map((tab) => (
            <button key={tab.key} type="button" aria-pressed={filter === tab.key} onClick={() => setFilter(tab.key)} className={`flex shrink-0 snap-start items-center gap-1.5 rounded-[var(--radius-sm)] border px-2.5 py-1.5 text-sm whitespace-nowrap ${filter === tab.key ? "border-[var(--border)] bg-[var(--text)] font-bold text-[var(--bg)] shadow-[var(--shadow-hard-sm)]" : "border-[var(--line)] bg-[var(--surface)] hover:border-[var(--border)]"}`}>
              {tab.key === "fav" ? <IconStar filled={filter === "fav"} size={13} /> : null}
              {tab.label} <span className="font-mono text-xs opacity-80">{pad2(tab.count)}</span>
            </button>
          ))}
        </nav>
      </header>

      <div aria-hidden="true" className="overflow-hidden border-b-2 border-[var(--border)] bg-[var(--surface-invert)] py-1.5 text-[var(--text-invert)]">
        <div className="og-ticker-track flex w-max items-center gap-6 pr-6">
          {[0, 1].map((copy) => (
            <span key={copy} className="flex items-center gap-6 font-mono text-xs font-semibold uppercase tracking-[0.14em]">
              {BUILTIN_SERVICES.map((s) => (<span key={`${copy}-${s.key}`} className="flex items-center gap-6"><span>{s.name}</span><span className="inline-block h-2 w-2 rounded-[2px]" style={{ backgroundColor: s.color }} /></span>))}
              <span>{t("ticker.note")}</span><span className="inline-block h-2 w-2 rounded-[2px] bg-[var(--accent)]" />
            </span>
          ))}
        </div>
      </div>

      <main className="mx-auto w-full max-w-6xl px-4 pb-28 lg:px-6">
        <section aria-label={t("hero.summary")} className="og-fade grid gap-6 border-b-2 border-[var(--border)] py-6 sm:py-8 lg:grid-cols-[1.25fr_1fr] lg:items-end lg:gap-10">
          <div>
            <div className="flex items-center gap-2.5"><StickerTag>{t("hero.tag")}</StickerTag><span className="font-mono text-xs text-[var(--dim)]">{t("hero.servicesLine", { total: services.length, used: pad2(servicesInUse) })}</span></div>
            <h1 className="mt-3 font-display text-3xl font-extrabold leading-[1.05] tracking-tight sm:text-[42px] sm:leading-[1.02]">{t("hero.titleA")}<br />{t("hero.titleB")}</h1>
            <p className="mt-3 max-w-md text-base leading-relaxed text-[var(--dim)]">{t("hero.textA")} <strong className="text-[var(--text)]">{t("card.open")}</strong> {t("hero.textB")}</p>
            <div className="mt-5 flex flex-wrap gap-2.5">
              <button type="button" onClick={() => openSheet({ kind: "add-account", serviceKey: services[0]?.key ?? "muse" })} className="btn-hard inline-flex items-center gap-1.5 bg-[var(--accent)] px-4 py-2.5 font-bold text-[var(--accent-ink)] hover:bg-[var(--accent-hover)]"><Plus size={16} /> {t("header.addAccount")}</button>
              <button type="button" onClick={() => openSheet({ kind: "add-service" })} className="btn-hard inline-flex items-center gap-1.5 bg-[var(--surface)] px-4 py-2.5 font-semibold"><LayoutGrid size={16} /> {t("hero.addService")}</button>
            </div>
          </div>
          <dl className="grid grid-cols-3 divide-x-2 divide-[var(--border)] overflow-hidden rounded-[var(--radius-lg)] border-2 border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-hard)]" role="status">
            {[
              { v: accounts.length, l: t("stats.accounts") },
              { v: servicesInUse, l: t("stats.servicesUsed") },
              { v: favorites.length, l: t("stats.favorites") },
            ].map((stat, i) => (
              <div key={stat.l} className={`px-3.5 py-4 sm:px-4 ${i === 0 ? "bg-[var(--accent)] text-[var(--accent-ink)]" : ""}`}>
                <dd className="font-mono text-3xl font-bold leading-none">{data.isPending ? "··" : pad2(stat.v)}</dd>
                <dt className={`mt-1.5 font-mono text-xs font-semibold uppercase tracking-wide ${i === 0 ? "" : "text-[var(--dim)]"}`}>{stat.l}</dt>
              </div>
            ))}
          </dl>
        </section>

        {data.isPending ? (
          <div className="py-16" role="status" aria-label={t("list.loadingAria")}>
            <div className="grid gap-4 sm:grid-cols-2">{["s1", "s2", "s3", "s4"].map((k) => (<div key={k} className="panel animate-pulse p-4"><div className="h-5 w-1/3 rounded bg-[var(--line)]" /><div className="mt-4 space-y-2.5"><div className="h-4 rounded bg-[var(--line)]" /><div className="h-4 w-2/3 rounded bg-[var(--line)]" /></div></div>))}</div>
            <p className="mt-6 text-center font-mono text-sm text-[var(--dim)]">{t("list.loading")}</p>
          </div>
        ) : data.isError ? (
          <div className="py-16 text-center">
            <p className="text-lg font-bold text-[var(--danger)]">{t("list.loadFailed")}</p>
            <p className="mt-1 text-sm text-[var(--dim)]">{t("list.loadFailedHint")}</p>
            <button type="button" onClick={() => data.refetch()} className="btn-hard mt-5 inline-flex items-center gap-2 bg-[var(--surface)] px-4 py-2.5 font-semibold"><RefreshCw size={15} /> {t("list.retry")}</button>
          </div>
        ) : (
          <>
            {visibleFavorites.length > 0 ? (
              <section aria-label={t("fav.section")} className="og-fade mt-7">
                <div className="overflow-hidden rounded-[var(--radius-lg)] border-2 border-[var(--border)] bg-[#101014] text-[#f4f1e8] shadow-[var(--shadow-hard)]">
                  <div className="flex flex-wrap items-center gap-3 border-b border-white/15 px-4 py-3.5">
                    <h2 className="flex items-center gap-2 font-display text-xl font-extrabold tracking-tight">{t("fav.title")}</h2>
                    <StickerTag>{t("fav.count", { n: pad2(visibleFavorites.length) })}</StickerTag>
                    <span className="ml-auto hidden font-mono text-xs opacity-70 sm:block">{t("fav.note")}</span>
                  </div>
                  <div className="grid divide-y divide-white/10 lg:grid-cols-2 lg:divide-y-0">
                    {visibleFavorites.map((a, i) => { const s = serviceByKey.get(a.serviceId); if (!s) return null; return (<div key={a.id} className={i % 2 === 0 ? "lg:border-r lg:border-white/10" : ""}><AccountCard account={a} service={s} index={i} dark {...rowProps(a)} /></div>); })}
                  </div>
                </div>
              </section>
            ) : null}

            <div className="mt-8 flex items-end justify-between gap-3">
              <h2 className="font-display text-xl font-extrabold tracking-tight">{t("list.allServices")}</h2>
              <span className="font-mono text-xs text-[var(--dim)]">{t("list.shown", { n: visibleServices.length })}{query ? t("list.shownQuery", { q: search.trim() }) : ""}</span>
            </div>
            <div className="mt-4 grid items-start gap-5 lg:grid-cols-2">
              {visibleServices.map((s) => {
                const list = (accountsByService.get(s.key) ?? []).filter((a) => matches(a, s));
                const customId = s.builtin ? null : Number(s.key.replace("custom-", ""));
                return (
                  <section key={s.key} aria-label={t("service.aria", { name: s.name })} className="panel og-fade overflow-hidden">
                    <div aria-hidden="true" className="h-[5px] w-full" style={{ backgroundColor: s.color }} />
                    <div className="flex items-center gap-3 px-4 pt-4">
                      <ServiceChip service={s} />
                      <div className="min-w-0 flex-1">
                        <h3 className="truncate font-display text-xl font-extrabold leading-tight tracking-tight">{s.name}</h3>
                        <p className="truncate font-mono text-xs uppercase tracking-wide text-[var(--dim)]">{s.provider} · {hostOf(s.url)}</p>
                      </div>
                      <StickerTag tone="paper">{t("service.count", { n: pad2(list.length) })}</StickerTag>
                      <a href={s.url} target="_blank" rel="noopener noreferrer" aria-label={t("service.siteAria", { name: s.name })} className="btn-hard flex shrink-0 items-center gap-1.5 bg-[var(--surface)] px-3 py-1.5 text-sm font-semibold">{t("service.site")} <ExternalLink size={14} /></a>
                    </div>
                    {serviceLoginHint(s) ? <p className="px-4 pt-2 text-[13px] text-[var(--dim)]">{serviceLoginHint(s)}</p> : null}
                    <div className="mt-2 divide-y divide-[var(--line)] border-t border-[var(--line)]">
                      {list.map((a, i) => (<AccountCard key={a.id} account={a} service={s} index={i} {...rowProps(a)} />))}
                      {list.length === 0 ? (<p className="px-4 py-4 text-sm text-[var(--dim)]">{query ? t("service.noMatch") : t("service.noAccounts", { name: s.name })}</p>) : null}
                    </div>
                    <div className="flex flex-wrap gap-2 border-t-2 border-[var(--border)] bg-[var(--bg)] px-4 py-3">
                      <button type="button" onClick={() => openSheet({ kind: "add-account", serviceKey: s.key })} className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-dashed border-[var(--dim)] bg-[var(--surface)] px-3 py-1.5 text-sm font-semibold hover:border-[var(--border)] hover:bg-[var(--accent)] hover:text-[var(--accent-ink)]"><Plus size={14} /> {t("service.addAccount", { name: s.name })}</button>
                      {!s.builtin && customId != null && Number.isFinite(customId) ? (<button type="button" onClick={() => openSheet({ kind: "delete-service", service: s })} className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] px-3 py-1.5 text-sm font-semibold text-[var(--danger)] hover:bg-[var(--danger-bg)]"><Trash2 size={14} /> {t("service.deleteService")}</button>) : null}
                    </div>
                  </section>
                );
              })}
            </div>

            {visibleServices.length === 0 && visibleFavorites.length === 0 ? (
              <p className="py-14 text-center text-base text-[var(--dim)]">{filter === "fav" ? t("empty.fav") : t("empty.noMatch")}</p>
            ) : null}

            {accounts.length === 0 && !query ? (
              <div className="panel mt-7 border-dashed p-6 text-center sm:p-8">
                <div className="mx-auto flex max-w-[280px] flex-wrap justify-center gap-2" aria-hidden="true">{BUILTIN_SERVICES.slice(0, 8).map((s) => <ServiceChip key={s.key} service={s} size={36} />)}</div>
                <p className="mt-5 font-display text-2xl font-extrabold tracking-tight">{t("empty.registerTitle")}</p>
                <p className="mx-auto mt-2 max-w-md text-base leading-relaxed text-[var(--dim)]">{t("empty.registerText")}</p>
                <button type="button" onClick={() => openSheet({ kind: "add-account", serviceKey: services[0]?.key ?? "muse" })} className="btn-hard mt-5 inline-flex items-center gap-1.5 bg-[var(--accent)] px-5 py-2.5 font-bold text-[var(--accent-ink)] hover:bg-[var(--accent-hover)]"><Plus size={16} /> {t("header.addAccount")}</button>
              </div>
            ) : null}

            <div className="mt-10 grid gap-5 lg:grid-cols-[1.4fr_1fr]">
              <section ref={syncRef} aria-label={t("sync.section")} className="panel p-5">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h2 className="font-display text-lg font-extrabold tracking-tight">{t("sync.title")}</h2>
                  <StickerTag tone="ink">file .json</StickerTag>
                </div>
                <p className="mt-1.5 text-sm leading-relaxed text-[var(--dim)]">{t("sync.textA")} <span className="font-mono text-[13px] text-[var(--text)]">omni-gate-sync.json</span>{t("sync.textB")}</p>
                <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
                  <button type="button" onClick={handleExportSync} disabled={syncBusy} className="btn-hard flex items-center justify-center gap-2 bg-[var(--accent)] px-4 py-2.5 text-sm font-bold text-[var(--accent-ink)] disabled:opacity-50 hover:bg-[var(--accent-hover)]"><ArrowUpFromLine size={15} /> {syncBusy ? t("sync.processing") : t("sync.export")}</button>
                  <button type="button" onClick={() => fileInputRef.current?.click()} disabled={syncBusy} className="btn-hard flex items-center justify-center gap-2 bg-[var(--surface)] px-4 py-2.5 text-sm font-semibold disabled:opacity-50"><ArrowDownToLine size={15} /> {t("sync.import")}</button>
                  <input ref={fileInputRef} type="file" accept=".json,application/json" aria-label={t("sync.fileAria")} className="hidden" onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ""; if (file) void handleImportFile(file); }} />
                </div>
                {syncResult ? <p className="mt-3.5 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm font-medium" role="status">{syncResult}</p> : null}
                {syncError ? <p className="mt-3.5 rounded-[var(--radius-sm)] bg-[var(--danger-bg)] px-3 py-2 text-sm font-medium text-[var(--danger)]" role="alert">{syncError}</p> : null}
              </section>

              {!noteDismissed ? (
                <aside aria-label={t("note.web")} className="rounded-[var(--radius-lg)] border-2 border-[var(--border)] bg-[var(--accent)] p-5 text-[var(--accent-ink)] shadow-[var(--shadow-hard)]">
                  <div className="flex items-start gap-3">
                    <p className="flex-1 text-sm leading-relaxed"><strong className="font-display text-base font-extrabold">{t("note.title")}</strong><br />{t("note.text")}</p>
                    <button type="button" aria-label={t("note.closeAria")} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border-2 border-[var(--accent-ink)] font-bold" onClick={() => { setNoteDismissed(true); window.localStorage.setItem("multi-ai-akun-note", "dismissed"); }}><X size={15} /></button>
                  </div>
                </aside>
              ) : (
                <aside aria-label={t("note.safe")} className="panel flex items-start gap-3 p-5">
                  <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[var(--accent)] font-mono text-sm font-bold text-[var(--accent-ink)]">!</span>
                  <p className="text-sm leading-relaxed text-[var(--dim)]"><strong className="text-[var(--text)]">{t("note.safeTitle")}</strong><br />{t("note.safeText")}</p>
                </aside>
              )}
            </div>

            <p className="mt-10 text-center font-mono text-xs text-[var(--dim)]">{t("footer.line", { accounts: pad2(accounts.length), services: pad2(services.length) })}</p>
          </>
        )}
      </main>

      <button type="button" onClick={() => openSheet({ kind: "add-account", serviceKey: services[0]?.key ?? "muse" })} aria-label={t("fab.addAccount")} className="btn-hard fixed bottom-5 right-4 z-40 flex items-center gap-1.5 bg-[var(--accent)] px-4 py-3 font-bold text-[var(--accent-ink)] shadow-[var(--shadow-hard)] hover:bg-[var(--accent-hover)] sm:hidden" style={{ marginBottom: "env(safe-area-inset-bottom)" }}><Plus size={18} /> {t("header.addAccountShort")}</button>

      {sheet?.kind === "add-account" ? (<SheetShell title={t("sheet.addAccount")} subtitle={t("sheet.addAccountSub")} onClose={() => setSheet(null)}><AccountForm services={services} lockService={false} initial={{ serviceId: sheet.serviceKey, label: "", loginHint: "", plan: "", note: "" }} pending={addAccount.isPending} error={formError} submitLabel={t("sheet.saveAccount")} onSubmit={(v) => addAccount.mutate(v)} /></SheetShell>) : null}
      {sheet?.kind === "edit-account" ? (<SheetShell title={t("sheet.editAccount")} subtitle={serviceByKey.get(sheet.account.serviceId)?.name ?? undefined} onClose={() => setSheet(null)}><AccountForm services={services} lockService initial={{ serviceId: sheet.account.serviceId, label: sheet.account.label, loginHint: sheet.account.loginHint, plan: sheet.account.plan, note: sheet.account.note }} pending={updateAccount.isPending} error={formError} submitLabel={t("sheet.saveChanges")} onSubmit={(v) => updateAccount.mutate({ ...v, id: sheet.account.id })} /></SheetShell>) : null}
      {sheet?.kind === "add-service" ? (<SheetShell title={t("sheet.addService")} subtitle={t("sheet.addServiceSub")} onClose={() => setSheet(null)}><CustomServiceForm pending={addService.isPending} error={formError} onSubmit={(v) => addService.mutate(v)} /></SheetShell>) : null}
      {sheet?.kind === "delete-account" ? (<ConfirmSheet title={t("sheet.deleteAccount")} body={<>{t("sheet.deleteAccountBodyA")} <strong>“{sheet.account.label}”</strong> {t("sheet.deleteAccountBodyB")}</>} error={formError} pending={deleteAccount.isPending} onClose={() => setSheet(null)} onConfirm={() => deleteAccount.mutate(sheet.account.id)} />) : null}
      {sheet?.kind === "delete-service" ? (<ConfirmSheet title={t("sheet.deleteService")} body={<>{t("sheet.deleteServiceBodyA")} <strong>“{sheet.service.name}”</strong>{t("sheet.deleteServiceBodyB")}</>} error={formError} pending={deleteService.isPending} onClose={() => setSheet(null)} onConfirm={() => deleteService.mutate(Number(sheet.service.key.replace("custom-", "")))} />) : null}
    </div>
    </LocaleContext.Provider>
  );
}
