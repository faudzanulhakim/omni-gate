package com.orion.multiaiakun

import org.json.JSONArray
import org.json.JSONObject
import java.time.Instant
import java.util.UUID

/**
 * Omni-Gate Sync v1 — Android implementation (Kotlin).
 *
 * The functions in this file are PURE: no Android framework, only
 * org.json + java.time + java.util. See docs/SYNC.md for the full spec
 * (file format, LWW merge per syncId, validation §7, migration §8).
 *
 * Important rules followed here:
 * - local `id` NEVER leaves into the sync file and is never read
 *   from it; the sync identity is only `syncId`.
 * - `lastUrl` is per-device local data and does NOT sync: the merge
 *   always keeps the local `lastUrl` (never overwritten).
 * - Export always includes tombstones (non-null deletedAt).
 * - Merge: custom services first, then accounts (§6).
 */

data class CustomService(
    val id: String,
    val syncId: String,
    val name: String,
    val url: String,
    val color: Int,
    val updatedAt: String,
    val deletedAt: String?
)

data class SyncSummary(
    val added: Int,
    val updated: Int,
    val deleted: Int,
    val conflicts: Int,
    val skipped: Int,
    val servicesAdded: Int,
    val servicesUpdated: Int,
    val servicesDeleted: Int,
    val purgedAccountIds: List<String>
)

fun newSyncId(): String = UUID.randomUUID().toString()

fun nowIso(): String = Instant.now().toString()

/** Local custom-service key on Android (§5): "custom-<syncId>". */
fun customServiceKey(syncId: String): String = "custom-$syncId"

// ---------------- date & color parsing (internal) ----------------

internal fun parseInstantOrNull(value: String?): Instant? {
    if (value.isNullOrBlank()) return null
    return try {
        Instant.parse(value)
    } catch (e: Exception) {
        null
    }
}

/** An empty/invalid local instant counts as the oldest (Instant.MIN),
 *  so a valid incoming record always wins over it. */
private fun localInstantOrMin(value: String): Instant =
    parseInstantOrNull(value) ?: Instant.MIN

/** "#rrggbb" -> ARGB int (alpha FF). null when not a valid hex. */
fun parseColorHex(hex: String?): Int? {
    if (hex == null) return null
    if (!Regex("^#[0-9a-fA-F]{6}$").matches(hex)) return null
    return try {
        (0xFF shl 24) or hex.substring(1).toInt(16)
    } catch (e: Exception) {
        null
    }
}

/** ARGB int -> "#rrggbb" (alpha ignored). */
fun formatColorHex(color: Int): String = String.format("#%06x", color and 0xFFFFFF)

// ---------------- export ----------------

fun buildSyncPayload(
    accounts: List<Account>,
    services: List<CustomService>,
    exportedBy: String = "android"
): JSONObject {
    val root = JSONObject()
    root.put("format", "omni-gate-sync")
    root.put("version", 1)
    root.put("exportedAt", nowIso())
    root.put("exportedBy", exportedBy)

    val accountArr = JSONArray()
    for (a in accounts.sortedBy { it.syncId }) {
        // Records without a syncId (should already be migrated in loadAccounts)
        // must not go into the sync file: an empty syncId is not a valid identity.
        if (a.syncId.isBlank()) continue
        val o = JSONObject()
        o.put("syncId", a.syncId)
        if (a.serviceId.startsWith("custom-")) {
            o.put("serviceId", "custom")
            val sid = a.serviceSyncId ?: a.serviceId.removePrefix("custom-")
            o.put("serviceSyncId", sid)
        } else {
            o.put("serviceId", a.serviceId)
            o.put("serviceSyncId", JSONObject.NULL)
        }
        o.put("label", a.name)
        o.put("loginHint", a.loginHint)
        o.put("plan", a.plan)
        o.put("note", a.note)
        o.put("favorite", a.favorite)
        o.put("updatedAt", a.updatedAt)
        if (a.deletedAt != null) o.put("deletedAt", a.deletedAt) else o.put("deletedAt", JSONObject.NULL)
        accountArr.put(o)
    }
    root.put("accounts", accountArr)

    val serviceArr = JSONArray()
    for (s in services.sortedBy { it.syncId }) {
        if (s.syncId.isBlank()) continue
        val o = JSONObject()
        o.put("syncId", s.syncId)
        o.put("name", s.name)
        o.put("url", s.url)
        o.put("color", formatColorHex(s.color))
        o.put("updatedAt", s.updatedAt)
        if (s.deletedAt != null) o.put("deletedAt", s.deletedAt) else o.put("deletedAt", JSONObject.NULL)
        serviceArr.put(o)
    }
    root.put("services", serviceArr)
    return root
}

// ---------------- top-level validation (§7) ----------------

/** Top-level error codes; empty = the file is valid at top level.
 *  Per-record validation happens in the merge (failed record -> skipped). */
fun validateSyncPayload(root: JSONObject): List<String> {
    val errors = mutableListOf<String>()
    if (root.optString("format", "") != "omni-gate-sync") {
        errors.add("badFormat")
    }
    if (!root.has("version") || root.opt("version") !is Number || root.optInt("version", -1) != 1) {
        errors.add("badVersion")
    }
    if (root.opt("accounts") !is JSONArray) {
        errors.add("badAccounts")
    }
    if (root.opt("services") !is JSONArray) {
        errors.add("badServices")
    }
    return errors
}

// ---------------- per-record validation (§7) ----------------

private fun optNullableString(o: JSONObject, key: String): String? =
    if (o.has(key) && !o.isNull(key)) o.optString(key, "") else null

private fun validateAccountRecord(o: JSONObject): Boolean {
    val syncId = o.optString("syncId", "")
    if (syncId.isBlank()) return false
    if (parseInstantOrNull(o.optString("updatedAt", "")) == null) return false
    val deletedAt = optNullableString(o, "deletedAt")
    if (deletedAt != null && parseInstantOrNull(deletedAt) == null) return false
    val serviceId = o.optString("serviceId", "")
    if (serviceId.isBlank()) return false
    if (serviceId == "custom" && optNullableString(o, "serviceSyncId").isNullOrBlank()) return false
    val label = o.optString("label", "")
    if (label.isBlank() || label.length > 80) return false
    if (o.optString("loginHint", "").length > 120) return false
    if (o.optString("plan", "").length > 60) return false
    if (o.optString("note", "").length > 300) return false
    if (o.has("favorite") && !o.isNull("favorite") && o.opt("favorite") !is Boolean) return false
    return true
}

private fun validateServiceRecord(o: JSONObject): Boolean {
    val syncId = o.optString("syncId", "")
    if (syncId.isBlank()) return false
    if (parseInstantOrNull(o.optString("updatedAt", "")) == null) return false
    val deletedAt = optNullableString(o, "deletedAt")
    if (deletedAt != null && parseInstantOrNull(deletedAt) == null) return false
    val name = o.optString("name", "")
    if (name.isBlank() || name.length > 60) return false
    val url = o.optString("url", "")
    if (url.isBlank() || url.length > 300) return false
    if (!(url.startsWith("http://") || url.startsWith("https://"))) return false
    if (parseColorHex(o.optString("color", "")) == null) return false
    return true
}

// ---------------- LWW merge (§6) ----------------

private fun accountContentEquals(local: Account, incoming: JSONObject, incomingServiceId: String, incomingServiceSyncId: String?): Boolean {
    if (local.name != incoming.optString("label", "")) return false
    if (local.serviceId != incomingServiceId) return false
    if (local.serviceSyncId != incomingServiceSyncId) return false
    if (local.loginHint != incoming.optString("loginHint", "")) return false
    if (local.plan != incoming.optString("plan", "")) return false
    if (local.note != incoming.optString("note", "")) return false
    if (local.favorite != incoming.optBoolean("favorite", false)) return false
    val localDeleted = parseInstantOrNull(local.deletedAt)
    val incomingDeleted = parseInstantOrNull(optNullableString(incoming, "deletedAt"))
    if (localDeleted != incomingDeleted) return false
    return true
}

private fun serviceContentEquals(local: CustomService, incoming: JSONObject): Boolean {
    if (local.name != incoming.optString("name", "")) return false
    if (local.url != incoming.optString("url", "")) return false
    if (local.color != parseColorHex(incoming.optString("color", ""))) return false
    val localDeleted = parseInstantOrNull(local.deletedAt)
    val incomingDeleted = parseInstantOrNull(optNullableString(incoming, "deletedAt"))
    if (localDeleted != incomingDeleted) return false
    return true
}

fun mergeSyncPayload(
    accounts: MutableList<Account>,
    services: MutableList<CustomService>,
    payload: JSONObject
): SyncSummary {
    var added = 0
    var updated = 0
    var deleted = 0
    var conflicts = 0
    var skipped = 0
    var servicesAdded = 0
    var servicesUpdated = 0
    var servicesDeleted = 0
    val purgedAccountIds = mutableListOf<String>()

    val builtinIds = MainActivity.SERVICES.map { it.id }.toSet()

    // ---- 1. Custom services first ----
    val incomingServices = payload.optJSONArray("services") ?: JSONArray()
    for (i in 0 until incomingServices.length()) {
        val o = incomingServices.optJSONObject(i) ?: run { skipped++; continue }
        if (!validateServiceRecord(o)) { skipped++; continue }
        val syncId = o.getString("syncId")
        val incomingUpdated = parseInstantOrNull(o.getString("updatedAt"))!!
        val incomingDeletedAt = optNullableString(o, "deletedAt")
        val idx = services.indexOfFirst { it.syncId == syncId }
        if (idx < 0) {
            // Tombstones for unknown syncIds -> ignore (§6 rule 5).
            if (incomingDeletedAt != null) continue
            services.add(
                CustomService(
                    id = customServiceKey(syncId),
                    syncId = syncId,
                    name = o.getString("name"),
                    url = o.getString("url"),
                    color = parseColorHex(o.getString("color"))!!,
                    updatedAt = o.getString("updatedAt"),
                    deletedAt = null
                )
            )
            servicesAdded++
        } else {
            val local = services[idx]
            val localUpdated = localInstantOrMin(local.updatedAt)
            when {
                incomingUpdated > localUpdated -> {
                    val wasActive = local.deletedAt == null
                    val nowTombstone = incomingDeletedAt != null
                    services[idx] = local.copy(
                        name = o.getString("name"),
                        url = o.getString("url"),
                        color = parseColorHex(o.getString("color"))!!,
                        updatedAt = o.getString("updatedAt"),
                        deletedAt = incomingDeletedAt
                    )
                    if (nowTombstone) {
                        if (wasActive) servicesDeleted++
                        // §6 rule 7: a service tombstone also tombstones
                        // local accounts using that service whose updatedAt is
                        // older than the tombstone, with the same timestamp.
                        val tombInstant = parseInstantOrNull(incomingDeletedAt)!!
                        for (j in accounts.indices) {
                            val acc = accounts[j]
                            if (acc.deletedAt != null) continue
                            val usesService = acc.serviceSyncId == syncId ||
                                acc.serviceId == customServiceKey(syncId)
                            if (!usesService) continue
                            if (localInstantOrMin(acc.updatedAt) < tombInstant) {
                                accounts[j] = acc.copy(
                                    updatedAt = o.getString("updatedAt"),
                                    deletedAt = incomingDeletedAt
                                )
                                deleted++
                                purgedAccountIds.add(acc.id)
                            }
                        }
                    } else {
                        // Reactivated / updated.
                        servicesUpdated++
                    }
                }
                incomingUpdated < localUpdated -> {
                    // Local wins, no change.
                }
                else -> {
                    if (!serviceContentEquals(local, o)) conflicts++
                }
            }
        }
    }

    // Services available to incoming accounts: those present after the
    // service merge AND still active (a tombstone is not a usable service).
    fun findActiveService(syncId: String): CustomService? =
        services.firstOrNull { it.syncId == syncId && it.deletedAt == null }

    // ---- 2. Accounts ----
    val incomingAccounts = payload.optJSONArray("accounts") ?: JSONArray()
    for (i in 0 until incomingAccounts.length()) {
        val o = incomingAccounts.optJSONObject(i) ?: run { skipped++; continue }
        if (!validateAccountRecord(o)) { skipped++; continue }
        val syncId = o.getString("syncId")
        val incomingServiceIdRaw = o.getString("serviceId")
        val incomingServiceSyncId = optNullableString(o, "serviceSyncId")
        val incomingUpdated = parseInstantOrNull(o.getString("updatedAt"))!!
        val incomingDeletedAt = optNullableString(o, "deletedAt")
        val isTombstone = incomingDeletedAt != null

        // Local account key: custom -> "custom-<serviceSyncId>", built-in -> serviceId.
        val localServiceId: String
        val localServiceSyncId: String?
        if (incomingServiceIdRaw == "custom") {
            localServiceId = customServiceKey(incomingServiceSyncId!!)
            localServiceSyncId = incomingServiceSyncId
        } else {
            localServiceId = incomingServiceIdRaw
            localServiceSyncId = null
        }

        val idx = accounts.indexOfFirst { it.syncId == syncId }
        if (idx < 0) {
            // Tombstones for unknown syncIds -> ignore (§6 rule 5).
            if (isTombstone) continue
            // §6 rule 6: serviceSyncId not found -> skipped.
            if (incomingServiceIdRaw == "custom") {
                if (findActiveService(incomingServiceSyncId!!) == null) { skipped++; continue }
            } else if (incomingServiceIdRaw !in builtinIds) {
                skipped++; continue
            }
            accounts.add(
                Account(
                    id = UUID.randomUUID().toString().take(12),
                    serviceId = localServiceId,
                    name = o.getString("label"),
                    lastUrl = null,
                    syncId = syncId,
                    serviceSyncId = localServiceSyncId,
                    updatedAt = o.getString("updatedAt"),
                    deletedAt = null,
                    loginHint = o.optString("loginHint", ""),
                    plan = o.optString("plan", ""),
                    note = o.optString("note", ""),
                    favorite = o.optBoolean("favorite", false)
                )
            )
            added++
        } else {
            val local = accounts[idx]
            // Incoming active accounts whose service does not exist -> skipped.
            // Incoming tombstones need no service (they only delete locally).
            if (!isTombstone) {
                if (incomingServiceIdRaw == "custom") {
                    if (findActiveService(incomingServiceSyncId!!) == null) { skipped++; continue }
                } else if (incomingServiceIdRaw !in builtinIds) {
                    skipped++; continue
                }
            }
            val localUpdated = localInstantOrMin(local.updatedAt)
            when {
                incomingUpdated > localUpdated -> {
                    val wasActive = local.deletedAt == null
                    // Local lastUrl is kept (it does not sync).
                    accounts[idx] = local.copy(
                        serviceId = localServiceId,
                        name = o.getString("label"),
                        serviceSyncId = localServiceSyncId,
                        updatedAt = o.getString("updatedAt"),
                        deletedAt = incomingDeletedAt,
                        loginHint = o.optString("loginHint", ""),
                        plan = o.optString("plan", ""),
                        note = o.optString("note", ""),
                        favorite = o.optBoolean("favorite", false)
                    )
                    if (isTombstone) {
                        if (wasActive) {
                            deleted++
                            purgedAccountIds.add(local.id)
                        }
                    } else {
                        updated++
                    }
                }
                incomingUpdated < localUpdated -> {
                    // Local wins.
                }
                else -> {
                    if (!accountContentEquals(local, o, localServiceId, localServiceSyncId)) conflicts++
                }
            }
        }
    }

    return SyncSummary(
        added = added,
        updated = updated,
        deleted = deleted,
        conflicts = conflicts,
        skipped = skipped,
        servicesAdded = servicesAdded,
        servicesUpdated = servicesUpdated,
        servicesDeleted = servicesDeleted,
        purgedAccountIds = purgedAccountIds
    )
}
