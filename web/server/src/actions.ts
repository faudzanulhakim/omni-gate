import { defineAction, z, type ActionsModule } from "@hatch/space-sdk";
import { and, asc, eq, isNull } from "drizzle-orm";
import * as schema from "./schema";

const accountShape = z.object({
  id: z.number(),
  serviceId: z.string(),
  label: z.string(),
  loginHint: z.string(),
  plan: z.string(),
  note: z.string(),
  favorite: z.boolean(),
  createdAt: z.string(),
});

const customServiceShape = z.object({
  id: z.number(),
  key: z.string(),
  name: z.string(),
  url: z.string(),
  color: z.string(),
});

const listResponse = z.object({
  accounts: z.array(accountShape),
  customServices: z.array(customServiceShape),
});

type ListResponse = z.infer<typeof listResponse>;

const okResponse = z.object({ ok: z.literal(true) });

const importSummary = z.object({
  added: z.number().int().nonnegative(),
  updated: z.number().int().nonnegative(),
  deleted: z.number().int().nonnegative(),
  conflicts: z.number().int().nonnegative(),
  skipped: z.number().int().nonnegative(),
  servicesAdded: z.number().int().nonnegative(),
  servicesUpdated: z.number().int().nonnegative(),
  servicesDeleted: z.number().int().nonnegative(),
});

type ImportSummary = z.infer<typeof importSummary>;

// ---------------------------------------------------------------------------
// Sync v1 helpers (see docs/SYNC.md). No passwords / API keys here:
// there is no such field in any table.
// ---------------------------------------------------------------------------

// Built-in service keys (must match BUILTIN_SERVICES in the client and
// SERVICES on Windows/Android). An account serviceId that is not "custom"
// and not one of these keys is rejected on import (SYNC.md §7).
const BUILTIN_SERVICE_IDS = new Set([
  "muse",
  "chatgpt",
  "gemini",
  "claude",
  "copilot",
  "perplexity",
  "deepseek",
  "grok",
]);

// Lazy backfill (SYNC.md §8): old rows without a syncId get a new UUID and
// updatedAt = createdAt when empty, then are saved permanently so the next
// export is stable.
async function ensureSyncIds(db: any): Promise<void> {
  const [accountRows, serviceRows] = await Promise.all([
    db.select().from(schema.accounts),
    db.select().from(schema.customServices),
  ]);
  const updates: Promise<unknown>[] = [];
  for (const row of accountRows) {
    if (!row.syncId || !row.updatedAt) {
      updates.push(
        db
          .update(schema.accounts)
          .set({
            syncId: row.syncId ?? crypto.randomUUID(),
            updatedAt: row.updatedAt ?? row.createdAt ?? new Date(),
          })
          .where(eq(schema.accounts.id, row.id)),
      );
    }
  }
  for (const row of serviceRows) {
    if (!row.syncId || !row.updatedAt) {
      updates.push(
        db
          .update(schema.customServices)
          .set({
            syncId: row.syncId ?? crypto.randomUUID(),
            updatedAt: row.updatedAt ?? row.createdAt ?? new Date(),
          })
          .where(eq(schema.customServices.id, row.id)),
      );
    }
  }
  await Promise.all(updates);
}

function parseIsoMs(value: unknown): number | null {
  if (typeof value !== "string") return null;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.length > 0;
}

function isValidUrl(value: unknown): value is string {
  if (typeof value !== "string" || value.length === 0 || value.length > 300) {
    return false;
  }
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export const Actions = {
  listAccounts: defineAction({
    description:
      "Lists every registered AI account and every custom service the user added.",
    request: z.object({}),
    response: listResponse,
    async handler(ctx): Promise<ListResponse> {
      const db = ctx.db<typeof schema>();
      await ensureSyncIds(db);
      const [accountRows, serviceRows] = await Promise.all([
        db
          .select()
          .from(schema.accounts)
          .where(isNull(schema.accounts.deletedAt))
          .orderBy(asc(schema.accounts.createdAt), asc(schema.accounts.id)),
        db
          .select()
          .from(schema.customServices)
          .where(isNull(schema.customServices.deletedAt))
          .orderBy(
            asc(schema.customServices.createdAt),
            asc(schema.customServices.id),
          ),
      ]);
      return {
        accounts: accountRows.map((row) => ({
          id: row.id,
          serviceId: row.serviceId,
          label: row.label,
          loginHint: row.loginHint,
          plan: row.plan,
          note: row.note,
          favorite: row.favorite === 1,
          createdAt: row.createdAt.toISOString(),
        })),
        customServices: serviceRows.map((row) => ({
          id: row.id,
          key: `custom-${row.id}`,
          name: row.name,
          url: row.url,
          color: row.color,
        })),
      };
    },
  }),

  addAccount: defineAction({
    description: "Registers one AI account under a service with a label.",
    request: z.object({
      serviceId: z.string().trim().min(1).max(64),
      label: z.string().trim().min(1, "Account label is required").max(80),
      loginHint: z.string().trim().max(120).default(""),
      plan: z.string().trim().max(60).default(""),
      note: z.string().trim().max(300).default(""),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const now = new Date();
      const result = await db
        .insert(schema.accounts)
        .values({
          serviceId: args.serviceId,
          label: args.label,
          loginHint: args.loginHint,
          plan: args.plan,
          note: args.note,
          syncId: crypto.randomUUID(),
          updatedAt: now,
        })
        .returning({ id: schema.accounts.id });
      const inserted = result[0];
      if (!inserted) throw new Error("addAccount: insert returned no rows");
      ctx.invalidateQueries();
      return { id: inserted.id };
    },
  }),

  updateAccount: defineAction({
    description: "Edits the label, login hint, plan, or note of one account.",
    request: z.object({
      id: z.number().int().positive(),
      label: z.string().trim().min(1, "Account label is required").max(80),
      loginHint: z.string().trim().max(120).default(""),
      plan: z.string().trim().max(60).default(""),
      note: z.string().trim().max(300).default(""),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      await db
        .update(schema.accounts)
        .set({
          label: args.label,
          loginHint: args.loginHint,
          plan: args.plan,
          note: args.note,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(schema.accounts.id, args.id),
            isNull(schema.accounts.deletedAt),
          ),
        );
      ctx.invalidateQueries();
      return { ok: true as const };
    },
  }),

  deleteAccount: defineAction({
    description: "Removes one registered account from the registry.",
    request: z.object({ id: z.number().int().positive() }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      // Soft-delete (SYNC.md §6 rule 9): tombstone, not a permanent delete,
      // so the deletion propagates on export.
      const now = new Date();
      await db
        .update(schema.accounts)
        .set({ deletedAt: now, updatedAt: now })
        .where(eq(schema.accounts.id, args.id));
      ctx.invalidateQueries();
      return { ok: true as const };
    },
  }),

  toggleFavorite: defineAction({
    description: "Pins or unpins one account as a favorite.",
    request: z.object({
      id: z.number().int().positive(),
      favorite: z.boolean(),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      await db
        .update(schema.accounts)
        .set({ favorite: args.favorite ? 1 : 0, updatedAt: new Date() })
        .where(
          and(
            eq(schema.accounts.id, args.id),
            isNull(schema.accounts.deletedAt),
          ),
        );
      ctx.invalidateQueries();
      return { ok: true as const };
    },
  }),

  addCustomService: defineAction({
    description: "Adds a user-defined AI service with its own name and URL.",
    request: z.object({
      name: z.string().trim().min(1, "Service name is required").max(60),
      url: z
        .string()
        .trim()
        .max(300)
        .refine(
          (value) => {
            try {
              const parsed = new URL(value);
              return parsed.protocol === "https:" || parsed.protocol === "http:";
            } catch {
              return false;
            }
          },
          { message: "URL must start with http:// or https://" },
        ),
      color: z
        .string()
        .regex(/^#[0-9a-fA-F]{6}$/)
        .default("#64748b"),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const now = new Date();
      const result = await db
        .insert(schema.customServices)
        .values({
          name: args.name,
          url: args.url,
          color: args.color,
          syncId: crypto.randomUUID(),
          updatedAt: now,
        })
        .returning({ id: schema.customServices.id });
      const inserted = result[0];
      if (!inserted) throw new Error("addCustomService: insert returned no rows");
      ctx.invalidateQueries();
      return { id: inserted.id };
    },
  }),

  deleteCustomService: defineAction({
    description:
      "Removes one custom service and all accounts registered under it.",
    request: z.object({ id: z.number().int().positive() }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      // Soft-delete the service AND all accounts under it with the same
      // timestamp (tombstone, SYNC.md §6 rule 9).
      const now = new Date();
      const key = `custom-${args.id}`;
      await db.batch([
        db
          .update(schema.accounts)
          .set({ deletedAt: now, updatedAt: now })
          .where(eq(schema.accounts.serviceId, key)),
        db
          .update(schema.customServices)
          .set({ deletedAt: now, updatedAt: now })
          .where(eq(schema.customServices.id, args.id)),
      ]);
      ctx.invalidateQueries();
      return { ok: true as const };
    },
  }),

  exportSync: defineAction({
    description:
      "Exports all accounts and custom services (including tombstones) as an omni-gate-sync v1 JSON file. No login sessions, passwords, or API keys are included.",
    request: z.object({}),
    response: z.object({
      fileName: z.literal("omni-gate-sync.json"),
      json: z.string(),
    }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      await ensureSyncIds(db);
      const [accountRows, serviceRows] = await Promise.all([
        db.select().from(schema.accounts),
        db.select().from(schema.customServices),
      ]);
      const serviceById = new Map(serviceRows.map((s) => [s.id, s]));
      const bySyncId = (a: { syncId: string | null }, b: { syncId: string | null }) =>
        (a.syncId ?? "").localeCompare(b.syncId ?? "");

      const services = [...serviceRows].sort(bySyncId).map((row) => ({
        syncId: row.syncId ?? "",
        name: row.name,
        url: row.url,
        color: row.color,
        updatedAt: (row.updatedAt ?? row.createdAt).toISOString(),
        deletedAt: row.deletedAt ? row.deletedAt.toISOString() : null,
      }));

      const accounts = [...accountRows].sort(bySyncId).map((row) => {
        let serviceId = row.serviceId;
        let serviceSyncId: string | null = null;
        if (row.serviceId.startsWith("custom-")) {
          const localId = Number(row.serviceId.slice("custom-".length));
          const service = serviceById.get(localId);
          serviceId = "custom";
          serviceSyncId = service?.syncId ?? null;
        }
        return {
          syncId: row.syncId ?? "",
          serviceId,
          serviceSyncId,
          label: row.label,
          loginHint: row.loginHint,
          plan: row.plan,
          note: row.note,
          favorite: row.favorite === 1,
          updatedAt: (row.updatedAt ?? row.createdAt).toISOString(),
          deletedAt: row.deletedAt ? row.deletedAt.toISOString() : null,
        };
      });

      const payload = {
        format: "omni-gate-sync",
        version: 1,
        exportedAt: new Date().toISOString(),
        exportedBy: "web",
        accounts,
        services,
      };
      return {
        fileName: "omni-gate-sync.json" as const,
        json: JSON.stringify(payload, null, 2),
      };
    },
  }),

  importSync: defineAction({
    description:
      "Imports an omni-gate-sync v1 JSON file, merging accounts and custom services last-write-wins per syncId. Returns a summary of what changed, in the UI language.",
    request: z.object({
      json: z
        .string()
        .max(1_000_000, "Sync file is too large (max 1 MB)."),
    }),
    response: importSummary,
    async handler(ctx, args): Promise<ImportSummary> {
      const db = ctx.db<typeof schema>();
      await ensureSyncIds(db);

      // Strict top-level validation (SYNC.md §7): failing here means the whole
      // file is rejected, with no changes at all from the merge.
      if (args.json.length > 1_000_000) {
        throw new Error("Sync file is too large (max 1 MB).");
      }
      let parsed: unknown;
      try {
        parsed = JSON.parse(args.json);
      } catch {
        throw new Error("Sync file is not valid JSON.");
      }
      if (!isRecord(parsed)) {
        throw new Error("Sync file must be a single JSON object.");
      }
      if (parsed.format !== "omni-gate-sync") {
        throw new Error(
          'Unknown sync file format (format must be "omni-gate-sync").',
        );
      }
      if (parsed.version !== 1) {
        throw new Error("Unsupported sync file version (must be version 1).");
      }
      if (!Array.isArray(parsed.accounts) || !Array.isArray(parsed.services)) {
        throw new Error(
          "Corrupt sync file: accounts and services must be arrays.",
        );
      }

      const summary: ImportSummary = {
        added: 0,
        updated: 0,
        deleted: 0,
        conflicts: 0,
        skipped: 0,
        servicesAdded: 0,
        servicesUpdated: 0,
        servicesDeleted: 0,
      };

      const [accountRows, serviceRows] = await Promise.all([
        db.select().from(schema.accounts),
        db.select().from(schema.customServices),
      ]);
      const servicesBySyncId = new Map(
        serviceRows.map((s) => [s.syncId ?? "", s]),
      );
      const accountsBySyncId = new Map(
        accountRows.map((a) => [a.syncId ?? "", a]),
      );
      const localMs = (row: {
        updatedAt: Date | null;
        createdAt: Date;
      }): number =>
        row.updatedAt ? row.updatedAt.getTime() : row.createdAt.getTime();

      // --- Merge services first (SYNC.md §6), then accounts. ---
      for (const raw of parsed.services as unknown[]) {
        if (!isRecord(raw)) {
          summary.skipped += 1;
          continue;
        }
        const updatedMs = parseIsoMs(raw.updatedAt);
        const deletedMs =
          raw.deletedAt === null ? null : parseIsoMs(raw.deletedAt);
        const valid =
          isNonEmptyString(raw.syncId) &&
          typeof raw.name === "string" &&
          raw.name.trim().length > 0 &&
          raw.name.length <= 60 &&
          isValidUrl(raw.url) &&
          typeof raw.color === "string" &&
          /^#[0-9a-fA-F]{6}$/.test(raw.color) &&
          updatedMs !== null;
        // deletedAt: null OK, ISO string OK, anything else invalid.
        const deletedOk =
          raw.deletedAt === null || (typeof raw.deletedAt === "string" && deletedMs !== null);
        if (!valid || !deletedOk) {
          summary.skipped += 1;
          continue;
        }
        const syncId = raw.syncId as string;
        const incomingDeletedAt =
          raw.deletedAt === null ? null : new Date(deletedMs as number);
        const local = servicesBySyncId.get(syncId);
        if (!local) {
          // Tombstone for an unknown syncId -> ignore (§6.5).
          if (incomingDeletedAt !== null) continue;
          const inserted = await db
            .insert(schema.customServices)
            .values({
              name: raw.name as string,
              url: raw.url as string,
              color: raw.color as string,
              syncId,
              updatedAt: new Date(updatedMs as number),
              deletedAt: null,
              createdAt: new Date(updatedMs as number),
            })
            .returning();
          const row = inserted[0];
          if (row) servicesBySyncId.set(syncId, row);
          summary.servicesAdded += 1;
          continue;
        }
        const localUpdatedMs = localMs(local);
        const incomingMs = updatedMs as number;
        if (incomingMs < localUpdatedMs) continue; // local wins
        if (incomingMs === localUpdatedMs) {
          const same =
            local.name === raw.name &&
            local.url === raw.url &&
            local.color === raw.color &&
            (local.deletedAt ? local.deletedAt.getTime() : null) ===
              (incomingDeletedAt ? incomingDeletedAt.getTime() : null);
          if (!same) summary.conflicts += 1; // lokal menang (§6.4)
          continue;
        }
        // Newer incoming -> apply all fields.
        await db
          .update(schema.customServices)
          .set({
            name: raw.name as string,
            url: raw.url as string,
            color: raw.color as string,
            updatedAt: new Date(incomingMs),
            deletedAt: incomingDeletedAt,
          })
          .where(eq(schema.customServices.id, local.id));
        const updatedRow = {
          ...local,
          name: raw.name as string,
          url: raw.url as string,
          color: raw.color as string,
          deletedAt: incomingDeletedAt,
          updatedAt: new Date(incomingMs),
        };
        servicesBySyncId.set(syncId, updatedRow as typeof local);
        if (incomingDeletedAt !== null) {
          // A newer tombstone applied to a service that is already a
          // tombstone is not counted again (no visible change);
          // the §6.7 cascade below still runs.
          if (!local.deletedAt) summary.servicesDeleted += 1;
          // §6.7: local accounts under this service whose updatedAt is
          // older than the tombstone become tombstones too (same timestamp).
          const key = `custom-${local.id}`;
          for (const acc of accountRows) {
            if (
              acc.serviceId === key &&
              acc.deletedAt === null &&
              localMs(acc) < incomingMs
            ) {
              await db
                .update(schema.accounts)
                .set({ deletedAt: incomingDeletedAt, updatedAt: incomingDeletedAt })
                .where(eq(schema.accounts.id, acc.id));
              acc.deletedAt = incomingDeletedAt;
              acc.updatedAt = incomingDeletedAt;
              summary.deleted += 1;
            }
          }
        } else {
          summary.servicesUpdated += 1;
        }
      }

      // --- Merge akun. ---
      for (const raw of parsed.accounts as unknown[]) {
        if (!isRecord(raw)) {
          summary.skipped += 1;
          continue;
        }
        const updatedMs = parseIsoMs(raw.updatedAt);
        const deletedMs =
          raw.deletedAt === null ? null : parseIsoMs(raw.deletedAt);
        const deletedOk =
          raw.deletedAt === null || (typeof raw.deletedAt === "string" && deletedMs !== null);
        const valid =
          isNonEmptyString(raw.syncId) &&
          isNonEmptyString(raw.serviceId) &&
          (raw.serviceId !== "custom" || isNonEmptyString(raw.serviceSyncId)) &&
          // unknown built-in serviceId -> skipped (SYNC.md §7):
          // ketiga platform menolaknya sama, supaya tidak ada akun yatim.
          (raw.serviceId === "custom" ||
            BUILTIN_SERVICE_IDS.has(raw.serviceId as string)) &&
          typeof raw.label === "string" &&
          raw.label.trim().length > 0 &&
          raw.label.length <= 80 &&
          typeof raw.loginHint === "string" &&
          raw.loginHint.length <= 120 &&
          typeof raw.plan === "string" &&
          raw.plan.length <= 60 &&
          typeof raw.note === "string" &&
          raw.note.length <= 300 &&
          typeof raw.favorite === "boolean" &&
          updatedMs !== null &&
          deletedOk;
        if (!valid) {
          summary.skipped += 1;
          continue;
        }
        const syncId = raw.syncId as string;
        const incomingDeletedAt =
          raw.deletedAt === null ? null : new Date(deletedMs as number);
        // Petakan serviceId custom ke kunci lokal web (SYNC.md §5).
        let localServiceId = raw.serviceId as string;
        if (raw.serviceId === "custom") {
          const service = servicesBySyncId.get(raw.serviceSyncId as string);
          if (!service) {
            summary.skipped += 1; // §6.6
            continue;
          }
          // ACTIVE account under a service that is already a tombstone -> skipped
          // (§6.6); akun tombstone tetap diproses supaya penghapusan menyebar.
          if (incomingDeletedAt === null && service.deletedAt !== null) {
            summary.skipped += 1;
            continue;
          }
          localServiceId = `custom-${service.id}`;
        }
        const local = accountsBySyncId.get(syncId);
        if (!local) {
          // Tombstone for an unknown syncId -> ignore (§6.5).
          if (incomingDeletedAt !== null) continue;
          const inserted = await db
            .insert(schema.accounts)
            .values({
              serviceId: localServiceId,
              label: raw.label as string,
              loginHint: raw.loginHint as string,
              plan: raw.plan as string,
              note: raw.note as string,
              favorite: (raw.favorite as boolean) ? 1 : 0,
              syncId,
              updatedAt: new Date(updatedMs as number),
              deletedAt: null,
              createdAt: new Date(updatedMs as number),
            })
            .returning();
          const row = inserted[0];
          if (row) accountsBySyncId.set(syncId, row);
          summary.added += 1;
          continue;
        }
        const localUpdatedMs = localMs(local);
        const incomingMs = updatedMs as number;
        if (incomingMs < localUpdatedMs) continue; // local wins
        if (incomingMs === localUpdatedMs) {
          const same =
            local.serviceId === localServiceId &&
            local.label === raw.label &&
            local.loginHint === raw.loginHint &&
            local.plan === raw.plan &&
            local.note === raw.note &&
            local.favorite === ((raw.favorite as boolean) ? 1 : 0) &&
            (local.deletedAt ? local.deletedAt.getTime() : null) ===
              (incomingDeletedAt ? incomingDeletedAt.getTime() : null);
          if (!same) summary.conflicts += 1; // lokal menang (§6.4)
          continue;
        }
        // Newer incoming -> apply all fields.
        await db
          .update(schema.accounts)
          .set({
            serviceId: localServiceId,
            label: raw.label as string,
            loginHint: raw.loginHint as string,
            plan: raw.plan as string,
            note: raw.note as string,
            favorite: (raw.favorite as boolean) ? 1 : 0,
            updatedAt: new Date(incomingMs),
            deletedAt: incomingDeletedAt,
          })
          .where(eq(schema.accounts.id, local.id));
        accountsBySyncId.set(syncId, {
          ...local,
          serviceId: localServiceId,
          label: raw.label as string,
          loginHint: raw.loginHint as string,
          plan: raw.plan as string,
          note: raw.note as string,
          favorite: (raw.favorite as boolean) ? 1 : 0,
          updatedAt: new Date(incomingMs),
          deletedAt: incomingDeletedAt,
        });
        if (incomingDeletedAt !== null) {
          // A newer tombstone applied to an account that is already a
          // tombstone is not counted again (no visible change).
          if (!local.deletedAt) summary.deleted += 1;
        } else summary.updated += 1;
      }

      if (
        summary.added + summary.updated + summary.deleted +
          summary.servicesAdded + summary.servicesUpdated +
          summary.servicesDeleted >
        0
      ) {
        ctx.invalidateQueries();
      }
      return summary;
    },
  }),
} satisfies ActionsModule;
