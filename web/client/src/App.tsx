import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { setFailureNoticeText } from "@hatch/space-sdk/client";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";
import { api, type ApiResponse } from "./api";
import {
  BUILTIN_SERVICES,
  CUSTOM_COLOR_CHOICES,
  type ServiceDef,
} from "./services";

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
  const issues = (
    error as { issues?: { message?: string }[] } | null | undefined
  )?.issues;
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

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function Icon({ children, size = 18 }: { children: ReactNode; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="square"
      strokeLinejoin="miter"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

const IconExternal = (
  <Icon size={15}>
    <path d="M15 3h6v6" />
    <path d="M10 14 21 3" />
    <path d="M21 14v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5" />
  </Icon>
);
const IconPlus = (
  <Icon size={15}>
    <path d="M12 5v14" />
    <path d="M5 12h14" />
  </Icon>
);
const IconPencil = (
  <Icon size={15}>
    <path d="M17 3a2.8 2.8 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
  </Icon>
);
const IconTrash = (
  <Icon size={15}>
    <path d="M3 6h18" />
    <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" />
    <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
  </Icon>
);
function IconStar({ filled }: { filled: boolean }) {
  return (
    <svg
      width={17}
      height={17}
      viewBox="0 0 24 24"
      fill={filled ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth="2"
      strokeLinejoin="miter"
      aria-hidden="true"
    >
      <path d="M12 2.5 15.09 8.76 22 9.77 17 14.64 18.18 21.5 12 18.27 5.82 21.5 7 14.64 2 9.77 8.91 8.76Z" />
    </svg>
  );
}
const IconSun = (
  <Icon size={18}>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2v2" />
    <path d="M12 20v2" />
    <path d="m4.93 4.93 1.41 1.41" />
    <path d="m17.66 17.66 1.41 1.41" />
    <path d="M2 12h2" />
    <path d="M20 12h2" />
    <path d="m6.34 17.66-1.41 1.41" />
    <path d="m19.07 4.93-1.41 1.41" />
  </Icon>
);
const IconMoon = (
  <Icon size={18}>
    <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
  </Icon>
);

function ServiceChip({ service, size = 38 }: { service: ServiceDef; size?: number }) {
  return (
    <span
      aria-hidden="true"
      className="flex shrink-0 items-center justify-center rounded font-mono font-semibold text-white"
      style={{
        width: size,
        height: size,
        backgroundColor: service.color,
        fontSize: size * 0.36,
      }}
    >
      {initials(service.name)}
    </span>
  );
}

function StickerTag({ children }: { children: ReactNode }) {
  return (
    <span className="-rotate-2 rounded border border-[var(--border)] bg-[var(--accent)] px-2 py-0.5 font-mono text-xs font-semibold text-[var(--accent-ink)]">
      {children}
    </span>
  );
}

function SheetShell({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
    >
      <div
        className="max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-[var(--radius)] border-2 border-[var(--border)] bg-[var(--surface)] p-5 pb-safe shadow-[var(--shadow-hard)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-5 flex items-center justify-between gap-3">
          <h2 className="font-display text-xl font-bold text-[var(--text)]">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="btn-hard flex h-9 w-9 items-center justify-center bg-[var(--surface)] text-base font-semibold text-[var(--text)]"
          >
            ×
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

const inputCls =
  "w-full rounded border-2 border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-base text-[var(--text)] outline-none focus:border-[var(--border)]";
const labelCls =
  "mb-1 block font-mono text-xs font-semibold uppercase tracking-wide text-[var(--dim)]";
const submitCls =
  "btn-hard w-full bg-[var(--accent)] px-4 py-2.5 font-semibold text-[var(--accent-ink)] disabled:opacity-50";

interface AccountFormValues {
  serviceId: string;
  label: string;
  loginHint: string;
  plan: string;
  note: string;
}

function AccountForm({
  services,
  initial,
  lockService,
  pending,
  error,
  submitLabel,
  onSubmit,
}: {
  services: ServiceDef[];
  initial: AccountFormValues;
  lockService: boolean;
  pending: boolean;
  error: string | null;
  submitLabel: string;
  onSubmit: (values: AccountFormValues) => void;
}) {
  const [serviceId, setServiceId] = useState(initial.serviceId);
  const [label, setLabel] = useState(initial.label);
  const [loginHint, setLoginHint] = useState(initial.loginHint);
  const [plan, setPlan] = useState(initial.plan);
  const [note, setNote] = useState(initial.note);
  const [labelError, setLabelError] = useState<string | null>(null);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!label.trim()) {
      setLabelError("Label akun wajib diisi, misalnya “ChatGPT utama”.");
      return;
    }
    setLabelError(null);
    onSubmit({
      serviceId,
      label: label.trim(),
      loginHint: loginHint.trim(),
      plan: plan.trim(),
      note: note.trim(),
    });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label htmlFor="acc-service" className={labelCls}>
          Layanan
        </label>
        <select
          id="acc-service"
          aria-label="Layanan"
          className={inputCls}
          value={serviceId}
          disabled={lockService}
          onChange={(e) => setServiceId(e.target.value)}
        >
          {services.map((s) => (
            <option key={s.key} value={s.key}>
              {s.name}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="acc-label" className={labelCls}>
          Label akun *
        </label>
        <input
          id="acc-label"
          aria-label="Label akun"
          {...FIELDS.addAccount.label}
          className={inputCls}
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder="mis. ChatGPT utama"
          autoFocus
        />
        {labelError ? (
          <p className="mt-1 text-sm text-[var(--danger)]">{labelError}</p>
        ) : null}
      </div>
      <div>
        <label htmlFor="acc-login" className={labelCls}>
          Petunjuk login (email / nomor HP)
        </label>
        <input
          id="acc-login"
          aria-label="Petunjuk login (email / nomor HP)"
          {...FIELDS.addAccount.loginHint}
          className={inputCls}
          value={loginHint}
          onChange={(e) => setLoginHint(e.target.value)}
          placeholder="mis. ade.utama@gmail.com"
        />
        <p className="mt-1 text-xs text-[var(--dim)]">
          Cukup petunjuk biar ingat ini akun yang mana. Kata sandi jangan
          disimpan di sini.
        </p>
      </div>
      <div>
        <label htmlFor="acc-plan" className={labelCls}>
          Paket / langganan
        </label>
        <input
          id="acc-plan"
          aria-label="Paket / langganan"
          {...FIELDS.addAccount.plan}
          className={inputCls}
          value={plan}
          onChange={(e) => setPlan(e.target.value)}
          placeholder="mis. Plus, Pro, Gratis"
        />
      </div>
      <div>
        <label htmlFor="acc-note" className={labelCls}>
          Catatan
        </label>
        <textarea
          id="acc-note"
          aria-label="Catatan"
          {...FIELDS.addAccount.note}
          className={inputCls}
          rows={2}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="mis. Kuota sering habis duluan, pakai buat cadangan"
        />
      </div>
      {error ? <p className="text-sm text-[var(--danger)]">{error}</p> : null}
      <button type="submit" disabled={pending} className={submitCls}>
        {pending ? "Menyimpan…" : submitLabel}
      </button>
    </form>
  );
}

function CustomServiceForm({
  pending,
  error,
  onSubmit,
}: {
  pending: boolean;
  error: string | null;
  onSubmit: (values: { name: string; url: string; color: string }) => void;
}) {
  const [name, setName] = useState("");
  const [url, setUrl] = useState("https://");
  const [color, setColor] = useState<string>(CUSTOM_COLOR_CHOICES[5] ?? "#0d9488");
  const [formError, setFormError] = useState<string | null>(null);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      setFormError("Nama layanan wajib diisi.");
      return;
    }
    if (!/^https?:\/\/.+/i.test(url.trim())) {
      setFormError("URL harus diawali http:// atau https://");
      return;
    }
    setFormError(null);
    onSubmit({ name: name.trim(), url: url.trim(), color });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label htmlFor="svc-name" className={labelCls}>
          Nama layanan *
        </label>
        <input
          id="svc-name"
          aria-label="Nama layanan"
          {...FIELDS.addCustomService.name}
          className={inputCls}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="mis. Meta AI"
          autoFocus
        />
      </div>
      <div>
        <label htmlFor="svc-url" className={labelCls}>
          Alamat situs *
        </label>
        <input
          id="svc-url"
          aria-label="Alamat situs"
          {...FIELDS.addCustomService.url}
          className={inputCls}
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          inputMode="url"
          placeholder="https://…"
        />
      </div>
      <div>
        <span className={labelCls}>Warna penanda</span>
        <div className="flex flex-wrap gap-2">
          {CUSTOM_COLOR_CHOICES.map((c) => (
            <button
              key={c}
              type="button"
              aria-label={`Warna ${c}`}
              aria-pressed={color === c}
              onClick={() => setColor(c)}
              className="h-9 w-9 rounded border border-[var(--border)]"
              style={{
                backgroundColor: c,
                outline: color === c ? "3px solid var(--accent)" : "none",
                outlineOffset: 2,
              }}
            />
          ))}
        </div>
      </div>
      {formError ? <p className="text-sm text-[var(--danger)]">{formError}</p> : null}
      {error ? <p className="text-sm text-[var(--danger)]">{error}</p> : null}
      <button type="submit" disabled={pending} className={submitCls}>
        {pending ? "Menyimpan…" : "Tambah layanan"}
      </button>
    </form>
  );
}

function ConfirmSheet({
  title,
  body,
  error,
  pending,
  onClose,
  onConfirm,
}: {
  title: string;
  body: ReactNode;
  error: string | null;
  pending: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  return (
    <SheetShell title={title} onClose={onClose}>
      <p className="text-sm">{body}</p>
      {error ? <p className="mt-2 text-sm text-[var(--danger)]">{error}</p> : null}
      <div className="mt-5 flex gap-3">
        <button
          type="button"
          onClick={onClose}
          className="btn-hard flex-1 bg-[var(--surface)] px-4 py-2.5 font-medium"
        >
          Batal
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={onConfirm}
          className="btn-hard flex-1 bg-[var(--danger)] px-4 py-2.5 font-semibold text-white disabled:opacity-50"
        >
          {pending ? "Menghapus…" : "Hapus"}
        </button>
      </div>
    </SheetShell>
  );
}

function AccountRow({
  account,
  service,
  index,
  showService,
  onToggleFavorite,
  onEdit,
  onDelete,
}: {
  account: Account;
  service: ServiceDef;
  index: number;
  showService: boolean;
  onToggleFavorite: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const iconBtn =
    "flex h-9 w-9 shrink-0 items-center justify-center rounded text-[var(--dim)] hover:bg-[var(--surface-alt)] hover:text-[var(--text)]";
  return (
    <div className="w-full min-w-0 border-t border-[var(--line)] py-3 transition-colors duration-150 first:border-t-0">
      <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-3">
        <div className="flex min-w-0 items-center gap-2 sm:contents">
          <span
            aria-hidden="true"
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded border border-[var(--border)] font-mono text-sm font-semibold sm:order-1 ${
              account.favorite
                ? "bg-[var(--text)] text-[var(--bg)]"
                : "bg-[var(--accent)] text-[var(--accent-ink)]"
            }`}
          >
            {pad2(index + 1)}
          </span>
          {showService ? (
            <span className="hidden shrink-0 sm:order-2 sm:block">
              <ServiceChip service={service} size={32} />
            </span>
          ) : null}
          <div className="min-w-0 flex-1 sm:order-3">
            <p className="truncate text-base font-semibold leading-tight">
              {account.label}
            </p>
            <p className="truncate font-mono text-xs text-[var(--dim)]">
              {[
                showService ? service.name : null,
                account.loginHint || null,
                account.plan || null,
              ]
                .filter(Boolean)
                .join(" \u00b7 ") || "tanpa petunjuk login"}
            </p>
            {account.note ? (
              <p className="truncate text-xs text-[var(--dim)]">{account.note}</p>
            ) : null}
          </div>
          <a
            href={service.url}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Buka ${service.name} untuk akun ${account.label}`}
            className="btn-hard ml-auto flex shrink-0 items-center gap-1.5 bg-[var(--accent)] px-3.5 py-2 text-sm font-bold text-[var(--accent-ink)] sm:order-5 sm:ml-0"
          >
            Buka {IconExternal}
          </a>
        </div>
        <div className="flex items-center gap-1 pl-11 sm:order-4 sm:pl-0">
          <button
            type="button"
            onClick={onToggleFavorite}
            aria-label={
              account.favorite
                ? `Lepas ${account.label} dari favorit`
                : `Jadikan ${account.label} favorit`
            }
            aria-pressed={account.favorite}
            className={`${iconBtn} ${account.favorite ? "text-[var(--text)]" : ""}`}
          >
            <IconStar filled={account.favorite} />
          </button>
          <button
            type="button"
            onClick={onEdit}
            aria-label={`Ubah akun ${account.label}`}
            className={iconBtn}
          >
            {IconPencil}
          </button>
          <button
            type="button"
            onClick={onDelete}
            aria-label={`Hapus akun ${account.label}`}
            className={iconBtn}
          >
            {IconTrash}
          </button>
        </div>
      </div>
    </div>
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
  const [noteDismissed, setNoteDismissed] = useState(
    () =>
      typeof window !== "undefined" &&
      window.localStorage.getItem("multi-ai-akun-note") === "dismissed",
  );
  const [theme, setTheme] = useState<ThemeChoice>(() => {
    if (typeof window === "undefined") return "system";
    const saved = window.localStorage.getItem("multi-ai-akun-theme");
    return saved === "dark" || saved === "light" ? saved : "system";
  });

  useEffect(() => {
    const root = document.documentElement;
    if (theme === "system") {
      root.removeAttribute("data-theme");
      window.localStorage.removeItem("multi-ai-akun-theme");
    } else {
      root.setAttribute("data-theme", theme);
      window.localStorage.setItem("multi-ai-akun-theme", theme);
    }
  }, [theme]);

  const data = useQuery({
    queryKey: ["accounts"],
    queryFn: () => api.listAccounts({}),
  });

  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: ["accounts"] });

  const addAccount = useMutation({
    mutationFn: async (v: AccountFormValues) =>
      await api.addAccount({
        serviceId: v.serviceId,
        label: v.label,
        loginHint: v.loginHint,
        plan: v.plan,
        note: v.note,
      }),
    onSuccess: () => {
      invalidate();
      setSheet(null);
      setFormError(null);
    },
    onError: (e) => setFormError(friendlyError(e)),
  });

  const updateAccount = useMutation({
    mutationFn: async (v: AccountFormValues & { id: number }) =>
      await api.updateAccount({
        id: v.id,
        label: v.label,
        loginHint: v.loginHint,
        plan: v.plan,
        note: v.note,
      }),
    onSuccess: () => {
      invalidate();
      setSheet(null);
      setFormError(null);
    },
    onError: (e) => setFormError(friendlyError(e)),
  });

  const deleteAccount = useMutation({
    mutationFn: async (id: number) => await api.deleteAccount({ id }),
    onSuccess: () => {
      invalidate();
      setSheet(null);
    },
    onError: (e) => setFormError(friendlyError(e)),
  });

  const toggleFavorite = useMutation({
    mutationFn: async (v: { id: number; favorite: boolean }) =>
      await api.toggleFavorite(v),
    onSuccess: invalidate,
    onError: (e) => setFormError(friendlyError(e)),
  });

  const addService = useMutation({
    mutationFn: async (v: { name: string; url: string; color: string }) =>
      await api.addCustomService(v),
    onSuccess: () => {
      invalidate();
      setSheet(null);
      setFormError(null);
    },
    onError: (e) => setFormError(friendlyError(e)),
  });

  const deleteService = useMutation({
    mutationFn: async (id: number) => await api.deleteCustomService({ id }),
    onSuccess: () => {
      invalidate();
      setSheet(null);
    },
    onError: (e) => setFormError(friendlyError(e)),
  });

  async function handleExportSync() {
    setSyncError(null);
    setSyncResult(null);
    setSyncBusy(true);
    try {
      const res = await api.exportSync({});
      const blob = new Blob([res.json], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = res.fileName;
      a.click();
      URL.revokeObjectURL(url);
      setSyncResult("File sinkronisasi berhasil diunduh. Simpan di tempat aman milikmu sendiri.");
    } catch (e) {
      setSyncError(friendlyError(e));
    } finally {
      setSyncBusy(false);
    }
  }

  async function handleImportFile(file: File) {
    setSyncError(null);
    setSyncResult(null);
    setSyncBusy(true);
    try {
      const text = await file.text();
      const s = await api.importSync({ json: text });
      setSyncResult(
        `Ditambah: ${s.added} • Diperbarui: ${s.updated} • Dihapus: ${s.deleted} • Konflik: ${s.conflicts} • Dilewati: ${s.skipped} • Layanan ditambah: ${s.servicesAdded} • Layanan diperbarui: ${s.servicesUpdated} • Layanan dihapus: ${s.servicesDeleted}`,
      );
      invalidate();
    } catch (e) {
      setSyncError(friendlyError(e));
    } finally {
      setSyncBusy(false);
    }
  }

  const services: ServiceDef[] = useMemo(() => {
    const custom: ServiceDef[] = (data.data?.customServices ?? []).map((s) => ({
      key: s.key,
      name: s.name,
      provider: "Layanan tambahan",
      url: s.url,
      color: s.color,
      loginHint: "",
      builtin: false,
    }));
    return [...BUILTIN_SERVICES, ...custom];
  }, [data.data]);

  const serviceByKey = useMemo(() => {
    const map = new Map<string, ServiceDef>();
    for (const s of services) map.set(s.key, s);
    return map;
  }, [services]);

  const accounts = data.data?.accounts ?? [];

  const accountsByService = useMemo(() => {
    const map = new Map<string, Account[]>();
    for (const a of accounts) {
      const list = map.get(a.serviceId) ?? [];
      list.push(a);
      map.set(a.serviceId, list);
    }
    for (const list of map.values()) {
      list.sort(
        (x, y) => Number(y.favorite) - Number(x.favorite) || x.id - y.id,
      );
    }
    return map;
  }, [accounts]);

  const favorites = useMemo(
    () => accounts.filter((a) => a.favorite),
    [accounts],
  );

  const query = search.trim().toLowerCase();
  const matches = (a: Account, s: ServiceDef | undefined) =>
    !query ||
    a.label.toLowerCase().includes(query) ||
    a.loginHint.toLowerCase().includes(query) ||
    a.note.toLowerCase().includes(query) ||
    (s?.name.toLowerCase().includes(query) ?? false);

  const visibleServices = services.filter((s) => {
    if (filter !== "all" && filter !== "fav" && filter !== s.key) return false;
    if (filter === "fav") return false;
    const list = accountsByService.get(s.key) ?? [];
    if (query)
      return list.some((a) => matches(a, s)) || s.name.toLowerCase().includes(query);
    return true;
  });

  const visibleFavorites =
    filter === "all" || filter === "fav"
      ? favorites.filter((a) => matches(a, serviceByKey.get(a.serviceId)))
      : [];

  const openSheet = (next: Sheet) => {
    setFormError(null);
    setSheet(next);
  };

  const themeLabel =
    theme === "system"
      ? "Tema: ikut sistem"
      : theme === "dark"
        ? "Tema: gelap"
        : "Tema: terang";
  const cycleTheme = () =>
    setTheme((t) => (t === "system" ? "dark" : t === "dark" ? "light" : "system"));

  const rowProps = (a: Account) => ({
    onToggleFavorite: () =>
      toggleFavorite.mutate({ id: a.id, favorite: !a.favorite }),
    onEdit: () => openSheet({ kind: "edit-account", account: a }),
    onDelete: () => openSheet({ kind: "delete-account", account: a }),
  });

  const servicesInUse = services.filter(
    (s) => (accountsByService.get(s.key)?.length ?? 0) > 0,
  ).length;

  return (
    <div className="min-h-dvh overflow-x-clip bg-[var(--bg)] text-[var(--text)]">
      <header className="sticky top-0 z-40 border-b-2 border-[var(--border)] bg-[var(--bg)] pt-safe">
        <div className="mx-auto flex max-w-4xl items-center gap-2 px-4 py-3">
          <input
            type="search"
            aria-label="Cari akun atau layanan"
            className="min-w-0 flex-1 rounded border-2 border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-base outline-none focus:border-[var(--border)]"
            placeholder="Cari akun, email, layanan…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <button
            type="button"
            onClick={cycleTheme}
            aria-label={`${themeLabel}. Ketuk untuk mengganti tema.`}
            title={themeLabel}
            className="btn-hard flex h-10 w-10 shrink-0 items-center justify-center bg-[var(--surface)]"
          >
            {theme === "light" ? IconSun : IconMoon}
          </button>
          <button
            type="button"
            onClick={() =>
              openSheet({
                kind: "add-account",
                serviceKey: services[0]?.key ?? "muse",
              })
            }
            className="btn-hard flex shrink-0 items-center gap-1.5 bg-[var(--accent)] px-3.5 py-2 font-bold text-[var(--accent-ink)]"
          >
            {IconPlus}
            <span className="hidden sm:inline">Tambah akun</span>
            <span className="sm:hidden">Akun</span>
          </button>
        </div>
        <nav
          aria-label="Filter layanan"
          className="mx-auto flex max-w-4xl flex-wrap gap-1.5 px-4 pb-3"
        >
          {[
            { key: "all", label: "Semua", count: accounts.length },
            { key: "fav", label: "Favorit", count: favorites.length },
            ...services.map((s) => ({
              key: s.key,
              label: s.name,
              count: accountsByService.get(s.key)?.length ?? 0,
            })),
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              aria-pressed={filter === tab.key}
              onClick={() => setFilter(tab.key)}
              className={`rounded border px-2.5 py-1 text-sm ${
                filter === tab.key
                  ? "border-[var(--border)] bg-[var(--text)] font-bold text-[var(--bg)]"
                  : "border-[var(--line)] bg-[var(--surface)] text-[var(--text)] hover:border-[var(--border)]"
              }`}
            >
              {tab.label}{" "}
              <span className="font-mono text-xs">{pad2(tab.count)}</span>
            </button>
          ))}
        </nav>
      </header>

      <main className="mx-auto max-w-4xl px-4 pb-24">
        <section
          aria-label="Ringkasan akun"
          className="flex flex-wrap items-end gap-x-8 gap-y-3 border-b-2 border-[var(--border)] py-5"
        >
          <div>
            <h1 className="font-display text-xl font-bold leading-tight">
              Papan saklar akun
            </h1>
            <p className="mt-0.5 max-w-sm text-sm text-[var(--dim)]">
              Satu daftar buat semua akun AI. Ketuk Buka, masuk ke situs
              resminya.
            </p>
          </div>
          <dl className="flex gap-6 font-mono" role="status">
            <div>
              <dd className="text-3xl font-semibold leading-none">
                {data.isPending ? "··" : pad2(accounts.length)}
              </dd>
              <dt className="mt-1 text-xs uppercase tracking-wide text-[var(--dim)]">
                akun
              </dt>
            </div>
            <div>
              <dd className="text-3xl font-semibold leading-none">
                {data.isPending ? "··" : pad2(servicesInUse)}
              </dd>
              <dt className="mt-1 text-xs uppercase tracking-wide text-[var(--dim)]">
                layanan terpakai
              </dt>
            </div>
            <div>
              <dd className="text-3xl font-semibold leading-none">
                {data.isPending ? "··" : pad2(favorites.length)}
              </dd>
              <dt className="mt-1 text-xs uppercase tracking-wide text-[var(--dim)]">
                favorit
              </dt>
            </div>
          </dl>
        </section>

        <section
          aria-label="Sinkronisasi"
          className="mt-4 rounded-[var(--radius)] border-2 border-[var(--border)] bg-[var(--surface)] p-4 shadow-[var(--shadow-hard)]"
        >
          <h2 className="font-display text-lg font-bold">Sinkronisasi</h2>
          <p className="mt-0.5 text-sm text-[var(--dim)]">
            Pindahkan daftar akun dan layanan custom ke device lain lewat file.
            Sesi login tidak ikut tersinkron — setelah import, tiap akun harus
            login lagi sekali di layanannya.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleExportSync}
              disabled={syncBusy}
              className="btn-hard bg-[var(--accent)] px-4 py-2 text-sm font-bold text-[var(--accent-ink)] disabled:opacity-50"
            >
              {syncBusy ? "Memproses…" : "Export sinkronisasi"}
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={syncBusy}
              className="btn-hard bg-[var(--surface)] px-4 py-2 text-sm font-semibold disabled:opacity-50"
            >
              Import sinkronisasi
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              aria-label="Pilih file sinkronisasi"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) void handleImportFile(file);
              }}
            />
          </div>
          {syncResult ? (
            <p className="mt-3 text-sm font-medium" role="status">
              {syncResult}
            </p>
          ) : null}
          {syncError ? (
            <p className="mt-3 text-sm text-[var(--danger)]" role="alert">
              {syncError}
            </p>
          ) : null}
        </section>

        {!noteDismissed ? (
          <div className="mt-4 flex items-start gap-3 rounded-[var(--radius)] border-2 border-[var(--border)] bg-[var(--accent)] p-3.5 text-sm text-[var(--accent-ink)] shadow-[var(--shadow-hard)]">
            <p className="flex-1">
              <strong>Catatan web:</strong> tombol Buka membuka situs resmi di
              tab baru. Login banyak akun sekaligus tetap butuh profil Chrome
              terpisah, atau aplikasi Android dan Windows-nya.
            </p>
            <button
              type="button"
              aria-label="Tutup catatan"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded border border-[var(--accent-ink)] text-base font-semibold"
              onClick={() => {
                setNoteDismissed(true);
                window.localStorage.setItem("multi-ai-akun-note", "dismissed");
              }}
            >
              ×
            </button>
          </div>
        ) : null}

        {data.isPending ? (
          <p className="py-16 text-center font-mono text-sm text-[var(--dim)]">
            Memuat daftar akun…
          </p>
        ) : data.isError ? (
          <div className="py-16 text-center">
            <p className="font-semibold text-[var(--danger)]">
              Daftar akun gagal dimuat.
            </p>
            <button
              type="button"
              onClick={() => data.refetch()}
              className="btn-hard mt-4 bg-[var(--surface)] px-4 py-2 font-medium"
            >
              Coba lagi
            </button>
          </div>
        ) : (
          <>
            {visibleFavorites.length > 0 ? (
              <section aria-label="Akun favorit" className="mt-7">
                <div className="flex items-center gap-3">
                  <h2 className="font-display text-xl font-bold">
                    Saklar utama
                  </h2>
                  <StickerTag>{pad2(visibleFavorites.length)} favorit</StickerTag>
                </div>
                <div className="mt-3 rounded-[var(--radius)] border-2 border-[var(--border)] bg-[var(--surface)] px-3.5 shadow-[var(--shadow-hard)]">
                  {visibleFavorites.map((a, i) => {
                    const s = serviceByKey.get(a.serviceId);
                    if (!s) return null;
                    return (
                      <AccountRow
                        key={a.id}
                        account={a}
                        service={s}
                        index={i}
                        showService
                        {...rowProps(a)}
                      />
                    );
                  })}
                </div>
              </section>
            ) : null}

            <div className="mt-2">
              {visibleServices.map((s) => {
                const list = (accountsByService.get(s.key) ?? []).filter((a) =>
                  matches(a, s),
                );
                const customId = s.builtin
                  ? null
                  : Number(s.key.replace("custom-", ""));
                return (
                  <section
                    key={s.key}
                    aria-label={`Layanan ${s.name}`}
                    className="border-b-2 border-[var(--border)] py-5"
                  >
                    <div className="flex items-center gap-3">
                      <ServiceChip service={s} />
                      <div className="min-w-0 flex-1">
                        <h2 className="font-display truncate text-xl font-bold leading-tight">
                          {s.name}
                        </h2>
                        <p className="font-mono text-xs uppercase tracking-wide text-[var(--dim)]">
                          {s.provider}
                          {s.loginHint ? ` · ${s.loginHint}` : ""}
                        </p>
                      </div>
                      <span className="hidden min-[420px]:block"><StickerTag>{pad2(list.length)} akun</StickerTag></span>
                      <a
                        href={s.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Buka situs ${s.name}`}
                        className="btn-hard flex shrink-0 items-center gap-1.5 bg-[var(--surface)] px-3 py-1.5 text-sm font-semibold"
                      >
                        Situs {IconExternal}
                      </a>
                    </div>

                    <div className="mt-2">
                      {list.map((a, i) => (
                        <AccountRow
                          key={a.id}
                          account={a}
                          service={s}
                          index={i}
                          showService={false}
                          {...rowProps(a)}
                        />
                      ))}
                      {list.length === 0 ? (
                        <p className="border-t border-[var(--line)] py-3 text-sm text-[var(--dim)]">
                          {query
                            ? "Tidak ada akun yang cocok dengan pencarian."
                            : `Belum ada akun ${s.name} yang terdaftar.`}
                        </p>
                      ) : null}
                    </div>

                    <div className="mt-1 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          openSheet({ kind: "add-account", serviceKey: s.key })
                        }
                        className="flex items-center gap-1.5 rounded border border-dashed border-[var(--dim)] px-3 py-1.5 text-sm font-semibold hover:border-[var(--border)] hover:bg-[var(--accent)] hover:text-[var(--accent-ink)]"
                      >
                        {IconPlus} Tambah akun {s.name}
                      </button>
                      {!s.builtin &&
                      customId != null &&
                      Number.isFinite(customId) ? (
                        <button
                          type="button"
                          onClick={() =>
                            openSheet({ kind: "delete-service", service: s })
                          }
                          className="flex items-center gap-1.5 rounded px-3 py-1.5 text-sm font-semibold text-[var(--danger)] hover:bg-[var(--surface-alt)]"
                        >
                          {IconTrash} Hapus layanan
                        </button>
                      ) : null}
                    </div>
                  </section>
                );
              })}
            </div>

            {visibleServices.length === 0 && visibleFavorites.length === 0 ? (
              <p className="py-14 text-center text-sm text-[var(--dim)]">
                {filter === "fav"
                  ? "Belum ada akun favorit. Ketuk bintang pada akun untuk menyematkannya sebagai saklar utama."
                  : "Tidak ada yang cocok dengan pencarian atau filter ini."}
              </p>
            ) : null}

            {accounts.length === 0 && !query ? (
              <div className="mt-7 rounded-[var(--radius)] border-2 border-dashed border-[var(--dim)] p-5">
                <p className="font-display text-xl font-bold">
                  Daftarkan akun pertamamu
                </p>
                <p className="mt-1 max-w-md text-sm text-[var(--dim)]">
                  Beri label pada tiap akun, misalnya “Muse Orion” atau
                  “ChatGPT cadangan”, supaya tidak perlu lagi mengingat akun
                  mana yang login di profil Chrome mana.
                </p>
                <button
                  type="button"
                  onClick={() =>
                    openSheet({
                      kind: "add-account",
                      serviceKey: services[0]?.key ?? "muse",
                    })
                  }
                  className="btn-hard mt-4 bg-[var(--accent)] px-5 py-2 font-bold text-[var(--accent-ink)]"
                >
                  Tambah akun
                </button>
              </div>
            ) : null}

            <div className="mt-8 text-center">
              <button
                type="button"
                onClick={() => openSheet({ kind: "add-service" })}
                className="btn-hard bg-[var(--surface)] px-4 py-2 text-sm font-semibold"
              >
                + Tambah layanan lain
              </button>
            </div>
          </>
        )}
      </main>

      {sheet?.kind === "add-account" ? (
        <SheetShell title="Tambah akun" onClose={() => setSheet(null)}>
          <AccountForm
            services={services}
            lockService={false}
            initial={{
              serviceId: sheet.serviceKey,
              label: "",
              loginHint: "",
              plan: "",
              note: "",
            }}
            pending={addAccount.isPending}
            error={formError}
            submitLabel="Simpan akun"
            onSubmit={(v) => addAccount.mutate(v)}
          />
        </SheetShell>
      ) : null}

      {sheet?.kind === "edit-account" ? (
        <SheetShell title="Ubah akun" onClose={() => setSheet(null)}>
          <AccountForm
            services={services}
            lockService
            initial={{
              serviceId: sheet.account.serviceId,
              label: sheet.account.label,
              loginHint: sheet.account.loginHint,
              plan: sheet.account.plan,
              note: sheet.account.note,
            }}
            pending={updateAccount.isPending}
            error={formError}
            submitLabel="Simpan perubahan"
            onSubmit={(v) => updateAccount.mutate({ ...v, id: sheet.account.id })}
          />
        </SheetShell>
      ) : null}

      {sheet?.kind === "add-service" ? (
        <SheetShell title="Tambah layanan" onClose={() => setSheet(null)}>
          <CustomServiceForm
            pending={addService.isPending}
            error={formError}
            onSubmit={(v) => addService.mutate(v)}
          />
        </SheetShell>
      ) : null}

      {sheet?.kind === "delete-account" ? (
        <ConfirmSheet
          title="Hapus akun"
          body={
            <>
              Hapus akun <strong>“{sheet.account.label}”</strong> dari daftar?
              Ini hanya menghapus catatan labelnya di sini. Akunmu di layanan
              aslinya tidak ikut terhapus.
            </>
          }
          error={formError}
          pending={deleteAccount.isPending}
          onClose={() => setSheet(null)}
          onConfirm={() => deleteAccount.mutate(sheet.account.id)}
        />
      ) : null}

      {sheet?.kind === "delete-service" ? (
        <ConfirmSheet
          title="Hapus layanan"
          body={
            <>
              Hapus layanan <strong>“{sheet.service.name}”</strong>? Semua akun
              yang terdaftar di bawah layanan ini ikut terhapus dari daftar.
            </>
          }
          error={formError}
          pending={deleteService.isPending}
          onClose={() => setSheet(null)}
          onConfirm={() =>
            deleteService.mutate(
              Number(sheet.service.key.replace("custom-", "")),
            )
          }
        />
      ) : null}
    </div>
  );
}
