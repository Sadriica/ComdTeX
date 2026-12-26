import { describe, expect, it } from "vitest"
import { createHttpClient, normalizeHost } from "./httpClient"
import {
  CouncilAuthError,
  CouncilCursorExpiredError,
  CouncilOfflineError,
  CouncilPayloadTooLargeError,
  CouncilRateLimitError,
  CouncilScopeError,
  type PushChange,
} from "./types"

const reply = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers })
const err = (code: string, message = "m") => ({ error: { code, message } })

function client(handler: (url: string, init: RequestInit) => Response | Promise<Response>) {
  const calls: { url: string; init: RequestInit }[] = []
  const c = createHttpClient({
    host: "https://api.witara.site",
    token: "cn_pat_test",
    fetchImpl: (async (u: string, i: RequestInit) => {
      calls.push({ url: u, init: i })
      return handler(u, i)
    }) as typeof fetch,
  })
  return { c, calls }
}

describe("httpClient", () => {
  it("only talks to https (or loopback while developing)", () => {
    expect(normalizeHost("https://api.witara.site/")).toBe("https://api.witara.site")
    expect(normalizeHost("http://localhost:3001")).toBe("http://localhost:3001")
    expect(normalizeHost("http://api.witara.site")).toBeNull()
    expect(normalizeHost("ftp://x")).toBeNull()
    expect(() => createHttpClient({ host: "http://evil.example", token: "t" })).toThrow()
  })

  it("tells a too large body apart, even from a proxy page", async () => {
    const change: PushChange = { clientRef: "a", path: "a.md", title: "a", tags: [], content: "" }
    const api = client(() => reply(413, err("PAYLOAD_TOO_LARGE")))
    await expect(api.c.push([change])).rejects.toBeInstanceOf(CouncilPayloadTooLargeError)
    const proxy = client(() => new Response("<html>too big</html>", { status: 413 }))
    await expect(proxy.c.push([change])).rejects.toBeInstanceOf(CouncilPayloadTooLargeError)
  })

  it("sends the bearer token and reads whoami", async () => {
    const { c, calls } = client(() =>
      reply(200, { user: { name: "Ada" }, token: { name: "laptop", scopes: ["notes:read"] } }),
    )
    expect(await c.whoami()).toEqual({
      userName: "Ada",
      tokenName: "laptop",
      scopes: ["notes:read"],
    })
    expect(calls[0].url).toBe("https://api.witara.site/api/sync/whoami")
    expect((calls[0].init.headers as Record<string, string>).Authorization).toBe(
      "Bearer cn_pat_test",
    )
  })

  it("passes the cursor and splits pushes into requests of 50", async () => {
    const { c, calls } = client((url, init) => {
      if (url.includes("/notes/changes"))
        return reply(200, { changes: [], nextCursor: "n", hasMore: false })
      const n = (JSON.parse(String(init.body)) as { changes: PushChange[] }).changes.length
      return reply(200, { results: Array.from({ length: n }, () => ({ status: "unchanged" })) })
    })
    await c.pull("abc")
    expect(calls[0].url).toContain("cursor=abc")
    const changes = Array.from({ length: 120 }, (_, i) => ({ clientRef: String(i) }) as PushChange)
    expect(await c.push(changes)).toHaveLength(120)
    expect(calls.filter((x) => x.url.endsWith("/notes/push"))).toHaveLength(3)
  })

  it("maps failures to errors the engine understands", async () => {
    const cases: [Response | Error, unknown][] = [
      [reply(401, err("AUTH_UNAUTHORIZED")), CouncilAuthError],
      [reply(403, err("TOKEN_SCOPE_MISSING")), CouncilScopeError],
      [reply(410, err("CURSOR_EXPIRED")), CouncilCursorExpiredError],
      [reply(400, err("INVALID_CURSOR")), CouncilCursorExpiredError],
      [reply(429, err("RATE_LIMITED"), { "Retry-After": "7" }), CouncilRateLimitError],
      [reply(503, err("X")), CouncilOfflineError],
      [new TypeError("Failed to fetch"), CouncilOfflineError],
    ]
    for (const [outcome, kind] of cases) {
      const { c } = client(() => {
        if (outcome instanceof Error) throw outcome
        return outcome.clone()
      })
      await expect(c.pull(null)).rejects.toBeInstanceOf(kind as never)
    }
    const { c } = client(() => reply(429, err("RATE_LIMITED"), { "Retry-After": "7" }))
    await expect(c.pull(null)).rejects.toMatchObject({ retryAfterSeconds: 7 })
  })

  it("uploads an attachment with its checksum and type", async () => {
    const { c, calls } = client(() => reply(201, {}))
    await c.putAttachment("Council/a b.png", new Uint8Array([1]), "image/png", "ff")
    expect(calls[0].url).toContain("/attachments?path=Council%2Fa%20b.png")
    const h = calls[0].init.headers as Record<string, string>
    expect(h["X-Content-SHA256"]).toBe("ff")
    expect(h["Content-Type"]).toBe("image/png")
    expect(calls[0].init.method).toBe("PUT")
  })
})
