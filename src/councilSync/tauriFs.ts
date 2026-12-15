// The vault on disk, for the sync engine. Every path the engine passes is
// vault-relative with `/`; this joins it to the vault root. Writes are atomic
// (temp file + rename), like every other write in the app.

import {
  exists,
  mkdir,
  readDir,
  readFile,
  readTextFile,
  remove,
  rename,
  stat,
  writeFile,
} from "@tauri-apps/plugin-fs"
import { writeTextFileAtomic, TEMP_FILE_RE, tempFileNameFor } from "../atomicWrite"
import { pathBasename, pathDirname, pathJoin } from "../pathUtils"
import type { VaultFs } from "./types"

const MAX_DEPTH = 24

export function tauriVaultFs(root: string): VaultFs {
  const abs = (rel: string) => pathJoin(root, ...rel.split("/").filter(Boolean))
  const walk = async (dirRel: string, depth: number, out: string[]) => {
    if (depth > MAX_DEPTH) return
    let entries
    try {
      entries = await readDir(await abs(dirRel))
    } catch {
      return // a folder chosen for sync that does not exist yet has no notes
    }
    for (const e of entries) {
      if (!e.name || e.name.startsWith(".") || TEMP_FILE_RE.test(e.name)) continue
      const rel = dirRel ? `${dirRel}/${e.name}` : e.name
      if (e.isDirectory) await walk(rel, depth + 1, out)
      else if (e.isFile && /\.md$/i.test(e.name)) out.push(rel)
    }
  }
  return {
    async list(dir) {
      const out: string[] = []
      await walk(dir, 0, out)
      return out
    },
    async read(path) {
      return readTextFile(await abs(path))
    },
    async write(path, content) {
      const full = await abs(path)
      await mkdir(pathDirname(full), { recursive: true })
      await writeTextFileAtomic(full, content)
    },
    async remove(path) {
      await remove(await abs(path))
    },
    async rename(from, to) {
      const target = await abs(to)
      await mkdir(pathDirname(target), { recursive: true })
      await rename(await abs(from), target)
    },
    async exists(path) {
      return exists(await abs(path))
    },
    async stat(path) {
      try {
        const s = await stat(await abs(path))
        return { size: s.size, mtimeMs: s.mtime ? s.mtime.getTime() : 0 }
      } catch {
        return null
      }
    },
    async readBytes(path) {
      return readFile(await abs(path))
    },
    async writeBytes(path, bytes) {
      const full = await abs(path)
      await mkdir(pathDirname(full), { recursive: true })
      const tmp = await pathJoin(pathDirname(full), tempFileNameFor(pathBasename(full)))
      await writeFile(tmp, bytes)
      try {
        await rename(tmp, full)
      } catch (e) {
        await remove(tmp).catch(() => {})
        throw e
      }
    },
  }
}
