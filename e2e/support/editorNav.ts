import { expect, type Page } from "@playwright/test"
import { installDeterminism } from "./deterministic"
import { installFakeVault } from "./fakeVault"

// Helpers shared by the editor navigation e2e spec and its visual shots.

const noise = ["Failed to load resource", "[vite]", "React DevTools"]

/** Open the fake vault on spectral-gap.md; returns the live list of console/page errors. */
export async function openVault(page: Page, theme = "vs-dark") {
  const errors: string[] = []
  page.on("console", (m) => {
    if (m.type() === "error" && !noise.some((n) => m.text().includes(n))) errors.push(m.text())
  })
  page.on("pageerror", (e) => errors.push(e.message))
  await page.setViewportSize({ width: 1440, height: 900 })
  await installDeterminism(page)
  await installFakeVault(page, {
    settings: { theme },
    storage: { comdtex_deps_dismissed: JSON.stringify(["pandoc", "zip"]) },
  })
  await page.goto("/")
  await page.locator(".monaco-editor").first().waitFor({ timeout: 30_000 })
  await expect(page.locator(".tab-name", { hasText: "spectral-gap.md" })).toBeVisible()
  return errors
}

/**
 * Give the editor keyboard focus without the mouse. A click needs a spot that
 * is plain text: near the top of the viewport it can land on a display-math
 * preview zone, which does not focus the editor, and then every key that
 * follows goes to the page body.
 */
export async function focusEditor(page: Page) {
  const input = page
    .locator(".monaco-editor")
    .first()
    .locator("textarea.inputarea, .native-edit-context")
    .first()
  await input.focus()
  await expect(input).toBeFocused()
}

/**
 * Put the caret at `line`:`col` (1-based) and scroll it into view (Ctrl+G),
 * then wait for the display-math preview zones to be laid out again for that
 * caret, since they add height around the line.
 */
export async function placeCaret(page: Page, line: number, col = 1) {
  await focusEditor(page)
  await page.keyboard.press("Control+g")
  await page.keyboard.type(col > 1 ? `${line}:${col}` : String(line))
  await page.keyboard.press("Enter")
  await expect.poll(() => cursorLine(page)).toBe(line)
  await expect(page.locator(".monaco-editor[data-math-preview]").first()).toHaveAttribute(
    "data-math-preview",
    "settled",
  )
}

/** Scroll the editor so `line` is on screen (Ctrl+G). */
export async function revealLine(page: Page, line: number) {
  await placeCaret(page, line)
}

type Box = { x: number; y: number; w: number; h: number }

/**
 * The on-screen box of `needle` inside the visible editor lines, once it has
 * stopped moving. A box read while the preview zones are still being inserted
 * points a line off: the click lands on the zone, not the word, and F12 runs
 * with the caret at column 1.
 */
export async function boxOf(page: Page, needle: string): Promise<Box> {
  let prev: Box | null = null
  await expect
    .poll(
      async () => {
        const next = await readBox(page, needle)
        const settled =
          next !== null &&
          prev !== null &&
          next.x === prev.x &&
          next.y === prev.y &&
          next.w === prev.w &&
          next.h === prev.h
        prev = next
        return settled
      },
      { message: `"${needle}" is on screen and still`, intervals: [100] },
    )
    .toBe(true)
  return prev!
}

async function readBox(page: Page, needle: string): Promise<Box | null> {
  return page.evaluate((text) => {
    const rows = Array.from(document.querySelectorAll(".monaco-editor .view-line"))
    for (const row of rows) {
      const content = row.textContent ?? ""
      const at = content.replace(/ /g, " ").indexOf(text)
      if (at < 0) continue
      const walker = document.createTreeWalker(row, NodeFilter.SHOW_TEXT)
      let offset = 0
      let node: Node | null
      while ((node = walker.nextNode())) {
        const len = node.textContent?.length ?? 0
        if (at < offset + len) {
          const range = document.createRange()
          const local = at - offset
          range.setStart(node, local)
          range.setEnd(node, Math.min(len, local + text.length))
          const r = range.getBoundingClientRect()
          return { x: r.x, y: r.y, w: r.width, h: r.height }
        }
        offset += len
      }
    }
    return null
  }, needle)
}

/** Line number shown in the status bar ("Ln 28, Col 3"). */
export async function cursorLine(page: Page): Promise<number> {
  const text = (await page.locator(".status-bar").first().textContent()) ?? ""
  const m = /(?:Ln|Lín)\s*(\d+)/i.exec(text)
  return m ? Number(m[1]) : -1
}
