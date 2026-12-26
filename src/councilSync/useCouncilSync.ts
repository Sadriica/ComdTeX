// Runs the Council sync for the open vault: on request, and (when automatic)
// on open, when the window comes back, a couple of seconds after the last
// edit, and every minute. Offline is not an error: the next run catches up.
// An unresolved conflict or deletion is said once, not at every run.

import { useCallback, useEffect, useRef, useState } from "react"
import { useT } from "../i18n"
import { isKeychainAvailable } from "../secretStore"
import { showToast } from "../toastService"
import {
  badgeFor,
  getCouncilStatus,
  resetCouncilStatus,
  setCouncilStatus,
  useCouncilStatus,
} from "./councilStatusStore"
import {
  clearState,
  forgetToken,
  getToken,
  loadConfig,
  localStateStore,
  looksLikeToken,
  saveConfig,
  saveToken,
  type CouncilConfig,
} from "./councilStorage"
import {
  loadState,
  panelRows,
  resolveConflict as engineResolveConflict,
  resolveDeletion as engineResolveDeletion,
  syncCouncil,
  type ConflictChoice,
  type DeletionChoice,
  type PanelRow,
} from "./engine"
import { createHttpClient, normalizeHost } from "./httpClient"
import { tauriVaultFs } from "./tauriFs"
import {
  CouncilAuthError,
  CouncilOfflineError,
  CouncilScopeError,
  type CouncilClient,
  type CouncilOutcome,
  type NoteConflict,
  type PendingDeletion,
  type VaultFs,
} from "./types"

export type CouncilReason = "manual" | "auto" | "close"

const EDIT_DELAY_MS = 2_000
const INTERVAL_MS = 60_000
const FOCUS_THROTTLE_MS = 20_000
const OPEN_DELAY_MS = 3_000

export type ConnectResult =
  | { ok: true }
  | {
      ok: false
      reason: "invalid" | "unauthorized" | "scope" | "offline" | "address" | "error"
      /** For `scope`: the missing scopes; for `error`: what Council said. */
      message?: string
    }

interface Options {
  vaultPath: string | null
  editSignal: unknown
  flushPending: () => Promise<void>
  /** Files were written or renamed by the sync: reload clean tabs, refresh the tree. */
  onChanged: () => void
  /** Test seams (the e2e and unit tests inject a fake server and vault). */
  makeClient?: (host: string, token: string) => CouncilClient
  makeFs?: (root: string) => VaultFs
}

export interface CouncilController {
  config: CouncilConfig
  connected: boolean
  /** The token sits in the OS keychain (false: app storage fallback). Null while unknown. */
  keychain: boolean | null
  running: boolean
  lastAt: number | null
  outcome: CouncilOutcome | null
  active: boolean
  badge: ReturnType<typeof badgeFor>
  rows: PanelRow[]
  conflicts: NoteConflict[]
  deletions: PendingDeletion[]
  /** What the person typed is checked against Council before it is kept. */
  connect: (token: string) => Promise<ConnectResult>
  disconnect: () => Promise<void>
  updateConfig: (patch: Partial<CouncilConfig>) => void
  runSync: (reason: CouncilReason) => Promise<CouncilOutcome | null>
  refresh: () => Promise<void>
  resolveConflict: (id: string, choice: ConflictChoice) => Promise<void>
  resolveDeletion: (id: string, choice: DeletionChoice) => Promise<void>
}

export function useCouncilSync({
  vaultPath,
  editSignal,
  flushPending,
  onChanged,
  makeClient,
  makeFs,
}: Options): CouncilController {
  const t = useT()
  const status = useCouncilStatus()
  // The config belongs to a vault: a different vault re-reads its own while rendering.
  const [cfgState, setCfgState] = useState(() => ({
    path: vaultPath,
    config: loadConfig(vaultPath ?? ""),
  }))
  if (cfgState.path !== vaultPath)
    setCfgState({ path: vaultPath, config: loadConfig(vaultPath ?? "") })
  const config = cfgState.path === vaultPath ? cfgState.config : loadConfig(vaultPath ?? "")
  const [connected, setConnected] = useState(false)
  const [keychain, setKeychain] = useState<boolean | null>(null)
  const [rows, setRows] = useState<PanelRow[]>([])
  const [conflicts, setConflicts] = useState<NoteConflict[]>([])
  const [deletions, setDeletions] = useState<PendingDeletion[]>([])
  const latest = useRef({ vaultPath, config, flushPending, onChanged, t })
  useEffect(() => {
    latest.current = { vaultPath, config, flushPending, onChanged, t }
  })
  const client = useCallback(
    (host: string, token: string) =>
      (makeClient ?? ((h, k) => createHttpClient({ host: h, token: k })))(host, token),
    [makeClient],
  )
  const fsFor = useCallback((root: string) => (makeFs ?? tauriVaultFs)(root), [makeFs])

  // A different vault has its own folders and its own link with Council.
  useEffect(() => {
    resetCouncilStatus()
    let cancelled = false
    void (async () => {
      const token = await getToken().catch(() => null)
      if (!cancelled) setConnected(Boolean(token))
      const kc = await isKeychainAvailable().catch(() => false)
      if (!cancelled) setKeychain(kc)
    })()
    return () => {
      cancelled = true
    }
  }, [vaultPath])

  const refresh = useCallback(async () => {
    const path = latest.current.vaultPath
    if (!path) return
    const store = localStateStore(path)
    const cfg = latest.current.config
    const state = await loadState(store)
    setConflicts(state.conflicts)
    setDeletions(state.deletions)
    if (cfg.folders.length === 0) {
      setRows([])
      return
    }
    try {
      setRows(
        await panelRows(
          fsFor(path),
          { folders: cfg.folders, intakeFolder: cfg.intakeFolder },
          store,
        ),
      )
    } catch {
      setRows([])
    }
  }, [fsFor])

  const runSync = useCallback(
    async (reason: CouncilReason): Promise<CouncilOutcome | null> => {
      const {
        vaultPath: path,
        config: cfg,
        flushPending: flush,
        onChanged: changed,
        t: str,
      } = latest.current
      const before = getCouncilStatus()
      if (!path || before.running) return null
      if (reason === "auto" && Date.now() < before.blockedUntil) return null
      const token = await getToken().catch(() => null)
      if (!token || cfg.folders.length === 0) return null
      setCouncilStatus({ running: true })
      let outcome: CouncilOutcome
      try {
        await flush().catch(() => {})
        outcome = await syncCouncil({
          fs: fsFor(path),
          client: client(cfg.apiHost, token),
          store: localStateStore(path),
          scope: { folders: cfg.folders, intakeFolder: cfg.intakeFolder },
        })
      } catch (e) {
        outcome = { kind: "error", message: e instanceof Error ? e.message : String(e) }
      }
      if (latest.current.vaultPath !== path) return outcome
      setCouncilStatus({
        running: false,
        lastAt: outcome.kind === "offline" ? before.lastAt : Date.now(),
        outcome,
        blockedUntil:
          outcome.kind === "rate-limited" ? Date.now() + outcome.retryAfterSeconds * 1000 : 0,
      })
      if (
        (outcome.kind === "synced" || outcome.kind === "attention") &&
        outcome.pulled + outcome.pushed + outcome.renamed > 0
      )
        changed()
      void refresh()

      const s = str.councilSync
      const changedKind = before.outcome?.kind !== outcome.kind
      const known = tooLargeIn(before.outcome)
      const newTooLarge = tooLargeIn(outcome).some((p) => !known.includes(p))
      if (reason === "manual") {
        const clean = outcome.kind === "synced" && outcome.tooLarge.length === 0
        showToast(outcomeText(outcome, s), clean ? "success" : "info", 5000)
      } else if (
        newTooLarge ||
        (changedKind && outcome.kind !== "synced" && outcome.kind !== "skipped")
      ) {
        showToast(outcomeText(outcome, s), outcome.kind === "error" ? "error" : "info", 7000)
      }
      return outcome
    },
    [client, fsFor, refresh],
  )

  const active = connected && config.folders.length > 0

  // ── Automatic triggers ──────────────────────────────────────────────────
  useEffect(() => {
    if (!active || !config.auto || !vaultPath) return
    const first = setTimeout(() => void runSync("auto"), OPEN_DELAY_MS)
    const every = setInterval(() => void runSync("auto"), INTERVAL_MS)
    const onFocus = () => {
      const last = getCouncilStatus().lastAt
      if (last === null || Date.now() - last > FOCUS_THROTTLE_MS) void runSync("auto")
    }
    window.addEventListener("focus", onFocus)
    return () => {
      clearTimeout(first)
      clearInterval(every)
      window.removeEventListener("focus", onFocus)
    }
  }, [active, config.auto, vaultPath, runSync])

  const editTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const firstEdit = useRef(true)
  useEffect(() => {
    if (firstEdit.current) {
      firstEdit.current = false
      return
    }
    if (!active || !config.auto || !vaultPath) return
    clearTimeout(editTimer.current)
    editTimer.current = setTimeout(() => void runSync("auto"), EDIT_DELAY_MS)
  }, [editSignal, active, config.auto, vaultPath, runSync])
  useEffect(() => () => clearTimeout(editTimer.current), [])

  useEffect(() => {
    void refresh()
  }, [refresh, config.folders, vaultPath, status.lastAt])

  const updateConfig = useCallback((patch: Partial<CouncilConfig>) => {
    const path = latest.current.vaultPath
    const next = { ...latest.current.config, ...patch }
    setCfgState({ path, config: next })
    latest.current.config = next
    if (path) saveConfig(path, next)
  }, [])

  const connect = useCallback(
    async (raw: string): Promise<ConnectResult> => {
      const token = raw.trim()
      if (!looksLikeToken(token)) return { ok: false, reason: "invalid" }
      const host = latest.current.config.apiHost
      if (!normalizeHost(host)) return { ok: false, reason: "address" }
      try {
        const who = await client(host, token).whoami()
        const missing = ["notes:read", "notes:write"].filter((x) => !who.scopes.includes(x))
        if (missing.length > 0) return { ok: false, reason: "scope", message: missing.join(", ") }
      } catch (e) {
        if (e instanceof CouncilAuthError) return { ok: false, reason: "unauthorized" }
        if (e instanceof CouncilScopeError)
          return { ok: false, reason: "scope", message: e.message }
        if (e instanceof CouncilOfflineError) return { ok: false, reason: "offline" }
        return { ok: false, reason: "error", message: e instanceof Error ? e.message : String(e) }
      }
      await saveToken(token)
      setConnected(true)
      return { ok: true }
    },
    [client],
  )

  const disconnect = useCallback(async () => {
    await forgetToken()
    const path = latest.current.vaultPath
    if (path) clearState(path)
    resetCouncilStatus()
    setConnected(false)
    setRows([])
    setConflicts([])
    setDeletions([])
  }, [])

  const withDeps = useCallback(async () => {
    const { vaultPath: path, config: cfg } = latest.current
    const token = await getToken().catch(() => null)
    if (!path || !token) throw new Error("not connected")
    return {
      fs: fsFor(path),
      client: client(cfg.apiHost, token),
      store: localStateStore(path),
      scope: { folders: cfg.folders, intakeFolder: cfg.intakeFolder },
    }
  }, [client, fsFor])

  const resolveConflict = useCallback(
    async (id: string, choice: ConflictChoice) => {
      await engineResolveConflict(await withDeps(), id, choice)
      latest.current.onChanged()
      await refresh()
      void runSync("manual")
    },
    [withDeps, refresh, runSync],
  )

  const resolveDeletion = useCallback(
    async (id: string, choice: DeletionChoice) => {
      try {
        await engineResolveDeletion(await withDeps(), id, choice)
      } catch (e) {
        showToast(e instanceof Error ? e.message : String(e), "info", 7000)
      }
      latest.current.onChanged()
      await refresh()
    },
    [withDeps, refresh],
  )

  return {
    config,
    connected,
    keychain,
    running: status.running,
    lastAt: status.lastAt,
    outcome: status.outcome,
    active,
    badge: badgeFor(status, active),
    rows,
    conflicts,
    deletions,
    connect,
    disconnect,
    updateConfig,
    runSync,
    refresh,
    resolveConflict,
    resolveDeletion,
  }
}

type Strings = ReturnType<typeof useT>["councilSync"]

const tooLargeIn = (o: CouncilOutcome | null) =>
  o?.kind === "synced" || o?.kind === "attention" ? o.tooLarge : []

/** What to say about an outcome, shared by toasts and the settings. */
export function outcomeText(o: CouncilOutcome, s: Strings): string {
  const skipped = tooLargeIn(o)
  const text = summaryText(o, s)
  if (!skipped.length) return text
  return [text, s.outcome.tooLarge(skipped.join(", "))].filter(Boolean).join(" ")
}

function summaryText(o: CouncilOutcome, s: Strings): string {
  switch (o.kind) {
    case "synced":
      if (o.pulled + o.pushed + o.renamed > 0) return s.outcome.synced(o.pulled, o.pushed)
      // "Up to date" would be false with a note left out.
      return o.tooLarge.length ? "" : s.outcome.level
    case "attention":
      return s.outcome.attention(o.conflicts, o.deletions)
    case "offline":
      return s.outcome.offline
    case "unauthorized":
      return s.outcome.unauthorized
    case "scope":
      return s.outcome.scope
    case "rate-limited":
      return s.outcome.rateLimited(o.retryAfterSeconds)
    case "skipped":
      return o.reason === "no-folders" ? s.outcome.noFolders : s.outcome.notConnected
    case "error":
      return s.outcome.error(o.message)
  }
}
