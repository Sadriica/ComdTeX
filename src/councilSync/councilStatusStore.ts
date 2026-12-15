// State of the Council sync for the open vault, shared by the automatic sync,
// Settings, the panel and the status bar. A small external store, like
// syncStatusStore.ts does for Git.

import { useSyncExternalStore } from "react"
import type { CouncilOutcome } from "./types"

export interface CouncilStatus {
  running: boolean
  lastAt: number | null
  outcome: CouncilOutcome | null
  /** Automatic sync waits until this time (ms) after a rate limit. */
  blockedUntil: number
}

const INITIAL: CouncilStatus = { running: false, lastAt: null, outcome: null, blockedUntil: 0 }

let state: CouncilStatus = INITIAL
const listeners = new Set<() => void>()

export const getCouncilStatus = () => state

export function setCouncilStatus(patch: Partial<CouncilStatus>): void {
  state = { ...state, ...patch }
  for (const l of listeners) l()
}

export const resetCouncilStatus = () => setCouncilStatus(INITIAL)

function subscribe(l: () => void): () => void {
  listeners.add(l)
  return () => listeners.delete(l)
}

export const useCouncilStatus = (): CouncilStatus =>
  useSyncExternalStore(subscribe, getCouncilStatus, getCouncilStatus)

export type CouncilBadge = "syncing" | "synced" | "attention" | "offline" | "error"

/** What the status bar shows, or null when Council sync is not set up. */
export function badgeFor(status: CouncilStatus, active: boolean): CouncilBadge | null {
  if (!active) return null
  if (status.running) return "syncing"
  switch (status.outcome?.kind) {
    case "attention":
      return "attention"
    case "offline":
    case "rate-limited":
      return "offline"
    case "unauthorized":
    case "scope":
    case "error":
      return "error"
    default:
      return "synced"
  }
}
