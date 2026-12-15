import { describe, expect, it } from "vitest"
import {
  applyRemote,
  attachmentRefs,
  parseNote,
  payloadHash,
  readMeta,
  toContent,
  withSyncKeys,
  withoutSyncKeys,
} from "./noteFile"

const meta = (text: string, path = "a.md") => readMeta(parseNote(text), path)

describe("noteFile", () => {
  it("reads id, title and tags from the front matter, and falls back to the first heading, then the file name", () => {
    expect(
      meta("---\ncouncil_id: abc\ntitle: \"Hello: world\"\ntags: [a, 'b']\n---\nBody\n"),
    ).toEqual({
      id: "abc",
      title: "Hello: world",
      tags: ["a", "b"],
      off: false,
    })
    expect(meta("# From heading\n\ntext").title).toBe("From heading")
    expect(meta("no heading", "Notes/Idea.md").title).toBe("Idea")
    expect(meta("---\ntags:\n  - x\n  - y\n---\nb").tags).toEqual(["x", "y"])
    expect(meta("---\ntags: x, y\n---\nb").tags).toEqual(["x", "y"])
  })

  it("content is the body after the fence with the one blank separator removed", () => {
    expect(parseNote("---\ntitle: T\n---\n\n# H\n").body).toBe("# H\n")
    expect(parseNote("---\ntitle: T\n---\n# H\n").body).toBe("# H\n")
    expect(toContent("a\r\nb\r\n")).toBe("a\nb\n")
  })

  it("adds the sync keys without touching anything else, and removes them for a copy", () => {
    const original = "---\ntitle: T\nauthor: Ada\nnested:\n  - k\n---\n\nBody\n"
    const stamped = withSyncKeys(original, "id-1", 3)
    expect(stamped).toContain(
      "author: Ada\nnested:\n  - k\ncouncil_id: id-1\ncouncil_revision: 3\n---\n\nBody",
    )
    expect(withSyncKeys(stamped, "id-1", 4)).toContain("council_revision: 4")
    expect(withoutSyncKeys(stamped)).toBe(original)
    expect(withSyncKeys("Plain\n", "i", 1)).toBe(
      "---\ncouncil_id: i\ncouncil_revision: 1\n---\nPlain\n",
    )
  })

  it("keeps CRLF files CRLF when taking Council's version", () => {
    const out = applyRemote("---\r\ntitle: T\r\n---\r\nold\r\n", "a.md", {
      id: "i",
      revision: 2,
      title: "T",
      tags: [],
      content: "new\nlines\n",
    })
    expect(out).toContain("new\r\nlines\r\n")
    expect(out).not.toMatch(/[^\r]\n/)
  })

  it("a change to the sync keys alone does not change the payload hash", () => {
    const a = parseNote("---\ncouncil_id: x\ncouncil_revision: 1\n---\nBody\n")
    const b = parseNote("---\ncouncil_id: x\ncouncil_revision: 9\n---\nBody\n")
    const h = (p: typeof a) => {
      const m = readMeta(p, "a.md")
      return payloadHash(toContent(p.body), m.title, m.tags)
    }
    expect(h(a)).toBe(h(b))
  })

  it("finds relative attachments and ignores links, anchors and notes", () => {
    const body = [
      "![a](img/a.png) ![b](../shared/b.PDF) [c](https://x.org/c.png) [d](#top) [n](other.md)",
      '[t](<spaced%20name.csv> "title") ![abs](/abs.png)',
    ].join("\n")
    expect(attachmentRefs(body, "Council/sub/n.md")).toEqual([
      "Council/sub/img/a.png",
      "Council/shared/b.PDF",
      "Council/sub/spaced name.csv",
    ])
  })
})
