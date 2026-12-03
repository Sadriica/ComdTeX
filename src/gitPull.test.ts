import { describe, expect, it, vi } from "vitest"
import { isDivergentPullError, pullWithMergeFallback, type GitResult } from "./gitPull"

const ok: GitResult = { code: 0, stdout: "Already up to date.", stderr: "" }
const divergent: GitResult = {
  code: 128,
  stdout: "",
  stderr:
    "hint: You have divergent branches and need to specify how to reconcile them.\nfatal: Need to specify how to reconcile divergent branches.\n",
}

describe("pullWithMergeFallback", () => {
  it("does a single plain pull when it works", async () => {
    const git = vi.fn().mockResolvedValue(ok)
    expect(await pullWithMergeFallback(git)).toBe(ok)
    expect(git).toHaveBeenCalledTimes(1)
    expect(git).toHaveBeenCalledWith("pull")
  })

  it("repeats a divergent pull as a merge", async () => {
    const git = vi.fn().mockResolvedValueOnce(divergent).mockResolvedValueOnce(ok)
    expect(await pullWithMergeFallback(git)).toBe(ok)
    expect(git).toHaveBeenNthCalledWith(1, "pull")
    expect(git).toHaveBeenNthCalledWith(2, "pull", "--no-rebase")
  })

  it("does not retry other failures", async () => {
    const bad: GitResult = { code: 1, stdout: "", stderr: "fatal: unable to access" }
    const git = vi.fn().mockResolvedValue(bad)
    expect(await pullWithMergeFallback(git)).toBe(bad)
    expect(git).toHaveBeenCalledTimes(1)
  })

  it("recognises the divergent message only on failure", () => {
    expect(isDivergentPullError(divergent)).toBe(true)
    expect(isDivergentPullError({ ...divergent, code: 0 })).toBe(false)
    expect(isDivergentPullError(ok)).toBe(false)
  })
})
