import { useEffect, useState } from "react"
import { useT } from "./i18n"
import { Icon, X } from "./icons"
import { showToast } from "./toastService"
import { outcomeText, type CouncilController } from "./councilSync/useCouncilSync"

interface CouncilSetupProps {
  council: CouncilController
  vaultPath: string | null
  /** Folders at the top of the vault, offered as suggestions. */
  folderSuggestions: string[]
}

/**
 * Settings > Council: connect with a personal access token, choose the folders
 * that sync, and see where the sync stands. The token goes to the OS keychain
 * and is never shown again once saved.
 */
export default function CouncilSetup({ council, vaultPath, folderSuggestions }: CouncilSetupProps) {
  const t = useT()
  const s = t.councilSync
  const g = t.gitSync
  const [token, setToken] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [folder, setFolder] = useState("")
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000)
    return () => clearInterval(timer)
  }, [])

  if (!vaultPath) return null
  const { config } = council

  const connect = async () => {
    setBusy(true)
    setError(null)
    const r = await council.connect(token)
    setBusy(false)
    if (r.ok) {
      setToken("")
      showToast(s.connectedToast, "success")
      return
    }
    const e = s.connectError
    setError(
      r.reason === "scope"
        ? e.scope(r.message ?? "")
        : r.reason === "error"
          ? e.error(r.message ?? "")
          : e[r.reason],
    )
  }

  const addFolder = (raw: string) => {
    const name = raw
      .trim()
      .replace(/\\/g, "/")
      .replace(/^\/+|\/+$/g, "")
    if (name.split("/").some((seg) => seg === ".." || seg.startsWith("."))) return
    if (config.folders.includes(name)) return
    // The whole vault already covers every folder, and the other way round.
    const folders = name === "" ? [""] : [...config.folders.filter((f) => f !== ""), name]
    const intake =
      config.intakeFolder === "Council/Inbox" && name && name !== "Council"
        ? `${name}/Inbox`
        : config.intakeFolder
    council.updateConfig({ folders, intakeFolder: intake })
    setFolder("")
  }

  const when =
    council.lastAt === null
      ? null
      : now - council.lastAt < 60_000
        ? g.justNow
        : g.minutesAgo(Math.floor((now - council.lastAt) / 60_000))
  const stopped =
    council.outcome && ["unauthorized", "scope", "error"].includes(council.outcome.kind)

  return (
    <div className="council-setup" data-testid="council-setup">
      <p className="setting-hint">{s.intro}</p>
      <p className="setting-hint">{s.privacy}</p>

      <div className="setting-section-title">{s.connectTitle}</div>
      {!council.connected ? (
        <>
          <p className="setting-hint">{s.tokenHint}</p>
          <div className="council-token-row">
            <input
              className="council-token"
              type="password"
              autoComplete="off"
              spellCheck={false}
              aria-label={s.tokenLabel}
              placeholder={s.tokenPlaceholder}
              value={token}
              onChange={(e) => setToken(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && token.trim() && !busy) void connect()
              }}
            />
            <button
              className="setting-btn primary"
              disabled={busy || !token.trim()}
              onClick={() => void connect()}
            >
              {busy ? s.checking : s.connect}
            </button>
          </div>
          {error && (
            <p className="setting-warn" role="alert">
              {error}
            </p>
          )}
        </>
      ) : (
        <div className="setting-row">
          <span>{s.connected}</span>
          <button
            className="setting-btn"
            onClick={() =>
              void council.disconnect().then(() => showToast(s.disconnectedToast, "info"))
            }
          >
            {s.disconnect}
          </button>
        </div>
      )}
      <p className="setting-hint">
        {council.keychain === false ? s.keychainNo : s.keychainYes}
        {council.connected && ` ${s.disconnectHint}`}
      </p>

      {council.connected && (
        <>
          <div className="setting-section-title">{s.foldersTitle}</div>
          <p className="setting-hint">{s.foldersHint}</p>
          {config.folders.length === 0 ? (
            <p className="setting-hint" data-testid="council-no-folders">
              {s.noFolders}
            </p>
          ) : (
            <ul className="council-folders">
              {config.folders.map((f) => (
                <li key={f || "(vault)"}>
                  <span className="council-folder-name">{f === "" ? s.wholeVault : f}</span>
                  <button
                    className="council-folder-remove"
                    aria-label={s.removeFolder(f === "" ? s.wholeVault : f)}
                    title={s.removeFolder(f === "" ? s.wholeVault : f)}
                    onClick={() =>
                      council.updateConfig({ folders: config.folders.filter((x) => x !== f) })
                    }
                  >
                    <Icon icon={X} size={14} />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="council-token-row">
            <input
              className="council-token council-folder-input"
              type="text"
              list="council-folder-suggestions"
              aria-label={s.addFolder}
              placeholder={s.folderPlaceholder}
              value={folder}
              onChange={(e) => setFolder(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && folder.trim()) addFolder(folder)
              }}
            />
            <datalist id="council-folder-suggestions">
              {folderSuggestions.map((f) => (
                <option key={f} value={f} />
              ))}
            </datalist>
            <button
              className="setting-btn"
              disabled={!folder.trim()}
              onClick={() => addFolder(folder)}
            >
              {s.addFolder}
            </button>
          </div>
          <div className="council-quick">
            {!config.folders.includes("Council") && !config.folders.includes("") && (
              <button className="setting-btn" onClick={() => addFolder("Council")}>
                {s.useCouncilFolder}
              </button>
            )}
            {!config.folders.includes("") && (
              <button className="setting-btn" onClick={() => addFolder("")}>
                {s.wholeVault}
              </button>
            )}
          </div>
          <p className="setting-hint">{s.privateNote}</p>

          <label className="setting-row" data-setting="councilIntake">
            <span>
              {s.intakeLabel}
              <span className="setting-help">: {s.intakeHint}</span>
            </span>
            <input
              className="council-token council-intake"
              type="text"
              value={config.intakeFolder}
              onChange={(e) => council.updateConfig({ intakeFolder: e.target.value })}
            />
          </label>

          <div className="setting-section-title">{s.title}</div>
          <div className="setting-row">
            <span className="sync-setup-last">
              {when ? s.lastSync(when) : s.neverSynced}
              {council.outcome && (
                <span className={stopped ? "sync-setup-outcome bad" : "sync-setup-outcome"}>
                  {" "}
                  {outcomeText(council.outcome, s)}
                </span>
              )}
            </span>
            <button
              className="setting-btn"
              disabled={council.running || config.folders.length === 0}
              onClick={() => void council.runSync("manual")}
            >
              {council.running ? s.syncing : s.syncNow}
            </button>
          </div>
          <label className="setting-row" data-setting="councilAuto">
            <span>
              {s.auto}
              <span className="setting-help">: {s.autoHint}</span>
            </span>
            <input
              type="checkbox"
              checked={config.auto}
              onChange={() => council.updateConfig({ auto: !config.auto })}
            />
          </label>
          <p className="setting-hint">{s.attachmentsNote}</p>
          <p className="setting-hint">{s.exportNote}</p>
        </>
      )}

      <details className="council-advanced">
        <summary>{s.advanced}</summary>
        <label className="setting-row" data-setting="councilHost">
          <span>
            {s.host}
            <span className="setting-help">: {s.hostHint}</span>
          </span>
          <input
            className="council-token council-intake"
            type="text"
            spellCheck={false}
            value={config.apiHost}
            onChange={(e) => council.updateConfig({ apiHost: e.target.value.trim() })}
          />
        </label>
      </details>
    </div>
  )
}
