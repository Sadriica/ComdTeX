// Where the Council connection lives on this machine.
//
// - The token: the OS keychain through secretStore (never a file, never the
//   vault, never settings).
// - Config and sync state: localStorage, keyed by vault path. They hold folder
//   names and note ids, not secrets, and they are per machine on purpose: a
//   vault shared through Git must not share a sync cursor between two computers.

import { STORAGE_KEYS } from "../storageKeys"
import { deleteSecret, getSecret, setSecret } from "../secretStore"
import { EMPTY_STATE, type CouncilState, type StateStore } from "./types"

export const DEFAULT_API_HOST = "https://api.witara.site"
export const DEFAULT_INTAKE = "Council/Inbox"
export const TOKEN_SECRET = "council_token"

export interface CouncilConfig {
  /** Folders that sync. "" is the whole vault. Empty means nothing syncs yet. */
  folders: string[]
  /** Where notes written in Council land. One of the folders, or inside one. */
  intakeFolder: string
  apiHost: string
  auto: boolean
}

export const DEFAULT_CONFIG: CouncilConfig = {
  folders: [],
  intakeFolder: DEFAULT_INTAKE,
  apiHost: DEFAULT_API_HOST,
  auto: true,
}

type Bag<T> = Record<string, T>

function readBag<T>(key: string): Bag<T> {
  try {
    const raw = localStorage.getItem(key)
    const parsed = raw ? JSON.parse(raw) : {}
    return parsed && typeof parsed === "object" ? (parsed as Bag<T>) : {}
  } catch {
    return {}
  }
}

function writeBag<T>(key: string, bag: Bag<T>): void {
  try {
    localStorage.setItem(key, JSON.stringify(bag))
  } catch {
    // Full or blocked storage: the sync still works this session, from memory.
  }
}

export function loadConfig(vaultPath: string): CouncilConfig {
  const c = readBag<Partial<CouncilConfig>>(STORAGE_KEYS.COUNCIL_CONFIG)[vaultPath] ?? {}
  return {
    folders: Array.isArray(c.folders) ? c.folders.filter((f) => typeof f === "string") : [],
    intakeFolder: typeof c.intakeFolder === "string" ? c.intakeFolder : DEFAULT_CONFIG.intakeFolder,
    apiHost: typeof c.apiHost === "string" && c.apiHost ? c.apiHost : DEFAULT_CONFIG.apiHost,
    auto: typeof c.auto === "boolean" ? c.auto : DEFAULT_CONFIG.auto,
  }
}

export function saveConfig(vaultPath: string, config: CouncilConfig): void {
  const bag = readBag<CouncilConfig>(STORAGE_KEYS.COUNCIL_CONFIG)
  bag[vaultPath] = config
  writeBag(STORAGE_KEYS.COUNCIL_CONFIG, bag)
}

export function localStateStore(vaultPath: string): StateStore {
  return {
    async load(): Promise<CouncilState> {
      const s = readBag<Partial<CouncilState>>(STORAGE_KEYS.COUNCIL_STATE)[vaultPath]
      return { ...EMPTY_STATE, ...(s ?? {}), version: 1 }
    },
    async save(state: CouncilState): Promise<void> {
      const bag = readBag<CouncilState>(STORAGE_KEYS.COUNCIL_STATE)
      bag[vaultPath] = state
      writeBag(STORAGE_KEYS.COUNCIL_STATE, bag)
    },
  }
}

/** Forget this vault's link with Council (the notes in the vault and in Council stay). */
export function clearState(vaultPath: string): void {
  const bag = readBag<CouncilState>(STORAGE_KEYS.COUNCIL_STATE)
  delete bag[vaultPath]
  writeBag(STORAGE_KEYS.COUNCIL_STATE, bag)
}

export const getToken = () => getSecret(TOKEN_SECRET)
export const saveToken = (token: string) => setSecret(TOKEN_SECRET, token.trim())
export const forgetToken = () => deleteSecret(TOKEN_SECRET)

/** A personal access token looks like `cn_pat_...`. */
export const looksLikeToken = (t: string) => /^cn_pat_[A-Za-z0-9_-]{8,}$/.test(t.trim())
