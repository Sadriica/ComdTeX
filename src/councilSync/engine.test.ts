import { beforeEach, describe, expect, it } from "vitest"
import {
  loadState,
  MAX_PUSH_BYTES,
  panelRows,
  resolveConflict,
  resolveDeletion,
  syncCouncil,
  type SyncDeps,
} from "./engine"
import { MemoryFs, MemoryStateStore, MockCouncil } from "./mockServer"
import { readMeta, parseNote } from "./noteFile"
import { CouncilOfflineError, type PushChange } from "./types"

let fs: MemoryFs
let server: MockCouncil
let store: MemoryStateStore
let n = 0
const deps = (folders = ["Council"], intakeFolder = "Council"): SyncDeps => ({
  fs,
  client: server,
  store,
  scope: { folders, intakeFolder },
  randomRef: () => `ref-${++n}`,
})
const idOf = (path: string) => readMeta(parseNote(fs.files.get(path) ?? ""), path).id

beforeEach(() => {
  fs = new MemoryFs()
  server = new MockCouncil()
  store = new MemoryStateStore()
  n = 0
})

describe("state", () => {
  it("gives each vault its own empty state", async () => {
    const first = await loadState(new MemoryStateStore())
    first.ignoredIds.push("note-1")
    first.ignoredPaths.push("Council/a.md")
    expect(await loadState(new MemoryStateStore())).toMatchObject({
      ignoredIds: [],
      ignoredPaths: [],
    })
  })
})

describe("push", () => {
  it("creates a note for a new file and writes the id back after the push is acknowledged", async () => {
    fs.files.set("Council/Plan.md", "# Plan\n\nText\n")
    const out = await syncCouncil(deps())
    expect(out).toMatchObject({ kind: "synced", pushed: 1 })
    const id = idOf("Council/Plan.md")
    expect(id).toBeTruthy()
    expect(server.notes.get(id!)).toMatchObject({
      path: "Council/Plan.md",
      title: "Plan",
      source: "vault",
    })
    // the server never sees the sync keys
    expect(server.notes.get(id!)!.content).toBe("# Plan\n\nText\n")
    // a second run has nothing to do
    server.calls.length = 0
    expect(await syncCouncil(deps())).toMatchObject({ kind: "synced", pushed: 0, pulled: 0 })
    expect(server.calls.filter((c) => c.startsWith("push"))).toEqual([])
  })

  it("keeps the person's own front matter and sends title and tags as fields", async () => {
    fs.files.set("Council/a.md", "---\ntitle: Alpha\ntags: [x, y]\nauthor: Ada\n---\nBody\n")
    await syncCouncil(deps())
    const note = [...server.notes.values()][0]
    expect(note).toMatchObject({ title: "Alpha", tags: ["x", "y"], content: "Body\n" })
    const text = fs.files.get("Council/a.md")!
    expect(text).toContain("author: Ada")
    expect(text).toMatch(/council_id: \S+/)
  })

  it("pushes an edit with the base revision", async () => {
    fs.files.set("Council/a.md", "one\n")
    await syncCouncil(deps())
    const id = idOf("Council/a.md")!
    fs.files.set("Council/a.md", fs.files.get("Council/a.md")!.replace("one", "two"))
    expect(await syncCouncil(deps())).toMatchObject({ kind: "synced", pushed: 1 })
    expect(server.notes.get(id)).toMatchObject({ content: "two\n", revision: 2 })
  })

  it("does not push because only the sync keys changed", async () => {
    fs.files.set("Council/a.md", "one\n")
    await syncCouncil(deps())
    fs.files.set(
      "Council/a.md",
      fs.files.get("Council/a.md")!.replace(/council_revision: \d+/, "council_revision: 9"),
    )
    server.calls.length = 0
    await syncCouncil(deps())
    expect(server.calls.some((c) => c.startsWith("push"))).toBe(false)
  })

  it("leaves out notes with council.sync: off", async () => {
    fs.files.set("Council/private.md", "---\ncouncil.sync: off\n---\nsecret\n")
    await syncCouncil(deps())
    expect(server.notes.size).toBe(0)
  })

  it("gives a copied file a new identity instead of two files sharing one", async () => {
    fs.files.set("Council/a.md", "one\n")
    await syncCouncil(deps())
    fs.files.set("Council/a copy.md", fs.files.get("Council/a.md")!)
    await syncCouncil(deps())
    expect(idOf("Council/a copy.md")).not.toBe(idOf("Council/a.md"))
    expect(server.notes.size).toBe(2)
  })
})

describe("pull", () => {
  it("writes notes from Council into the intake folder, following hasMore", async () => {
    server.createNative("One", "1\n")
    server.createNative("Two", "2\n")
    server.createNative("Three", "3\n")
    const out = await syncCouncil(deps())
    expect(out).toMatchObject({ kind: "synced", pulled: 3 })
    expect([...fs.files.keys()].sort()).toEqual([
      "Council/One.md",
      "Council/Three.md",
      "Council/Two.md",
    ])
    expect(idOf("Council/One.md")).toBeTruthy()
  })

  it("updates an unedited file when Council changed the note", async () => {
    const note = server.createNative("One", "1\n")
    await syncCouncil(deps())
    server.edit(note.id, { content: "1 edited in Council\n" })
    const out = await syncCouncil(deps())
    expect(out).toMatchObject({ pulled: 1 })
    expect(fs.files.get("Council/One.md")).toContain("1 edited in Council")
  })

  it("puts a note whose path is outside the chosen folders in the intake folder", async () => {
    const id = "x"
    server.notes.set(id, {
      id,
      path: "Private/diary.md",
      title: "Diary",
      tags: [],
      content: "d\n",
      contentHash: "h",
      revision: 1,
      source: "vault",
      deleted: false,
      updatedAt: "2026-12-15T00:00:00Z",
      seq: 1,
    })
    await syncCouncil(deps())
    expect(fs.files.has("Private/diary.md")).toBe(false)
    expect(fs.files.has("Council/Diary.md")).toBe(true)
  })

  it("adopts a vault that already carries ids (a clone on another machine) without duplicating", async () => {
    fs.files.set("Council/a.md", "one\n")
    await syncCouncil(deps())
    const clone = new MemoryFs({ "Council/a.md": fs.files.get("Council/a.md")! })
    const fresh = new MemoryStateStore()
    const out = await syncCouncil({ ...deps(), fs: clone, store: fresh })
    expect(out).toMatchObject({ kind: "synced", pulled: 0, pushed: 0 })
    expect(server.notes.size).toBe(1)
    expect(clone.files.size).toBe(1)
  })

  it("starts over from a snapshot when the cursor expired, and asks about what vanished", async () => {
    const a = server.createNative("A", "a\n")
    server.createNative("B", "b\n")
    await syncCouncil(deps())
    server.notes.delete(a.id) // gone for good (past tombstone retention)
    server.expireCursors = true
    const out = await syncCouncil(deps())
    expect(out).toMatchObject({ kind: "attention", deletions: 1 })
    expect(fs.files.has("Council/A.md")).toBe(true) // nothing removed until confirmed
  })
})

describe("conflicts", () => {
  async function conflicted() {
    fs.files.set("Council/a.md", "base\n")
    await syncCouncil(deps())
    const id = idOf("Council/a.md")!
    fs.files.set("Council/a.md", fs.files.get("Council/a.md")!.replace("base", "mine"))
    server.edit(id, { content: "theirs\n" })
    return id
  }

  it("never half merges: both versions stay, the file is untouched, the person is asked", async () => {
    const id = await conflicted()
    const before = fs.files.get("Council/a.md")
    const out = await syncCouncil(deps())
    expect(out).toMatchObject({ kind: "attention", conflicts: 1 })
    expect(fs.files.get("Council/a.md")).toBe(before)
    expect(server.notes.get(id)!.content).toBe("theirs\n")
    const rows = await panelRows(fs, deps().scope, store)
    expect(rows[0].status).toBe("conflict")
    // asking again does not duplicate or change anything
    expect(await syncCouncil(deps())).toMatchObject({ kind: "attention", conflicts: 1 })
  })

  it("mine: keeps the file and sends it over Council's version", async () => {
    const id = await conflicted()
    await syncCouncil(deps())
    await resolveConflict(deps(), id, "mine")
    expect(await syncCouncil(deps())).toMatchObject({ kind: "synced", pushed: 1 })
    expect(server.notes.get(id)!.content).toBe("mine\n")
  })

  it("Council's: replaces the file", async () => {
    const id = await conflicted()
    await syncCouncil(deps())
    await resolveConflict(deps(), id, "council")
    expect(fs.files.get("Council/a.md")).toContain("theirs")
    expect(await syncCouncil(deps())).toMatchObject({ kind: "synced", pushed: 0 })
  })

  it("both: saves Council's version beside it as its own note, then sends mine", async () => {
    const id = await conflicted()
    await syncCouncil(deps())
    await resolveConflict(deps(), id, "both")
    expect(fs.files.get("Council/a (from Council).md")).toContain("theirs")
    expect(idOf("Council/a (from Council).md")).toBeNull()
    expect(await syncCouncil(deps())).toMatchObject({ kind: "synced", pushed: 2 })
    expect(server.notes.get(id)!.content).toBe("mine\n")
    expect(server.notes.size).toBe(2)
  })

  it("a push that loses the race becomes a conflict, not an overwrite", async () => {
    fs.files.set("Council/a.md", "base\n")
    await syncCouncil(deps())
    const id = idOf("Council/a.md")!
    fs.files.set("Council/a.md", fs.files.get("Council/a.md")!.replace("base", "mine"))
    const real = server.pull.bind(server)
    server.pull = async (c) => {
      const page = await real(c) // pull sees nothing new...
      server.edit(id, { content: "theirs\n" }) // ...then Council moves before the push
      return page
    }
    expect(await syncCouncil(deps())).toMatchObject({ kind: "attention", conflicts: 1 })
    expect(server.notes.get(id)!.content).toBe("theirs\n")
  })

  it("a path held by a different note asks instead of overwriting it", async () => {
    server.notes.set("n1", {
      id: "n1",
      path: "Council/a.md",
      title: "a",
      tags: [],
      content: "theirs\n",
      contentHash: "h",
      revision: 1,
      source: "vault",
      deleted: false,
      updatedAt: "2026-12-15T00:00:00Z",
      seq: 1,
    })
    // first pull would land it as Council/a.md already; make the file exist first
    fs.files.set("Council/a.md", "mine\n")
    const out = await syncCouncil(deps())
    expect(out).toMatchObject({ kind: "attention" })
    expect(server.notes.get("n1")!.content).toBe("theirs\n")
  })
})

describe("rename", () => {
  it("keeps the same Council note when a file is renamed or moved inside the folders", async () => {
    fs.files.set("Council/a.md", "one\n")
    await syncCouncil(deps(["Council", "Projects"]))
    const id = idOf("Council/a.md")!
    fs.files.set("Projects/b.md", fs.files.get("Council/a.md")!)
    fs.files.delete("Council/a.md")
    const out = await syncCouncil(deps(["Council", "Projects"]))
    expect(out).toMatchObject({ kind: "synced", renamed: 1 })
    expect(server.notes.size).toBe(1)
    expect(server.notes.get(id)).toMatchObject({ path: "Projects/b.md", revision: 2 })
  })

  it("follows a rename made in Council", async () => {
    fs.files.set("Council/a.md", "one\n")
    await syncCouncil(deps())
    server.edit(idOf("Council/a.md")!, { path: "Council/renamed.md" })
    await syncCouncil(deps())
    expect(fs.files.has("Council/renamed.md")).toBe(true)
    expect(fs.files.has("Council/a.md")).toBe(false)
  })
})

describe("deletes", () => {
  it("a deleted file waits for confirmation and nothing is sent before", async () => {
    fs.files.set("Council/a.md", "one\n")
    await syncCouncil(deps())
    const id = idOf("Council/a.md")!
    fs.files.delete("Council/a.md")
    expect(await syncCouncil(deps())).toMatchObject({ kind: "attention", deletions: 1 })
    expect(server.notes.get(id)!.deleted).toBe(false)
    await resolveDeletion(deps(), id, "confirm")
    expect(server.notes.get(id)!.deleted).toBe(true)
    expect(await syncCouncil(deps())).toMatchObject({ kind: "synced" })
  })

  it("keep: the note stays in Council and this vault stops syncing it", async () => {
    fs.files.set("Council/a.md", "one\n")
    await syncCouncil(deps())
    const id = idOf("Council/a.md")!
    fs.files.delete("Council/a.md")
    await syncCouncil(deps())
    await resolveDeletion(deps(), id, "keep")
    server.edit(id, { content: "later\n" })
    await syncCouncil(deps())
    expect(server.notes.get(id)!.deleted).toBe(false)
    expect(fs.files.has("Council/a.md")).toBe(false)
  })

  it("a file that comes back cancels its pending deletion", async () => {
    fs.files.set("Council/a.md", "one\n")
    await syncCouncil(deps())
    const text = fs.files.get("Council/a.md")!
    fs.files.delete("Council/a.md")
    await syncCouncil(deps())
    fs.files.set("Council/a.md", text)
    expect(await syncCouncil(deps())).toMatchObject({ kind: "synced" })
  })

  it("a note deleted in Council never removes the file until confirmed", async () => {
    fs.files.set("Council/a.md", "one\n")
    await syncCouncil(deps())
    const id = idOf("Council/a.md")!
    server.tombstone(id)
    expect(await syncCouncil(deps())).toMatchObject({ kind: "attention", deletions: 1 })
    expect(fs.files.has("Council/a.md")).toBe(true)
    await resolveDeletion(deps(), id, "confirm")
    expect(fs.files.has("Council/a.md")).toBe(false)
  })
})

describe("offline", () => {
  it("keeps working locally and catches up when Council is reachable again", async () => {
    fs.files.set("Council/a.md", "one\n")
    await syncCouncil(deps())
    const id = idOf("Council/a.md")!
    server.offline = true
    fs.files.set("Council/a.md", fs.files.get("Council/a.md")!.replace("one", "two"))
    fs.files.set("Council/b.md", "new\n")
    expect(await syncCouncil(deps())).toEqual({ kind: "offline" })
    expect(server.notes.get(id)!.content).toBe("one\n")
    server.offline = false
    expect(await syncCouncil(deps())).toMatchObject({ kind: "synced", pushed: 2 })
    expect(server.notes.get(id)!.content).toBe("two\n")
    expect(server.notes.size).toBe(2)
  })

  it("a create whose answer was lost is not duplicated on retry", async () => {
    fs.files.set("Council/a.md", "one\n")
    const real = server.push.bind(server)
    server.push = async (c) => {
      await real(c)
      server.push = real
      throw new (await import("./types")).CouncilOfflineError()
    }
    expect(await syncCouncil(deps())).toEqual({ kind: "offline" })
    expect(server.notes.size).toBe(1)
    expect(await syncCouncil(deps())).toMatchObject({ kind: "synced", pushed: 0 })
    expect(server.notes.size).toBe(1)
    expect(idOf("Council/a.md")).toBeTruthy()
  })

  it("reports a revoked token without touching anything", async () => {
    fs.files.set("Council/a.md", "one\n")
    server.token = null
    expect(await syncCouncil(deps())).toEqual({ kind: "unauthorized" })
    expect(fs.files.get("Council/a.md")).toBe("one\n")
  })
})

describe("scope", () => {
  it("never reads or writes outside the chosen folders", async () => {
    fs.files.set("Council/a.md", "one\n")
    fs.files.set("Other/secret.md", "private\n")
    fs.files.set("root.md", "root\n")
    server.createNative("From Council", "x\n")
    await syncCouncil(deps())
    expect(fs.touched.every((p) => p.startsWith("Council/"))).toBe(true)
    expect(fs.files.get("Other/secret.md")).toBe("private\n")
    expect([...server.notes.values()].some((x) => x.title === "secret")).toBe(false)
  })

  it("whole vault means every folder, but never dot folders", async () => {
    fs.files.set("a.md", "a\n")
    fs.files.set("deep/b.md", "b\n")
    fs.files.set(".trash/c.md", "c\n")
    await syncCouncil(deps([""], ""))
    expect(server.notes.size).toBe(2)
  })

  it("does nothing without folders", async () => {
    expect(await syncCouncil(deps([]))).toEqual({ kind: "skipped", reason: "no-folders" })
  })
})

describe("contract v1.1", () => {
  it("adopts a native note into the vault by sending its path, then it is a vault note", async () => {
    const native = server.createNative("Idea", "x\n")
    await syncCouncil(deps(["Council"], "Council/Inbox"))
    expect(server.notes.get(native.id)).toMatchObject({
      source: "vault",
      path: "Council/Inbox/Idea.md",
    })
    expect(fs.files.has("Council/Inbox/Idea.md")).toBe(true)
  })

  it("a create retried after a lost answer and edited meanwhile becomes an update, not a second note", async () => {
    fs.files.set("Council/a.md", "one\n")
    const real = server.push.bind(server)
    server.push = async (c) => {
      await real(c)
      server.push = real
      throw new (await import("./types")).CouncilOfflineError()
    }
    await syncCouncil(deps())
    fs.files.set("Council/a.md", "one edited\n")
    expect(await syncCouncil(deps())).toMatchObject({ kind: "synced" })
    expect(server.notes.size).toBe(1)
    expect([...server.notes.values()][0].content).toBe("one edited\n")
    expect(await syncCouncil(deps())).toMatchObject({ kind: "synced", pushed: 0 })
  })

  it("whoami reports scopes", async () => {
    server.scopes = ["notes:read"]
    expect((await server.whoami()).scopes).toEqual(["notes:read"])
  })
})

describe("attachments", () => {
  const png = new Uint8Array([137, 80, 78, 71, 1, 2, 3])

  it("sends the images a note points at, before the note, and only once", async () => {
    fs.files.set("Council/a.md", "# A\n\n![fig](img/fig.png)\n")
    fs.bins.set("Council/img/fig.png", png)
    const order: string[] = []
    const realPut = server.putAttachment.bind(server)
    const realPush = server.push.bind(server)
    server.putAttachment = async (...a) => {
      order.push("attachment")
      return realPut(...a)
    }
    server.push = async (c) => {
      order.push("notes")
      return realPush(c)
    }
    expect(await syncCouncil(deps())).toMatchObject({ kind: "synced", files: 1 })
    expect(order).toEqual(["attachment", "notes"])
    expect(server.attachments.get("Council/img/fig.png")!.info.mimeType).toBe("image/png")
    // unchanged file: not sent again
    expect(await syncCouncil(deps())).toMatchObject({ files: 0 })
    expect([...server.calls].filter((c) => c.startsWith("put ")).length).toBe(1)
  })

  it("starts over without a cursor when the attachments cursor expired, and still pushes", async () => {
    fs.files.set("Council/a.md", "# A\n")
    await syncCouncil(deps())
    expect(store.state.attachmentCursor).not.toBeNull()
    server.expireAttachmentCursors = true
    fs.files.set("Council/b.md", "# B\n")
    server.calls.length = 0
    const out = await syncCouncil(deps())
    expect(out).toMatchObject({ kind: "synced", pushed: 1 })
    const att = server.calls.filter((c) => c.startsWith("attachments"))
    expect(att).toHaveLength(2)
    expect(att[0]).not.toBe("attachments snapshot") // tried the stored cursor first
    expect(att[1]).toBe("attachments snapshot") // then a full resync
    expect([...server.notes.values()].some((n) => n.path === "Council/b.md")).toBe(true)
  })

  it("never saves a cursor the server rejected", async () => {
    fs.files.set("Council/a.md", "# A\n")
    await syncCouncil(deps())
    store.state.attachmentCursor = "stale"
    server.expireAttachmentCursors = true
    const saved: (string | null)[] = []
    const realSave = store.save.bind(store)
    store.save = async (s) => {
      // only saves after the server rejected the cursor matter here
      if (!server.expireAttachmentCursors) saved.push(s.attachmentCursor)
      return realSave(s)
    }
    fs.files.set("Council/b.md", "# B\n")
    expect(await syncCouncil(deps())).toMatchObject({ kind: "synced", pushed: 1 })
    expect(saved.length).toBeGreaterThan(0)
    expect(saved).not.toContain("stale")
    expect(store.state.attachmentCursor).not.toBe("stale")
  })

  it("leaves out files that are too large and says so, while the note still syncs", async () => {
    server.maxAttachmentBytes = 3
    fs.files.set("Council/a.md", "![x](big.png)\n")
    fs.bins.set("Council/big.png", png)
    const out = await syncCouncil(deps())
    expect(out).toMatchObject({ kind: "synced", pushed: 1, skippedFiles: 1, files: 0 })
  })

  it("never uploads a file outside the chosen folders, even if a note points at it", async () => {
    fs.files.set("Council/a.md", "![x](../Elsewhere/secret.png)\n")
    fs.bins.set("Elsewhere/secret.png", png)
    await syncCouncil(deps())
    expect(server.attachments.size).toBe(0)
  })

  it("brings files from Council into the folders, without replacing what is here", async () => {
    await server.putAttachment("Council/img/new.png", png, "image/png", await shaOf(png))
    await server.putAttachment("Council/img/mine.png", png, "image/png", await shaOf(png))
    await server.putAttachment("Elsewhere/out.png", png, "image/png", await shaOf(png))
    fs.bins.set("Council/img/mine.png", new Uint8Array([9]))
    const out = await syncCouncil(deps())
    expect(out).toMatchObject({ files: 1 })
    expect(fs.bins.get("Council/img/new.png")).toEqual(png)
    expect(fs.bins.get("Council/img/mine.png")).toEqual(new Uint8Array([9]))
    expect(fs.bins.has("Elsewhere/out.png")).toBe(false)
  })
})

async function shaOf(bytes: Uint8Array): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", bytes as unknown as BufferSource)
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("")
}

describe("push size", () => {
  // About 1 MB each: two bytes per character, so counting characters would undercount by half.
  const long = "ñ".repeat(500_000) + "\n"
  const name = (i: number) => `Council/n${String(i).padStart(2, "0")}.md`
  const fill = (count: number, body = long) => {
    for (let i = 0; i < count; i++) fs.files.set(name(i), body)
  }
  let sent: PushChange[][]
  const spy = () => {
    sent = []
    const push = server.push.bind(server)
    server.push = async (changes) => {
      sent.push(changes)
      return push(changes)
    }
  }
  const bytes = (changes: PushChange[]) =>
    new TextEncoder().encode(JSON.stringify({ changes })).length
  const paths = () => sent.map((b) => b.map((c) => c.path))

  beforeEach(spy)

  it("splits by the UTF-8 size of the request, keeping the order", async () => {
    fill(12)
    expect(await syncCouncil(deps())).toMatchObject({ pushed: 12, tooLarge: [] })
    expect(sent.length).toBeGreaterThan(1)
    for (const batch of sent) expect(bytes(batch)).toBeLessThanOrEqual(MAX_PUSH_BYTES)
    expect(paths().flat()).toEqual(Array.from({ length: 12 }, (_, i) => name(i)))
  })

  it("still splits small notes by count", async () => {
    fill(51, "x\n")
    await syncCouncil(deps())
    expect(sent.map((b) => b.length)).toEqual([50, 1])
  })

  it("sends a note over the budget on its own", async () => {
    fs.files.set("Council/a.md", "small\n")
    fs.files.set("Council/b.md", "x".repeat(MAX_PUSH_BYTES + 10) + "\n")
    fs.files.set("Council/c.md", "small\n")
    expect(await syncCouncil(deps())).toMatchObject({ pushed: 3, tooLarge: [] })
    expect(paths()).toEqual([["Council/a.md"], ["Council/b.md"], ["Council/c.md"]])
  })

  it("halves a batch answered with 413 until it fits", async () => {
    fill(4, "x".repeat(1000) + "\n")
    server.maxPushBytes = 1500
    expect(await syncCouncil(deps())).toMatchObject({ pushed: 4, tooLarge: [] })
    expect(sent.map((b) => b.length)).toEqual([4, 2, 1, 1, 2, 1, 1])
    expect(server.notes.size).toBe(4)
  })

  it("reports a note that is too large by itself and sends it again only once it changes", async () => {
    fs.files.set("Council/a.md", "one\n")
    fs.files.set("Council/b.md", "x".repeat(2000) + "\n")
    fs.files.set("Council/c.md", "three\n")
    server.maxPushBytes = 1500
    expect(await syncCouncil(deps())).toMatchObject({
      kind: "synced",
      pushed: 2,
      tooLarge: ["Council/b.md"],
    })
    expect(store.state.pendingCreates).toEqual({})
    const rows = await panelRows(fs, deps().scope, store)
    expect(rows.find((r) => r.path === "Council/b.md")?.status).toBe("tooLarge")

    sent.length = 0
    expect(await syncCouncil(deps())).toMatchObject({ tooLarge: ["Council/b.md"] })
    expect(sent).toEqual([])

    fs.files.set("Council/b.md", "short now\n")
    expect(await syncCouncil(deps())).toMatchObject({ pushed: 1, tooLarge: [] })
    expect(server.notes.size).toBe(3)
  })

  it("keeps the link and revision of an edit that grew too large", async () => {
    fs.files.set("Council/a.md", "one\n")
    await syncCouncil(deps())
    const id = idOf("Council/a.md")!
    fs.files.set("Council/a.md", fs.files.get("Council/a.md")! + "x".repeat(2000) + "\n")
    server.maxPushBytes = 1500
    expect(await syncCouncil(deps())).toMatchObject({ tooLarge: ["Council/a.md"] })
    expect(store.state.links[id]).toMatchObject({ revision: 1 })
    expect(server.notes.get(id)).toMatchObject({ revision: 1, content: "one\n" })
  })

  it("resumes after a failure between batches without sending accepted notes again", async () => {
    fill(12)
    const push = server.push.bind(server)
    let requests = 0
    let savedAfterFirst = 0
    server.push = async (changes) => {
      if (++requests === 2) {
        savedAfterFirst = Object.keys(store.state.links).length
        throw new CouncilOfflineError()
      }
      return push(changes)
    }
    expect(await syncCouncil(deps())).toEqual({ kind: "offline" })
    const first = server.notes.size
    expect(first).toBeGreaterThan(0)
    expect(first).toBeLessThan(12)
    expect(savedAfterFirst).toBe(first)

    server.push = push
    sent = []
    expect(await syncCouncil(deps())).toMatchObject({ kind: "synced", pushed: 12 - first })
    expect(paths().flat()).toEqual(Array.from({ length: 12 - first }, (_, i) => name(first + i)))
    expect(server.notes.size).toBe(12)
  })
})
