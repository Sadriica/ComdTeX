// A smoke test against a REAL Council API, opt-in:
//   COUNCIL_SMOKE_URL=http://127.0.0.1:4100 COUNCIL_SMOKE_TOKEN=cn_pat_... \
//     npx vitest run -c scripts/vitest.live.config.ts
// It uses the real HTTP client and a real folder on disk, and a second
// "device" (another folder and state) to make the other side's edits. The
// token is read from the environment and never printed.
// @vitest-environment node

import {
  mkdtempSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
  existsSync,
  renameSync,
} from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { describe, expect, it } from "vitest"
import {
  resolveConflict,
  resolveDeletion,
  syncCouncil,
  loadState,
  type SyncDeps,
} from "../src/councilSync/engine"
import { createHttpClient } from "../src/councilSync/httpClient"
import { MemoryStateStore } from "../src/councilSync/mockServer"
import { readMeta, parseNote } from "../src/councilSync/noteFile"
import type { VaultFs } from "../src/councilSync/types"

// Each run works under its own folder, so earlier runs on the same server do not collide.
const P = `Council/run-${Date.now().toString(36)}`
const URL_ = process.env.COUNCIL_SMOKE_URL
const TOKEN = process.env.COUNCIL_SMOKE_TOKEN

function diskFs(root: string): VaultFs {
  const walk = (rel: string, out: string[]) => {
    const dir = join(root, rel)
    if (!existsSync(dir)) return
    for (const name of readdirSync(dir)) {
      if (name.startsWith(".")) continue
      const r = rel ? `${rel}/${name}` : name
      if (statSync(join(root, r)).isDirectory()) walk(r, out)
      else if (name.endsWith(".md")) out.push(r)
    }
  }
  return {
    async list(d) {
      const out: string[] = []
      walk(d, out)
      return out
    },
    async read(p) {
      return readFileSync(join(root, p), "utf8")
    },
    async write(p, c) {
      mkdirSync(dirname(join(root, p)), { recursive: true })
      writeFileSync(join(root, p), c)
    },
    async remove(p) {
      rmSync(join(root, p))
    },
    async rename(a, b) {
      mkdirSync(dirname(join(root, b)), { recursive: true })
      renameSync(join(root, a), join(root, b))
    },
    async exists(p) {
      return existsSync(join(root, p))
    },
    async stat(p) {
      try {
        const s = statSync(join(root, p))
        return { size: s.size, mtimeMs: s.mtimeMs }
      } catch {
        return null
      }
    },
    async readBytes(p) {
      return new Uint8Array(readFileSync(join(root, p)))
    },
    async writeBytes(p, b) {
      mkdirSync(dirname(join(root, p)), { recursive: true })
      writeFileSync(join(root, p), b)
    },
  }
}

describe.skipIf(!URL_ || !TOKEN)("live Council smoke", () => {
  const base = mkdtempSync(join(tmpdir(), "council-smoke-"))
  const mk = (name: string) => {
    const root = join(base, name)
    mkdirSync(root, { recursive: true })
    const store = new MemoryStateStore()
    const client = createHttpClient({ host: URL_!, token: TOKEN!, fetchImpl: fetch })
    const deps = (): SyncDeps => ({
      fs: diskFs(root),
      client,
      store,
      scope: { folders: ["Council"], intakeFolder: "Council/Inbox" },
    })
    return { root, store, client, deps }
  }
  const A = mk("laptop")
  const B = mk("other-device")
  const run = (d: ReturnType<typeof mk>) => syncCouncil(d.deps())
  const idOf = (d: ReturnType<typeof mk>, p: string) =>
    readMeta(parseNote(readFileSync(join(d.root, p), "utf8")), p).id
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
    "base64",
  )

  it("connects: the token works and has both scopes", async () => {
    const who = await A.client.whoami()
    expect(who.scopes).toEqual(expect.arrayContaining(["notes:read", "notes:write"]))
  })

  it("syncs a folder with several notes and an attachment", async () => {
    mkdirSync(join(A.root, `${P}/img`), { recursive: true })
    writeFileSync(join(A.root, `${P}/img/dot.png`), png)
    writeFileSync(
      join(A.root, `${P}/one.md`),
      "---\ntags: [smoke]\n---\n# One\n\n![dot](img/dot.png)\n",
    )
    writeFileSync(join(A.root, `${P}/two.md`), "# Two\n\nSecond.\n")
    writeFileSync(join(A.root, `${P}/sub.md`), "# Sub\n")
    const out = await run(A)
    // 3 new notes, plus the native note adopted on this first sync when the server holds one
    expect(out).toMatchObject({ kind: "synced" })
    expect((out as { pushed: number }).pushed).toBeGreaterThanOrEqual(3)
    expect(idOf(A, `${P}/one.md`)).toBeTruthy()
    // the other device receives them, and the picture
    const got = await run(B)
    expect(got).toMatchObject({ kind: "synced" })
    expect(existsSync(join(B.root, `${P}/img/dot.png`))).toBe(true)
    expect(readFileSync(join(B.root, `${P}/two.md`), "utf8")).toContain("Second.")
  })

  it("edits on both sides arrive on the other", async () => {
    writeFileSync(
      join(A.root, `${P}/two.md`),
      readFileSync(join(A.root, `${P}/two.md`), "utf8").replace("Second.", "Second, edited on A."),
    )
    expect(await run(A)).toMatchObject({ pushed: 1 })
    writeFileSync(
      join(B.root, `${P}/sub.md`),
      readFileSync(join(B.root, `${P}/sub.md`), "utf8") + "\nEdited on B.\n",
    )
    await run(B) // brings A's edit and sends B's
    expect(readFileSync(join(B.root, `${P}/two.md`), "utf8")).toContain("edited on A")
    await run(A)
    expect(readFileSync(join(A.root, `${P}/sub.md`), "utf8")).toContain("Edited on B.")
  })

  it("a conflict keeps both versions and resolves", async () => {
    const edit = (d: ReturnType<typeof mk>, text: string) =>
      writeFileSync(
        join(d.root, `${P}/one.md`),
        readFileSync(join(d.root, `${P}/one.md`), "utf8").replace("# One", text),
      )
    edit(A, "# One (A)")
    edit(B, "# One (B)")
    await run(A)
    const out = await run(B)
    expect(out).toMatchObject({ kind: "attention", conflicts: 1 })
    expect(readFileSync(join(B.root, `${P}/one.md`), "utf8")).toContain("# One (B)")
    const id = idOf(B, `${P}/one.md`)!
    await resolveConflict(B.deps(), id, "both")
    expect(existsSync(join(B.root, `${P}/one (from Council).md`))).toBe(true)
    expect(await run(B)).toMatchObject({ kind: "synced" })
    await run(A)
    expect(readFileSync(join(A.root, `${P}/one.md`), "utf8")).toContain("# One (B)")
  })

  it("a rename keeps the same note", async () => {
    const id = idOf(A, `${P}/two.md`)
    renameSync(join(A.root, `${P}/two.md`), join(A.root, `${P}/renamed.md`))
    expect(await run(A)).toMatchObject({ kind: "synced", renamed: 1 })
    await run(B)
    expect(existsSync(join(B.root, `${P}/renamed.md`))).toBe(true)
    expect(idOf(B, `${P}/renamed.md`)).toBe(id)
  })

  it("a delete becomes a tombstone only after confirmation, and reaches the other device as a question", async () => {
    const id = idOf(A, `${P}/sub.md`)!
    rmSync(join(A.root, `${P}/sub.md`))
    expect(await run(A)).toMatchObject({ kind: "attention", deletions: 1 })
    await resolveDeletion(A.deps(), id, "confirm")
    const out = await run(B)
    expect(out).toMatchObject({ kind: "attention", deletions: 1 })
    expect(existsSync(join(B.root, `${P}/sub.md`))).toBe(true)
    await resolveDeletion(B.deps(), id, "confirm")
    expect(existsSync(join(B.root, `${P}/sub.md`))).toBe(false)
  })

  it("works offline and catches up", async () => {
    writeFileSync(join(A.root, `${P}/late.md`), "# Late\n")
    const dead = createHttpClient({ host: "http://127.0.0.1:9", token: TOKEN!, fetchImpl: fetch })
    expect(await syncCouncil({ ...A.deps(), client: dead })).toEqual({ kind: "offline" })
    expect(await run(A)).toMatchObject({ kind: "synced", pushed: 1 })
  })

  it("adopts a native note made in Council: it lands in the inbox and becomes a vault note", async () => {
    const C = mk("third-device")
    const out = await run(C)
    expect(out.kind).toMatch(/synced|attention/)
    const inbox = join(C.root, "Council/Inbox/Native smoke.md")
    expect(existsSync(inbox)).toBe(true)
    expect(readFileSync(inbox, "utf8")).toContain("Written in Council")
    const id = idOf(C, "Council/Inbox/Native smoke.md")!
    const res = await fetch(`${URL_}/api/sync/notes/${id}`, {
      headers: { Authorization: `Bearer ${TOKEN}` },
    })
    const note = (await res.json()) as { source: string; path: string | null }
    expect(note).toMatchObject({ source: "vault", path: "Council/Inbox/Native smoke.md" })
  })

  it.skipIf(process.env.COUNCIL_SMOKE_SKIP_429)(
    "reports the rate limit instead of failing",
    async () => {
      let limited = false
      for (let i = 0; i < 700 && !limited; i++) {
        const out = await run(A)
        limited = out.kind === "rate-limited"
      }
      expect(limited).toBe(true)
    },
    120_000,
  )

  it("cleans up", () => rmSync(base, { recursive: true, force: true }))
})

void loadState
