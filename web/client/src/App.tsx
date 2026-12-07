import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { setFailureNoticeText } from "@hatch/space-sdk/client";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";
import { api, type ApiResponse } from "./api";
import { BUILTIN_SERVICES, CUSTOM_COLOR_CHOICES, type ServiceDef } from "./services";
import {
  ArrowDownToLine, ArrowUpFromLine, Check, Copy, ExternalLink, LayoutGrid,
  Moon, Pencil, Plus, RefreshCw, Search, Sun, Trash2, X,
} from "lucide-react";

setFailureNoticeText(() => "Gagal menyimpan. Coba lagi ya.");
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

function friendlyError(error: unknown): string {
  const issues = (error as { issues?: { message?: string }[] } | null | undefined)?.issues;
  const first = issues?.find((i) => typeof i?.message === "string")?.message;
  if (first) return first;
  return "Gagal menyimpan. Coba lagi ya.";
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
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-5" role="dialog" aria-modal="true" aria-label={title}>
      <button type="button" aria-label="Tutup dialog" onClick={onClose} className="absolute inset-0 cursor-default bg-black/65" />
      <div className="og-sheet relative max-h-[92dvh] w-full max-w-lg overflow-y-auto border-2 border-[var(--border)] bg-[var(--surface)] p-5 pb-safe shadow-[var(--shadow-hard-lg)] sm:rounded-[var(--radius-lg)] rounded-t-[var(--radius-lg)]">
        <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-[var(--line)] sm:hidden" aria-hidden="true" />
        <div className="mb-5 flex items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-extrabold tracking-tight text-[var(--text)]">{title}</h2>
            {subtitle ? <p className="mt-0.5 text-sm text-[var(--dim)]">{subtitle}</p> : null}
          </div>
          <button type="button" onClick={onClose} aria-label="Tutup" className="btn-hard flex h-9 w-9 shrink-0 items-center justify-center bg-[var(--surface)] text-[var(--text)]"><X size={18} /></button>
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
  const [serviceId, setServiceId] = useState(initial.serviceId);
  const [label, setLabel] = useState(initial.label);
  const [loginHint, setLoginHint] = useState(initial.loginHint);
  const [plan, setPlan] = useState(initial.plan);
  const [note, setNote] = useState(initial.note);
  const [labelError, setLabelError] = useState<string | null>(null);
  const selected = services.find((s) => s.key === serviceId);
  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!label.trim()) { setLabelError("Label akun wajib diisi, misalnya “ChatGPT utama”."); return; }
    setLabelError(null);
    onSubmit({ serviceId, label: label.trim(), loginHint: loginHint.trim(), plan: plan.trim(), note: note.trim() });
  }
  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label htmlFor="acc-service" className={labelCls}>Layanan</label>
        <div className="flex items-center gap-2.5">
          {selected ? <ServiceChip service={selected} size={40} /> : null}
          <select id="acc-service" aria-label="Layanan" className={`${inputCls} flex-1`} value={serviceId} disabled={lockService} onChange={(e) => setServiceId(e.target.value)}>
            {services.map((s) => <option key={s.key} value={s.key}>{s.name}</option>)}
          </select>
        </div>
      </div>
      <div>
        <label htmlFor="acc-label" className={labelCls}>Label akun *</label>
        <input id="acc-label" aria-label="Label akun" {...FIELDS.addAccount.label} className={inputCls} value={label} onChange={(e) => setLabel(e.target.value)} placeholder="mis. ChatGPT utama" autoFocus />
        {labelError ? <p className="mt-1.5 text-sm font-medium text-[var(--danger)]">{labelError}</p> : null}
      </div>
      <div>
        <label htmlFor="acc-login" className={labelCls}>Petunjuk login (email / nomor HP)</label>
        <input id="acc-login" aria-label="Petunjuk login (email / nomor HP)" {...FIELDS.addAccount.loginHint} className={inputCls} value={loginHint} onChange={(e) => setLoginHint(e.target.value)} placeholder="mis. ade.utama@gmail.com" />
        <p className="mt-1.5 text-xs leading-relaxed text-[var(--dim)]">Cukup petunjuk biar ingat ini akun yang mana. Kata sandi jangan disimpan di sini.</p>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="acc-plan" className={labelCls}>Paket / langganan</label>
          <input id="acc-plan" aria-label="Paket / langganan" {...FIELDS.addAccount.plan} className={inputCls} value={plan} onChange={(e) => setPlan(e.target.value)} placeholder="Plus, Pro, Gratis" />
        </div>
        <div>
          <label htmlFor="acc-note" className={labelCls}>Catatan</label>
          <input id="acc-note" aria-label="Catatan" {...FIELDS.addAccount.note} className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} placeholder="mis. Buat cadangan" />
        </div>
      </div>
      {error ? <p className="rounded-[var(--radius-sm)] bg-[var(--danger-bg)] px-3 py-2 text-sm font-medium text-[var(--danger)]">{error}</p> : null}
      <button type="submit" disabled={pending} className={submitCls}>{pending ? "Menyimpan…" : submitLabel}</button>
    </form>
  );
}

function CustomServiceForm({ pending, error, onSubmit }: { pending: boolean; error: string | null; onSubmit: (v: { name: string; url: string; color: string }) => void }) {
  const [name, setName] = useState("");
  const [url, setUrl] = useState("https://");
  const [color, setColor] = useState<string>(CUSTOM_COLOR_CHOICES[5] ?? "#0d9488");
  const [formError, setFormError] = useState<string | null>(null);
  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) { setFormError("Nama layanan wajib diisi."); return; }
    if (!/^https?:\/\/.+/i.test(url.trim())) { setFormError("URL harus diawali http:// atau https://"); return; }
    setFormError(null);
    onSubmit({ name: name.trim(), url: url.trim(), color });
  }
  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label htmlFor="svc-name" className={labelCls}>Nama layanan *</label>
        <input id="svc-name" aria-label="Nama layanan" {...FIELDS.addCustomService.name} className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder="mis. Meta AI" autoFocus />
      </div>
      <div>
        <label htmlFor="svc-url" className={labelCls}>Alamat situs *</label>
        <input id="svc-url" aria-label="Alamat situs" {...FIELDS.addCustomService.url} className={inputCls} value={url} onChange={(e) => setUrl(e.target.value)} inputMode="url" placeholder="https://…" />
        {url.trim().length > 8 ? <p className="mt-1.5 font-mono text-xs text-[var(--dim)]">{hostOf(url.trim())}</p> : null}
      </div>
      <div>
        <span className={labelCls}>Warna penanda</span>
        <div className="flex flex-wrap items-center gap-2.5">
          <span aria-hidden="true" className="flex h-11 w-11 items-center justify-center rounded-lg font-mono text-sm font-bold text-white" style={{ backgroundColor: color }}>{initials(name || "Baru")}</span>
          {CUSTOM_COLOR_CHOICES.map((c) => (
            <button key={c} type="button" aria-label={`Warna ${c}`} aria-pressed={color === c} onClick={() => setColor(c)} className="h-9 w-9 rounded-lg border-2 border-[var(--border)]" style={{ backgroundColor: c, outline: color === c ? "3px solid var(--accent)" : "none", outlineOffset: 2 }} />
          ))}
        </div>
      </div>
      {formError ? <p className="text-sm font-medium text-[var(--danger)]">{formError}</p> : null}
      {error ? <p className="text-sm font-medium text-[var(--danger)]">{error}</p> : null}
      <button type="submit" disabled={pending} className={submitCls}>{pending ? "Menyimpan…" : "Tambah layanan"}</button>
    </form>
  );
}

function ConfirmSheet({ title, body, error, pending, onClose, onConfirm }: { title: string; body: ReactNode; error: string | null; pending: boolean; onClose: () => void; onConfirm: () => void }) {
  return (
    <SheetShell title={title} onClose={onClose}>
      <p className="text-base leading-relaxed">{body}</p>
      {error ? <p className="mt-3 text-sm font-medium text-[var(--danger)]">{error}</p> : null}
      <div className="mt-6 flex gap-3">
        <button type="button" onClick={onClose} className="btn-hard flex-1 bg-[var(--surface)] px-4 py-2.5 font-semibold">Batal</button>
        <button type="button" disabled={pending} onClick={onConfirm} className="btn-hard flex-1 bg-[var(--danger)] px-4 py-2.5 font-bold text-white disabled:opacity-50">{pending ? "Menghapus…" : "Hapus"}</button>
      </div>
    </SheetShell>
  );
}

function AccountCard({ account, service, index, dark = false, onToggleFavorite, onEdit, onDelete }: {
  account: Account; service: ServiceDef; index: number; dark?: boolean;
  onToggleFavorite: () => void; onEdit: () => void; onDelete: () => void;
}) {
  const [copied, setCopied] = useState(false);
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
          <span className="truncate">{account.loginHint || "tanpa petunjuk login"}</span>
          {account.loginHint ? (
            <button type="button" onClick={copyHint} aria-label={`Salin petunjuk login ${account.label}`} className={`flex h-6 w-6 shrink-0 items-center justify-center rounded ${dark ? "hover:bg-white/15" : "hover:bg-black/10"}`} title="Salin petunjuk login">
              {copied ? <Check size={13} /> : <Copy size={13} />}
            </button>
          ) : null}
          {copied ? <span role="status" className="text-xs font-semibold">tersalin</span> : null}
        </div>
        {account.note ? <p className={`mt-1 line-clamp-2 text-[13px] leading-snug ${metaColor}`}>{account.note}</p> : null}
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          <a href={service.url} target="_blank" rel="noopener noreferrer" aria-label={`Buka ${service.name} untuk akun ${account.label}`} className="btn-hard inline-flex items-center gap-1.5 bg-[var(--accent)] px-3.5 py-1.5 text-sm font-bold text-[var(--accent-ink)] hover:bg-[var(--accent-hover)]">Buka <ExternalLink size={14} /></a>
          <button type="button" onClick={onToggleFavorite} aria-label={account.favorite ? `Lepas ${account.label} dari favorit` : `Jadikan ${account.label} favorit`} aria-pressed={account.favorite} className={`inline-flex h-8 w-8 items-center justify-center rounded-md ${account.favorite ? "text-[var(--accent)]" : metaColor} ${dark ? "hover:bg-white/15" : "hover:bg-black/10"}`}><IconStar filled={account.favorite} /></button>
          <button type="button" onClick={onEdit} aria-label={`Ubah akun ${account.label}`} className={`inline-flex h-8 w-8 items-center justify-center rounded-md ${metaColor} ${dark ? "hover:bg-white/15" : "hover:bg-black/10"}`}><Pencil size={16} /></button>
          <button type="button" onClick={onDelete} aria-label={`Hapus akun ${account.label}`} className={`inline-flex h-8 w-8 items-center justify-center rounded-md ${metaColor} ${dark ? "hover:bg-white/15" : "hover:bg-black/10"} hover:text-[var(--danger)]`}><Trash2 size={16} /></button>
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

  useEffect(() => {
    const root = document.documentElement;
    if (theme === "system") { root.removeAttribute("data-theme"); window.localStorage.removeItem("multi-ai-akun-theme"); }
    else { root.setAttribute("data-theme", theme); window.localStorage.setItem("multi-ai-akun-theme", theme); }
  }, [theme]);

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
      setSyncResult("File sinkronisasi berhasil diunduh. Simpan di tempat aman milikmu sendiri.");
    } catch (e) { setSyncError(friendlyError(e)); } finally { setSyncBusy(false); }
  }
  async function handleImportFile(file: File) {
    setSyncError(null); setSyncResult(null); setSyncBusy(true);
    try {
      const text = await file.text();
      const s = await api.importSync({ json: text });
      setSyncResult(`Ditambah: ${s.added} • Diperbarui: ${s.updated} • Dihapus: ${s.deleted} • Konflik: ${s.conflicts} • Dilewati: ${s.skipped} • Layanan ditambah: ${s.servicesAdded} • Layanan diperbarui: ${s.servicesUpdated} • Layanan dihapus: ${s.servicesDeleted}`);
      invalidate();
    } catch (e) { setSyncError(friendlyError(e)); } finally { setSyncBusy(false); }
  }

  const services: ServiceDef[] = useMemo(() => {
    const custom: ServiceDef[] = (data.data?.customServices ?? []).map((s) => ({ key: s.key, name: s.name, provider: "Layanan tambahan", url: s.url, color: s.color, loginHint: "", builtin: false }));
    return [...BUILTIN_SERVICES, ...custom];
  }, [data.data]);
  const serviceByKey = useMemo(() => { const m = new Map<string, ServiceDef>(); for (const s of services) m.set(s.key, s); return m; }, [services]);
  const accounts = data.data?.accounts ?? [];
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
  const themeLabel = theme === "system" ? "Tema: ikut sistem" : theme === "dark" ? "Tema: gelap" : "Tema: terang";
  const cycleTheme = () => setTheme((t) => (t === "system" ? "dark" : t === "dark" ? "light" : "system"));
  const rowProps = (a: Account) => ({
    onToggleFavorite: () => toggleFavorite.mutate({ id: a.id, favorite: !a.favorite }),
    onEdit: () => openSheet({ kind: "edit-account", account: a }),
    onDelete: () => openSheet({ kind: "delete-account", account: a }),
  });
  const servicesInUse = services.filter((s) => (accountsByService.get(s.key)?.length ?? 0) > 0).length;
  const filterTabs = [
    { key: "all", label: "Semua", count: accounts.length },
    { key: "fav", label: "Favorit", count: favorites.length },
    ...services.map((s) => ({ key: s.key, label: s.name, count: accountsByService.get(s.key)?.length ?? 0 })),
  ];

  return (
    <div className="min-h-dvh overflow-x-clip bg-[var(--bg)] text-[var(--text)]">
      <header className="sticky top-0 z-40 border-b-2 border-[var(--border)] bg-[var(--bg)]/95 pt-safe backdrop-blur-[2px]">
        <div className="mx-auto flex w-full max-w-6xl items-center gap-2 px-4 py-3 sm:gap-3 lg:px-6">
          <span aria-hidden="true" className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-lg border-2 border-[var(--border)] bg-[var(--accent)] font-mono text-sm font-bold text-[var(--accent-ink)] min-[420px]:flex">OG</span>
          <div className="relative min-w-0 flex-1">
            <Search size={17} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--dim)]" />
            <input ref={searchRef} type="search" aria-label="Cari akun atau layanan" className="w-full rounded-[var(--radius-sm)] border-2 border-[var(--line)] bg-[var(--surface)] py-2.5 pl-9 pr-14 text-base outline-none placeholder:text-[var(--dim)] focus:border-[var(--border)]" placeholder="Cari akun, email, layanan…" value={search} onChange={(e) => setSearch(e.target.value)} />
            <kbd aria-hidden="true" className="pointer-events-none absolute right-2.5 top-1/2 hidden -translate-y-1/2 rounded border border-[var(--line)] bg-[var(--bg)] px-1.5 py-0.5 font-mono text-xs text-[var(--dim)] sm:block">Ctrl K</kbd>
          </div>
          <button type="button" onClick={cycleTheme} aria-label={`${themeLabel}. Ketuk untuk mengganti tema.`} title={themeLabel} className="btn-hard flex h-10 w-10 shrink-0 items-center justify-center bg-[var(--surface)]">{theme === "light" ? <Sun size={18} /> : <Moon size={18} />}</button>
          <button type="button" onClick={() => openSheet({ kind: "add-account", serviceKey: services[0]?.key ?? "muse" })} className="btn-hard flex shrink-0 items-center gap-1.5 bg-[var(--accent)] px-3.5 py-2 font-bold text-[var(--accent-ink)] hover:bg-[var(--accent-hover)]"><Plus size={16} /><span className="hidden sm:inline">Tambah akun</span><span className="sm:hidden">Akun</span></button>
        </div>
        <nav aria-label="Filter layanan" className="no-scrollbar mx-auto flex w-full max-w-6xl snap-x gap-1.5 overflow-x-auto px-4 pb-3 lg:px-6">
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
              <span>Label saja, tanpa kata sandi</span><span className="inline-block h-2 w-2 rounded-[2px] bg-[var(--accent)]" />
            </span>
          ))}
        </div>
      </div>

      <main className="mx-auto w-full max-w-6xl px-4 pb-28 lg:px-6">
        <section aria-label="Ringkasan akun" className="og-fade grid gap-6 border-b-2 border-[var(--border)] py-6 sm:py-8 lg:grid-cols-[1.25fr_1fr] lg:items-end lg:gap-10">
          <div>
            <div className="flex items-center gap-2.5"><StickerTag>Papan saklar</StickerTag><span className="font-mono text-xs text-[var(--dim)]">{services.length} layanan · {pad2(servicesInUse)} terpakai</span></div>
            <h1 className="mt-3 font-display text-3xl font-extrabold leading-[1.05] tracking-tight sm:text-[42px] sm:leading-[1.02]">Semua akun AI,<br />satu papan.</h1>
            <p className="mt-3 max-w-md text-base leading-relaxed text-[var(--dim)]">Daftarkan tiap akun sekali dengan label yang jelas. Ketuk <strong className="text-[var(--text)]">Buka</strong> untuk masuk ke situs resminya — tanpa menebak profil Chrome mana yang pegang akun mana.</p>
            <div className="mt-5 flex flex-wrap gap-2.5">
              <button type="button" onClick={() => openSheet({ kind: "add-account", serviceKey: services[0]?.key ?? "muse" })} className="btn-hard inline-flex items-center gap-1.5 bg-[var(--accent)] px-4 py-2.5 font-bold text-[var(--accent-ink)] hover:bg-[var(--accent-hover)]"><Plus size={16} /> Tambah akun</button>
              <button type="button" onClick={() => openSheet({ kind: "add-service" })} className="btn-hard inline-flex items-center gap-1.5 bg-[var(--surface)] px-4 py-2.5 font-semibold"><LayoutGrid size={16} /> Tambah layanan</button>
            </div>
          </div>
          <dl className="grid grid-cols-3 divide-x-2 divide-[var(--border)] overflow-hidden rounded-[var(--radius-lg)] border-2 border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-hard)]" role="status">
            {[
              { v: accounts.length, l: "akun" },
              { v: servicesInUse, l: "layanan terpakai" },
              { v: favorites.length, l: "favorit" },
            ].map((stat, i) => (
              <div key={stat.l} className={`px-3.5 py-4 sm:px-4 ${i === 0 ? "bg-[var(--accent)] text-[var(--accent-ink)]" : ""}`}>
                <dd className="font-mono text-3xl font-bold leading-none">{data.isPending ? "··" : pad2(stat.v)}</dd>
                <dt className={`mt-1.5 font-mono text-xs font-semibold uppercase tracking-wide ${i === 0 ? "" : "text-[var(--dim)]"}`}>{stat.l}</dt>
              </div>
            ))}
          </dl>
        </section>

        {data.isPending ? (
          <div className="py-16" role="status" aria-label="Memuat daftar akun">
            <div className="grid gap-4 sm:grid-cols-2">{["s1", "s2", "s3", "s4"].map((k) => (<div key={k} className="panel animate-pulse p-4"><div className="h-5 w-1/3 rounded bg-[var(--line)]" /><div className="mt-4 space-y-2.5"><div className="h-4 rounded bg-[var(--line)]" /><div className="h-4 w-2/3 rounded bg-[var(--line)]" /></div></div>))}</div>
            <p className="mt-6 text-center font-mono text-sm text-[var(--dim)]">Memuat daftar akun…</p>
          </div>
        ) : data.isError ? (
          <div className="py-16 text-center">
            <p className="text-lg font-bold text-[var(--danger)]">Daftar akun gagal dimuat.</p>
            <p className="mt-1 text-sm text-[var(--dim)]">Periksa koneksimu, lalu coba lagi.</p>
            <button type="button" onClick={() => data.refetch()} className="btn-hard mt-5 inline-flex items-center gap-2 bg-[var(--surface)] px-4 py-2.5 font-semibold"><RefreshCw size={15} /> Coba lagi</button>
          </div>
        ) : (
          <>
            {visibleFavorites.length > 0 ? (
              <section aria-label="Akun favorit" className="og-fade mt-7">
                <div className="overflow-hidden rounded-[var(--radius-lg)] border-2 border-[var(--border)] bg-[#101014] text-[#f4f1e8] shadow-[var(--shadow-hard)]">
                  <div className="flex flex-wrap items-center gap-3 border-b border-white/15 px-4 py-3.5">
                    <h2 className="flex items-center gap-2 font-display text-xl font-extrabold tracking-tight">Saklar utama</h2>
                    <StickerTag>{pad2(visibleFavorites.length)} favorit</StickerTag>
                    <span className="ml-auto hidden font-mono text-xs opacity-70 sm:block">akses tercepatmu</span>
                  </div>
                  <div className="grid divide-y divide-white/10 lg:grid-cols-2 lg:divide-y-0">
                    {visibleFavorites.map((a, i) => { const s = serviceByKey.get(a.serviceId); if (!s) return null; return (<div key={a.id} className={i % 2 === 0 ? "lg:border-r lg:border-white/10" : ""}><AccountCard account={a} service={s} index={i} dark {...rowProps(a)} /></div>); })}
                  </div>
                </div>
              </section>
            ) : null}

            <div className="mt-8 flex items-end justify-between gap-3">
              <h2 className="font-display text-xl font-extrabold tracking-tight">Semua layanan</h2>
              <span className="font-mono text-xs text-[var(--dim)]">{visibleServices.length} ditampilkan{query ? ` · “${search.trim()}”` : ""}</span>
            </div>
            <div className="mt-4 grid items-start gap-5 lg:grid-cols-2">
              {visibleServices.map((s) => {
                const list = (accountsByService.get(s.key) ?? []).filter((a) => matches(a, s));
                const customId = s.builtin ? null : Number(s.key.replace("custom-", ""));
                return (
                  <section key={s.key} aria-label={`Layanan ${s.name}`} className="panel og-fade overflow-hidden">
                    <div aria-hidden="true" className="h-[5px] w-full" style={{ backgroundColor: s.color }} />
                    <div className="flex items-center gap-3 px-4 pt-4">
                      <ServiceChip service={s} />
                      <div className="min-w-0 flex-1">
                        <h3 className="truncate font-display text-xl font-extrabold leading-tight tracking-tight">{s.name}</h3>
                        <p className="truncate font-mono text-xs uppercase tracking-wide text-[var(--dim)]">{s.provider} · {hostOf(s.url)}</p>
                      </div>
                      <StickerTag tone="paper">{pad2(list.length)} akun</StickerTag>
                      <a href={s.url} target="_blank" rel="noopener noreferrer" aria-label={`Buka situs ${s.name}`} className="btn-hard flex shrink-0 items-center gap-1.5 bg-[var(--surface)] px-3 py-1.5 text-sm font-semibold">Situs <ExternalLink size={14} /></a>
                    </div>
                    {s.loginHint ? <p className="px-4 pt-2 text-[13px] text-[var(--dim)]">{s.loginHint}</p> : null}
                    <div className="mt-2 divide-y divide-[var(--line)] border-t border-[var(--line)]">
                      {list.map((a, i) => (<AccountCard key={a.id} account={a} service={s} index={i} {...rowProps(a)} />))}
                      {list.length === 0 ? (<p className="px-4 py-4 text-sm text-[var(--dim)]">{query ? "Tidak ada akun yang cocok dengan pencarian." : `Belum ada akun ${s.name} yang terdaftar.`}</p>) : null}
                    </div>
                    <div className="flex flex-wrap gap-2 border-t-2 border-[var(--border)] bg-[var(--bg)] px-4 py-3">
                      <button type="button" onClick={() => openSheet({ kind: "add-account", serviceKey: s.key })} className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-dashed border-[var(--dim)] bg-[var(--surface)] px-3 py-1.5 text-sm font-semibold hover:border-[var(--border)] hover:bg-[var(--accent)] hover:text-[var(--accent-ink)]"><Plus size={14} /> Tambah akun {s.name}</button>
                      {!s.builtin && customId != null && Number.isFinite(customId) ? (<button type="button" onClick={() => openSheet({ kind: "delete-service", service: s })} className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] px-3 py-1.5 text-sm font-semibold text-[var(--danger)] hover:bg-[var(--danger-bg)]"><Trash2 size={14} /> Hapus layanan</button>) : null}
                    </div>
                  </section>
                );
              })}
            </div>

            {visibleServices.length === 0 && visibleFavorites.length === 0 ? (
              <p className="py-14 text-center text-base text-[var(--dim)]">{filter === "fav" ? "Belum ada akun favorit. Ketuk bintang pada akun untuk menyematkannya sebagai saklar utama." : "Tidak ada yang cocok dengan pencarian atau filter ini."}</p>
            ) : null}

            {accounts.length === 0 && !query ? (
              <div className="panel mt-7 border-dashed p-6 text-center sm:p-8">
                <div className="mx-auto flex max-w-[280px] flex-wrap justify-center gap-2" aria-hidden="true">{BUILTIN_SERVICES.slice(0, 8).map((s) => <ServiceChip key={s.key} service={s} size={36} />)}</div>
                <p className="mt-5 font-display text-2xl font-extrabold tracking-tight">Daftarkan akun pertamamu</p>
                <p className="mx-auto mt-2 max-w-md text-base leading-relaxed text-[var(--dim)]">Beri label pada tiap akun, misalnya “Muse Orion” atau “ChatGPT cadangan”, supaya tidak perlu lagi mengingat akun mana yang login di profil Chrome mana.</p>
                <button type="button" onClick={() => openSheet({ kind: "add-account", serviceKey: services[0]?.key ?? "muse" })} className="btn-hard mt-5 inline-flex items-center gap-1.5 bg-[var(--accent)] px-5 py-2.5 font-bold text-[var(--accent-ink)] hover:bg-[var(--accent-hover)]"><Plus size={16} /> Tambah akun</button>
              </div>
            ) : null}

            <div className="mt-10 grid gap-5 lg:grid-cols-[1.4fr_1fr]">
              <section ref={syncRef} aria-label="Sinkronisasi" className="panel p-5">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h2 className="font-display text-lg font-extrabold tracking-tight">Sinkronisasi antar perangkat</h2>
                  <StickerTag tone="ink">file .json</StickerTag>
                </div>
                <p className="mt-1.5 text-sm leading-relaxed text-[var(--dim)]">Pindahkan daftar akun dan layanan custom ke Windows / Android lewat satu file <span className="font-mono text-[13px] text-[var(--text)]">omni-gate-sync.json</span>. Sesi login tidak ikut: setelah import, tiap akun login lagi sekali di layanannya.</p>
                <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
                  <button type="button" onClick={handleExportSync} disabled={syncBusy} className="btn-hard flex items-center justify-center gap-2 bg-[var(--accent)] px-4 py-2.5 text-sm font-bold text-[var(--accent-ink)] disabled:opacity-50 hover:bg-[var(--accent-hover)]"><ArrowUpFromLine size={15} /> {syncBusy ? "Memproses…" : "Export sinkronisasi"}</button>
                  <button type="button" onClick={() => fileInputRef.current?.click()} disabled={syncBusy} className="btn-hard flex items-center justify-center gap-2 bg-[var(--surface)] px-4 py-2.5 text-sm font-semibold disabled:opacity-50"><ArrowDownToLine size={15} /> Import sinkronisasi</button>
                  <input ref={fileInputRef} type="file" accept=".json,application/json" aria-label="Pilih file sinkronisasi" className="hidden" onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ""; if (file) void handleImportFile(file); }} />
                </div>
                {syncResult ? <p className="mt-3.5 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm font-medium" role="status">{syncResult}</p> : null}
                {syncError ? <p className="mt-3.5 rounded-[var(--radius-sm)] bg-[var(--danger-bg)] px-3 py-2 text-sm font-medium text-[var(--danger)]" role="alert">{syncError}</p> : null}
              </section>

              {!noteDismissed ? (
                <aside aria-label="Catatan web" className="rounded-[var(--radius-lg)] border-2 border-[var(--border)] bg-[var(--accent)] p-5 text-[var(--accent-ink)] shadow-[var(--shadow-hard)]">
                  <div className="flex items-start gap-3">
                    <p className="flex-1 text-sm leading-relaxed"><strong className="font-display text-base font-extrabold">Catatan web.</strong><br />Tombol Buka membuka situs resmi di tab baru. Login banyak akun sekaligus tetap butuh profil Chrome terpisah, atau aplikasi Android dan Windows-nya.</p>
                    <button type="button" aria-label="Tutup catatan" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border-2 border-[var(--accent-ink)] font-bold" onClick={() => { setNoteDismissed(true); window.localStorage.setItem("multi-ai-akun-note", "dismissed"); }}><X size={15} /></button>
                  </div>
                </aside>
              ) : (
                <aside aria-label="Keamanan catatan" className="panel flex items-start gap-3 p-5">
                  <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[var(--accent)] font-mono text-sm font-bold text-[var(--accent-ink)]">!</span>
                  <p className="text-sm leading-relaxed text-[var(--dim)]"><strong className="text-[var(--text)]">Yang tersimpan di sini cuma label &amp; petunjuk login.</strong><br />Tidak ada kata sandi, tidak ada kunci API — jadi file sinkronisasi pun aman dibagikan ke perangkatmu sendiri.</p>
                </aside>
              )}
            </div>

            <p className="mt-10 text-center font-mono text-xs text-[var(--dim)]">Omni-Gate · {pad2(accounts.length)} akun · {pad2(services.length)} layanan · label saja, tanpa kata sandi</p>
          </>
        )}
      </main>

      <button type="button" onClick={() => openSheet({ kind: "add-account", serviceKey: services[0]?.key ?? "muse" })} aria-label="Tambah akun" className="btn-hard fixed bottom-5 right-4 z-40 flex items-center gap-1.5 bg-[var(--accent)] px-4 py-3 font-bold text-[var(--accent-ink)] shadow-[var(--shadow-hard)] hover:bg-[var(--accent-hover)] sm:hidden" style={{ marginBottom: "env(safe-area-inset-bottom)" }}><Plus size={18} /> Akun</button>

      {sheet?.kind === "add-account" ? (<SheetShell title="Tambah akun" subtitle="Label saja: kata sandi tetap di layanan aslinya." onClose={() => setSheet(null)}><AccountForm services={services} lockService={false} initial={{ serviceId: sheet.serviceKey, label: "", loginHint: "", plan: "", note: "" }} pending={addAccount.isPending} error={formError} submitLabel="Simpan akun" onSubmit={(v) => addAccount.mutate(v)} /></SheetShell>) : null}
      {sheet?.kind === "edit-account" ? (<SheetShell title="Ubah akun" subtitle={serviceByKey.get(sheet.account.serviceId)?.name ?? undefined} onClose={() => setSheet(null)}><AccountForm services={services} lockService initial={{ serviceId: sheet.account.serviceId, label: sheet.account.label, loginHint: sheet.account.loginHint, plan: sheet.account.plan, note: sheet.account.note }} pending={updateAccount.isPending} error={formError} submitLabel="Simpan perubahan" onSubmit={(v) => updateAccount.mutate({ ...v, id: sheet.account.id })} /></SheetShell>) : null}
      {sheet?.kind === "add-service" ? (<SheetShell title="Tambah layanan" subtitle="Layanan AI lain di luar daftar bawaan." onClose={() => setSheet(null)}><CustomServiceForm pending={addService.isPending} error={formError} onSubmit={(v) => addService.mutate(v)} /></SheetShell>) : null}
      {sheet?.kind === "delete-account" ? (<ConfirmSheet title="Hapus akun" body={<>Hapus akun <strong>“{sheet.account.label}”</strong> dari daftar? Ini hanya menghapus catatan labelnya di sini. Akunmu di layanan aslinya tidak ikut terhapus.</>} error={formError} pending={deleteAccount.isPending} onClose={() => setSheet(null)} onConfirm={() => deleteAccount.mutate(sheet.account.id)} />) : null}
      {sheet?.kind === "delete-service" ? (<ConfirmSheet title="Hapus layanan" body={<>Hapus layanan <strong>“{sheet.service.name}”</strong>? Semua akun yang terdaftar di bawah layanan ini ikut terhapus dari daftar.</>} error={formError} pending={deleteService.isPending} onClose={() => setSheet(null)} onConfirm={() => deleteService.mutate(Number(sheet.service.key.replace("custom-", "")))} />) : null}
    </div>
  );
}
