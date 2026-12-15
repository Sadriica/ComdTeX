import type { Page, Route } from "@playwright/test"
import type { MockCouncil } from "../../src/councilSync/mockServer"

// Council's notes-sync API for the browser e2e: the same in-memory server the
// engine tests use, behind the three routes the client calls. The app reaches
// it through the page's own fetch (see `__comdtexFetch` in httpClient.ts).

export const API_HOST = "https://api.witara.site"

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "authorization, content-type, accept",
  "access-control-allow-methods": "GET, POST, OPTIONS",
}

export async function installFakeCouncil(page: Page, council: MockCouncil) {
  await page.addInitScript(() => {
    ;(window as unknown as { __comdtexFetch: typeof fetch }).__comdtexFetch = (u, i) =>
      window.fetch(u, i)
  })
  await page.route(`${API_HOST}/**`, async (route: Route) => {
    const req = route.request()
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: CORS })
    const url = new URL(req.url())
    const json = (status: number, body: unknown) =>
      route.fulfill({
        status,
        headers: { ...CORS, "content-type": "application/json" },
        body: JSON.stringify(body),
      })
    const auth = req.headers()["authorization"] ?? ""
    if (auth !== `Bearer ${council.token}`)
      return json(401, { error: { code: "AUTH_UNAUTHORIZED", message: "Unauthorized" } })
    try {
      if (url.pathname.endsWith("/whoami")) {
        const w = await council.whoami()
        return json(200, {
          user: { id: "u1", name: w.userName },
          token: { id: "t1", name: w.tokenName, scopes: w.scopes },
        })
      }
      if (url.pathname.endsWith("/notes/changes")) {
        const page = await council.pull(url.searchParams.get("cursor"))
        return json(200, page)
      }
      if (url.pathname.endsWith("/notes/push")) {
        const body = JSON.parse(req.postData() ?? "{}") as { changes: never[] }
        return json(200, { results: await council.push(body.changes) })
      }
    } catch {
      return route.abort("connectionrefused")
    }
    return json(404, { error: { code: "NOT_FOUND", message: "no such route" } })
  })
}
