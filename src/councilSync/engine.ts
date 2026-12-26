// Two-way note sync between a vault and Council, as one operation over
// injected parts (the vault, the Council client, the saved state).
//
// The vault is the source of truth, and the rules follow vaultSync.ts:
// - Never a half merge. When both copies of a note changed, neither is
//   touched: Council's version is kept aside in the state, the note is
//   skipped, and the person chooses (mine, Council's, or both).
// - Nothing is deleted on a guess. A file that vanished, or a note deleted in
//   Council, waits as a pending deletion until the person confirms.
// - Offline is normal. Edits are found by comparing with the last agreed
//   text, so a sync that could not reach Council simply catches up next time.
// - Only the chosen folders are read or written. Every path goes through one
//   guard, and a path outside them is an error, not a skipped step.
//
// Identity is the `council.id` line in the front matter, so renaming or
// moving a file inside the chosen folders keeps the same Council note.

import {
  ATTACHMENT_TYPES,
  MAX_ATTACHMENT_BYTES,
  attachmentRefs,
  applyRemote as fileFromRemote,
  fileStem,
  parseNote,
  payloadHash,
  readMeta,
  slugFileName,
  toContent,
  withSyncKeys,
  withoutSyncKeys,
} from "./noteFile"
import {
  CouncilAuthError,
  CouncilCursorExpiredError,
  CouncilOfflineError,
  CouncilPayloadTooLargeError,
  CouncilRejectedError,
  CouncilRateLimitError,
  CouncilScopeError,
  EMPTY_STATE,
  type CouncilClient,
  type CouncilOutcome,
  type CouncilState,
  type NoteLink,
  type PushChange,
  type RemoteNote,
  type StateStore,
  type SyncCounts,
  type VaultFs,
} from "./types"

export interface SyncScope {
  /** Vault-relative folders that sync; "" is the whole vault. */
  folders: string[]
  /** Where notes new to this vault land (one of `folders`). */
  intakeFolder: string
}

export interface SyncDeps {
  fs: VaultFs
  client: CouncilClient
  store: StateStore
  scope: SyncScope
  /** Test seam. */
  randomRef?: () => string
}

const norm = (p: string) => p.replace(/\\/g, "/").replace(/^\/+|\/+$/g, "")

export function inScope(scope: SyncScope, path: string): boolean {
  const p = norm(path)
  if (p.split("/").some((seg) => seg === ".." || seg.startsWith("."))) return false
  return scope.folders.some((f) => {
    const folder = norm(f)
    return folder === "" || p === folder || p.startsWith(folder + "/")
  })
}

/** The only door to the vault: refuses any path outside the chosen folders. */
function guarded(fs: VaultFs, scope: SyncScope): VaultFs {
  const check = (p: string) => {
    if (!inScope(scope, p))
      throw new Error(`Council sync refused a path outside the chosen folders: ${p}`)
    return p
  }
  return {
    list: (d) => fs.list(d),
    read: (p) => fs.read(check(p)),
    write: (p, c) => fs.write(check(p), c),
    remove: (p) => fs.remove(check(p)),
    rename: (a, b) => fs.rename(check(a), check(b)),
    exists: (p) => fs.exists(check(p)),
    stat: (p) => fs.stat(check(p)),
    readBytes: (p) => fs.readBytes(check(p)),
    writeBytes: (p, b) => fs.writeBytes(check(p), b),
  }
}

interface LocalFile {
  path: string
  text: string
  id: string | null
  title: string
  tags: string[]
  /** Body as Council stores it. */
  content: string
  /** Hash of content, title and tags. */
  hash: string
}

const randomUuid = () => globalThis.crypto.randomUUID()
const MAX_BATCH = 50
// Council refuses push bodies over 10 MiB; the margin covers a stricter proxy.
export const MAX_PUSH_BYTES = 8 * 1024 * 1024

const utf8 = new TextEncoder()
const jsonBytes = (value: unknown) => utf8.encode(JSON.stringify(value)).length

/** Consecutive runs within both limits; an item over the byte limit goes alone. */
function toBatches<T extends { change: PushChange }>(items: T[]): T[][] {
  const empty = jsonBytes({ changes: [] })
  const batches: T[][] = []
  let batch: T[] = []
  let size = empty
  for (const item of items) {
    const bytes = jsonBytes(item.change)
    // The extra byte is the comma between two changes.
    if (batch.length === MAX_BATCH || (batch.length && size + 1 + bytes > MAX_PUSH_BYTES)) {
      batches.push(batch)
      batch = []
      size = empty
    }
    size += bytes + (batch.length ? 1 : 0)
    batch.push(item)
  }
  if (batch.length) batches.push(batch)
  return batches
}

async function scan(fs: VaultFs, scope: SyncScope): Promise<LocalFile[]> {
  const seen = new Set<string>()
  const out: LocalFile[] = []
  for (const folder of scope.folders) {
    for (const raw of await fs.list(norm(folder))) {
      const path = norm(raw)
      if (seen.has(path) || !inScope(scope, path) || !/\.md$/i.test(path)) continue
      seen.add(path)
      const text = await fs.read(path)
      const parsed = parseNote(text)
      const meta = readMeta(parsed, path)
      if (meta.off) continue
      const content = toContent(parsed.body)
      out.push({
        path,
        text,
        id: meta.id,
        title: meta.title,
        tags: meta.tags,
        content,
        hash: payloadHash(content, meta.title, meta.tags),
      })
    }
  }
  return out.sort((a, b) => a.path.localeCompare(b.path))
}

const remoteHash = (n: RemoteNote) => payloadHash(n.content, n.title, n.tags)

async function freePath(fs: VaultFs, wanted: string): Promise<string> {
  const dot = wanted.lastIndexOf(".")
  const stem = dot > 0 ? wanted.slice(0, dot) : wanted
  const ext = dot > 0 ? wanted.slice(dot) : ""
  let candidate = wanted
  for (let n = 2; await fs.exists(candidate); n++) candidate = `${stem} (${n})${ext}`
  return candidate
}

/** Where a note new to this vault is written. */
function landingPath(scope: SyncScope, remote: RemoteNote): string {
  const wanted = remote.path ? norm(remote.path) : ""
  if (wanted && /\.md$/i.test(wanted) && inScope(scope, wanted)) return wanted
  const dir = norm(scope.intakeFolder)
  return (dir ? dir + "/" : "") + slugFileName(remote.title || fileStem(wanted))
}

export async function loadState(store: StateStore): Promise<CouncilState> {
  const s = await store.load()
  // A copy: the engine edits the state in place, and the default must stay empty.
  return structuredClone({ ...EMPTY_STATE, ...s })
}

export async function syncCouncil(deps: SyncDeps): Promise<CouncilOutcome> {
  const { scope, client, store } = deps
  if (scope.folders.length === 0) return { kind: "skipped", reason: "no-folders" }
  const fs = guarded(deps.fs, scope)
  const ref = deps.randomRef ?? randomUuid
  const state = await loadState(store)
  const counts: SyncCounts = {
    pulled: 0,
    pushed: 0,
    renamed: 0,
    files: 0,
    skippedFiles: 0,
    tooLarge: [],
  }

  try {
    let files = await scan(fs, scope)
    detectLocalChanges(state, files)

    // ── Pull ─────────────────────────────────────────────────────────────
    let cursor = state.cursor
    let snapshotIds: Set<string> | null = cursor === null ? new Set() : null
    for (;;) {
      let page
      try {
        page = await client.pull(cursor)
      } catch (e) {
        if (!(e instanceof CouncilCursorExpiredError)) throw e
        // Too old to resume: take a snapshot and learn deletions by comparing ids.
        cursor = null
        state.cursor = null
        snapshotIds = new Set()
        continue
      }
      for (const change of page.changes) {
        snapshotIds?.add(change.id)
        await applyRemote(fs, scope, state, files, change, counts)
      }
      cursor = page.nextCursor
      state.cursor = cursor
      await store.save(state)
      if (!page.hasMore) break
    }
    if (snapshotIds) {
      for (const link of Object.values(state.links))
        if (!snapshotIds.has(link.id) && !state.deletions.some((d) => d.id === link.id))
          state.deletions.push({
            id: link.id,
            path: link.path,
            title: link.title,
            origin: "remote",
          })
    }
    files = await scan(fs, scope)
    detectLocalChanges(state, files)
    await pullAttachments(fs, scope, client, state, counts)

    // ── Push ─────────────────────────────────────────────────────────────
    // Attachments go first: a note must never reach Council before its images.
    await uploadAttachments(fs, scope, client, state, files, counts)
    if (await pushLocal(fs, client, store, state, files, ref, counts)) {
      // A retried create turned out to exist already: its edit goes now, as an update.
      files = await scan(fs, scope)
      await pushLocal(fs, client, store, state, files, ref, counts)
    }
    counts.tooLarge = Object.keys(state.tooLarge).sort()
    state.lastSyncAt = Date.now()
    await store.save(state)
  } catch (e) {
    await store.save(state).catch(() => {})
    if (e instanceof CouncilOfflineError) return { kind: "offline" }
    if (e instanceof CouncilAuthError) return { kind: "unauthorized" }
    if (e instanceof CouncilScopeError) return { kind: "scope", message: e.message }
    if (e instanceof CouncilRateLimitError)
      return { kind: "rate-limited", retryAfterSeconds: e.retryAfterSeconds }
    return { kind: "error", message: e instanceof Error ? e.message : String(e) }
  }

  const conflicts = state.conflicts.length
  const deletions = state.deletions.length
  return conflicts + deletions > 0
    ? { kind: "attention", conflicts, deletions, ...counts }
    : { kind: "synced", ...counts }
}

/**
 * Compare the vault with the last agreed state: a linked note whose file is
 * gone (and is not under another path) raises a pending deletion. A file that
 * came back cancels its own pending deletion.
 */
function detectLocalChanges(state: CouncilState, files: LocalFile[]): void {
  const byId = new Map<string, LocalFile[]>()
  for (const f of files) if (f.id) byId.set(f.id, [...(byId.get(f.id) ?? []), f])
  for (const link of Object.values(state.links)) {
    if ((byId.get(link.id) ?? []).length > 0) continue
    if (state.deletions.some((d) => d.id === link.id)) continue
    state.deletions.push({ id: link.id, path: link.path, title: link.title, origin: "local" })
  }
  state.deletions = state.deletions.filter(
    (d) => !(d.origin === "local" && (byId.get(d.id)?.length ?? 0) > 0),
  )
}

function currentFile(files: LocalFile[], link: NoteLink): LocalFile | undefined {
  const same = files.filter((f) => f.id === link.id)
  return same.find((f) => f.path === link.path) ?? same[0]
}

function linkFor(remote: RemoteNote, path: string, baseHash: string): NoteLink {
  return {
    id: remote.id,
    path,
    title: remote.title,
    baseHash,
    revision: remote.revision,
    remotePath: remote.path,
  }
}

function recordConflict(state: CouncilState, remote: RemoteNote, path: string): void {
  const existing = state.conflicts.find((c) => c.id === remote.id)
  if (existing) existing.remote = remote
  else state.conflicts.push({ id: remote.id, path, title: remote.title, remote })
}

async function applyRemote(
  fs: VaultFs,
  scope: SyncScope,
  state: CouncilState,
  files: LocalFile[],
  remote: RemoteNote,
  counts: SyncCounts,
): Promise<void> {
  if (state.ignoredIds.includes(remote.id)) return
  const link = state.links[remote.id]

  if (remote.deleted) {
    if (!link) return
    if (!state.deletions.some((d) => d.id === link.id))
      state.deletions.push({ id: link.id, path: link.path, title: link.title, origin: "remote" })
    return
  }

  // Not linked yet: a new note, or a file this vault already holds (a clone of
  // the vault on another machine carries the ids but no sync state).
  if (!link) {
    const held = files.find((f) => f.id === remote.id)
    if (held) {
      if (held.hash === remoteHash(remote))
        state.links[remote.id] = linkFor(remote, held.path, held.hash)
      else recordConflict(state, remote, held.path)
      return
    }
    // Council holds a note at the path of a file here that has no identity yet:
    // our own create whose answer was lost, or a different document that
    // happens to share the name. Never write a second file next to it.
    const wanted = remote.path ? norm(remote.path) : ""
    const sameName = wanted ? files.find((f) => f.path === wanted && !f.id) : undefined
    if (sameName) {
      if (state.pendingCreates[sameName.path]) return // the push settles it by clientRef
      if (sameName.hash === remoteHash(remote)) {
        const latest = await fs.read(sameName.path)
        await fs.write(sameName.path, withSyncKeys(latest, remote.id, remote.revision))
        state.links[remote.id] = linkFor(remote, sameName.path, sameName.hash)
      } else recordConflict(state, remote, sameName.path)
      return
    }
    const path = await freePath(fs, landingPath(scope, remote))
    if (state.ignoredPaths.includes(path)) return
    await fs.write(path, fileFromRemote(null, path, remote))
    state.links[remote.id] = linkFor(remote, path, remoteHash(remote))
    counts.pulled++
    return
  }

  if (remote.revision <= link.revision) return
  const waiting = state.conflicts.find((c) => c.id === link.id)
  if (waiting) {
    waiting.remote = remote // keep the newest Council version for the choice
    return
  }
  const file = currentFile(files, link)
  if (!file) return // its deletion is pending; the person decides first
  if (file.hash === link.baseHash) {
    // Unedited here. Re-read first: never overwrite an edit made since the scan.
    const nowText = await fs.read(file.path)
    const p = parseNote(nowText)
    const m = readMeta(p, file.path)
    if (payloadHash(toContent(p.body), m.title, m.tags) !== link.baseHash) return
    let path = file.path
    const target = remote.path ? norm(remote.path) : ""
    if (
      target &&
      target !== path &&
      /\.md$/i.test(target) &&
      inScope(scope, target) &&
      !(await fs.exists(target))
    ) {
      await fs.rename(path, target)
      path = target
      counts.renamed++
    }
    await fs.write(path, fileFromRemote(nowText, path, remote))
    state.links[remote.id] = linkFor(remote, path, remoteHash(remote))
    counts.pulled++
    return
  }
  if (file.hash === remoteHash(remote))
    state.links[remote.id] = linkFor(remote, file.path, file.hash)
  else recordConflict(state, remote, file.path)
}

async function pushLocal(
  fs: VaultFs,
  client: CouncilClient,
  store: StateStore,
  state: CouncilState,
  files: LocalFile[],
  ref: () => string,
  counts: SyncCounts,
): Promise<boolean> {
  let again = false
  interface Item {
    change: PushChange
    file: LocalFile
    create: boolean
    moved: boolean
  }
  const items: Item[] = []
  const idsSeen = new Set<string>()
  const conflictPaths = new Set(state.conflicts.map((c) => c.path))
  // A note that was edited or removed since it was refused gets another try.
  const hashes = new Map(files.map((f) => [f.path, f.hash]))
  state.tooLarge = Object.fromEntries(
    Object.entries(state.tooLarge).filter(([path, hash]) => hashes.get(path) === hash),
  )

  for (const file of files) {
    if (state.ignoredPaths.includes(file.path) || conflictPaths.has(file.path)) continue
    let id = file.id
    // A copied file keeps the id: the first keeps the identity, the copy is a new note.
    if (id && idsSeen.has(id)) {
      file.text = withoutSyncKeys(file.text)
      await fs.write(file.path, file.text)
      id = null
    }
    if (id) idsSeen.add(id)
    if (id && state.ignoredIds.includes(id)) continue
    const link = id ? state.links[id] : undefined
    if (id && !link) id = null // an id this account never heard of: publish as new
    if (state.tooLarge[file.path] === file.hash) continue

    if (!id) {
      const clientRef = (state.pendingCreates[file.path] ??= ref())
      items.push({
        create: true,
        moved: false,
        file,
        change: {
          clientRef,
          path: file.path,
          title: file.title,
          tags: file.tags,
          content: file.content,
        },
      })
      continue
    }
    if (!link) continue
    if (state.conflicts.some((c) => c.id === link.id)) continue
    const moved = link.remotePath !== file.path
    if (file.hash === link.baseHash && !moved) {
      link.title = file.title
      continue
    }
    items.push({
      create: false,
      moved,
      file,
      change: {
        clientRef: link.id,
        id: link.id,
        path: file.path,
        title: file.title,
        tags: file.tags,
        content: file.content,
        baseRevision: link.revision,
      },
    })
  }

  const queue = toBatches(items)
  for (let batch = queue.shift(); batch; batch = queue.shift()) {
    let results
    try {
      results = await client.push(batch.map((b) => b.change))
    } catch (e) {
      if (!(e instanceof CouncilPayloadTooLargeError)) throw e
      if (batch.length > 1) {
        const half = Math.ceil(batch.length / 2)
        queue.unshift(batch.slice(0, half), batch.slice(half))
      } else {
        const { file } = batch[0]
        state.tooLarge[file.path] = file.hash
        // Nothing was created, so the pull must not keep waiting for this create.
        delete state.pendingCreates[file.path]
        await store.save(state)
      }
      continue
    }
    for (const item of batch) {
      const res = results.find((r) => r.clientRef === item.change.clientRef)
      if (!res || res.status === "rejected") continue
      const { file } = item
      if (res.status === "conflict") {
        const server = res.server
        if (res.reason === "CLIENT_REF_REUSED") {
          // The create we sent before went through, and the file was edited since.
          // Take the note it made as this file's identity; the edit goes as an update.
          delete state.pendingCreates[file.path]
          again = true
          const latest = await fs.read(file.path)
          await fs.write(file.path, withSyncKeys(latest, server.id, server.revision))
          state.links[server.id] = {
            ...linkFor(server, file.path, "unsent"),
            remotePath: server.path,
          }
        } else if (res.reason === "PATH_EXISTS") {
          // Another Council note holds this path. Same document: adopt it. Else ask.
          if (remoteHash(server) === file.hash) {
            await adopt(fs, state, file, server)
          } else {
            recordConflict(state, server, file.path)
          }
        } else if (server.deleted) {
          const link = state.links[server.id]
          state.deletions.push({
            id: server.id,
            path: file.path,
            title: link?.title ?? server.title,
            origin: "remote",
          })
        } else if (remoteHash(server) === file.hash) {
          state.links[server.id] = linkFor(server, file.path, file.hash)
        } else {
          recordConflict(state, server, file.path)
        }
        continue
      }
      const note = res.note
      if (item.create) delete state.pendingCreates[file.path]
      // Write the keys into the file as it is now, not as it was scanned.
      const latest = await fs.read(file.path)
      const stamped = withSyncKeys(latest, note.id, note.revision)
      if (stamped !== latest) await fs.write(file.path, stamped)
      state.links[note.id] = linkFor(note, file.path, file.hash)
      if (res.status === "applied") {
        if (item.moved) counts.renamed++
        counts.pushed++
      }
    }
    // What Council accepted is kept even if the app closes during a later batch.
    await store.save(state)
  }
  return again
}

async function adopt(
  fs: VaultFs,
  state: CouncilState,
  file: LocalFile,
  server: RemoteNote,
): Promise<void> {
  const latest = await fs.read(file.path)
  await fs.write(file.path, withSyncKeys(latest, server.id, server.revision))
  state.links[server.id] = linkFor(server, file.path, file.hash)
}

// ── Decisions the person makes ───────────────────────────────────────────

export type ConflictChoice = "mine" | "council" | "both"

/**
 * Resolve a conflict. `mine` keeps the file and sends it over Council's
 * version on the next sync, `council` replaces the file, `both` keeps the file
 * and saves Council's version beside it as a note of its own.
 */
export async function resolveConflict(
  deps: SyncDeps,
  id: string,
  choice: ConflictChoice,
): Promise<void> {
  const { store, scope } = deps
  const fs = guarded(deps.fs, scope)
  const state = await loadState(store)
  const conflict = state.conflicts.find((c) => c.id === id)
  if (!conflict) return
  const link = state.links[id]
  const files = await scan(fs, scope)
  const path = (link ? currentFile(files, link)?.path : undefined) ?? conflict.path
  const remote = conflict.remote
  if (choice === "council") {
    const existing = (await fs.exists(path)) ? await fs.read(path) : null
    await fs.write(path, fileFromRemote(existing, path, remote))
    state.links[id] = linkFor(remote, path, remoteHash(remote))
  } else {
    if (choice === "both") {
      const copy = await freePath(fs, path.replace(/\.md$/i, "") + " (from Council).md")
      await fs.write(copy, fileFromRemote(null, copy, remote, false))
    }
    // Rebase the file on Council's revision so the next push is a plain update.
    const latest = await fs.read(path)
    await fs.write(path, withSyncKeys(latest, id, remote.revision))
    state.links[id] = {
      id,
      path,
      title: remote.title,
      // A file new to Council has no agreed text: "unsent" makes it count as edited.
      baseHash: link?.baseHash ?? "unsent",
      revision: remote.revision,
      remotePath: remote.path,
    }
  }
  state.conflicts = state.conflicts.filter((c) => c.id !== id)
  await store.save(state)
}

export type DeletionChoice = "confirm" | "keep"

/**
 * Settle a pending deletion.
 * - local, `confirm`: the note goes to Council's tombstones.
 * - local, `keep`: the note stays in Council; this vault stops syncing it.
 * - remote, `confirm`: the file is removed from the vault.
 * - remote, `keep`: the file stays; this vault stops syncing it.
 */
export async function resolveDeletion(
  deps: SyncDeps,
  id: string,
  choice: DeletionChoice,
): Promise<void> {
  const { store, scope, client } = deps
  const fs = guarded(deps.fs, scope)
  const state = await loadState(store)
  const pending = state.deletions.find((d) => d.id === id)
  if (!pending) return
  const link = state.links[id]
  if (pending.origin === "local") {
    if (choice === "confirm" && link) {
      const results = await client.push([
        {
          clientRef: id,
          id,
          path: link.path,
          title: link.title,
          tags: [],
          content: "",
          baseRevision: link.revision,
          deleted: true,
        },
      ])
      const r = results[0]
      if (r?.status === "conflict") {
        // Council changed it meanwhile: do not delete what the person has not seen.
        state.deletions = state.deletions.filter((d) => d.id !== id)
        state.links[id] = { ...link, revision: r.server.revision }
        await store.save(state)
        throw new Error("The note changed in Council in the meantime; nothing was deleted.")
      }
    } else if (choice === "keep") state.ignoredIds.push(id)
  } else if (choice === "confirm") {
    const file = link ? currentFile(await scan(fs, scope), link) : undefined
    if (file) await fs.remove(file.path)
  } else {
    state.ignoredPaths.push(pending.path)
    state.ignoredIds.push(id)
  }
  delete state.links[id]
  state.deletions = state.deletions.filter((d) => d.id !== id)
  state.conflicts = state.conflicts.filter((c) => c.id !== id)
  await store.save(state)
}

/** What the panel lists: one row per note in the folders, with its state right now. */
export type NoteStatus = "synced" | "waiting" | "conflict" | "deletion" | "new" | "tooLarge"

export interface PanelRow {
  id: string | null
  path: string
  title: string
  status: NoteStatus
}

export async function panelRows(
  fs: VaultFs,
  scope: SyncScope,
  store: StateStore,
): Promise<PanelRow[]> {
  const state = await loadState(store)
  const files = await scan(guarded(fs, scope), scope)
  const rows: PanelRow[] = []
  for (const f of files) {
    const link = f.id ? state.links[f.id] : undefined
    if (state.conflicts.some((c) => c.path === f.path || (link && c.id === link.id))) {
      rows.push({ id: link?.id ?? f.id, path: f.path, title: f.title, status: "conflict" })
    } else if (state.tooLarge[f.path] === f.hash) {
      rows.push({ id: link?.id ?? null, path: f.path, title: f.title, status: "tooLarge" })
    } else if (!link) {
      rows.push({ id: null, path: f.path, title: f.title, status: "new" })
    } else {
      const edited = f.hash !== link.baseHash || f.path !== link.path
      rows.push({
        id: link.id,
        path: f.path,
        title: f.title,
        status: edited ? "waiting" : "synced",
      })
    }
  }
  for (const d of state.deletions)
    if (!files.some((f) => f.id === d.id))
      rows.push({ id: d.id, path: d.path, title: d.title, status: "deletion" })
  return rows
}

// ── Attachments ──────────────────────────────────────────────────────────

async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes as unknown as BufferSource)
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("")
}

const mimeOf = (path: string) =>
  ATTACHMENT_TYPES[path.slice(path.lastIndexOf(".") + 1).toLowerCase()]

/** Lets one refused file pass (too large, over the quota) but never a network or auth failure. */
async function tolerate(counts: SyncCounts, work: () => Promise<void>): Promise<void> {
  try {
    await work()
  } catch (e) {
    if (e instanceof CouncilRejectedError) counts.skippedFiles++
    else throw e
  }
}

/** Send the files the notes in the folders point at, when Council does not have them yet. */
async function uploadAttachments(
  fs: VaultFs,
  scope: SyncScope,
  client: CouncilClient,
  state: CouncilState,
  files: LocalFile[],
  counts: SyncCounts,
): Promise<void> {
  const wanted = new Set<string>()
  for (const f of files) for (const ref of attachmentRefs(f.content, f.path)) wanted.add(ref)
  for (const path of [...wanted].sort()) {
    if (!inScope(scope, path) || !(await fs.exists(path))) continue
    const info = await fs.stat(path)
    if (!info) continue
    if (info.size > MAX_ATTACHMENT_BYTES) {
      counts.skippedFiles++
      continue
    }
    const sig = `${info.size}:${info.mtimeMs}`
    const known = state.attachments[path]
    if (known && known.sig === sig) continue
    const bytes = await fs.readBytes(path)
    const sha = await sha256Hex(bytes)
    if (known && known.sha256 === sha) {
      known.sig = sig
      continue
    }
    await tolerate(counts, async () => {
      await client.putAttachment(path, bytes, mimeOf(path), sha)
      state.attachments[path] = { sha256: sha, sig }
      counts.files++
    })
  }
}

/**
 * Bring files Council holds that this vault lacks, inside the chosen folders
 * only. A file that already exists here is never replaced (the vault wins), and
 * an attachment deleted in Council never deletes a file.
 */
async function pullAttachments(
  fs: VaultFs,
  scope: SyncScope,
  client: CouncilClient,
  state: CouncilState,
  counts: SyncCounts,
): Promise<void> {
  let cursor = state.attachmentCursor
  for (;;) {
    let page
    try {
      page = await client.attachmentChanges(cursor)
    } catch (e) {
      // Expired or malformed cursor: drop it and list everything again. Nothing is
      // deleted from a snapshot (files already here are kept), and the rest of the
      // cycle, including the push, goes on. The rejected cursor is never saved.
      if (!(e instanceof CouncilCursorExpiredError) || cursor === null) throw e
      cursor = null
      state.attachmentCursor = null
      continue
    }
    for (const a of page.changes) {
      const path = norm(a.path)
      if (a.deleted || !inScope(scope, path) || state.attachments[path]) continue
      if (!(path.slice(path.lastIndexOf(".") + 1).toLowerCase() in ATTACHMENT_TYPES)) continue
      if (await fs.exists(path)) continue
      if (a.size > MAX_ATTACHMENT_BYTES) {
        counts.skippedFiles++
        continue
      }
      await tolerate(counts, async () => {
        const bytes = await client.getAttachment(a.id)
        if ((await sha256Hex(bytes)) !== a.sha256)
          throw new CouncilRejectedError("CHECKSUM", "download did not match")
        await fs.writeBytes(path, bytes)
        const info = await fs.stat(path)
        state.attachments[path] = {
          sha256: a.sha256,
          sig: info ? `${info.size}:${info.mtimeMs}` : "",
        }
        counts.files++
      })
    }
    cursor = page.nextCursor
    state.attachmentCursor = cursor
    if (!page.hasMore) break
  }
}
