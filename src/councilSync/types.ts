// Shapes shared by the Council sync engine, its client and the UI.
//
// The vault is the source of truth for notes. Council shows and edits them
// through this sync. Nothing here knows about Tauri or HTTP: the engine talks
// to a `CouncilClient` and a `VaultFs`, both injected, so it runs the same
// against the real API and against the mock server the tests use.

/** A note as the contract returns it (`content` is the body without front matter). */
export interface RemoteNote {
  id: string
  /** Vault-relative path, null for notes written in Council itself. */
  path: string | null
  title: string
  tags: string[]
  content: string
  contentHash: string
  /** Increases by one on every accepted change. */
  revision: number
  source: "vault" | "council"
  deleted: boolean
  updatedAt: string
}

export interface Whoami {
  userName: string
  tokenName: string
  scopes: string[]
}

export interface AttachmentInfo {
  id: string
  path: string
  sha256: string
  size: number
  mimeType: string
  deleted: boolean
  updatedAt: string
}

export interface AttachmentPage {
  changes: AttachmentInfo[]
  nextCursor: string
  hasMore: boolean
}

export interface PullPage {
  changes: RemoteNote[]
  /** Opaque. Store it after the page is applied and send it back; never interpret it. */
  nextCursor: string
  hasMore: boolean
}

export interface PushChange {
  /** Matches a result to its change. */
  clientRef: string
  /** Omitted to create. */
  id?: string
  path: string
  title: string
  tags: string[]
  content: string
  /** Required with an id. */
  baseRevision?: number
  deleted?: boolean
}

export type PushResult =
  | { clientRef: string; status: "applied" | "unchanged"; note: RemoteNote }
  /** Nothing was written. `server` is what Council holds now (may be a tombstone). */
  | {
      clientRef: string
      status: "conflict"
      reason: "REVISION_MISMATCH" | "PATH_EXISTS" | "CLIENT_REF_REUSED"
      server: RemoteNote
    }
  | { clientRef: string; status: "rejected"; code: string; message: string }

export interface CouncilClient {
  /** Who the token belongs to and what it may do (GET /whoami). */
  whoami(): Promise<Whoami>
  /** Throws `CouncilCursorExpiredError` when the cursor is older than the tombstones kept. */
  pull(cursor: string | null): Promise<PullPage>
  /** Any number of changes; the client splits them into requests of at most 50. */
  push(changes: PushChange[]): Promise<PushResult[]>
  /** Idempotent: the same bytes under the same path change nothing. */
  putAttachment(path: string, bytes: Uint8Array, mimeType: string, sha256: string): Promise<void>
  attachmentChanges(cursor: string | null): Promise<AttachmentPage>
  getAttachment(id: string): Promise<Uint8Array>
}

/** The token is wrong, expired or revoked. The person must reconnect. */
export class CouncilAuthError extends Error {
  constructor(message = "unauthorized") {
    super(message)
    this.name = "CouncilAuthError"
  }
}

/** The token lacks `notes:read` or `notes:write`. */
export class CouncilScopeError extends Error {
  constructor(message = "scope missing") {
    super(message)
    this.name = "CouncilScopeError"
  }
}

/** No network, or Council is unreachable. Work stays local and catches up. */
export class CouncilOfflineError extends Error {
  constructor(message = "offline") {
    super(message)
    this.name = "CouncilOfflineError"
  }
}

/** Over the token's rate limit; try again after `retryAfterSeconds`. */
export class CouncilRateLimitError extends Error {
  constructor(public retryAfterSeconds: number) {
    super("rate limited")
    this.name = "CouncilRateLimitError"
  }
}

/** Council refused this one request (a limit, a type): the rest of the sync can go on. */
export class CouncilRejectedError extends Error {
  constructor(
    public code: string,
    message: string,
  ) {
    super(`${message} (${code})`)
    this.name = "CouncilRejectedError"
  }
}

/** HTTP 413: the request body was too big. Nothing in it was applied. */
export class CouncilPayloadTooLargeError extends CouncilRejectedError {
  constructor(code: string, message: string) {
    super(code, message)
    this.name = "CouncilPayloadTooLargeError"
  }
}

/** The pull cursor is too old. Start again without one and compare ids. */
export class CouncilCursorExpiredError extends Error {
  constructor() {
    super("cursor expired")
    this.name = "CouncilCursorExpiredError"
  }
}

/** The vault, as the engine sees it. Paths are vault-relative with `/`. */
export interface VaultFs {
  /** Every `.md` file under `dir` ("" = whole vault), recursively. Skips dot folders. */
  list(dir: string): Promise<string[]>
  read(path: string): Promise<string>
  /** Atomic; creates parent folders. */
  write(path: string, content: string): Promise<void>
  remove(path: string): Promise<void>
  rename(from: string, to: string): Promise<void>
  exists(path: string): Promise<boolean>
  /** Size and modification time, or null when the file is not there. */
  stat(path: string): Promise<{ size: number; mtimeMs: number } | null>
  readBytes(path: string): Promise<Uint8Array>
  writeBytes(path: string, bytes: Uint8Array): Promise<void>
}

export interface NoteLink {
  id: string
  path: string
  title: string
  /** Hash of the content, title and tags both sides agreed on last. A file differing from it is edited. */
  baseHash: string
  /** The Council revision that content corresponds to. */
  revision: number
  /** The path Council holds for the note (null for a native one not yet adopted). */
  remotePath: string | null
}

/** A deletion waits here until the person confirms it. Nothing is removed before. */
export interface PendingDeletion {
  id: string
  path: string
  title: string
  /** `local`: the file is gone from the vault. `remote`: the note was deleted in Council. */
  origin: "local" | "remote"
}

/** Both copies changed. Council's version is kept here, the file is untouched. */
export interface NoteConflict {
  id: string
  path: string
  title: string
  remote: RemoteNote
}

export interface CouncilState {
  version: 1
  cursor: string | null
  links: Record<string, NoteLink>
  deletions: PendingDeletion[]
  conflicts: NoteConflict[]
  /** clientRef per path, kept until the create is acknowledged. */
  pendingCreates: Record<string, string>
  /** Notes Council refused as too large, path to content hash: not sent again until it changes. */
  tooLarge: Record<string, string>
  /** Ids the person chose to stop syncing: Council changes to them are ignored. */
  ignoredIds: string[]
  /** Paths the person chose to stop syncing (their note was deleted in Council). */
  ignoredPaths: string[]
  /** Attachments already agreed with Council: path to content hash and a cheap file signature. */
  attachments: Record<string, { sha256: string; sig: string }>
  attachmentCursor: string | null
  lastSyncAt: number | null
}

export const EMPTY_STATE: CouncilState = {
  version: 1,
  cursor: null,
  links: {},
  deletions: [],
  conflicts: [],
  pendingCreates: {},
  tooLarge: {},
  ignoredIds: [],
  ignoredPaths: [],
  attachments: {},
  attachmentCursor: null,
  lastSyncAt: null,
}

export interface StateStore {
  load(): Promise<CouncilState>
  save(state: CouncilState): Promise<void>
}

export interface SyncCounts {
  pulled: number
  pushed: number
  renamed: number
  /** Attachments sent or brought. */
  files: number
  /** Attachments left out (too large, unsupported type, over the quota). */
  skippedFiles: number
  /** Paths of notes left out because Council finds them too large. */
  tooLarge: string[]
}

export type CouncilOutcome =
  | ({ kind: "synced" } & SyncCounts)
  /** Done, but the person has decisions to make (conflicts, deletions). */
  | ({ kind: "attention"; conflicts: number; deletions: number } & SyncCounts)
  | { kind: "offline" }
  | { kind: "unauthorized" }
  | { kind: "scope"; message: string }
  | { kind: "rate-limited"; retryAfterSeconds: number }
  | { kind: "skipped"; reason: "no-folders" | "not-connected" }
  | { kind: "error"; message: string }
