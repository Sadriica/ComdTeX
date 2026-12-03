import { useState, useCallback, useEffect, useRef, type ReactNode } from "react"
import { connectRemote } from "./vaultSync"
import { pullWithMergeFallback } from "./gitPull"
import { confirm as tauriConfirm } from "@tauri-apps/plugin-dialog"
import { openUrl } from "@tauri-apps/plugin-opener"
import { useT } from "./i18n"
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronRight,
  Circle,
  ExternalLink,
  Folder,
  GitBranch,
  Icon,
  Minus,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Undo2,
  X,
} from "./icons"
import { showToast } from "./toastService"
import { pathBasename, pathDirname } from "./pathUtils"
import { runGit, isNotRepo, parseStatusZ, type GitFile, type GitStatus } from "./gitApi"
import { collabState, defaultSaveMessage, unmergedFiles } from "./collabGuide"
import { compareWithRound, listRounds, startRound, type ReviewRound } from "./reviewRounds"
import ReviewCompareDialog, { type ReviewComparison } from "./ReviewCompareDialog"

// ── Types ─────────────────────────────────────────────────────────────────────

interface Remote {
  name: string
  fetchUrl: string
  pushUrl: string
}

// ── Parsers ───────────────────────────────────────────────────────────────────

function parseRemotes(raw: string): Remote[] {
  const map = new Map<string, Partial<Remote>>()
  for (const line of raw.split("\n").filter(Boolean)) {
    const m = /^(\S+)\s+(\S+)\s+\((fetch|push)\)$/.exec(line)
    if (!m) continue
    const [, name, url, type] = m
    if (!map.has(name)) map.set(name, { name })
    if (type === "fetch") map.get(name)!.fetchUrl = url
    else map.get(name)!.pushUrl = url
  }
  return [...map.values()] as Remote[]
}

// ── Helpers ───────────────────────────────────────────────────────────────────

const STATUS_LABEL: Record<string, string> = {
  M: "M",
  A: "A",
  D: "D",
  R: "R",
  C: "C",
  U: "!",
  "?": "U",
}
function badgeClass(code: string) {
  if (code === "A") return "git-badge-added"
  if (code === "D") return "git-badge-deleted"
  if (code === "R") return "git-badge-renamed"
  if (code === "?" || code === "U") return "git-badge-untracked"
  return "git-badge-modified"
}

// ── Diff view ─────────────────────────────────────────────────────────────────

function DiffView({ diff }: { diff: string }) {
  return (
    <div className="git-diff-view">
      {diff.split("\n").map((line, i) => {
        let cls = "git-diff-line"
        if (line.startsWith("+") && !line.startsWith("+++")) cls += " git-diff-add"
        else if (line.startsWith("-") && !line.startsWith("---")) cls += " git-diff-del"
        else if (line.startsWith("@@")) cls += " git-diff-hunk"
        return (
          <div key={i} className={cls}>
            {line || " "}
          </div>
        )
      })}
    </div>
  )
}

// ── File row ──────────────────────────────────────────────────────────────────

function FileRow({
  file,
  isStaged,
  diff,
  onStage,
  onUnstage,
  onDiscard,
  onToggleDiff,
  stageTitle,
  unstageTitle,
  discardTitle,
}: {
  file: GitFile
  isStaged: boolean
  diff: string | null
  onStage?: () => void
  onUnstage?: () => void
  onDiscard?: () => void
  onToggleDiff: () => void
  stageTitle: string
  unstageTitle: string
  discardTitle: string
}) {
  const code = isStaged ? file.x : file.y
  const name = pathBasename(file.path) || file.path
  const dir = pathDirname(file.path)
  return (
    <div className="git-file-item">
      <div className="git-file-row">
        <span className={`git-badge ${badgeClass(code)}`}>{STATUS_LABEL[code] ?? code}</span>
        <button className="git-file-name-btn" title={file.path} onClick={onToggleDiff}>
          <span className="git-file-name">
            {name}
            {dir && <span className="git-file-dir"> {dir}</span>}
          </span>
        </button>
        <div className="git-file-actions">
          {isStaged ? (
            <button
              className="git-action"
              title={unstageTitle}
              aria-label={unstageTitle}
              onClick={onUnstage}
            >
              <Icon icon={Minus} size={14} />
            </button>
          ) : (
            <>
              <button
                className="git-action"
                title={stageTitle}
                aria-label={stageTitle}
                onClick={onStage}
              >
                <Icon icon={Plus} size={14} />
              </button>
              <button
                className="git-action git-action-discard"
                title={discardTitle}
                aria-label={discardTitle}
                onClick={onDiscard}
              >
                <Icon icon={Undo2} size={14} />
              </button>
            </>
          )}
        </div>
      </div>
      {diff !== null && <DiffView diff={diff} />}
    </div>
  )
}

// ── Collapsible section ───────────────────────────────────────────────────────

function GitSection({
  title,
  count,
  headerAction,
  defaultOpen = true,
  children,
}: {
  title: string
  count?: number
  headerAction?: { label: ReactNode; title: string; onClick: () => void }
  defaultOpen?: boolean
  children: React.ReactNode
}) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <div className="git-section">
      <div className="git-section-header">
        <button className="git-section-toggle" onClick={() => setOpen((o) => !o)}>
          <span className="git-section-chevron" aria-hidden="true">
            <Icon icon={open ? ChevronDown : ChevronRight} size={14} />
          </span>
          <span className="git-section-title">{title}</span>
          {count !== undefined && <span className="git-section-count">{count}</span>}
        </button>
        {headerAction && (
          <button
            className="git-action git-section-action"
            title={headerAction.title}
            aria-label={headerAction.title}
            onClick={headerAction.onClick}
          >
            {headerAction.label}
          </button>
        )}
      </div>
      {open && <div className="git-section-body">{children}</div>}
    </div>
  )
}

// ── Branch dropdown ───────────────────────────────────────────────────────────

function BranchDropdown({
  vaultPath,
  currentBranch,
  onClose,
  onRefresh,
}: {
  vaultPath: string
  currentBranch: string
  onClose: () => void
  onRefresh: () => void
}) {
  const g = useT().git
  const [branches, setBranches] = useState<string[]>([])
  const [newBranch, setNewBranch] = useState("")
  const ref = useRef<HTMLDivElement>(null)
  const git = useCallback((...args: string[]) => runGit(vaultPath, args), [vaultPath])

  useEffect(() => {
    git("branch", "--format=%(refname:short)")
      .then((r) => {
        if (r.code === 0) setBranches(r.stdout.split("\n").filter(Boolean))
      })
      .catch(() => {})
  }, [git])

  useEffect(() => {
    const h = (e: MouseEvent) => {
      const target = e.target as Element
      // The chevron toggles the dropdown itself; counting its mousedown as an
      // outside click would close the list in the same event that opened it.
      if (target.closest?.(".git-branch-chevron")) return
      if (ref.current && !ref.current.contains(target)) onClose()
    }
    document.addEventListener("mousedown", h)
    return () => document.removeEventListener("mousedown", h)
  }, [onClose])

  const switchTo = useCallback(
    async (b: string) => {
      try {
        const r = await git("checkout", b)
        if (r.code !== 0) throw new Error(r.stderr || r.stdout)
        onRefresh()
        onClose()
      } catch (e) {
        showToast(g.newBranchError(String(e)), "error")
      }
    },
    [git, onRefresh, onClose, g],
  )

  const create = useCallback(async () => {
    const name = newBranch.trim()
    if (!name) return
    try {
      const r = await git("checkout", "-b", name)
      if (r.code !== 0) throw new Error(r.stderr || r.stdout)
      showToast(g.newBranchSuccess(name), "success")
      setNewBranch("")
      onRefresh()
      onClose()
    } catch (e) {
      showToast(g.newBranchError(String(e)), "error")
    }
  }, [git, newBranch, onRefresh, onClose, g])

  return (
    <div className="git-branch-dropdown" ref={ref}>
      <div className="git-branch-list">
        {branches.map((b) => (
          <button
            key={b}
            className={`git-branch-item ${b === currentBranch ? "active" : ""}`}
            onClick={() => b !== currentBranch && switchTo(b)}
          >
            <span className="git-branch-check" aria-hidden="true">
              {b === currentBranch && <Icon icon={Check} size={14} />}
            </span>
            {b}
          </button>
        ))}
        {branches.length === 0 && <div className="git-branch-empty">N/A</div>}
      </div>
      <div className="git-branch-new">
        <input
          className="git-branch-input"
          placeholder={g.newBranchPlaceholder}
          value={newBranch}
          onChange={(e) => setNewBranch(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && create()}
        />
        <button
          className="git-action git-section-action"
          onClick={create}
          disabled={!newBranch.trim()}
        >
          +
        </button>
      </div>
    </div>
  )
}

// ── Remotes section ───────────────────────────────────────────────────────────

function RemotesSection({ vaultPath }: { vaultPath: string }) {
  const g = useT().git
  const [remotes, setRemotes] = useState<Remote[]>([])
  const [editing, setEditing] = useState<string | null>(null)
  const [urlInput, setUrlInput] = useState("")
  const [newName, setNewName] = useState("")
  const [newUrl, setNewUrl] = useState("")
  const git = useCallback((...args: string[]) => runGit(vaultPath, args), [vaultPath])

  const load = useCallback(async () => {
    try {
      const r = await git("remote", "-v")
      setRemotes(r.code === 0 ? parseRemotes(r.stdout) : [])
    } catch {
      setRemotes([])
    }
  }, [git])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch on mount and on vault change; state is set after the await
    load()
  }, [load])

  const setUrl = useCallback(
    async (name: string, url: string) => {
      const u = url.trim()
      if (!u) return
      try {
        const r = await git("remote", "set-url", name, u)
        if (r.code !== 0) throw new Error(r.stderr || r.stdout)
        showToast(g.remoteUpdated(name), "success")
        setEditing(null)
        load()
      } catch (e) {
        showToast(g.remoteError(String(e)), "error")
      }
    },
    [git, load, g],
  )

  const addRemote = useCallback(async () => {
    const n = newName.trim(),
      u = newUrl.trim()
    if (!n || !u) return
    try {
      const r = await git("remote", "add", n, u)
      if (r.code !== 0) throw new Error(r.stderr || r.stdout)
      showToast(g.remoteAdded(n), "success")
      setNewName("")
      setNewUrl("")
      load()
    } catch (e) {
      showToast(g.remoteError(String(e)), "error")
    }
  }, [git, newName, newUrl, load, g])

  const removeRemote = useCallback(
    async (name: string) => {
      const ok = await tauriConfirm(g.confirmRemoveRemote(name), {
        title: "Git",
        kind: "warning",
      }).catch(() => false)
      if (!ok) return
      try {
        const r = await git("remote", "remove", name)
        if (r.code !== 0) throw new Error(r.stderr || r.stdout)
        showToast(g.remoteRemoved(name), "success")
        load()
      } catch (e) {
        showToast(g.remoteError(String(e)), "error")
      }
    },
    [git, load, g],
  )

  return (
    <GitSection
      title={g.remotes}
      defaultOpen={false}
      headerAction={{
        label: <Icon icon={RotateCcw} size={14} />,
        title: g.reloadRemotes,
        onClick: load,
      }}
    >
      <div className="git-remotes">
        {remotes.length === 0 && <div className="git-no-changes">{g.noRemotes}</div>}
        {remotes.map((r) => (
          <div key={r.name} className="git-remote-entry">
            <div className="git-remote-header">
              <span className="git-remote-name">{r.name}</span>
              <div className="git-remote-actions">
                <button
                  className="git-action git-section-action"
                  title={g.editRemoteUrl}
                  aria-label={g.editRemoteUrl}
                  onClick={() => {
                    setEditing(r.name)
                    setUrlInput(r.fetchUrl)
                  }}
                >
                  <Icon icon={Pencil} size={14} />
                </button>
                <button
                  className="git-action git-action-discard"
                  title={g.removeRemote}
                  onClick={() => removeRemote(r.name)}
                  aria-label={g.removeRemote}
                >
                  <Icon icon={X} size={14} />
                </button>
              </div>
            </div>
            {editing === r.name ? (
              <div className="git-remote-edit">
                <input
                  className="git-branch-input"
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") setUrl(r.name, urlInput)
                    if (e.key === "Escape") {
                      // Only leave the remote editor; the panel stays open.
                      e.preventDefault()
                      setEditing(null)
                    }
                  }}
                  autoFocus
                />
                <button
                  className="git-action git-section-action"
                  title={g.saveUrl}
                  aria-label={g.saveUrl}
                  onClick={() => setUrl(r.name, urlInput)}
                >
                  <Icon icon={Check} size={14} />
                </button>
                <button
                  className="git-action"
                  title={g.cancel}
                  aria-label={g.cancel}
                  onClick={() => setEditing(null)}
                >
                  <Icon icon={X} size={14} />
                </button>
              </div>
            ) : (
              <div className="git-remote-url" title={r.fetchUrl}>
                {r.fetchUrl}
              </div>
            )}
          </div>
        ))}
        <div className="git-remote-add">
          <input
            className="git-branch-input git-input-narrow"
            placeholder={g.remoteNamePlaceholder}
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
          />
          <input
            className="git-branch-input"
            placeholder={g.remoteUrlPlaceholder}
            value={newUrl}
            onChange={(e) => setNewUrl(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && addRemote()}
          />
          <button
            className="git-action git-section-action"
            onClick={addRemote}
            disabled={!newName.trim() || !newUrl.trim()}
          >
            +
          </button>
        </div>
      </div>
    </GitSection>
  )
}

// ── Config section ────────────────────────────────────────────────────────────

function ConfigSection({ vaultPath }: { vaultPath: string }) {
  const g = useT().git
  const [name, setName] = useState("")
  const [email, setEmail] = useState("")
  const [editing, setEditing] = useState(false)
  const git = useCallback((...args: string[]) => runGit(vaultPath, args), [vaultPath])

  const load = useCallback(async () => {
    try {
      const [nr, er] = await Promise.all([git("config", "user.name"), git("config", "user.email")])
      setName(nr.stdout.trim())
      setEmail(er.stdout.trim())
    } catch {}
  }, [git])

  const save = useCallback(async () => {
    try {
      const results = await Promise.all([
        name.trim() ? git("config", "user.name", name.trim()) : Promise.resolve(null),
        email.trim() ? git("config", "user.email", email.trim()) : Promise.resolve(null),
      ])
      const failed = results.find((r) => r && r.code !== 0)
      if (failed) throw new Error(failed.stderr)
      showToast(g.configSaved, "success")
      setEditing(false)
    } catch (e) {
      showToast(String(e), "error")
    }
  }, [git, name, email, g])

  return (
    <GitSection
      title={g.configSection}
      defaultOpen={false}
      headerAction={{
        label: editing ? <Icon icon={Check} size={14} /> : <Icon icon={Pencil} size={14} />,
        title: editing ? g.saveLocal : "Edit",
        onClick: editing
          ? save
          : () => {
              load()
              setEditing(true)
            },
      }}
    >
      <div className="git-config-body">
        <div className="git-config-row">
          <span className="git-config-label">user.name</span>
          {editing ? (
            <input
              className="git-branch-input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && save()}
            />
          ) : (
            <span
              className="git-config-value"
              onClick={() => {
                load()
                setEditing(true)
              }}
            >
              {name || <em className="git-config-empty">N/A</em>}
            </span>
          )}
        </div>
        <div className="git-config-row">
          <span className="git-config-label">user.email</span>
          {editing ? (
            <input
              className="git-branch-input"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && save()}
            />
          ) : (
            <span
              className="git-config-value"
              onClick={() => {
                load()
                setEditing(true)
              }}
            >
              {email || <em className="git-config-empty">N/A</em>}
            </span>
          )}
        </div>
        {editing && (
          <div className="git-config-actions">
            <button className="git-panel-header-btn git-btn-ok" onClick={save}>
              {g.saveLocal}
            </button>
            <button
              className="git-panel-header-btn"
              title={g.cancel}
              aria-label={g.cancel}
              onClick={() => setEditing(false)}
            >
              <Icon icon={X} size={14} />
            </button>
          </div>
        )}
      </div>
    </GitSection>
  )
}

// ── Stash section ─────────────────────────────────────────────────────────────

export function StashSection({ vaultPath }: { vaultPath: string }) {
  const g = useT().git
  const [stashes, setStashes] = useState<string[]>([])
  const git = useCallback((...args: string[]) => runGit(vaultPath, args), [vaultPath])
  const load = useCallback(async () => {
    try {
      const r = await git("stash", "list")
      setStashes(r.code === 0 ? r.stdout.split("\n").filter(Boolean) : [])
    } catch {
      setStashes([])
    }
  }, [git])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch on mount and on vault change; state is set after the await
    void load()
  }, [load])

  const push = useCallback(async () => {
    try {
      const r = await git("stash", "push")
      if (r.code !== 0) throw new Error(r.stderr)
      showToast(g.stashSuccess, "success")
      load()
    } catch (e) {
      showToast(g.stashError(String(e)), "error")
    }
  }, [git, load, g])
  const pop = useCallback(
    async (i: number) => {
      try {
        const r = await git("stash", "pop", `stash@{${i}}`)
        if (r.code !== 0) throw new Error(r.stderr)
        showToast(g.stashPopSuccess, "success")
        load()
      } catch (e) {
        showToast(g.stashError(String(e)), "error")
      }
    },
    [git, load, g],
  )
  const drop = useCallback(
    async (i: number) => {
      try {
        const r = await git("stash", "drop", `stash@{${i}}`)
        if (r.code !== 0) throw new Error(r.stderr)
        load()
      } catch (e) {
        showToast(g.stashError(String(e)), "error")
      }
    },
    [git, load, g],
  )

  return (
    <GitSection
      title={g.stashList}
      defaultOpen={false}
      headerAction={{ label: <Icon icon={ArrowDown} size={14} />, title: g.stash, onClick: push }}
    >
      <div className="git-section-body">
        {stashes.length === 0 ? (
          <div className="git-no-changes">{g.noStashes}</div>
        ) : (
          stashes.map((s, i) => (
            <div key={i} className="git-stash-entry">
              <span className="git-stash-label">{s}</span>
              <button
                className="git-action git-section-action"
                title={g.stashPop}
                aria-label={g.stashPop}
                onClick={() => pop(i)}
              >
                <Icon icon={ArrowUp} size={14} />
              </button>
              <button
                className="git-action git-action-discard"
                title={g.stashDrop}
                onClick={() => drop(i)}
                aria-label={g.stashDrop}
              >
                <Icon icon={X} size={14} />
              </button>
            </div>
          ))
        )}
      </div>
    </GitSection>
  )
}

// ── Review rounds ─────────────────────────────────────────────────────────────
//
// A round is a lightweight tag `review-N` on a commit (reviewRounds.ts, pure
// and tested). "Compare" turns the open note's difference from a round into
// tracked changes and hands it to the read-only dialog.

export interface ReviewNote {
  /** Path of the open note relative to the vault, with forward slashes. */
  relPath: string
  /** Name shown in the dialog title. */
  name: string
  /** The note as it is in the editor now. */
  getText: () => string
}

function ReviewSection({
  vaultPath,
  note,
  onCompare,
}: {
  vaultPath: string
  note: ReviewNote | null
  onCompare: (c: ReviewComparison) => void
}) {
  const g = useT().git
  const r = g.review
  const [rounds, setRounds] = useState<ReviewRound[]>([])
  const [busy, setBusy] = useState(false)
  const run = useCallback((args: string[]) => runGit(vaultPath, args), [vaultPath])
  const load = useCallback(async () => {
    try {
      setRounds(await listRounds(run))
    } catch {
      setRounds([])
    }
  }, [run])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch on mount and on vault change; state is set after the await
    void load()
  }, [load])

  const start = useCallback(async () => {
    const next = (rounds.length ? rounds[rounds.length - 1].n : 0) + 1
    try {
      if (!(await tauriConfirm(r.startConfirm(next), { kind: "info" }))) return
      setBusy(true)
      const res = await startRound(run, { message: r.commitMessage })
      if (res.ok) showToast(r.started(res.round.n, res.committed), "success")
      else if (res.reason === "not-repo") showToast(r.notRepo, "info")
      else if (res.reason === "empty") showToast(r.empty, "info")
      else showToast(r.error(res.message), "error")
      await load()
    } catch (e) {
      showToast(r.error(String(e)), "error")
    } finally {
      setBusy(false)
    }
  }, [rounds, run, load, r])

  const compare = useCallback(
    async (round: ReviewRound) => {
      if (!note) return
      try {
        const res = await compareWithRound(run, round, note.relPath, note.getText(), r.cantShow)
        if (!res.ok) {
          showToast(res.reason === "no-such-note" ? r.noSuchNote(round.n) : r.tooDifferent, "info")
        } else if (!res.changed) {
          showToast(r.identical(round.n), "info")
        } else {
          onCompare({
            round: round.n,
            fileName: note.name,
            markup: res.markup,
            exact: res.exact,
          })
        }
      } catch (e) {
        showToast(r.error(String(e)), "error")
      }
    },
    [note, run, onCompare, r],
  )

  return (
    <GitSection
      title={r.title}
      count={rounds.length}
      defaultOpen={false}
      headerAction={{
        label: <Icon icon={Plus} size={14} />,
        title: r.start,
        onClick: () => {
          if (!busy) void start()
        },
      }}
    >
      <div className="git-section-body">
        {rounds.length === 0 ? (
          <div className="git-no-changes">
            {r.none}
            <br />
            {r.explain}
          </div>
        ) : (
          [...rounds].reverse().map((rd) => (
            <div key={rd.tag} className="git-stash-entry">
              <span className="git-stash-label">
                {r.round(rd.n)} <span className="git-log-hash">{rd.commit}</span>
                {rd.date ? ` ${rd.date.slice(0, 10)}` : ""}
              </span>
              <button
                className="git-action git-section-action"
                title={note ? r.compareWith(rd.n) : r.noNote}
                aria-label={note ? r.compareWith(rd.n) : r.noNote}
                disabled={!note}
                onClick={() => void compare(rd)}
              >
                {r.compare}
              </button>
            </div>
          ))
        )}
      </div>
    </GitSection>
  )
}

// ── Guided collaboration ──────────────────────────────────────────────────────
//
// Plain language over the same git the panel below already speaks: share the
// vault, bring changes, send changes, resolve "mine vs theirs". State logic
// lives in collabGuide.ts (pure, tested); this component only runs commands.

function CollabSection({
  vaultPath,
  status,
  onRefresh,
}: {
  vaultPath: string
  status: GitStatus
  onRefresh: () => void
}) {
  const g = useT().git
  const [hasRemote, setHasRemote] = useState<boolean | null>(null)
  const [remoteUrl, setRemoteUrl] = useState("")
  const [saveMsg, setSaveMsg] = useState("")
  const [busy, setBusy] = useState(false)
  const git = useCallback((...args: string[]) => runGit(vaultPath, args), [vaultPath])

  useEffect(() => {
    git("remote")
      .then((r) => setHasRemote(r.code === 0 && r.stdout.trim().length > 0))
      .catch(() => setHasRemote(false))
  }, [git, status])

  const run = useCallback(
    async (fn: () => Promise<void>) => {
      setBusy(true)
      try {
        await fn()
      } catch (e) {
        showToast(g.collabError(String(e)), "error", 6000)
      } finally {
        setBusy(false)
        onRefresh()
      }
    },
    [g, onRefresh],
  )

  const connect = useCallback(
    () =>
      run(async () => {
        const url = remoteUrl.trim()
        if (!url) return
        const r = await connectRemote((args) => git(...args), url, status.branch || "main")
        if (!r.ok && r.stage === "remote") throw new Error(r.message)
        if (!r.ok) showToast(g.collabConnectError(r.message), "error", 6000)
        else showToast(g.collabConnected, "success")
        setRemoteUrl("")
      }),
    [run, git, remoteUrl, status.branch, g],
  )

  const bring = useCallback(
    () =>
      run(async () => {
        const r = await git("pull", "--no-rebase")
        // A conflicted pull exits non-zero but leaves the merge in progress; the
        // refresh will surface the conflict screen, which is the guidance itself.
        if (r.code === 0) showToast(g.collabBrought, "success")
      }),
    [run, git, g],
  )

  const send = useCallback(
    () =>
      run(async () => {
        const r = await git("push")
        if (r.code !== 0) {
          const text = `${r.stderr}\n${r.stdout}`
          if (/rejected|non-fast-forward|fetch first/i.test(text)) {
            showToast(g.collabPushRejected, "info", 6000)
            return
          }
          throw new Error(r.stderr || r.stdout)
        }
        showToast(g.collabSent, "success")
      }),
    [run, git, g],
  )

  const saveAndSend = useCallback(
    () =>
      run(async () => {
        const add = await git("add", "-A")
        if (add.code !== 0) throw new Error(add.stderr)
        const msg = saveMsg.trim() || defaultSaveMessage(new Date())
        const commit = await git("commit", "-m", msg)
        if (commit.code !== 0) throw new Error(commit.stderr || commit.stdout)
        setSaveMsg("")
        const push = await git("push")
        if (push.code !== 0) {
          const text = `${push.stderr}\n${push.stdout}`
          if (
            /rejected|non-fast-forward|fetch first|no configured push destination|No configured push/i.test(
              text,
            )
          ) {
            showToast(g.collabPushRejected, "info", 6000)
            return
          }
          throw new Error(push.stderr || push.stdout)
        }
        showToast(g.collabSent, "success")
      }),
    [run, git, saveMsg, g],
  )

  const keep = useCallback(
    (path: string, side: "ours" | "theirs") =>
      run(async () => {
        const co = await git("checkout", `--${side}`, "--", path)
        if (co.code !== 0) throw new Error(co.stderr)
        const add = await git("add", "--", path)
        if (add.code !== 0) throw new Error(add.stderr)
        showToast(g.collabResolved(path), "success", 2000)
      }),
    [run, git, g],
  )

  const finishMerge = useCallback(
    () =>
      run(async () => {
        const r = await git("commit", "--no-edit")
        if (r.code !== 0) throw new Error(r.stderr || r.stdout)
        showToast(g.collabMergeDone, "success", 4000)
      }),
    [run, git, g],
  )

  if (hasRemote === null) return null
  const state = collabState(status, hasRemote)
  const conflicts = unmergedFiles(status)

  return (
    <GitSection title={g.collabTitle} defaultOpen={state !== "synced"}>
      <div className="git-collab-body" data-state={state}>
        {state === "no-remote" && (
          <>
            <div className="git-collab-msg">{g.collabNoRemoteIntro}</div>
            <button
              className="git-collab-btn"
              disabled={busy}
              onClick={() => {
                openUrl("https://github.com/new").catch(() => {})
              }}
            >
              {g.collabCreateRepo} <Icon icon={ExternalLink} size={14} />
            </button>
            <div className="git-collab-connect">
              <input
                className="git-branch-input"
                placeholder={g.collabPasteUrl}
                value={remoteUrl}
                onChange={(e) => setRemoteUrl(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && connect()}
              />
              <button
                className="git-collab-btn"
                disabled={busy || !remoteUrl.trim()}
                onClick={connect}
              >
                {g.collabConnect}
              </button>
            </div>
          </>
        )}

        {state === "conflicted" && (
          <>
            <div className="git-collab-msg">{g.collabConflictIntro}</div>
            {conflicts.map((f) => (
              <div key={f.path} className="git-collab-conflict">
                <span className="git-file-name" title={f.path}>
                  {pathBasename(f.path) || f.path}
                </span>
                <button
                  className="git-collab-btn"
                  disabled={busy}
                  onClick={() => keep(f.path, "ours")}
                >
                  {g.collabKeepMine}
                </button>
                <button
                  className="git-collab-btn"
                  disabled={busy}
                  onClick={() => keep(f.path, "theirs")}
                >
                  {g.collabKeepTheirs}
                </button>
              </div>
            ))}
            {conflicts.length === 0 && (
              <button
                className="git-collab-btn git-collab-primary"
                disabled={busy}
                onClick={finishMerge}
              >
                {g.collabFinishMerge}
              </button>
            )}
          </>
        )}

        {state === "dirty" && (
          <>
            <div className="git-collab-msg">{g.collabDirtyMsg}</div>
            <input
              className="git-branch-input"
              placeholder={g.collabSaveMsgPlaceholder}
              value={saveMsg}
              onChange={(e) => setSaveMsg(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && saveAndSend()}
            />
            <div className="git-collab-actions">
              <button
                className="git-collab-btn git-collab-primary"
                disabled={busy}
                onClick={saveAndSend}
              >
                {g.collabSaveAndSend}
              </button>
              <button className="git-collab-btn" disabled={busy} onClick={bring}>
                {g.collabBring}
              </button>
            </div>
          </>
        )}

        {(state === "behind" || state === "ahead" || state === "synced") && (
          <>
            <div className="git-collab-msg">
              {state === "behind"
                ? g.collabBehindMsg(status.behind)
                : state === "ahead"
                  ? g.collabAheadMsg(status.ahead)
                  : g.collabSyncedMsg}
            </div>
            <div className="git-collab-actions">
              <button
                className={`git-collab-btn${state === "behind" ? " git-collab-primary" : ""}`}
                disabled={busy}
                onClick={bring}
              >
                {g.collabBring}
                {status.behind > 0 ? ` (${status.behind})` : ""}
              </button>
              <button
                className={`git-collab-btn${state === "ahead" ? " git-collab-primary" : ""}`}
                disabled={busy}
                onClick={send}
              >
                {g.collabSend}
                {status.ahead > 0 ? ` (${status.ahead})` : ""}
              </button>
            </div>
          </>
        )}
      </div>
    </GitSection>
  )
}

// ── Changes panel ─────────────────────────────────────────────────────────────

function ChangesPanel({
  vaultPath,
  status,
  onRefresh,
  reviewNote,
  onCompare,
}: {
  vaultPath: string
  status: GitStatus
  onRefresh: () => void
  reviewNote: ReviewNote | null
  onCompare: (c: ReviewComparison) => void
}) {
  const g = useT().git
  const [commitMsg, setCommitMsg] = useState("")
  const [committing, setCommitting] = useState(false)
  const [diffs, setDiffs] = useState<Record<string, string>>({})
  const [log, setLog] = useState<string[]>([])

  const git = useCallback((...args: string[]) => runGit(vaultPath, args), [vaultPath])

  const toggleDiff = useCallback(
    async (path: string, staged: boolean, orig?: string) => {
      const key = `${staged ? "s" : "u"}:${path}`
      if (key in diffs) {
        setDiffs((d) => {
          const n = { ...d }
          delete n[key]
          return n
        })
        return
      }
      try {
        const r = await runGit(
          vaultPath,
          staged
            ? ["diff", "--staged", "-M", "--", ...(orig ? [orig] : []), path]
            : ["diff", "--", path],
        )
        setDiffs((d) => ({ ...d, [key]: r.stdout || "(no diff)" }))
      } catch {
        setDiffs((d) => ({ ...d, [key]: "(error)" }))
      }
    },
    [vaultPath, diffs],
  )

  const stage = useCallback(
    async (p: string) => {
      try {
        await git("add", "--", p)
        onRefresh()
      } catch (e) {
        showToast(g.stageError(String(e)), "error")
      }
    },
    [git, onRefresh, g],
  )
  const unstage = useCallback(
    async (p: string, orig?: string) => {
      try {
        await git("restore", "--staged", "--", p, ...(orig ? [orig] : []))
        onRefresh()
      } catch (e) {
        showToast(g.unstageError(String(e)), "error")
      }
    },
    [git, onRefresh, g],
  )
  const stageAll = useCallback(async () => {
    try {
      await git("add", "-A")
      onRefresh()
    } catch (e) {
      showToast(g.stageError(String(e)), "error")
    }
  }, [git, onRefresh, g])
  const unstageAll = useCallback(async () => {
    try {
      await git("restore", "--staged", ".")
      onRefresh()
    } catch (e) {
      showToast(g.unstageError(String(e)), "error")
    }
  }, [git, onRefresh, g])

  const discard = useCallback(
    async (file: GitFile) => {
      const ok = await tauriConfirm(g.discardConfirm(file.path), {
        title: "Git",
        kind: "warning",
      }).catch(() => false)
      if (!ok) return
      try {
        if (file.x === "?" && file.y === "?") await git("clean", "-f", "--", file.path)
        else await git("restore", "--", file.path)
        onRefresh()
      } catch (e) {
        showToast(String(e), "error")
      }
    },
    [git, onRefresh, g],
  )

  const commit = useCallback(async () => {
    const msg = commitMsg.trim()
    if (!msg) return
    setCommitting(true)
    try {
      const r = await git("commit", "-m", msg)
      if (r.code !== 0) throw new Error(r.stderr || r.stdout)
      setCommitMsg("")
      showToast(g.commitSuccess, "success")
      if (log.length > 0) {
        const lr = await git("log", "--oneline", "-20")
        setLog(lr.code === 0 ? lr.stdout.split("\n").filter(Boolean) : [])
      }
      onRefresh()
    } catch (e) {
      showToast(g.commitError(String(e)), "error")
    } finally {
      setCommitting(false)
    }
  }, [git, commitMsg, onRefresh, log, g])

  const loadLog = useCallback(async () => {
    try {
      const r = await git("log", "--oneline", "-20")
      setLog(r.code === 0 ? r.stdout.split("\n").filter(Boolean) : [])
    } catch {
      setLog([])
    }
  }, [git])

  const total = status.staged.length + status.unstaged.length + status.untracked.length

  return (
    <div className="git-panel-body">
      {/* Guided collaboration (plain language) */}
      <CollabSection vaultPath={vaultPath} status={status} onRefresh={onRefresh} />

      {/* Status summary */}
      <div className="git-status-summary">
        {total === 0 ? (
          <span className="git-summary-clean">
            <Icon icon={Check} size={14} /> {g.summaryClean}
          </span>
        ) : (
          <>
            {status.staged.length > 0 && (
              <span className="git-summary-chip git-chip-staged">
                <Icon icon={ArrowUp} size={14} /> {g.summaryStaged(status.staged.length)}
              </span>
            )}
            {status.unstaged.length > 0 && (
              <span className="git-summary-chip git-chip-changed">
                <Icon icon={Circle} size={14} className="icon-filled" />{" "}
                {g.summaryModified(status.unstaged.length)}
              </span>
            )}
            {status.untracked.length > 0 && (
              <span className="git-summary-chip git-chip-untracked">
                ? {g.summaryNew(status.untracked.length)}
              </span>
            )}
          </>
        )}
      </div>

      {/* Commit area */}
      <div className="git-commit-area">
        <textarea
          className="git-commit-input"
          placeholder={g.commitPlaceholder}
          value={commitMsg}
          rows={3}
          onChange={(e) => setCommitMsg(e.target.value)}
          onKeyDown={(e) => {
            if ((e.ctrlKey || e.metaKey) && e.key === "Enter") commit()
          }}
        />
        <button
          className="git-commit-btn"
          disabled={!commitMsg.trim() || committing || status.staged.length === 0}
          onClick={commit}
        >
          {committing ? "…" : g.commit}
        </button>
      </div>

      {/* Staged */}
      {status.staged.length > 0 && (
        <GitSection
          title={g.staged}
          count={status.staged.length}
          headerAction={{
            label: <Icon icon={Minus} size={14} />,
            title: g.unstageAll,
            onClick: unstageAll,
          }}
        >
          {status.staged.map((f) => (
            <FileRow
              key={`s:${f.path}`}
              file={f}
              isStaged
              diff={diffs[`s:${f.path}`] ?? null}
              onUnstage={() => unstage(f.path, f.orig)}
              onToggleDiff={() => toggleDiff(f.path, true, f.orig)}
              stageTitle={g.stageOne}
              unstageTitle={g.unstageOne}
              discardTitle={g.discard}
            />
          ))}
        </GitSection>
      )}

      {/* Unstaged */}
      {status.unstaged.length > 0 && (
        <GitSection
          title={g.changes}
          count={status.unstaged.length}
          headerAction={{ label: "++", title: g.stageAll, onClick: stageAll }}
        >
          {status.unstaged.map((f) => (
            <FileRow
              key={`u:${f.path}`}
              file={f}
              isStaged={false}
              diff={diffs[`u:${f.path}`] ?? null}
              onStage={() => stage(f.path)}
              onDiscard={() => discard(f)}
              onToggleDiff={() => toggleDiff(f.path, false)}
              stageTitle={g.stageOne}
              unstageTitle={g.unstageOne}
              discardTitle={g.discard}
            />
          ))}
        </GitSection>
      )}

      {/* Untracked */}
      {status.untracked.length > 0 && (
        <GitSection
          title={g.untracked}
          count={status.untracked.length}
          headerAction={{ label: "++", title: g.stageAll, onClick: stageAll }}
        >
          {status.untracked.map((f) => (
            <FileRow
              key={`n:${f.path}`}
              file={f}
              isStaged={false}
              diff={diffs[`n:${f.path}`] ?? null}
              onStage={() => stage(f.path)}
              onDiscard={() => discard(f)}
              onToggleDiff={() => toggleDiff(f.path, false)}
              stageTitle={g.stageOne}
              unstageTitle={g.unstageOne}
              discardTitle={g.discard}
            />
          ))}
        </GitSection>
      )}

      {/* Remotes */}
      <RemotesSection vaultPath={vaultPath} />

      {/* Config */}
      <ConfigSection vaultPath={vaultPath} />

      {/* Stash */}
      <StashSection vaultPath={vaultPath} />

      {/* Review rounds */}
      <ReviewSection vaultPath={vaultPath} note={reviewNote} onCompare={onCompare} />

      {/* Recent commits */}
      <GitSection title={g.recentCommits} defaultOpen={false}>
        <div className="git-log-list">
          {log.length === 0 ? (
            <div className="git-log-empty">
              <button className="git-panel-header-btn" onClick={loadLog}>
                {g.loadCommits}
              </button>
            </div>
          ) : (
            log.map((entry, i) => {
              const si = entry.indexOf(" ")
              return (
                <div key={i} className="git-log-entry">
                  <span className="git-log-hash">{entry.slice(0, si)}</span>
                  <span className="git-log-msg">{entry.slice(si + 1)}</span>
                </div>
              )
            })
          )}
        </div>
      </GitSection>
    </div>
  )
}

// ── Main component ────────────────────────────────────────────────────────────

interface GitBarProps {
  vaultPath: string | null
  /**
   * Bumped by anyone who wants the panel opened from elsewhere (the Sync
   * settings send the user here). A counter rather than a boolean, so
   * asking twice in a row works.
   */
  openSignal?: number
  /** The open note, for "Compare with round N" (null: nothing open). */
  reviewNote?: ReviewNote | null
  /** Markdown with tracked changes to sanitized HTML, for the read-only comparison. */
  renderChangesHtml?: (markdown: string) => string
}

export default function GitBar({
  vaultPath,
  openSignal = 0,
  reviewNote = null,
  renderChangesHtml,
}: GitBarProps) {
  const g = useT().git

  const [status, setStatus] = useState<GitStatus | null>(null)
  const [loading, setLoading] = useState(false)
  const [notRepo, setNotRepo] = useState(false)
  const [gitMissing, setGitMissing] = useState(false)
  const [panelOpen, setPanelOpen] = useState(false)
  const [branchOpen, setBranchOpen] = useState(false)
  const [remoteOp, setRemoteOp] = useState<string | null>(null)
  const [comparison, setComparison] = useState<ReviewComparison | null>(null)

  const wrapRef = useRef<HTMLDivElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const [panelPos, setPanelPos] = useState({ top: 0, left: 0 })

  const git = useCallback(
    async (...args: string[]) => {
      if (!vaultPath) throw new Error("no vault")
      return runGit(vaultPath, args)
    },
    [vaultPath],
  )

  const refresh = useCallback(async () => {
    if (!vaultPath) return
    setLoading(true)
    try {
      setGitMissing(false)
      const r = await runGit(vaultPath, ["status", "--porcelain=v1", "-z", "-b"])
      if (isNotRepo(r)) {
        setNotRepo(true)
        setStatus(null)
        return
      }
      setNotRepo(false)
      if (r.code !== 0) {
        setStatus(null)
        showToast(g.statusError(r.stderr.trim() || `exit ${r.code}`), "error")
        return
      }
      setStatus(parseStatusZ(r.stdout))
    } catch {
      setGitMissing(true)
      setStatus(null)
    } finally {
      setLoading(false)
    }
  }, [vaultPath, g])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch on mount and on vault change; state is set after the await
    refresh()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vaultPath])

  const openPanel = useCallback(() => {
    if (!wrapRef.current) return
    const rect = wrapRef.current.getBoundingClientRect()
    setPanelPos({ top: rect.bottom, left: rect.left })
    setPanelOpen(true)
  }, [])

  useEffect(() => {
    if (openSignal > 0) openPanel()
  }, [openSignal, openPanel])

  useEffect(() => {
    if (!panelOpen) return
    const h = (e: MouseEvent) => {
      if (
        panelRef.current &&
        !panelRef.current.contains(e.target as Node) &&
        wrapRef.current &&
        !wrapRef.current.contains(e.target as Node)
      )
        setPanelOpen(false)
    }
    // Escape closes the panel like every other popover, and focus goes back to
    // the Git button. An inner control that handles Escape itself (the inline
    // remote editor) stops propagation first.
    const k = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return
      setPanelOpen(false)
      wrapRef.current?.querySelector<HTMLButtonElement>("button")?.focus()
    }
    document.addEventListener("mousedown", h)
    document.addEventListener("keydown", k)
    return () => {
      document.removeEventListener("mousedown", h)
      document.removeEventListener("keydown", k)
    }
  }, [panelOpen])

  const handleInit = useCallback(async () => {
    try {
      const r = await git("init")
      if (r.code !== 0) throw new Error(r.stderr)
      showToast(g.initSuccess, "success")
      refresh()
    } catch (e) {
      showToast(String(e), "error")
    }
  }, [git, refresh, g])

  const handleRemote = useCallback(
    async (op: "fetch" | "push" | "pull") => {
      setRemoteOp(op)
      try {
        const r = op === "pull" ? await pullWithMergeFallback(git) : await git(op)
        if (r.code !== 0) throw new Error(r.stderr || r.stdout)
        showToast(
          { fetch: g.fetchSuccess, push: g.pushSuccess, pull: g.pullSuccess }[op],
          "success",
        )
        refresh()
      } catch (e) {
        // A merge that stopped on a conflict stays in progress: show it.
        if (op === "pull") refresh()
        showToast(
          {
            fetch: g.fetchError(String(e)),
            push: g.pushError(String(e)),
            pull: g.pullError(String(e)),
          }[op],
          "error",
        )
      } finally {
        setRemoteOp(null)
      }
    },
    [git, refresh, g],
  )

  if (!vaultPath) {
    return (
      <div className="menu-item git-menu-item">
        <button className="menu-btn git-menu-disabled">
          <Icon icon={GitBranch} size={14} /> Git
        </button>
      </div>
    )
  }

  const total = status ? status.staged.length + status.unstaged.length + status.untracked.length : 0
  const branchLabel = loading
    ? "…"
    : gitMissing
      ? "git?"
      : notRepo
        ? "no repo"
        : status?.branch || "N/A"

  return (
    <div className="menu-item git-menu-item" ref={wrapRef}>
      {/* Menu button */}
      <button
        className={`menu-btn${panelOpen ? " open" : ""}`}
        onMouseDown={(e) => {
          e.preventDefault()
          if (panelOpen) setPanelOpen(false)
          else openPanel()
        }}
      >
        <span className="git-branch-icon" aria-hidden="true">
          <Icon icon={GitBranch} size={14} />
        </span>
        <span className="git-branch-name">{branchLabel}</span>
        {(status?.ahead ?? 0) > 0 && (
          <span className="git-pill git-pill-ahead">
            <Icon icon={ArrowUp} size={14} />
            {status!.ahead}
          </span>
        )}
        {(status?.behind ?? 0) > 0 && (
          <span className="git-pill git-pill-behind">
            <Icon icon={ArrowDown} size={14} />
            {status!.behind}
          </span>
        )}
        {status && status.staged.length > 0 && (
          <span className="git-pill git-pill-staged">
            <Icon icon={Circle} size={14} className="icon-filled" />
            {status.staged.length}
          </span>
        )}
        {status && total - status.staged.length > 0 && (
          <span className="git-pill git-pill-changed">
            <Icon icon={Circle} size={14} className="icon-filled" />
            {total - status.staged.length}
          </span>
        )}
      </button>

      {/* Branch switch chevron */}
      {status && !notRepo && (
        <button
          className="git-branch-chevron"
          title={g.switchBranch}
          aria-label={g.switchBranch}
          onMouseDown={(e) => {
            e.preventDefault()
            setBranchOpen((o) => !o)
          }}
        >
          <Icon icon={ChevronDown} size={14} />
        </button>
      )}

      {/* Branch dropdown */}
      {branchOpen && status && vaultPath && (
        <BranchDropdown
          vaultPath={vaultPath}
          currentBranch={status.branch}
          onClose={() => setBranchOpen(false)}
          onRefresh={refresh}
        />
      )}

      {/* Floating panel */}
      {panelOpen && vaultPath && (
        <div
          className="git-panel-overlay"
          ref={panelRef}
          style={{ top: panelPos.top, left: panelPos.left }}
        >
          {gitMissing ? (
            <div className="git-empty-state">
              <div className="git-empty-icon" aria-hidden="true">
                <Icon icon={GitBranch} size={16} />
              </div>
              <div className="git-empty-title">{g.gitNotFoundTitle}</div>
              <div className="git-empty-desc">{g.gitNotFoundHint}</div>
            </div>
          ) : notRepo ? (
            <div className="git-empty-state">
              <div className="git-empty-icon" aria-hidden="true">
                <Icon icon={Folder} size={16} />
              </div>
              <div className="git-empty-title">{g.notRepo}</div>
              <div className="git-empty-desc">{g.notRepoHint}</div>
              <button className="git-empty-btn" onClick={handleInit}>
                {loading ? "…" : g.initGitRepo}
              </button>
              <button
                className={`git-panel-header-btn git-panel-refresh git-panel-refresh-below${loading ? " git-spin" : ""}`}
                title={g.refresh}
                disabled={loading}
                onClick={refresh}
              >
                <Icon icon={RefreshCw} size={14} /> {g.recheckRepo}
              </button>
            </div>
          ) : (
            <>
              {/* Toolbar: remote ops + refresh */}
              <div className="git-panel-header">
                <button
                  className={`git-panel-header-btn${remoteOp === "fetch" ? " git-op-loading" : ""}`}
                  disabled={!!remoteOp}
                  onClick={() => handleRemote("fetch")}
                >
                  <Icon icon={RefreshCw} size={14} /> {g.fetch}
                </button>
                <button
                  className={`git-panel-header-btn${remoteOp === "push" ? " git-op-loading" : ""}`}
                  disabled={!!remoteOp}
                  onClick={() => handleRemote("push")}
                >
                  <Icon icon={ArrowUp} size={14} /> {g.push}
                  {status?.ahead ? ` (${status.ahead})` : ""}
                </button>
                <button
                  className={`git-panel-header-btn${remoteOp === "pull" ? " git-op-loading" : ""}`}
                  disabled={!!remoteOp}
                  onClick={() => handleRemote("pull")}
                >
                  <Icon icon={ArrowDown} size={14} /> {g.pull}
                  {status?.behind ? ` (${status.behind})` : ""}
                </button>
                <button
                  className={`git-panel-header-btn git-panel-refresh${loading ? " git-spin" : ""}`}
                  title={g.refresh}
                  disabled={loading}
                  onClick={refresh}
                  aria-label={g.refresh}
                >
                  <Icon icon={RefreshCw} size={14} />
                </button>
              </div>

              {/* Upstream info */}
              {status?.upstream && (
                <div className="git-upstream-row">
                  <span className="git-upstream-label">upstream</span>
                  <span className="git-upstream-value">{status.upstream}</span>
                </div>
              )}

              {status && (
                <ChangesPanel
                  vaultPath={vaultPath}
                  status={status}
                  onRefresh={refresh}
                  reviewNote={reviewNote}
                  onCompare={(c) => {
                    setComparison(c)
                    setPanelOpen(false)
                  }}
                />
              )}
            </>
          )}
        </div>
      )}
      {comparison && renderChangesHtml && (
        <ReviewCompareDialog
          comparison={comparison}
          renderHtml={renderChangesHtml}
          onClose={() => setComparison(null)}
        />
      )}
    </div>
  )
}
