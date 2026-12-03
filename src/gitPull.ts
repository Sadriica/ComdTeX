// "Pull" in the Git panel: a plain `git pull`, with a merge fallback.
//
// Since git 2.33 a plain `git pull` on diverged branches stops with "Need to
// specify how to reconcile divergent branches" unless `pull.rebase` or
// `pull.ff` is configured, and that message reached the user as a wall of
// hints. When (and only when) git says that, the pull is repeated as a merge,
// the same choice the guided "Bring changes" button makes. A user who set
// `pull.rebase` or `pull.ff` never reaches the fallback.

export interface GitResult {
  code: number
  stdout: string
  stderr: string
}

export function isDivergentPullError(r: GitResult): boolean {
  return r.code !== 0 && /need to specify how to reconcile divergent branches/i.test(r.stderr)
}

export async function pullWithMergeFallback(
  git: (...args: string[]) => Promise<GitResult>,
): Promise<GitResult> {
  const first = await git("pull")
  if (!isDivergentPullError(first)) return first
  return git("pull", "--no-rebase")
}
