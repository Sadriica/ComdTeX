// How a synced note looks on disk, following the notes-sync contract (v1).
//
// The file is the person's. We read a few front matter keys (`council_id`,
// `title`, `tags`, `council.sync: off`) and write only the ones the contract
// reserves, line by line, never re-serializing the rest of their front matter.
// What Council stores as `content` is the body after the closing `---`, with
// the single blank separator line removed and line endings as LF.

const KEY = /^([A-Za-z_][\w.-]*):[ \t]*(.*?)\r?$/

export interface ParsedNote {
  /** Front matter lines between the `---` fences, or null when there is none. */
  fm: string[] | null
  /** Body as the file has it (original line endings, separator removed). */
  body: string
  /** The file had a blank line between the fence and the body. */
  separator: boolean
  eol: "\n" | "\r\n"
}

export function parseNote(text: string): ParsedNote {
  const eol: "\n" | "\r\n" = text.includes("\r\n") ? "\r\n" : "\n"
  const open = /^---[ \t]*\r?\n/.exec(text)
  if (open) {
    const re = /^---[ \t]*(\r?\n|$)/gm
    re.lastIndex = open[0].length
    const m = re.exec(text)
    if (m) {
      const fm = text.slice(open[0].length, m.index).split(/\r?\n/)
      if (fm[fm.length - 1] === "") fm.pop()
      let body = text.slice(m.index + m[0].length)
      let separator = false
      const sep = /^\r?\n/.exec(body)
      if (sep) {
        separator = true
        body = body.slice(sep[0].length)
      }
      return { fm, body, separator, eol }
    }
  }
  return { fm: null, body: text, separator: false, eol }
}

export function buildNote(p: ParsedNote): string {
  if (p.fm === null || p.fm.length === 0) return p.body
  const nl = p.eol
  return `---${nl}${p.fm.join(nl)}${nl}---${nl}${p.separator ? nl : ""}${p.body}`
}

const unquote = (v: string) =>
  v
    .trim()
    .replace(/^(["'])(.*)\1$/, "$2")
    .trim()

function valueOf(fm: string[], key: string): string | null {
  for (const line of fm) {
    const m = KEY.exec(line)
    if (m && m[1] === key) return unquote(m[2])
  }
  return null
}

function parseTags(fm: string[]): string[] {
  const i = fm.findIndex((l) => /^tags:/.test(l))
  if (i < 0) return []
  const rest = (KEY.exec(fm[i])?.[2] ?? "").trim()
  let tags: string[] = []
  if (rest.startsWith("[")) tags = rest.replace(/^\[|\]$/g, "").split(",")
  else if (rest) tags = rest.split(",")
  else
    for (let j = i + 1; j < fm.length && /^\s*-\s+/.test(fm[j]); j++)
      tags.push(fm[j].replace(/^\s*-\s+/, ""))
  return tags.map((t) => unquote(t).replace(/^#/, "")).filter(Boolean)
}

export interface NoteMeta {
  id: string | null
  title: string
  tags: string[]
  /** `council.sync: off` keeps the note out of the sync. */
  off: boolean
}

export function readMeta(p: ParsedNote, path: string): NoteMeta {
  const fm = p.fm ?? []
  const id = valueOf(fm, "council_id")
  const off = /^(off|false|no)$/i.test(valueOf(fm, "council.sync") ?? "")
  return { id: id || null, title: titleOf(fm, p.body, path), tags: parseTags(fm), off }
}

/** Title: front matter `title`, else the first `# ` heading, else the file name. */
function titleOf(fm: string[], body: string, path: string): string {
  const t = valueOf(fm, "title")
  if (t) return t
  const h = /^#[ \t]+(.+?)[ \t#]*\r?$/m.exec(body)
  return (h ? h[1].trim() : fileStem(path)).slice(0, 300)
}

export function fileStem(path: string): string {
  return path.slice(path.lastIndexOf("/") + 1).replace(/\.(md|markdown)$/i, "")
}

/** The body Council stores: LF line endings. */
export const toContent = (body: string) => body.replace(/\r\n/g, "\n")

/** A small, fast, non-cryptographic hash (cyrb53): tells edited from unedited. */
export function hashText(s: string): string {
  let h1 = 0xdeadbeef
  let h2 = 0x41c6ce57
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i)
    h1 = Math.imul(h1 ^ c, 2654435761)
    h2 = Math.imul(h2 ^ c, 1597334677)
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36)
}

/** What counts as "the note": content, title and tags. Sync markers are not part of it. */
export function payloadHash(content: string, title: string, tags: string[]): string {
  return hashText(JSON.stringify([content, title, [...tags].sort()]))
}

function setLine(fm: string[], key: string, value: string | null): string[] {
  const i = fm.findIndex((l) => KEY.exec(l)?.[1] === key)
  if (value === null) {
    if (i < 0) return fm
    let end = i + 1
    while (end < fm.length && /^\s+-?\s*\S/.test(fm[end]) && !KEY.test(fm[end])) end++
    return [...fm.slice(0, i), ...fm.slice(end)]
  }
  const line = `${key}: ${value}`
  if (i < 0) return [...fm, line]
  let end = i + 1
  while (end < fm.length && /^\s+-\s+/.test(fm[end])) end++
  return [...fm.slice(0, i), line, ...fm.slice(end)]
}

const yamlString = (s: string) => (/[:#"'[\]{},&*!|>%@`]|^\s|\s$/.test(s) ? JSON.stringify(s) : s)

export interface RemoteFields {
  id: string
  revision: number
  title: string
  tags: string[]
  content: string
}

/**
 * The file after taking Council's version of a note. Front matter keys the
 * contract does not map are left exactly as they were.
 */
export function applyRemote(
  existing: string | null,
  path: string,
  r: RemoteFields,
  withKeys = true,
): string {
  const p = existing === null ? parseNote("") : parseNote(existing)
  let fm = p.fm ?? []
  const nl = p.eol
  const hadTitle = valueOf(fm, "title") !== null
  const derivedFromBody = titleOf(
    fm.filter((l) => !/^title:/.test(l)),
    r.content,
    path,
  )
  if (hadTitle || r.title !== derivedFromBody) fm = setLine(fm, "title", yamlString(r.title))
  if (r.tags.length > 0 || parseTags(fm).length > 0)
    fm = setLine(fm, "tags", r.tags.length ? `[${r.tags.map(yamlString).join(", ")}]` : null)
  if (withKeys) {
    fm = setLine(fm, "council_id", r.id)
    fm = setLine(fm, "council_revision", String(r.revision))
  }
  const body = nl === "\r\n" ? r.content.replace(/\n/g, "\r\n") : r.content
  return buildNote({ fm, body, separator: existing === null ? false : p.separator, eol: nl })
}

/** The file with the sync keys set (after an acknowledged push). Nothing else changes. */
export function withSyncKeys(text: string, id: string, revision: number): string {
  const p = parseNote(text)
  let fm = p.fm ?? []
  fm = setLine(fm, "council_id", id)
  fm = setLine(fm, "council_revision", String(revision))
  return buildNote({ ...p, fm })
}

/** The copy of a duplicated file: same text without the identity. */
export function withoutSyncKeys(text: string): string {
  const p = parseNote(text)
  if (p.fm === null) return text
  let fm = setLine(p.fm, "council_id", null)
  fm = setLine(fm, "council_revision", null)
  fm = setLine(fm, "council_synced", null)
  return buildNote({ ...p, fm })
}

/** A safe file name for a note that came from Council. */
export function slugFileName(title: string): string {
  const s = title
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^\.+/, "")
    .slice(0, 80)
    .trim()
  return (s || "Untitled") + ".md"
}

/** Types Council accepts as attachments, by extension. */
export const ATTACHMENT_TYPES: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  svg: "image/svg+xml",
  pdf: "application/pdf",
  txt: "text/plain",
  csv: "text/csv",
  json: "application/json",
}

export const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024

/**
 * Relative files a note points at (`![](img/a.png)`, `[paper](papers/a.pdf)`),
 * resolved against the note's folder into vault-relative paths. Web links,
 * anchors, absolute paths and other notes are not attachments.
 */
export function attachmentRefs(body: string, notePath: string): string[] {
  const dir = notePath.includes("/") ? notePath.slice(0, notePath.lastIndexOf("/")) : ""
  const out = new Set<string>()
  const re = /!?\[[^\]]*\]\(\s*<?([^)\s>]+)>?(?:\s+["'][^)]*["'])?\s*\)/g
  for (let m = re.exec(body); m; m = re.exec(body)) {
    let target = m[1]
    if (/^[a-z][a-z0-9+.-]*:/i.test(target) || target.startsWith("#") || target.startsWith("/"))
      continue
    target = target.split("#")[0].split("?")[0]
    try {
      target = decodeURIComponent(target)
    } catch {
      // keep it as written
    }
    const ext = target.slice(target.lastIndexOf(".") + 1).toLowerCase()
    if (!(ext in ATTACHMENT_TYPES)) continue
    const parts = (dir ? dir.split("/") : []).concat(target.split("/"))
    const stack: string[] = []
    for (const p of parts) {
      if (p === "" || p === ".") continue
      if (p === "..") {
        if (!stack.pop()) stack.push("..") // escapes the vault: caught by the scope check
      } else stack.push(p)
    }
    out.add(stack.join("/"))
  }
  return [...out]
}
