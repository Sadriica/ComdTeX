import { useEffect, useState } from "react"
import PanelHeader from "./PanelHeader"
import { useT } from "./i18n"
import { Icon, Link2, RefreshCw } from "./icons"
import { renderEmptyMessage } from "./emptyStateMessage"
import { displayBasename } from "./pathUtils"
import type { PanelRow } from "./councilSync/engine"
import type { CouncilController } from "./councilSync/useCouncilSync"
import { withoutSyncKeys } from "./councilSync/noteFile"
import type { NoteConflict, PendingDeletion } from "./councilSync/types"

interface CouncilPanelProps {
  council: CouncilController
  onOpenFile: (relativePath: string) => void
  onOpenSettings: () => void
  readNote: (relativePath: string) => Promise<string>
}

/**
 * Council panel: first what needs a decision (a note changed on both sides, a
 * deletion to confirm), then every note in the synced folders with its state.
 * Nothing here acts on its own: each choice is a button the person presses.
 */
export default function CouncilPanel({
  council,
  onOpenFile,
  onOpenSettings,
  readNote,
}: CouncilPanelProps) {
  const t = useT()
  const s = t.councilSync
  const p = s.panel

  if (!council.connected || council.config.folders.length === 0) {
    return (
      <div className="council-panel">
        <PanelHeader title={p.title} />
        <div className="panel-empty-rich">
          <div className="panel-empty-icon" aria-hidden="true">
            <Icon icon={Link2} size={16} />
          </div>
          <p className="panel-empty-message">
            {renderEmptyMessage(council.connected ? s.noFolders : p.notConnected)}
          </p>
          <div className="cloud-sync-empty-actions">
            <button onClick={onOpenSettings}>{p.openSettings}</button>
          </div>
        </div>
      </div>
    )
  }

  const decisions = council.conflicts.length + council.deletions.length
  return (
    <div className="council-panel" data-testid="council-panel">
      <PanelHeader title={p.title} count={council.rows.length || undefined}>
        <button
          className="panel-header-btn"
          title={s.syncNow}
          aria-label={s.syncNow}
          disabled={council.running}
          onClick={() => void council.runSync("manual")}
        >
          <Icon icon={RefreshCw} size={14} />
        </button>
      </PanelHeader>

      {decisions > 0 && (
        <section aria-label={p.decide} className="council-decisions">
          <h3 className="council-heading">{p.decide}</h3>
          <ul className="council-list">
            {council.conflicts.map((c) => (
              <ConflictCard key={c.id} conflict={c} council={council} readNote={readNote} />
            ))}
            {council.deletions.map((d) => (
              <DeletionCard key={d.id} deletion={d} council={council} />
            ))}
          </ul>
        </section>
      )}

      <section aria-label={p.notes}>
        <h3 className="council-heading">{p.notes}</h3>
        {council.rows.length === 0 ? (
          <p className="council-empty">{p.noNotes}</p>
        ) : (
          <ul className="council-list council-notes">
            {council.rows.map((r) => (
              <NoteRow key={r.path} row={r} onOpen={onOpenFile} />
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}

function NoteRow({ row, onOpen }: { row: PanelRow; onOpen: (path: string) => void }) {
  const p = useT().councilSync.panel
  const missing = row.status === "deletion"
  return (
    <li className="council-note" data-status={row.status}>
      <button
        className="council-note-open"
        disabled={missing}
        title={missing ? row.path : `${p.open}: ${row.path}`}
        onClick={() => onOpen(row.path)}
      >
        <span className="council-note-title">{row.title || displayBasename(row.path)}</span>
        <span className="council-note-path">{row.path}</span>
      </button>
      <span className="council-chip" data-status={row.status}>
        {p.status[row.status]}
      </span>
    </li>
  )
}

function ConflictCard({
  conflict,
  council,
  readNote,
}: {
  conflict: NoteConflict
  council: CouncilController
  readNote: (path: string) => Promise<string>
}) {
  const p = useT().councilSync.panel
  const [mine, setMine] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    let cancelled = false
    readNote(conflict.path)
      .then((text) => !cancelled && setMine(withoutSyncKeys(text)))
      .catch(() => !cancelled && setMine(""))
    return () => {
      cancelled = true
    }
  }, [conflict.path, readNote])
  const choose = async (choice: "mine" | "council" | "both") => {
    setBusy(true)
    try {
      await council.resolveConflict(conflict.id, choice)
    } finally {
      setBusy(false)
    }
  }
  return (
    <li className="council-card" data-kind="conflict" data-testid="council-conflict">
      <div className="council-card-title">{p.conflictTitle(conflict.title)}</div>
      <p className="council-card-body">{p.conflictBody}</p>
      <div className="council-compare">
        <div>
          <div className="council-compare-label">{p.yourVersion}</div>
          <pre className="council-compare-text">{mine ?? ""}</pre>
        </div>
        <div>
          <div className="council-compare-label">{p.councilVersion}</div>
          <pre className="council-compare-text">{conflict.remote.content}</pre>
        </div>
      </div>
      <div className="council-actions">
        <button disabled={busy} title={p.mineHint} onClick={() => void choose("mine")}>
          {p.mine}
        </button>
        <button disabled={busy} title={p.councilHint} onClick={() => void choose("council")}>
          {p.council}
        </button>
        <button disabled={busy} title={p.bothHint} onClick={() => void choose("both")}>
          {p.both}
        </button>
      </div>
    </li>
  )
}

function DeletionCard({
  deletion,
  council,
}: {
  deletion: PendingDeletion
  council: CouncilController
}) {
  const p = useT().councilSync.panel
  const local = deletion.origin === "local"
  return (
    <li className="council-card" data-kind="deletion" data-testid="council-deletion">
      <div className="council-card-title">
        {local ? p.deletionLocal(deletion.title) : p.deletionRemote(deletion.title)}
      </div>
      <div className="council-actions">
        <button onClick={() => void council.resolveDeletion(deletion.id, "confirm")}>
          {local ? p.deleteInCouncil : p.deleteFile}
        </button>
        <button onClick={() => void council.resolveDeletion(deletion.id, "keep")}>
          {local ? p.keepInCouncil : p.keepFile}
        </button>
      </div>
    </li>
  )
}
