// An in-memory Council that follows the notes-sync contract (v1): revisions,
// unique paths, tombstones, cursors, batched push with per-item results.
// The engine tests and the e2e fake use it, so both exercise the same rules.

import { fileHashOfContent } from "./mockHash"
import {
  CouncilAuthError,
  CouncilCursorExpiredError,
  CouncilOfflineError,
  type CouncilClient,
  type PullPage,
  type PushChange,
  type PushResult,
  type RemoteNote,
  type StateStore,
  type CouncilState,
  type VaultFs,
  type Whoami,
  EMPTY_STATE,
} from "./types"

export class MockCouncil implements CouncilClient {
  notes = new Map<string, RemoteNote & { seq: number }>()
  private seq = 0
  private idn = 0
  offline = false
  token: string | null = "cn_pat_test"
  expireCursors = false
  /** Every request, for assertions. */
  calls: string[] = []

  private gate(call: string) {
    this.calls.push(call)
    if (this.offline) throw new CouncilOfflineError()
    if (!this.token) throw new CouncilAuthError()
  }

  private put(n: Omit<RemoteNote, "contentHash">): RemoteNote {
    const note = { ...n, contentHash: fileHashOfContent(n.content), seq: ++this.seq }
    this.notes.set(n.id, note)
    return note
  }

  /** Something edited on Council's side (web editor, another device). */
  edit(
    id: string,
    patch: Partial<Pick<RemoteNote, "content" | "title" | "tags" | "path">>,
  ): RemoteNote {
    const cur = this.notes.get(id)
    if (!cur) throw new Error("no such note")
    return this.put({
      ...cur,
      ...patch,
      revision: cur.revision + 1,
      updatedAt: new Date(Date.UTC(2026, 11, 15, 9, 0, this.seq + 1)).toISOString(),
    })
  }

  /** A note written in Council itself. */
  createNative(title: string, content: string): RemoteNote {
    const id = `native-${++this.idn}`
    return this.put({
      id,
      path: null,
      title,
      tags: [],
      content,
      revision: 1,
      source: "council",
      deleted: false,
      updatedAt: new Date(Date.UTC(2026, 11, 15, 8, 0, this.seq + 1)).toISOString(),
    })
  }

  tombstone(id: string): void {
    const cur = this.notes.get(id)
    if (!cur) return
    this.put({ ...cur, content: "", deleted: true, revision: cur.revision + 1 })
  }

  scopes = ["notes:read", "notes:write"]

  async whoami(): Promise<Whoami> {
    this.gate("whoami")
    return { userName: "Ada", tokenName: "ComdTeX on my laptop", scopes: this.scopes }
  }

  async pull(cursor: string | null): Promise<PullPage> {
    this.gate(`pull ${cursor ?? "snapshot"}`)
    if (cursor !== null && this.expireCursors) {
      this.expireCursors = false
      throw new CouncilCursorExpiredError()
    }
    const after = cursor === null ? 0 : Number(cursor)
    let all = [...this.notes.values()]
      .filter((n) => n.seq > after && (cursor !== null || !n.deleted))
      .sort((a, b) => a.seq - b.seq)
    const limit = 2 // small pages exercise hasMore
    const hasMore = all.length > limit
    all = all.slice(0, limit)
    const last = all.length ? all[all.length - 1].seq : after
    return {
      changes: all.map(({ seq: _seq, ...n }) => n),
      nextCursor: String(last),
      hasMore,
    }
  }

  async push(changes: PushChange[]): Promise<PushResult[]> {
    this.gate(`push ${changes.length}`)
    const out: PushResult[] = []
    for (const c of changes) {
      const strip = ({ seq: _s, ...n }: RemoteNote & { seq: number }): RemoteNote => n
      const holder = [...this.notes.values()].find(
        (n) => !n.deleted && n.path === c.path && n.id !== c.id,
      )
      if (!c.id) {
        const dup = [...this.notes.values()].find(
          (n) => (n as { ref?: string }).ref === c.clientRef,
        )
        if (dup) {
          const same =
            dup.path === c.path &&
            dup.title === c.title &&
            dup.content === c.content &&
            JSON.stringify(dup.tags) === JSON.stringify(c.tags)
          out.push(
            same
              ? { clientRef: c.clientRef, status: "unchanged", note: strip(dup) }
              : {
                  clientRef: c.clientRef,
                  status: "conflict",
                  reason: "CLIENT_REF_REUSED",
                  server: strip(dup),
                },
          )
          continue
        }
        if (holder) {
          out.push({
            clientRef: c.clientRef,
            status: "conflict",
            reason: "PATH_EXISTS",
            server: strip(holder),
          })
          continue
        }
        const note = this.put({
          id: `note-${++this.idn}`,
          path: c.path,
          title: c.title,
          tags: c.tags,
          content: c.content,
          revision: 1,
          source: "vault",
          deleted: false,
          updatedAt: new Date(Date.UTC(2026, 11, 15, 9, 0, this.seq + 1)).toISOString(),
        })
        ;(this.notes.get(note.id) as { ref?: string }).ref = c.clientRef
        out.push({
          clientRef: c.clientRef,
          status: "applied",
          note: strip(this.notes.get(note.id)!),
        })
        continue
      }
      const cur = this.notes.get(c.id)
      if (!cur) {
        out.push({
          clientRef: c.clientRef,
          status: "rejected",
          code: "NOTE_NOT_FOUND",
          message: "unknown id",
        })
        continue
      }
      if (c.baseRevision !== cur.revision) {
        out.push({
          clientRef: c.clientRef,
          status: "conflict",
          reason: "REVISION_MISMATCH",
          server: strip(cur),
        })
        continue
      }
      if (holder) {
        out.push({
          clientRef: c.clientRef,
          status: "conflict",
          reason: "PATH_EXISTS",
          server: strip(holder),
        })
        continue
      }
      if (c.deleted) {
        this.tombstone(c.id)
        out.push({ clientRef: c.clientRef, status: "applied", note: strip(this.notes.get(c.id)!) })
        continue
      }
      const same =
        cur.title === c.title &&
        cur.path === c.path &&
        cur.content === c.content &&
        JSON.stringify(cur.tags) === JSON.stringify(c.tags)
      if (same) {
        out.push({ clientRef: c.clientRef, status: "unchanged", note: strip(cur) })
        continue
      }
      this.put({
        ...cur,
        title: c.title,
        path: c.path,
        tags: c.tags,
        content: c.content,
        revision: cur.revision + 1,
        // A native note pushed with a path becomes a vault note, for good.
        source: "vault",
      })
      out.push({ clientRef: c.clientRef, status: "applied", note: strip(this.notes.get(c.id)!) })
    }
    return out
  }
}

/** A vault in memory. `list` returns `.md` files only, like the real one. */
export class MemoryFs implements VaultFs {
  files = new Map<string, string>()
  /** Every path written or removed, for "never outside the folders" checks. */
  touched: string[] = []
  constructor(initial: Record<string, string> = {}) {
    for (const [k, v] of Object.entries(initial)) this.files.set(k, v)
  }
  async list(dir: string) {
    const prefix = dir ? dir + "/" : ""
    return [...this.files.keys()].filter((p) => p.startsWith(prefix) && p.endsWith(".md")).sort()
  }
  async read(path: string) {
    const v = this.files.get(path)
    if (v === undefined) throw new Error(`ENOENT ${path}`)
    return v
  }
  async write(path: string, content: string) {
    this.touched.push(path)
    this.files.set(path, content)
  }
  async remove(path: string) {
    this.touched.push(path)
    this.files.delete(path)
  }
  async rename(from: string, to: string) {
    this.touched.push(from, to)
    const v = await this.read(from)
    this.files.delete(from)
    this.files.set(to, v)
  }
  async exists(path: string) {
    return this.files.has(path)
  }
}

export class MemoryStateStore implements StateStore {
  state: CouncilState = { ...EMPTY_STATE }
  async load() {
    return structuredClone(this.state)
  }
  async save(s: CouncilState) {
    this.state = structuredClone(s)
  }
}
