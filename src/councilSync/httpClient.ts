// The Council notes-sync API (docs/api/notes-sync.md in Council), as a
// `CouncilClient`. Requests leave through Rust (tauri-plugin-http) when the
// app runs in Tauri, so the webview's CORS and CSP do not decide who we reach.
// The token only ever goes to https hosts (or loopback, for development).

import {
  CouncilAuthError,
  CouncilCursorExpiredError,
  CouncilOfflineError,
  CouncilPayloadTooLargeError,
  CouncilRejectedError,
  CouncilRateLimitError,
  CouncilScopeError,
  type AttachmentInfo,
  type CouncilClient,
  type PullPage,
  type PushChange,
  type PushResult,
  type RemoteNote,
  type Whoami,
} from "./types"

type FetchLike = typeof globalThis.fetch

let tauriFetch: FetchLike | null = null
export async function netFetch(input: string, init?: RequestInit): Promise<Response> {
  // Test seam: the browser e2e has no Rust side, so it answers through the page's own fetch.
  const hook = (globalThis as { __comdtexFetch?: FetchLike }).__comdtexFetch
  if (hook) return hook(input, init)
  if (!tauriFetch) {
    try {
      tauriFetch = (await import("@tauri-apps/plugin-http")).fetch as FetchLike
    } catch {
      tauriFetch = globalThis.fetch.bind(globalThis)
    }
  }
  return tauriFetch(input, init)
}

/** Accepts `https://host` or loopback http; returns the origin without a trailing slash. */
export function normalizeHost(input: string): string | null {
  try {
    const u = new URL(input.trim())
    const loopback =
      u.hostname === "localhost" || u.hostname === "127.0.0.1" || u.hostname === "[::1]"
    if (u.protocol !== "https:" && !(u.protocol === "http:" && loopback)) return null
    return u.origin
  } catch {
    return null
  }
}

interface ErrorBody {
  error?: { code?: string; message?: string }
}

export interface HttpClientOptions {
  host: string
  token: string
  fetchImpl?: FetchLike
  /** Test seam: the pause before a retried request. */
  sleep?: (ms: number) => Promise<void>
}

const PAGE = 100
const MAX_PUSH = 50

export function createHttpClient(opts: HttpClientOptions): CouncilClient {
  const origin = normalizeHost(opts.host)
  if (!origin) throw new Error("Council address must be https:// (or localhost while developing).")
  const doFetch = opts.fetchImpl ?? netFetch
  const base = `${origin}/api/sync`

  async function request(
    path: string,
    init: RequestInit = {},
    extraHeaders: Record<string, string> = {},
  ): Promise<Response> {
    let res: Response
    try {
      res = await doFetch(base + path, {
        ...init,
        headers: {
          Accept: "application/json",
          ...(init.body && typeof init.body === "string"
            ? { "Content-Type": "application/json; charset=utf-8" }
            : {}),
          ...extraHeaders,
          Authorization: `Bearer ${opts.token}`,
        },
      })
    } catch (e) {
      throw new CouncilOfflineError(e instanceof Error ? e.message : String(e))
    }
    if (res.ok) return res
    return fail(res)
  }

  async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
    return (await (await request(path, init)).json()) as T
  }

  async function fail(res: Response): Promise<never> {
    let body: ErrorBody = {}
    try {
      body = (await res.json()) as ErrorBody
    } catch {
      // not JSON (a proxy page, a gateway error)
    }
    const code = body.error?.code ?? ""
    const message = body.error?.message ?? `HTTP ${res.status}`
    if (res.status === 401) throw new CouncilAuthError(message)
    if (res.status === 403) throw new CouncilScopeError(message)
    if (res.status === 410 || code === "CURSOR_EXPIRED") throw new CouncilCursorExpiredError()
    // A cursor the server cannot read is as useless as an expired one: start again without it.
    if (res.status === 400 && /cursor/i.test(`${code} ${message}`))
      throw new CouncilCursorExpiredError()
    if (res.status === 429) {
      const wait = Number(res.headers.get("Retry-After"))
      throw new CouncilRateLimitError(Number.isFinite(wait) && wait > 0 ? wait : 30)
    }
    // A gateway that is down or restarting is "not reachable", not a bug in the note.
    if (res.status === 502 || res.status === 503 || res.status === 504)
      throw new CouncilOfflineError(message)
    if (res.status === 413) throw new CouncilPayloadTooLargeError(code || "413", message)
    throw new CouncilRejectedError(code || String(res.status), message)
  }

  return {
    async putAttachment(path, bytes, mimeType, sha256) {
      await request(
        `/attachments?path=${encodeURIComponent(path)}`,
        {
          method: "PUT",
          body: bytes as unknown as BodyInit,
        },
        { "Content-Type": mimeType, "X-Content-SHA256": sha256 },
      )
    },
    async attachmentChanges(cursor) {
      const q = new URLSearchParams({ limit: String(PAGE) })
      if (cursor) q.set("cursor", cursor)
      const r = await call<{ changes: AttachmentInfo[]; nextCursor: string; hasMore: boolean }>(
        `/attachments/changes?${q}`,
      )
      return { changes: r.changes, nextCursor: r.nextCursor, hasMore: r.hasMore }
    },
    async getAttachment(id) {
      const res = await request(`/attachments/${encodeURIComponent(id)}`, {}, { Accept: "*/*" })
      return new Uint8Array(await res.arrayBuffer())
    },
    async whoami(): Promise<Whoami> {
      const r = await call<{
        user?: { name?: string }
        token?: { name?: string; scopes?: string[] }
      }>(`/whoami`)
      return {
        userName: r.user?.name ?? "",
        tokenName: r.token?.name ?? "",
        scopes: Array.isArray(r.token?.scopes) ? r.token.scopes : [],
      }
    },
    async pull(cursor: string | null): Promise<PullPage> {
      const q = new URLSearchParams({ limit: String(PAGE) })
      if (cursor) q.set("cursor", cursor)
      const r = await call<{ changes: RemoteNote[]; nextCursor: string; hasMore: boolean }>(
        `/notes/changes?${q}`,
      )
      return { changes: r.changes, nextCursor: r.nextCursor, hasMore: r.hasMore }
    },
    async push(changes: PushChange[]): Promise<PushResult[]> {
      const out: PushResult[] = []
      for (let i = 0; i < changes.length; i += MAX_PUSH) {
        const r = await call<{ results: PushResult[] }>(`/notes/push`, {
          method: "POST",
          body: JSON.stringify({ changes: changes.slice(i, i + MAX_PUSH) }),
        })
        out.push(...r.results)
      }
      return out
    },
  }
}
