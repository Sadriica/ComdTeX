import { expect, test, type Page } from "@playwright/test"
import { installDeterminism } from "./support/deterministic"
import { installFakeVault } from "./support/fakeVault"
import { installFakeCouncil } from "./support/fakeCouncil"
import { MockCouncil } from "../src/councilSync/mockServer"

// Connecting a vault to Council and syncing it, against a fake Council that
// follows the notes-sync contract. Uses the system Chrome.
test.use({ channel: "chrome" })

const TOKEN = "cn_pat_e2eFakeToken0123"

async function openCouncilSettings(page: Page, council: MockCouncil, theme = "vs-dark") {
  council.token = TOKEN
  await page.setViewportSize({ width: 1280, height: 860 })
  await installDeterminism(page)
  await installFakeCouncil(page, council)
  await installFakeVault(page, {
    settings: { theme },
    files: {
      "Council/Plan.md": "# Plan\n\nWrite the sync.\n",
      "Elsewhere/private.md": "# Private\n\nNever leaves.\n",
    },
    storage: { comdtex_deps_dismissed: JSON.stringify(["pandoc", "zip"]) },
  })
  await page.goto("/")
  await page.locator(".monaco-editor").first().waitFor({ timeout: 30_000 })
  await page.locator(".titlebar-settings-btn").click()
  await page.locator(".settings-tab", { hasText: "Council" }).click()
  return page.getByTestId("council-setup")
}

const vaultFiles = (page: Page) =>
  page.evaluate(() => {
    const fs = (window as unknown as { __FAKE_FS__: Map<string, { dir: boolean; text: string }> })
      .__FAKE_FS__
    return Object.fromEntries([...fs].filter(([, v]) => !v.dir).map(([k, v]) => [k, v.text]))
  })

async function connectAndChoose(page: Page, setup: ReturnType<Page["getByTestId"]>) {
  await setup.getByLabel("Personal access token").fill(TOKEN)
  await setup.getByRole("button", { name: "Connect" }).click()
  await expect(setup).toContainText("Connected to Council.")
  await setup.getByRole("button", { name: "Use a folder called Council" }).click()
}

test("a wrong token is explained and nothing is kept", async ({ page }) => {
  const council = new MockCouncil()
  const setup = await openCouncilSettings(page, council)
  await setup.getByLabel("Personal access token").fill("cn_pat_wrongWrongWrong")
  await setup.getByRole("button", { name: "Connect" }).click()
  await expect(setup.getByRole("alert")).toContainText("did not accept that token")
  await expect(setup).not.toContainText("Folders that sync")
})

test("a token without the write permission names what is missing", async ({ page }) => {
  const council = new MockCouncil()
  council.scopes = ["notes:read"]
  const setup = await openCouncilSettings(page, council)
  await setup.getByLabel("Personal access token").fill(TOKEN)
  await setup.getByRole("button", { name: "Connect" }).click()
  await expect(setup.getByRole("alert")).toContainText("notes:write")
})

test("connect, choose a folder, sync both ways and keep other folders untouched", async ({
  page,
}) => {
  const council = new MockCouncil()
  council.createNative("From Council", "Written in Council.\n")
  const setup = await openCouncilSettings(page, council)
  await expect(setup.getByLabel("Personal access token")).toHaveAttribute("type", "password")
  await connectAndChoose(page, setup)
  await expect(setup.locator(".council-folders")).toContainText("Council")
  await setup.getByRole("button", { name: "Sync now" }).click()
  await expect(setup).toContainText("Synced:")

  const files = await vaultFiles(page)
  const root = "/home/tester/Documents/spectral-vault"
  // Council's note arrived in the inbox, with its identity in the front matter.
  expect(files[`${root}/Council/Inbox/From Council.md`]).toMatch(/council_id: native-1/)
  // The local note was sent and got its id back.
  expect(files[`${root}/Council/Plan.md`]).toMatch(/council_id: note-\d+/)
  expect([...council.notes.values()].map((n) => n.title).sort()).toEqual(["From Council", "Plan"])
  // Outside the chosen folder: untouched and never sent.
  expect(files[`${root}/Elsewhere/private.md`]).toBe("# Private\n\nNever leaves.\n")
  expect([...council.notes.values()].some((n) => n.title === "Private")).toBe(false)
  // The token is never in the vault or in settings.
  expect(Object.values(files).some((t) => t.includes(TOKEN))).toBe(false)
  const stored = await page.evaluate(() => JSON.stringify({ ...localStorage }))
  expect(stored).not.toContain(TOKEN)

  // The status bar badge shows once folders are chosen.
  await page.locator(".settings-modal .modal-close").click()
  await expect(page.locator(".status-council-sync")).toBeVisible()
})

test("a note edited on both sides is kept apart and the person decides", async ({ page }) => {
  const council = new MockCouncil()
  const setup = await openCouncilSettings(page, council)
  await connectAndChoose(page, setup)
  await setup.getByRole("button", { name: "Sync now" }).click()
  await expect(setup).toContainText("Synced:")

  const root = "/home/tester/Documents/spectral-vault"
  const note = [...council.notes.values()][0]
  council.edit(note.id, { content: "# Plan\n\nChanged in Council.\n" })
  await page.evaluate((path) => {
    const fs = (
      window as unknown as {
        __FAKE_FS__: Map<string, { dir: boolean; text: string; mtime: number }>
      }
    ).__FAKE_FS__
    const e = fs.get(path)!
    fs.set(path, { ...e, text: e.text.replace("Write the sync.", "Changed here.") })
  }, `${root}/Council/Plan.md`)

  await setup.getByRole("button", { name: "Sync now" }).click()
  await expect(setup).toContainText("changed on both sides")
  const files = await vaultFiles(page)
  expect(files[`${root}/Council/Plan.md`]).toContain("Changed here.")
  expect(council.notes.get(note.id)!.content).toContain("Changed in Council.")

  await page.locator(".settings-modal .modal-close").click()
  await page.locator(".status-council-sync").click()
  const card = page.getByTestId("council-conflict")
  await expect(card).toContainText("Plan changed on both sides")
  await expect(card).toContainText("Changed here.")
  await expect(card).toContainText("Changed in Council.")
  await card.getByRole("button", { name: "Keep both" }).click()
  await expect(page.getByTestId("council-conflict")).toHaveCount(0)
  const after = await vaultFiles(page)
  expect(after[`${root}/Council/Plan (from Council).md`]).toContain("Changed in Council.")
  // The follow-up sync sends the kept version a moment later.
  await expect
    .poll(() => council.notes.get(note.id)!.content, { timeout: 10_000 })
    .toContain("Changed here.")
})

test("offline keeps working and catches up", async ({ page }) => {
  const council = new MockCouncil()
  const setup = await openCouncilSettings(page, council)
  await connectAndChoose(page, setup)
  await setup.getByRole("button", { name: "Sync now" }).click()
  await expect(setup).toContainText("Synced:")
  council.offline = true
  await page.evaluate((root) => {
    const fs = (window as unknown as { __FAKE_FS__: Map<string, unknown> }).__FAKE_FS__
    fs.set(`${root}/Council/Later.md`, { dir: false, text: "# Later\n", mtime: Date.now() })
  }, "/home/tester/Documents/spectral-vault")
  await setup.getByRole("button", { name: "Sync now" }).click()
  await expect(setup).toContainText("Council is not reachable")
  council.offline = false
  await setup.getByRole("button", { name: "Sync now" }).click()
  await expect(setup).toContainText("Synced: 1 sent to Council.")
  expect([...council.notes.values()].some((n) => n.title === "Later")).toBe(true)
})

for (const theme of ["vs-dark", "vs"] as const) {
  test(`screenshots: settings and panel (${theme})`, async ({ page }) => {
    const council = new MockCouncil()
    council.createNative("From Council", "Written in Council.\n")
    const setup = await openCouncilSettings(page, council, theme)
    await connectAndChoose(page, setup)
    await setup.getByRole("button", { name: "Sync now" }).click()
    await expect(setup).toContainText("Synced:")
    await page
      .locator(".settings-modal, [role=dialog]")
      .first()
      .screenshot({
        path: `docs/council-sync/settings-${theme === "vs" ? "light" : "dark"}.png`,
      })
    await page.locator(".settings-modal .modal-close").click()
    await page.locator(".status-council-sync").click()
    await expect(page.getByTestId("council-panel")).toBeVisible()
    await page.screenshot({
      path: `docs/council-sync/panel-${theme === "vs" ? "light" : "dark"}.png`,
    })
  })
}
