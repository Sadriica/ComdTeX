import {
  lazy,
  useCallback,
  useDeferredValue,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react"
import type { CSSProperties } from "react"
import { isDocExt } from "./docExts"
import type { BeforeMount, OnMount } from "@monaco-editor/react"
import type * as monaco from "monaco-editor"
import type { VimAdapterInstance } from "monaco-vim"
import { save, confirm as tauriConfirm } from "@tauri-apps/plugin-dialog"
import { readTextFile, exists, mkdir, copyFile, writeFile, readDir } from "@tauri-apps/plugin-fs"
import { Command } from "@tauri-apps/plugin-shell"
import { runGit } from "./gitApi"
import { PhysicalPosition, PhysicalSize } from "@tauri-apps/api/dpi"
import { getCurrentWindow } from "@tauri-apps/api/window"
import { openPath, openUrl } from "@tauri-apps/plugin-opener"
import { renderMarkdown } from "./renderer"
import {
  buildMermaidConfig,
  mermaidThemeKey,
  setActiveMermaidConfig,
  type MermaidThemeName,
} from "./mermaidConfig"
import type { CmdKAnchor } from "./CmdKEdit"
import { setupDisplayMathPreview } from "./useDisplayMathPreview"
import {
  setupMonaco,
  setupEditorCommands,
  setupContentLinter,
  setupMathHover,
  setupCommentDecorations,
  setupKeepMarkDecorations,
  updateVaultFiles,
  updateLabelIndex,
  setCompletionCsvResolver,
  setCompletionCurrentFile,
  setCompletionKatexMacros,
  updateBibSuggestions,
  updateBibHoverEntries,
  updateUserSnippets,
  enableVimMode,
  applyTypewriterMode,
  updateMacroCompletions,
  type CommentDecorationsHandle,
  type CommentMarker,
  type KeepMarkDecorationsHandle,
} from "./monacoSetup"
import { configureEditorNavigation } from "./editorNavigation"
import {
  registerCriticActions,
  setupCriticDecorations,
  type CriticDecorationsHandle,
} from "./criticEditor"
import { monacoThemeName, refreshMonacoThemes, setupMonacoTheming } from "./monacoThemes"
import {
  loadComments,
  addComment as addCommentToVault,
  updateComment as updateCommentInVault,
  deleteComment as deleteCommentInVault,
  generateCommentId,
  isCommentInSync,
  makeLineSnippet,
  toAbsolutePath as commentToAbsolute,
  toRelativePath as commentToRelative,
  type Comment,
} from "./comments"
import { lintFileSummary, type LintContext, type LintSummary } from "./contentLinter"
import { LintVaultIndex } from "./lintVault"
import { bibStubFor, setCodeActionHost } from "./codeActions"
import {
  onDictionaryReady,
  preloadDictionary,
  resolveSpellLang,
  type SpellLang,
} from "./spellcheck"
import { useVault } from "./useVault"
import { useExportActions } from "./useExportActions"
import type { SyncTexBundle } from "./exportActions"
import { parseSyncTex, forwardSync } from "./synctex"
import { nearestTexLine } from "./texLineMap"
import { useSettings } from "./useSettings"
import { buildStack, DEFAULT_EDITOR_STACK } from "./fontChoices"
import { useFontOverrides } from "./useFontOverrides"
import type { Settings } from "./useSettings"
import { AiSessionProvider } from "./useAiSession"
import { useFocusTimer } from "./useFocusTimer"
import { useSearchReplaceState } from "./useSearchReplaceState"
import { LanguageContext, LANGS, useT } from "./i18n"
import { Icon, X } from "./icons"
import {
  getFileNameSet,
  flatFiles,
  findByName,
  findByVaultRelPath,
  matchesVaultRelPath,
} from "./wikilinks"
import { findVaultFile, type ResolvableFile } from "./vaultResolve"
import { syncPosture } from "./syncPosture"
import {
  pathJoin,
  pathDirname,
  pathBasename,
  displayBasename,
  suggestedSavePath,
} from "./pathUtils"
import type { FileNode } from "./types"
import { writeTextFileAtomic } from "./atomicWrite"
import TitleBar from "./TitleBar"
import MenuBar from "./MenuBar"
import type { MenuDef, MenuEntry } from "./MenuBar"
import Toolbar from "./Toolbar"
import TabBar from "./TabBar"
import FileTree, { type TreeCreateRequest, type TreeRevealRequest } from "./FileTree"
import TextPromptModal, { type TextPromptRequest } from "./TextPromptModal"
import {
  displayDestination,
  nameProblemText,
  relativeFolder,
  targetFolder,
  validateName,
} from "./fileNaming"
import SearchPanel from "./SearchPanel"
import OutlinePanel from "./OutlinePanel"
import { reorderSection } from "./outlineReorder"
import BacklinksPanel from "./BacklinksPanel"
import Resizer from "./Resizer"
import Breadcrumb from "./Breadcrumb"
import TagPanel from "./TagPanel"
import LabelsPanel from "./LabelsPanel"
import KeepPanel from "./KeepPanel"
import CouncilPanel from "./CouncilPanel"
import { useCouncilSync } from "./councilSync/useCouncilSync"
import { tauriVaultFs } from "./councilSync/tauriFs"
import DocumentLabPanel from "./DocumentLabPanel"
import FrontmatterPanel from "./FrontmatterPanel"
import StatusBar from "./StatusBar"
import { isInMath } from "./completion/triggers"
import CommandPalette from "./CommandPalette"
import type { PaletteCommand, PaletteMode } from "./CommandPalette"
import { computeCursorContext } from "./cursorContext"
import { citationInsertEdit } from "./paletteSources"
import { registerPaletteKeys } from "./paletteKeys"
import type { StructuralLabel } from "./structuralLabels"
import { buildPaletteCommands } from "./commands"
import { buildMenus, type EditorActionId } from "./menus"
import { insertSnippet } from "./editorInsert"
import ToastContainer from "./Toast"
import { previewLangTag, setUiLanguage } from "./docLang"
import { parseMacros, MACROS_FILENAME, macrosTemplate, type KatexMacros } from "./macros"
import { parseBibtex, BIBTEX_FILENAME } from "./bibtex"
import type { BibEntry } from "./bibtex"
import type { LatexDiagnostic } from "./latexErrors"
import LatexErrorModal from "./LatexErrorModal"
import { extractFrontmatter } from "./frontmatter"
import { checkDependencies, type DepStatus } from "./checkDeps"
import DepsWarning, { type DepName } from "./DepsWarning"
import {
  findCloudFolders,
  findConflicts,
  isPathInside,
  type CloudSyncInfo,
  type ConflictEntry,
} from "./cloudSync"
import CloudSyncPanel from "./CloudSyncPanel"
import { useVaultSync } from "./useVaultSync"
import { useSyncStatus } from "./syncStatusStore"
import CloudSyncBanner from "./CloudSyncBanner"
import TableEditor from "./TableEditor"
import { checkForUpdate, downloadAndInstallUpdate } from "./useUpdater"
import type { UpdateInfo } from "./useUpdater"
import { sanitizeRenderedHtml } from "./sanitizeRenderedHtml"
import { commitPreview } from "./previewMorph"
import { handleGlobalShortcut, modalBlocksShortcut } from "./appShortcuts"
import { useTouchpadGestures } from "./useTouchpadGestures"
import ErrorBoundary, { LazyRegion } from "./ErrorBoundary"
import WelcomeScreen from "./WelcomeScreen"
import {
  buildSearchRegExp,
  replaceMatchAt,
  replaceMatches,
  type SearchReplaceOptions,
  type SearchReplaceTarget,
} from "./searchReplace"
import { toEditorContent, toDiskContent } from "./cmdxFormat"
import { resolveTransclusions } from "./transclusion"
import { LabelScanner, createDefaultLabelBackend } from "./labelScanner"
import { showToast } from "./toastService"
import ClosedTabsPopup from "./ClosedTabsPopup"
import BookmarksPopup from "./BookmarksPopup"
import OnboardingTour from "./OnboardingTour"
import {
  processTemplateVariables,
  parameterizeDocument,
  saveCustomTemplate,
  loadCustomTemplates,
  TEMPLATES,
  templateBody,
} from "./templates"
import {
  setFlowchartSvg,
  setFlowchartThemeKey,
  setExcalidrawSvg,
  getExcalidrawSvg,
  setExcalidrawPlaceholderText,
} from "./environments"
import { STORAGE_KEYS } from "./storageKeys"
import { saveViewState, restoreViewState, readLegacyCursor } from "./editorViewState"
import {
  findSpecialBlockStarts,
  findTaskLineToToggle,
  findTableBlock,
  normalizeTableBlock,
  splitIntoSections,
  sectionSlug,
} from "./markdownEditing"
import { minimalEdit } from "./textDiff"
import { findGaps, gapAtOffset, gapContext, cleanGapCompletion } from "./aiGaps"
import { isAiReady, sendInlineEdit, setAiVaultDir } from "./ai/aiProvider"
import { formatClock } from "./pomodoro"
import { useFolderRules } from "./useFolderRules"
import FolderRulesModal from "./FolderRulesModal"
import {
  applyFilenamePattern,
  applyFolderFrontmatter,
  isGeneratedFile,
  type FolderRules,
} from "./folderRules"
import { runGenerator, type SourceFile, type TaskItem } from "./generators"
import { noFileContent } from "./welcome"
import "./styles/index.css"

const RECENT_KEY = STORAGE_KEYS.RECENT_FILES
const BOOKMARKS_KEY = STORAGE_KEYS.BOOKMARKS
const MAX_RECENT = 10
/** Block types collapsed automatically the first time a file is opened. */
const AUTO_FOLD_BLOCKS = ["excalidraw"] as const

/** `20260728-094512`: a filename-safe local timestamp for generated assets. */
function timestampSlug(): string {
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, "0")
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`
}

/**
 * Markdown files under `root` (recursively when `recursive`), as generator input.
 *
 * Skips dotfiles and dot-directories so the rules file, comment store and any VCS
 * metadata never end up in a generated index.
 */
async function collectSourceFiles(root: string, recursive: boolean): Promise<SourceFile[]> {
  const out: SourceFile[] = []
  const walk = async (dir: string) => {
    let entries
    try {
      entries = await readDir(dir)
    } catch {
      return
    }
    for (const entry of entries) {
      if (!entry.name || entry.name.startsWith(".")) continue
      const full = await pathJoin(dir, entry.name)
      if (entry.isDirectory) {
        if (recursive) await walk(full)
      } else if (/\.(md|tex)$/i.test(entry.name)) {
        try {
          out.push({ path: full, content: await readTextFile(full) })
        } catch {
          /* unreadable */
        }
      }
    }
  }
  await walk(root)
  return out
}

/** Character offsets in a Monaco model → the equivalent line/column range. */
function monacoRange(model: monaco.editor.ITextModel, start: number, end: number): monaco.IRange {
  const from = model.getPositionAt(start)
  const to = model.getPositionAt(end)
  return {
    startLineNumber: from.lineNumber,
    startColumn: from.column,
    endLineNumber: to.lineNumber,
    endColumn: to.column,
  }
}
export type SidebarMode =
  | "files"
  | "search"
  | "searchReplace"
  | "outline"
  | "backlinks"
  | "tags"
  | "labels"
  | "keep"
  | "quality"
  | "properties"
  | "graph"
  | "todo"
  | "equations"
  | "environments"
  | "stats"
  | "help"
  | "symbols"
  | "pdfPreview"
  | "comments"
  | "cloudSync"
  | "council"
  | "focusTimer"
  | "ai"

function loadRecentFiles(): string[] {
  try {
    return JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]")
  } catch {
    return []
  }
}

function saveRecentFiles(paths: string[]) {
  localStorage.setItem(RECENT_KEY, JSON.stringify(paths))
}

function loadBookmarks(): Record<number, number> {
  try {
    return JSON.parse(localStorage.getItem(BOOKMARKS_KEY) ?? "{}")
  } catch {
    return {}
  }
}

function saveBookmarks(bookmarks: Record<number, number>) {
  localStorage.setItem(BOOKMARKS_KEY, JSON.stringify(bookmarks))
}

function escapeHoverText(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
}

function renderErrorHtml(error: unknown): string {
  const msg = (error instanceof Error ? error.message : String(error))
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
  return `<pre style="color:red;padding:1rem">Error al renderizar: ${msg}</pre>`
}

/** The longest closing the app waits for a final git sync. */
const CLOSE_SYNC_MS = 10_000

function currentTauriWindow() {
  try {
    return getCurrentWindow()
  } catch {
    return null
  }
}

// Tauri's unlisten functions are async and throw (as a rejected promise) when
// the event plugin internals are missing, e.g. a partial runtime stub in a plain
// browser or an e2e run. Tearing a listener down must never surface as an
// unhandled rejection, so this swallows both sync and async failures.
function safeUnlisten(fn: (() => void) | undefined) {
  if (!fn) return
  try {
    const result: unknown = fn()
    if (result instanceof Promise) result.catch(() => {})
  } catch {
    /* nothing left to unregister */
  }
}

const BIB_TEMPLATE = `% references.bib: BibTeX references for ComdTeX
% Cite with [@key] in your markdown, e.g. [@knuth84]

@book{knuth84,
  author    = {Knuth, Donald E.},
  title     = {The TeXbook},
  year      = {1984},
  publisher = {Addison-Wesley},
}
`

const SIDEBAR_MIN = 150
const SIDEBAR_MAX = 450
const EDITOR_MIN = 280
const GitBar = lazy(() => import("./GitBar"))
const HelpPanel = lazy(() => import("./HelpPanel"))
const SymbolPickerPanel = lazy(() => import("./SymbolPickerPanel"))
const GraphPanel = lazy(() => import("./GraphPanel"))
const TodoPanel = lazy(() => import("./TodoPanel"))
const EquationsPanel = lazy(() => import("./EquationsPanel"))
const EnvironmentsPanel = lazy(() => import("./EnvironmentsPanel"))
const VaultStatsPanel = lazy(() => import("./VaultStatsPanel"))
const FocusTimerPanel = lazy(() => import("./FocusTimerPanel"))
const CitationManager = lazy(() => import("./CitationManager"))
const ExcalidrawModal = lazy(() => import("./ExcalidrawModal"))
const CommentsPanel = lazy(() => import("./CommentsPanel"))
const AiPanel = lazy(() => import("./AiPanel"))
const CmdKEdit = lazy(() => import("./CmdKEdit"))
const SettingsModal = lazy(() => import("./SettingsModal"))
const HelpModal = lazy(() => import("./HelpModal"))
const CloneVaultModal = lazy(() => import("./CloneVaultModal"))
const TemplateModal = lazy(() => import("./TemplateModal"))
const SearchReplacePanel = lazy(() => import("./SearchReplacePanel"))
const UpdateChecker = lazy(() => import("./UpdateChecker"))
const PdfPreviewPanel = lazy(() => import("./PdfPreviewPanel"))

// Singleton mermaid loader: `import("mermaid")` is a multi-hundred-KB chunk
// (ELK, Mermaid's default layout, is a further lazy chunk fetched on first use);
// cache the resolved module so the per-keystroke re-render path doesn't redo
// the import. `initialize()` is re-run only when the design-token palette
// changed (theme switch), see `getMermaid`.
type MermaidModule = {
  render: (id: string, src: string) => Promise<{ svg: string }>
  initialize: (cfg: unknown) => void
}
let _mermaidPromise: Promise<MermaidModule> | null = null
let _mermaidInitKey = ""
function mermaidThemeName(theme: string): MermaidThemeName {
  return theme === "vs" ? "light" : theme === "hc-black" ? "hc" : "dark"
}
function getMermaid(themeEl: Element | null, theme: string): Promise<MermaidModule> {
  _mermaidPromise ??= import("mermaid").then((mod) => (mod as { default: MermaidModule }).default)
  return _mermaidPromise.then((m) => {
    const cfg = buildMermaidConfig(themeEl, mermaidThemeName(theme))
    const key = mermaidThemeKey(cfg)
    if (key !== _mermaidInitKey) {
      m.initialize(cfg)
      setActiveMermaidConfig(cfg)
      _mermaidInitKey = key
    }
    return m
  })
}
// Monaco (about 3.6 MB) is only fetched when an editor mounts, so the welcome
// screen never pays for it. A returning user (a vault is remembered) will mount
// the editor right after startup, so start the fetch at module load instead of
// waiting for the React tree to reach the lazy boundary.
let monacoPromise: Promise<{ default: typeof import("@monaco-editor/react").default }> | null = null
function loadMonacoEditor() {
  monacoPromise ??= (async () => {
    const react = import("@monaco-editor/react")
    await import("./monacoRuntime")
    return { default: (await react).default }
  })()
  return monacoPromise
}
const MonacoEditor = lazy(loadMonacoEditor)
try {
  if (localStorage.getItem(STORAGE_KEYS.VAULT_PATH)) void loadMonacoEditor()
} catch {
  /* storage unavailable: the lazy boundary loads it on demand */
}

export default function App() {
  const { settings, update: updateSettings } = useSettings()
  // The words a document prints ("Theorem 2", "References") follow the
  // interface language unless the document names its own. Set during render,
  // before any child renders the preview, so the first paint is already right.
  setUiLanguage(settings.language)
  return (
    <LanguageContext.Provider value={LANGS[settings.language]}>
      <ErrorBoundary>
        {/* AiSessionProvider owns the AI chat state and renders AppContent as a
            stable child, so a streamed token only re-renders the AiPanel (context
            consumer), not this whole AppContent tree. */}
        <AiSessionProvider>
          <AppContent settings={settings} updateSettings={updateSettings} />
        </AiSessionProvider>
      </ErrorBoundary>
    </LanguageContext.Provider>
  )
}

function AppContent({
  settings,
  updateSettings,
}: {
  settings: Settings
  updateSettings: (p: Partial<Settings>) => void
}) {
  const t = useT()
  // Read inside Monaco commands, which are registered once on mount.
  const tRef = useRef(t)
  useLayoutEffect(() => {
    tRef.current = t
  })
  // Ref-bridge: useVault fires `onAfterSave` whenever a file lands on disk
  // (manual save or autosave). The actual reload logic lives further down in
  // this component (it needs vault.vaultPath + loadMacros), so we forward the
  // event through a ref that gets assigned once both sides are ready.
  const afterSaveRef = useRef<((path: string, basename: string) => void) | undefined>(undefined)
  const vault = useVault({
    autoSaveMs: settings.autoSaveMs,
    onAfterSave: (path, basename) => {
      afterSaveRef.current?.(path, basename)
    },
  })
  const editorRef = useRef<monaco.editor.IStandaloneCodeEditor | null>(null)
  // The same editor as state, for JSX that hands it to a child (reading the ref
  // during render would not re-render when a new editor mounts).
  const [editorInstance, setEditorInstance] = useState<monaco.editor.IStandaloneCodeEditor | null>(
    null,
  )
  // Last content the editor model is known to hold (the user's last keystroke
  // value, or the last value we pushed). Lets the external-sync effect skip the
  // common case (the user's own typing) with an O(1) reference compare instead
  // of the controlled-`value` round-trip (`getValue()` of the whole document on
  // every keystroke), which scaled badly with file size.
  const lastEditorContentRef = useRef<string>("")
  const mainRef = useRef<HTMLDivElement>(null)
  // Linter context refs: updated without re-creating the editor callback
  // Spell-check linter refs: read live by the linter's getContext callback.
  const lintSpellEnabledRef = useRef(false)
  const lintSpellLangRef = useRef<SpellLang>("es")
  const lintSpellMessageRef = useRef<(w: string) => string>((w) => w)
  // Macros ref for math hover: stays current without rebuilding the hover
  const macrosRef = useRef<Record<string, string>>({})
  const linterDisposableRef = useRef<{ dispose(): void; relint?(): void } | null>(null)
  const mathHoverDisposableRef = useRef<{ dispose(): void } | null>(null)
  const mathPreviewDisposableRef = useRef<{ dispose(): void } | null>(null)
  const mathPreviewEnabledRef = useRef(settings.mathPreview ?? true)
  // Read inside the onMount placement callback, which is bound once per editor.
  const autoFoldExcalidrawRef = useRef(settings.autoFoldExcalidraw ?? true)
  const listContinuationRef = useRef(settings.listContinuation ?? true)
  // Latest settings for async AI handlers, which must read the CURRENT provider
  // config at send time rather than whatever was captured when they were bound.
  const settingsRef = useRef(settings)
  const [fillingGaps, setFillingGaps] = useState(false)
  const [focusPopoverOpen, setFocusPopoverOpen] = useState(false)
  const focusPopoverRef = useRef<HTMLDivElement>(null)
  const toggleFocusPopover = useCallback(() => setFocusPopoverOpen((open) => !open), [])
  // Ctrl/Cmd+K inline AI edit: a ref-backed opener so the Monaco command (bound
  // once at mount) always calls the latest handler / reads the latest setting.
  const aiEnabledRef = useRef(settings.aiEnabled)
  const openCmdkRef = useRef<() => void>(() => {})
  const vimRef = useRef<VimAdapterInstance | null>(null)
  const vimStatusRef = useRef<HTMLDivElement>(null)
  const pendingJumpRef = useRef<number | null>(null)
  const previewDebounceRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  // Last measured preview DOM-commit cost (ms): sanitize-to-fragment +
  // annotate + morph + following layout. One half of the adaptive debounce.
  const previewCostRef = useRef(0)
  // Last measured MAIN-pane render cost (ms): the renderMarkdown string
  // pipeline, timed separately from the DOM-commit cost above. Passed to
  // `renderPreviewHtml` as an explicit sink so the split reference pane
  // (which calls the same function) never writes into it and poisons the
  // main pane's adaptive delay.
  const renderCostRef = useRef(0)
  // Adaptive preview delay: 4× the last full refresh cost (render + commit),
  // clamped to [150ms, 1500ms]; a refresh may take at most ~1/5 of the
  // main-thread budget while typing. Reads refs only, so it's stable.
  const previewDelayMs = () =>
    Math.min(1500, Math.max(150, Math.round((renderCostRef.current + previewCostRef.current) * 4)))
  const [dragOver, setDragOver] = useState(false)
  const [recentFiles, setRecentFiles] = useState<string[]>(() => loadRecentFiles())
  const [bookmarks, setBookmarks] = useState<Record<number, number>>(() => loadBookmarks())
  const bookmarksRef = useRef(bookmarks)
  useEffect(() => {
    bookmarksRef.current = bookmarks
  }, [bookmarks])
  const [bookmarksOpen, setBookmarksOpen] = useState(false)
  const [onboardingOpen, setOnboardingOpen] = useState(false)
  const [macros, setMacros] = useState<KatexMacros>({})
  // Tracks whether `loadMacros` has resolved at least once for the current
  // vault. The preview render uses KaTeX with `throwOnError: false`; when an
  // equation references a user macro that isn't loaded yet, KaTeX falls back
  // to a red `\macro` source rendering and the user sees what looks like raw
  // LaTeX at the top of the document until macros finish loading and a
  // re-render fires. Gating the preview on this flag avoids that flash.
  const [macrosReady, setMacrosReady] = useState(false)
  const [bibMap, setBibMap] = useState<Map<string, BibEntry>>(new Map())
  const [deps, setDeps] = useState<DepStatus | null>(null)
  const [depsDismissed, setDepsDismissed] = useState<DepName[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.DEPS_DISMISSED)
      if (!raw) return []
      const parsed = JSON.parse(raw)
      if (!Array.isArray(parsed)) return []
      return parsed.filter((x): x is DepName => x === "pandoc" || x === "zip")
    } catch {
      return []
    }
  })
  // ── Cloud sync (BYO cloud, Option A) ──────────────────────────────────────
  // The native cloud client (Dropbox / Drive / OneDrive) handles file sync
  // transparently. We just detect the situation and surface UI hints.
  const [cloudInfo, setCloudInfo] = useState<CloudSyncInfo | null>(null)
  const [cloudSuggestion, setCloudSuggestion] = useState<CloudSyncInfo | null>(null)
  const [cloudBannerDismissed, setCloudBannerDismissed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(STORAGE_KEYS.CLOUD_BANNER_DISMISSED) === "1"
    } catch {
      return false
    }
  })
  const dismissCloudBanner = useCallback(() => {
    setCloudBannerDismissed(true)
    try {
      localStorage.setItem(STORAGE_KEYS.CLOUD_BANNER_DISMISSED, "1")
    } catch {}
  }, [])

  const dismissDep = useCallback((name: DepName) => {
    setDepsDismissed((prev) => {
      if (prev.includes(name)) return prev
      const next = [...prev, name]
      try {
        localStorage.setItem(STORAGE_KEYS.DEPS_DISMISSED, JSON.stringify(next))
      } catch {}
      return next
    })
  }, [])
  const [customCss, setCustomCss] = useState("")
  const [vaultTextCache, setVaultTextCache] = useState<Map<string, string>>(new Map())
  const [previewContent, setPreviewContent] = useState("")
  const [cursorPos, setCursorPos] = useState({ line: 1, col: 1 })
  const cursorPosRef = useRef(cursorPos)
  useEffect(() => {
    cursorPosRef.current = cursorPos
  }, [cursorPos])
  const cursorUiTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const [selectedWords, setSelectedWords] = useState(0)
  const selectedWordsRef = useRef(selectedWords)
  useEffect(() => {
    selectedWordsRef.current = selectedWords
  }, [selectedWords])
  const [tabLintCounts, setTabLintCounts] = useState<Record<string, LintSummary>>({})
  const [focusMode, setFocusMode] = useState(false)
  // The palette: one component, several modes. `nonce` re-keys it per opening so
  // its state (query, cursor context) starts fresh each time.
  const [paletteReq, setPaletteReq] = useState<{
    open: boolean
    mode: PaletteMode
    intent?: "insert"
    nonce: number
  }>({ open: false, mode: "files", nonce: 0 })
  const openPalette = useCallback(
    (mode: PaletteMode, intent?: "insert") =>
      setPaletteReq((r) => ({ open: true, mode, intent, nonce: r.nonce + 1 })),
    [],
  )
  const closePalette = useCallback(() => setPaletteReq((r) => ({ ...r, open: false })), [])
  const [paletteLabels, setPaletteLabels] = useState<StructuralLabel[]>([])
  const [closedTabsOpen, setClosedTabsOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [settingsSection, setSettingsSection] = useState<string | undefined>(undefined)
  // Pomodoro / writing-session state, lifted out of FocusTimerPanel so the timer
  // keeps running (and notifies on phase change) when the panel is closed, e.g.
  // while iterating between the Pomodoro panel and the AI assistant.
  const pomodoroConfig = useMemo(
    () => ({
      workMin: settings.pomodoroWorkMin,
      breakMin: settings.pomodoroBreakMin,
      longBreakMin: settings.pomodoroLongBreakMin,
      cyclesBeforeLongBreak: settings.pomodoroCyclesBeforeLongBreak,
    }),
    [
      settings.pomodoroWorkMin,
      settings.pomodoroBreakMin,
      settings.pomodoroLongBreakMin,
      settings.pomodoroCyclesBeforeLongBreak,
    ],
  )
  const focusTimer = useFocusTimer(
    pomodoroConfig,
    vault.openFile?.content ?? "",
    vault.activeTabPath,
  )
  /**
   * Compact timer readout for the top bar, so the countdown stays visible while
   * the Enfoque panel is closed. Null until a session exists: the bar looks
   * exactly as before for anyone not using the timer.
   */
  const focusClock = useMemo(() => {
    if (!focusTimer.session) return null
    const phase = focusTimer.timer.phase
    return {
      clock: formatClock(focusTimer.timer.remainingSec),
      phase:
        phase === "work"
          ? t.focusTimer.phaseWork
          : phase === "break"
            ? t.focusTimer.phaseBreak
            : t.focusTimer.phaseLongBreak,
      running: focusTimer.timer.running,
    }
  }, [
    focusTimer.session,
    focusTimer.timer.remainingSec,
    focusTimer.timer.phase,
    focusTimer.timer.running,
    t,
  ])
  // Search & Replace inputs/results, lifted so they survive the panel unmounting.
  const searchReplaceState = useSearchReplaceState()
  // Ctrl/Cmd+K inline AI edit: null when the floating widget is closed.
  const [cmdkAnchor, setCmdkAnchor] = useState<CmdKAnchor | null>(null)
  const [helpOpen, setHelpOpen] = useState(false)
  const [templateOpen, setTemplateOpen] = useState(false)
  const [citationManagerOpen, setCitationManagerOpen] = useState(false)
  const [tableEditorOpen, setTableEditorOpen] = useState(false)
  // Excalidraw editor: `open` toggles the modal; `sceneB64` is the scene being
  // edited (empty for a new drawing); `targetLine` is the 1-based source line of
  // the block body to replace on save (null = insert a fresh block at cursor).
  const [excalidraw, setExcalidraw] = useState<{
    open: boolean
    sceneB64: string
    targetLine: number | null
  }>({ open: false, sceneB64: "", targetLine: null })
  const [excalidrawVersion, setExcalidrawVersion] = useState(0)
  const [latexDiagnostics, setLatexDiagnostics] = useState<LatexDiagnostic[] | null>(null)
  const [pdfPath, setPdfPath] = useState<string | null>(null)
  // SyncTeX from the last successful LOCAL compile (tex text + line map back
  // to the editor); null while the PDF came from the WASM engine.
  const [syncTex, setSyncTex] = useState<SyncTexBundle | null>(null)
  const [pdfFocusPage, setPdfFocusPage] = useState<{ page: number; seq: number } | null>(null)
  const [comments, setComments] = useState<Comment[]>([])
  const commentDecorationsRef = useRef<CommentDecorationsHandle | null>(null)
  const keepMarkDecorationsRef = useRef<KeepMarkDecorationsHandle | null>(null)
  const criticDecorationsRef = useRef<CriticDecorationsHandle | null>(null)
  const criticActionsRef = useRef<(() => void) | null>(null)
  // Menu labels are fixed when registered: register them again, and refresh the
  // hover text, when the interface language changes.
  useEffect(() => {
    const editor = editorRef.current
    if (!editor || !criticActionsRef.current) return
    criticActionsRef.current()
    criticActionsRef.current = registerCriticActions(editor, t)
    criticDecorationsRef.current?.refresh()
  }, [t])
  const [texEngineState, setTexEngineState] = useState<"idle" | "initializing" | "compiling">(
    "idle",
  )
  const [sidebarMode, setSidebarMode] = useState<SidebarMode>("files")
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  // Read inside togglePanel's updater, which must not close over a stale mode.
  const sidebarModeRef = useRef(sidebarMode)
  useLayoutEffect(() => {
    sidebarModeRef.current = sidebarMode
  })
  // Shared panel opener: switching the panel is useless if the sidebar is
  // collapsed (the panel changes but nothing renders), so every panel-open path
  // must also un-collapse. Use this everywhere instead of bare setSidebarMode.
  const openPanel = useCallback((m: SidebarMode) => {
    setSidebarMode(m)
    setSidebarCollapsed(false)
  }, [])
  /**
   * Toolbar behaviour: pressing the button of the panel already on screen puts
   * it away again. Used by the toolbar's own buttons; programmatic opens (a
   * search result, a comment glyph) keep using `openPanel`, which must always
   * show the panel rather than toggle it off under the user.
   */
  const togglePanel = useCallback((m: SidebarMode) => {
    setSidebarCollapsed((collapsed) => {
      const alreadyShowing = sidebarModeRef.current === m && !collapsed
      if (!alreadyShowing) setSidebarMode(m)
      return alreadyShowing
    })
  }, [])
  // ── The app's own text prompt (replaces window.prompt) ───────────────────
  const [textPrompt, setTextPrompt] = useState<TextPromptRequest | null>(null)
  const [cloneOpen, setCloneOpen] = useState(false)
  const openFromGit = useCallback(() => setCloneOpen(true), [])
  const promptResolve = useRef<((value: string | null) => void) | null>(null)
  const askText = useCallback(
    (req: TextPromptRequest) =>
      new Promise<string | null>((resolve) => {
        promptResolve.current = resolve
        setTextPrompt(req)
      }),
    [],
  )
  const handlePromptResult = useCallback((value: string | null) => {
    promptResolve.current?.(value)
    promptResolve.current = null
    setTextPrompt(null)
  }, [])

  // Create-the-missing-note helpers, defined further down (they need the folder
  // rules); the preview click handler above reads them through this ref.
  const linkNotesRef = useRef<{
    plan: (
      link: string,
      fromPath: string | null | undefined,
    ) => { bare: string; rel: string; problem: string | null } | null
    create: (
      link: string,
      fromPath: string | null | undefined,
      open: boolean,
    ) => Promise<string | null>
  } | null>(null)

  // Stable callbacks for FileTree so its React.memo holds: otherwise the inline
  // arrows would change identity every render and the (potentially huge) file
  // tree would re-render on every keystroke (the "big vault = slow typing" cause).
  // Depend on the stable method, not the `vault` object (a fresh literal each render).
  const handleSelectVault = useCallback(() => {
    void vault.selectVault()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vault.selectVault])
  const handleConflictClick = useCallback(() => openPanel("cloudSync"), [openPanel])
  const [sidebarWidth, setSidebarWidth] = useState(260)
  const [editorWidth, setEditorWidth] = useState<number | null>(null)
  const typewriterMode = settings.typewriterMode
  const syncScroll = settings.syncScroll
  const wordWrap = settings.wordWrap
  const [splitFile, setSplitFile] = useState<string | null>(null)
  const [recentlyClosed, setRecentlyClosed] = useState<string[]>([])
  const minimapEnabled = settings.minimapEnabled
  const spellcheck = settings.spellcheck
  // Memoized Editor options. A fresh `options={{...}}` literal every render made
  // @monaco-editor/react call `editor.updateOptions()` on EVERY keystroke (the
  // prop identity changed each render). readOnly keys off the boolean, since
  // `vault.openFile` mints a new object identity on each keystroke.
  const editorReadOnly = !vault.openFile
  useFontOverrides(settings.uiFontFamily)
  const previewStack = buildStack("preview", settings.previewFontFamily)
  const previewPaneStyle = useMemo(
    () =>
      ({
        fontSize: settings.previewFontSize,
        ...(previewStack ? { "--doc-font": previewStack } : {}),
      }) as CSSProperties,
    [settings.previewFontSize, previewStack],
  )
  const editorOptions = useMemo<monaco.editor.IStandaloneEditorConstructionOptions>(
    () => ({
      fontSize: settings.fontSize,
      lineHeight: Math.round(settings.fontSize * 1.6),
      wordWrap: wordWrap ? "on" : "off",
      minimap: { enabled: minimapEnabled },
      scrollBeyondLastLine: false,
      renderWhitespace: "none",
      fontFamily: buildStack("editor", settings.editorFontFamily) ?? DEFAULT_EDITOR_STACK,
      padding: { top: 16, bottom: 16 },
      readOnly: editorReadOnly,
      // Keep prose typing cheap. Math/editor shorthands still expand with Tab
      // (setupEditorCommands), and Monaco still offers contextual completions via
      // trigger chars such as "[", "@", "\" plus manual Ctrl+Space.
      quickSuggestions: { other: false, comments: false, strings: false },
      suggestOnTriggerCharacters: true,
      snippetSuggestions: "top",
      // Smooth caret animation keeps the GPU compositor busy (~6% CPU on
      // Linux/WebKitGTK); not worth it. "solid" avoids the idle blink repaint.
      cursorSmoothCaretAnimation: "off",
      cursorBlinking: "solid",
    }),
    [settings.fontSize, settings.editorFontFamily, wordWrap, minimapEnabled, editorReadOnly],
  )
  const [navHistory, setNavHistory] = useState<string[]>([])
  const [navFuture, setNavFuture] = useState<string[]>([])
  const [updateInfo, setUpdateInfo] = useState<UpdateInfo | null>(null)
  const [updaterDismissed, setUpdaterDismissed] = useState(false)
  const [installing, setInstalling] = useState(false)
  const cursorSaveRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  // Mirrors vault.openFile?.path so closures inside debounced timers can read the
  // current path at execution time (avoids stale-closure data bugs on tab switch).
  const activeFilePathRef = useRef<string | null>(null)
  useLayoutEffect(() => {
    activeFilePathRef.current = vault.openFile?.path ?? null
  })
  // vault gets a new identity on every keystroke (its state lives in the returned
  // object). Handlers that only run on explicit user actions read the CURRENT
  // vault through this ref and stay identity-stable, so the menus/palette memos
  // below don't recompute per keystroke.
  const vaultRef = useRef(vault)
  useLayoutEffect(() => {
    vaultRef.current = vault
  })
  const previewPaneRef = useRef<HTMLDivElement>(null)
  // The .preview-content divs are committed imperatively (block-level morph) so a
  // one-block edit doesn't blow away every diagram SVG; see commitPreview.
  const previewContentRef = useRef<HTMLDivElement>(null)
  const splitContentRef = useRef<HTMLDivElement>(null)
  // Set when the cursor change originates from a preview click. The preview
  // scroll-sync effect reads + clears this so a click in the preview moves the
  // editor without yanking the preview back up to the section's heading.
  const suppressPreviewScrollOnce = useRef(false)
  const splitPreviewRef = useRef<HTMLDivElement>(null)

  /** The newest text of a note: the editor's live buffer when open, else disk. */
  const currentText = useCallback(async (path: string): Promise<string> => {
    const live = vaultRef.current.getLiveContent(path)
    if (live !== undefined) return live
    const raw = await readTextFile(path).catch(() => "")
    return raw ? toEditorContent(path, raw) : ""
  }, [])

  // ── Wikilink file names (memoized, stable reference for effects) ─────────
  const wikiNames = useMemo(() => getFileNameSet(vault.tree), [vault.tree])
  const bibKeys = useMemo(() => new Set(bibMap.keys()), [bibMap])
  const vaultFileNodes = useMemo(() => flatFiles(vault.tree), [vault.tree])
  const vaultFileNodeByPath = useMemo(
    () => new Map(vaultFileNodes.map((file) => [file.path, file])),
    [vaultFileNodes],
  )
  const findVaultNodeByPath = useCallback(
    (path: string) => vaultFileNodeByPath.get(path) ?? null,
    [vaultFileNodeByPath],
  )

  // Latest open tabs for action handlers and derived vault-wide views. Keep the
  // ref fresh without forcing every consumer to depend on per-keystroke content.
  const openTabsRef = useRef(vault.openTabs)
  useEffect(() => {
    openTabsRef.current = vault.openTabs
  }, [vault.openTabs])

  const openTabsShapeKey = useMemo(
    () => vault.openTabs.map((tab) => `${tab.path}\x1f${tab.name}\x1f${tab.mode}`).join("\x1e"),
    [vault.openTabs],
  )
  const [vaultFilesContentVersion, setVaultFilesContentVersion] = useState(0)
  useEffect(() => {
    const timer = setTimeout(() => {
      setVaultFilesContentVersion((version) => version + 1)
    }, 600)
    return () => clearTimeout(timer)
  }, [vault.openTabs])

  // Everything in the vault that is not a document (images, figures, data):
  // the diagnostics need it to tell a missing image from one the panel was
  // simply never shown.
  const vaultAssetPaths = useMemo(
    () => [
      ...vaultFileNodes.filter((f) => f.ext !== "md" && f.ext !== "tex").map((f) => f.path),
      ...vault.imagePaths,
    ],
    [vaultFileNodes, vault.imagePaths],
  )

  // Every file path in the vault (forward slashes), read through a ref so the
  // preview renderer's identity stays stable while typing. The renderer uses
  // it to pick between the document's folder and the vault root for images.
  const vaultFilePathSet = useMemo(
    () => new Set(vaultFileNodes.map((f) => f.path.replace(/\\/g, "/"))),
    [vaultFileNodes],
  )
  const vaultFilePathSetRef = useRef(vaultFilePathSet)
  useEffect(() => {
    vaultFilePathSetRef.current = vaultFilePathSet
  }, [vaultFilePathSet])
  // Images are not tree nodes, so they come from the scan's own list. Before
  // this, no image ever "existed", and `figure.svg` next to a note in a
  // subfolder resolved to the vault root and rendered broken. Keyed on the
  // list (stable while nothing changes), so a new image re-renders the preview.
  const vaultImagePathSet = useMemo(() => new Set(vault.imagePaths), [vault.imagePaths])
  const imageExists = useCallback(
    (absPath: string) => vaultImagePathSet.has(absPath) || vaultFilePathSetRef.current.has(absPath),
    [vaultImagePathSet],
  )

  const vaultFiles = useMemo(() => {
    // Recompute when the open-tab shape changes immediately, or when debounced
    // content changes are allowed through. The actual content is read from the
    // ref so typing does not force a vault-wide map on every keystroke.
    void openTabsShapeKey
    void vaultFilesContentVersion
    // eslint-disable-next-line react-hooks/refs -- the memo is keyed on the tab shape plus a debounced version; typing must not recompute it, so the live tabs are read through the ref
    const openContent = new Map(openTabsRef.current.map((tab) => [tab.path, tab.content]))
    return vaultFileNodes
      .filter((file) => isDocExt(file.ext))
      .map((file) => ({
        path: file.path,
        name: file.name,
        content: openContent.get(file.path) ?? vaultTextCache.get(file.path) ?? "",
      }))
  }, [vaultFileNodes, vaultTextCache, openTabsShapeKey, vaultFilesContentVersion])

  // Keep a ref to vaultFiles so the resolver below has STABLE identity.
  // Without this, `vaultFiles` changes on every keystroke (via `vault.openTabs`
  // → `vaultFiles` memo → resolver re-creation → `renderPreviewHtml` callback
  // recreated → `previewHtml` useMemo re-runs the entire markdown + KaTeX +
  // Mermaid pipeline on every character). On a 6KB README that's ~50% sustained
  // CPU on the WebView process.
  const vaultFilesRef = useRef(vaultFiles)
  useEffect(() => {
    vaultFilesRef.current = vaultFiles
  }, [vaultFiles])

  // Data files, kept apart from `vaultFiles`. A `:::csv` or `:::data` block
  // names a spreadsheet, and without this the block rendered "not found in
  // this vault" in the app while every test passed, because tests inject
  // their own resolver. Read once per change in the SET of csv paths, so an
  // untouched file returns the identical string reference on every render
  // and the pointer cache in datasets.ts short-circuits.
  const [vaultCsvFiles, setVaultCsvFiles] = useState<ResolvableFile[]>([])
  const vaultCsvPathsKey = useMemo(
    () =>
      vaultFileNodes
        .filter((f) => f.ext === "csv" || f.ext === "json")
        .map((f) => f.path)
        .sort()
        .join("\x00"),
    [vaultFileNodes],
  )
  // A pipeline rewrites its results in place: the path set does not change,
  // so a new tree (every window refocus builds one) re-reads the files too.
  useEffect(() => {
    let cancelled = false
    const paths = vaultCsvPathsKey ? vaultCsvPathsKey.split("\x00") : []
    if (paths.length === 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- no CSV files: clear the list loaded for the previous set; the file reads below are the external sync
      setVaultCsvFiles([])
      return
    }
    Promise.all(
      paths.map(async (path) => {
        // Raw text on purpose: a CSV is data, not editor content.
        try {
          return { path, name: pathBasename(path), content: await readTextFile(path) }
        } catch {
          return { path, name: pathBasename(path), content: "" }
        }
      }),
    )
      .then((files) => {
        // Keep the old list when no content changed: an untouched file must
        // return the identical string so the pointer caches short-circuit.
        if (!cancelled)
          setVaultCsvFiles((prev) =>
            prev.length === files.length &&
            prev.every((f, i) => f.path === files[i].path && f.content === files[i].content)
              ? prev
              : files,
          )
      })
      .catch(() => {
        if (!cancelled) setVaultCsvFiles([])
      })
    return () => {
      cancelled = true
    }
  }, [vaultCsvPathsKey, vaultFileNodes])
  const vaultCsvFilesRef = useRef(vaultCsvFiles)
  useEffect(() => {
    vaultCsvFilesRef.current = vaultCsvFiles
  }, [vaultCsvFiles])

  // Resolves the name a document writes into the file it means. Documents
  // (`.md`/`.tex`) come from `vaultFiles`; data files (`.csv`) come from
  // their own cache, because `vaultFiles` feeds the label scan, the
  // diagnostics and vault search, and a spreadsheet is not a document.
  // Both are read through refs so the callback identity stays stable and
  // the render pipeline is not recreated on every keystroke.
  const transclusionResolver = useCallback((target: string): string | null => {
    const found = findVaultFile(vaultFilesRef.current, target)
    if (found) return found.content || null
    return findVaultFile(vaultCsvFilesRef.current, target)?.content ?? null
  }, [])

  // Resolver for cross-file environment refs (`@gp/calendario@def:x`).
  //
  // Reads through `vaultFilesRef` for the same reason `transclusionResolver`
  // does: STABLE identity. `vaultFiles` content comes from `vaultTextCache`,
  // whose effect keys on the SET of vault file paths (not on keystrokes), so
  // for any document other than the active tab this returns the identical
  // string reference on every render. That is what lets the label cache in
  // environments.ts short-circuit on a pointer compare instead of re-prescanning.
  // Nothing here touches the filesystem.
  const envRefResolver = useCallback((docPath: string): string | null => {
    const files = vaultFilesRef.current
    const found = files.find((file) => matchesVaultRelPath(file.path, docPath))
    return found?.content ?? null
  }, [])

  // Export/import/compile handlers: extracted to useExportActions.ts.
  const exportActions = useExportActions({
    editorRef,
    vault,
    t,
    deps,
    vaultFiles,
    transclusionResolver,
    useWasmTex: settings.useWasmTex,
    texliveUrl: settings.texliveUrl,
    macros,
    wikiNames,
    bibMap,
    pdfPath,
    setLatexDiagnostics,
    setPdfPath,
    setTexEngineState,
    setSyncTex,
  })
  const { rebuildPdfInPlace } = exportActions

  // Stable Markdown→HTML renderer for the AI panel, so memoized assistant
  // messages aren't re-rendered through the KaTeX pipeline on every streamed
  // token (the prop identity stays put until its inputs actually change).
  const aiRenderHtml = useCallback(
    (md: string) =>
      sanitizeRenderedHtml(
        renderMarkdown(
          md,
          macros,
          vault.vaultPath ?? undefined,
          wikiNames,
          bibMap,
          transclusionResolver,
          undefined,
          { annotate: false },
        ),
      ),
    [macros, vault.vaultPath, wikiNames, bibMap, transclusionResolver],
  )

  // ── Current heading (breadcrumb) ──────────────────────────────────────────
  // Keyed on the DEBOUNCED `previewContent` (not the live editor content) so it
  // doesn't re-split the whole document on every keystroke; only the breadcrumb
  // reads this, a ~150ms staleness is invisible.
  const currentHeading = useMemo(() => {
    const lines = previewContent.split("\n")
    let heading: string | null = null
    for (let i = 0; i < cursorPos.line - 1 && i < lines.length; i++) {
      const m = /^#{1,6}\s+(.+)$/.exec(lines[i])
      if (m) heading = m[1].trim()
    }
    return heading
  }, [previewContent, cursorPos.line])

  useEffect(() => {
    checkDependencies().then(setDeps)
  }, [])

  // Detect whether the current vault lives inside a cloud-sync folder, and
  // (if not) whether one is available on this machine to suggest moving in.
  // Single findCloudFolders() call covers both cases.
  useEffect(() => {
    let cancelled = false
    const path = vault.vaultPath
    if (!path) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- no vault: reset to the empty state before the async cloud lookup
      setCloudInfo(null)
      setCloudSuggestion(null)
      return
    }
    findCloudFolders()
      .then((folders) => {
        if (cancelled) return
        const owner = folders.find((f) => isPathInside(path, f.rootPath)) ?? null
        setCloudInfo(owner)
        setCloudSuggestion(owner ? null : (folders[0] ?? null))
      })
      .catch(() => {
        if (!cancelled) {
          setCloudInfo(null)
          setCloudSuggestion(null)
        }
      })
    return () => {
      cancelled = true
    }
  }, [vault.vaultPath])

  // Whether the vault keeps history at all, and whether that history exists
  // anywhere but this machine. Read once per vault (two cheap git calls, no
  // watcher): the Sync settings need it to say something true instead of
  // listing two mechanisms as if they were equals.
  const [gitFactsVersion, setGitFactsVersion] = useState(0)
  const refreshGitFacts = useCallback(() => setGitFactsVersion((n) => n + 1), [])
  const [gitFacts, setGitFacts] = useState<{ isRepo: boolean; hasRemote: boolean }>({
    isRepo: false,
    hasRemote: false,
  })
  useEffect(() => {
    let cancelled = false
    const path = vault.vaultPath
    if (!path) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- no vault: reset to the empty state before the async git lookup
      setGitFacts({ isRepo: false, hasRemote: false })
      return
    }
    void (async () => {
      try {
        const repo = await runGit(path, ["rev-parse", "--git-dir"])
        if (cancelled) return
        if (repo.code !== 0) {
          setGitFacts({ isRepo: false, hasRemote: false })
          return
        }
        const remote = await runGit(path, ["remote"])
        if (cancelled) return
        setGitFacts({ isRepo: true, hasRemote: remote.stdout.trim().length > 0 })
      } catch {
        // git is not installed: not a repository as far as the app can tell.
        if (!cancelled) setGitFacts({ isRepo: false, hasRemote: false })
      }
    })()
    return () => {
      cancelled = true
    }
  }, [vault.vaultPath, gitFactsVersion])

  const vaultSyncPosture = syncPosture({ ...gitFacts, inCloud: cloudInfo !== null })
  const autoSyncOn = settings.gitAutoSync && gitFacts.isRepo && gitFacts.hasRemote
  const syncStatus = useSyncStatus()
  // The badge is for automatic sync, or for a sync that went wrong (even one
  // started by hand), so a stopped sync is never invisible.
  const gitSyncBadge: "syncing" | "synced" | "conflict" | "error" | null = (() => {
    const o = syncStatus.outcome
    if (syncStatus.running) return autoSyncOn ? "syncing" : null
    if (o?.kind === "conflict") return "conflict"
    if (o?.kind === "error") return "error"
    return autoSyncOn ? "synced" : null
  })()
  const { runSync } = useVaultSync({
    vaultPath: vault.vaultPath,
    auto: autoSyncOn,
    delayMinutes: settings.gitAutoSyncDelay,
    editSignal: vault.openFile?.content,
    flushPending: vault.flushPending,
    onPulled: () => {
      void vault.reloadCleanTabs()
      if (vault.vaultPath) vault.refreshTree(vault.vaultPath)
    },
  })
  const council = useCouncilSync({
    vaultPath: vault.vaultPath,
    editSignal: vault.openFile?.content,
    flushPending: vault.flushPending,
    onChanged: () => {
      void vault.reloadCleanTabs()
      if (vault.vaultPath) vault.refreshTree(vault.vaultPath)
    },
  })
  const councilFolderSuggestions = useMemo(
    () => vault.tree.filter((n) => n.type === "dir").map((n) => n.name),
    [vault.tree],
  )
  const cloudConflicts: ConflictEntry[] = useMemo(
    () =>
      cloudInfo && settings.cloudSyncDetectEnabled
        ? findConflicts(vault.tree, cloudInfo.provider)
        : [],
    [cloudInfo, vault.tree, settings.cloudSyncDetectEnabled],
  )

  const cloudConflictPaths = useMemo(() => {
    const set = new Set<string>()
    for (const c of cloudConflicts) {
      set.add(c.conflictPath)
      if (c.basePath) set.add(c.basePath)
    }
    return set
  }, [cloudConflicts])

  // Editor completion reads the vault's files (paths, not just names) so it can
  // show folders, disambiguate same-named notes and complete :::csv file names.
  useEffect(() => {
    updateVaultFiles(
      vaultFileNodes.map((f) => ({ path: f.path, name: f.name, ext: f.ext })),
      vault.vaultPath ?? "",
    )
  }, [vaultFileNodes, vault.vaultPath])
  useEffect(() => {
    setCompletionCsvResolver(transclusionResolver)
    setCompletionKatexMacros(() => macrosRef.current)
  }, [transclusionResolver])

  // Label scan runs in a worker (sync fallback) and only rescans changed files;
  // results superseded by a newer vaultFiles snapshot are dropped by the scanner.
  const labelScannerRef = useRef<LabelScanner | null>(null)
  useEffect(() => {
    const scanner = new LabelScanner(createDefaultLabelBackend())
    labelScannerRef.current = scanner
    return () => {
      scanner.cancel()
      labelScannerRef.current = null
    }
  }, [])
  useEffect(() => {
    const scanner = labelScannerRef.current
    if (!scanner) return
    void scanner.update(vaultFiles).then((index) => {
      if (!index) return
      setPaletteLabels(index.labels)
      updateLabelIndex(index)
    })
  }, [vaultFiles])

  // Build a vault-wide text cache (used by transclusion + wikilink resolution).
  // Depends only on the SET OF FILES (paths joined), not on every keystroke.
  // Without this guard, every character in the active tab refires the
  // `Promise.all(readTextFile(...))` walk over the entire vault → tens of MBs
  // re-read per keystroke for users with large vaults. Live tab content is
  // overlaid via vault.openTabs, but we read it through a ref so the effect
  // doesn't itself depend on per-keystroke content changes.
  const vaultFilePathsKey = useMemo(
    () =>
      vaultFileNodes
        .filter((f) => isDocExt(f.ext))
        .map((f) => f.path)
        .sort()
        .join("\x00"),
    [vaultFileNodes],
  )
  useEffect(() => {
    let cancelled = false
    const paths = vaultFilePathsKey ? vaultFilePathsKey.split("\x00") : []
    Promise.all(
      paths.map(async (path) => {
        const openTab = openTabsRef.current.find((tab) => tab.path === path)
        if (openTab) return [path, openTab.content] as const
        try {
          return [path, toEditorContent(path, await readTextFile(path))] as const
        } catch {
          return [path, ""] as const
        }
      }),
    )
      .then((entries) => {
        if (!cancelled) setVaultTextCache(new Map(entries))
      })
      .catch(() => {
        if (!cancelled) setVaultTextCache(new Map())
      })
    return () => {
      cancelled = true
    }
  }, [vaultFilePathsKey])

  useEffect(() => {
    macrosRef.current = macros
  }, [macros])
  useEffect(() => {
    mathPreviewEnabledRef.current = settings.mathPreview ?? true
  }, [settings.mathPreview])
  useEffect(() => {
    autoFoldExcalidrawRef.current = settings.autoFoldExcalidraw ?? true
  }, [settings.autoFoldExcalidraw])
  useEffect(() => {
    listContinuationRef.current = settings.listContinuation ?? true
  }, [settings.listContinuation])
  useEffect(() => {
    settingsRef.current = settings
  }, [settings])
  // Monaco context key behind the Ctrl+K binding (set on editor mount).
  const aiEnabledCtxRef = useRef<{ set(value: boolean): void } | null>(null)
  useEffect(() => {
    aiEnabledRef.current = settings.aiEnabled
    aiEnabledCtxRef.current?.set(settings.aiEnabled)
  }, [settings.aiEnabled])

  // ── Custom preview CSS ────────────────────────────────────────────────────
  useEffect(() => {
    if (!vault.vaultPath) return
    pathJoin(vault.vaultPath, "custom.css")
      .then(async (cssPath) => {
        if (await exists(cssPath)) {
          const css = await readTextFile(cssPath)
          setCustomCss(css)
        } else {
          setCustomCss("")
        }
      })
      .catch(() => {})
  }, [vault.vaultPath, vault.tree])

  // ── User snippets from snippets.md ───────────────────────────────────────
  useEffect(() => {
    if (!vault.vaultPath) return
    pathJoin(vault.vaultPath, "snippets.md")
      .then(async (path) => {
        if (!(await exists(path))) return
        const raw = await readTextFile(path)
        // Format: lines starting with "> prefix | description | snippet body"
        const snippets = raw.split("\n").flatMap((line) => {
          const m = /^>\s*(.+?)\s*\|\s*(.+?)\s*\|\s*(.+)$/.exec(line.trim())
          if (!m) return []
          return [{ label: m[1], detail: m[2], snippet: m[3].replace(/\\n/g, "\n") }]
        })
        updateUserSnippets(snippets)
      })
      .catch(() => {})
  }, [vault.vaultPath, vault.tree])

  // ── Typewriter mode: keep cursor line centered ────────────────────────────
  useEffect(() => {
    if (editorRef.current) applyTypewriterMode(editorRef.current, settings.typewriterMode)
  }, [settings.typewriterMode])

  // ── Word wrap / minimap / spellcheck toggles ─────────────────────────────
  useEffect(() => {
    editorRef.current?.updateOptions({
      wordWrap: wordWrap ? "on" : "off",
      minimap: { enabled: minimapEnabled },
    })
  }, [wordWrap, minimapEnabled])

  useEffect(() => {
    const el = document.querySelector(".monaco-editor textarea") as HTMLTextAreaElement | null
    if (el) el.spellcheck = spellcheck
  }, [spellcheck])

  // ── Preview scroll sync + active heading highlight ───────────────────────────
  useEffect(() => {
    // The reset MUST run before any early-return: if the effect bails out
    // because the preview is hidden / the doc is empty / the heading list is
    // empty, the flag set by a prior preview-click would otherwise persist
    // and silently swallow the next legitimate sync.
    const wasSuppressed = suppressPreviewScrollOnce.current
    suppressPreviewScrollOnce.current = false
    if (!settings.previewVisible) return
    if (!previewContent) return
    const previewEl = previewPaneRef.current
    if (!previewEl) return

    // Every preview block carries the editor line it came from
    // (`data-source-line`, see renderer.ts annotateSourceLinesIn). The block
    // to follow is the one with the greatest line at or before the cursor;
    // the active heading is the last heading at or before it. Matching by
    // line, not by "the n-th heading", keeps the frontmatter title and the
    // bibliography heading from shifting everything by one.
    const annotated = previewEl.querySelectorAll<HTMLElement>("[data-source-line]")
    let target: HTMLElement | null = null
    let targetLine = -1
    let heading: HTMLElement | null = null
    let headingLine = -1
    for (const el of annotated) {
      const line = Number(el.dataset.sourceLine)
      if (!Number.isFinite(line) || line > cursorPos.line) continue
      if (line >= targetLine) {
        target = el
        targetLine = line
      }
      if (/^H[1-6]$/.test(el.tagName) && line >= headingLine) {
        heading = el
        headingLine = line
      }
    }

    previewEl
      .querySelectorAll(".active-heading")
      .forEach((el) => el.classList.remove("active-heading"))
    heading?.classList.add("active-heading")

    // Scroll only if syncScroll is enabled, and not when the cursor move came
    // from a preview click (the user is already looking at that block). The
    // flag was cleared at the top of the effect; `wasSuppressed` holds it.
    if (syncScroll && !wasSuppressed && target) {
      const box = target.getBoundingClientRect()
      const view = previewEl.getBoundingClientRect()
      const visible = box.top >= view.top && box.bottom <= view.bottom
      if (!visible) target.scrollIntoView({ behavior: "smooth", block: "center" })
    }
  }, [cursorPos.line, syncScroll, settings.previewVisible, previewContent])

  // ── Dictionary spell-check wiring ─────────────────────────────────────────
  // Re-lint when a dictionary finishes loading async (markers were [] until
  // then). Subscribed once for the editor's lifetime.
  useEffect(() => {
    return onDictionaryReady(() => linterDisposableRef.current?.relint?.())
  }, [])

  // Active spell-check language: frontmatter `lang:` of the open file wins,
  // else the app UI language. Only es/en are supported.
  // Keyed on the DEBOUNCED preview content so frontmatter isn't re-parsed on
  // every keystroke (the `lang:` field only ever lives in the frontmatter block).
  const activeSpellLang = useMemo<SpellLang>(() => {
    const fm = previewContent ? extractFrontmatter(previewContent)?.data.lang : undefined
    return resolveSpellLang(typeof fm === "string" ? fm : undefined, settings.language)
  }, [previewContent, settings.language])

  // Language of the rendered document (frontmatter `lang`, else the UI language):
  // goes on the preview root so hyphenation uses the right dictionary.
  const previewLang = useMemo(
    () =>
      previewLangTag(
        previewContent ? extractFrontmatter(previewContent)?.data : undefined,
        settings.language,
      ),
    [previewContent, settings.language],
  )

  // Keep the linter's spell refs current and force a re-lint when the
  // spell-check setting toggles, the language changes, or the message
  // formatter (i18n) changes. When the setting is OFF nothing loads: the
  // linter simply skips the rule, so squiggles vanish on the next pass.
  useEffect(() => {
    lintSpellEnabledRef.current = settings.spellcheck
    lintSpellLangRef.current = activeSpellLang
    lintSpellMessageRef.current = t.app.spellError
    if (settings.spellcheck) preloadDictionary(activeSpellLang)
    linterDisposableRef.current?.relint?.()
  }, [settings.spellcheck, activeSpellLang, t.app.spellError])

  // ── Sync BibTeX suggestions for citation autocomplete + hover ─────────────
  useEffect(() => {
    const entries = [...bibMap.entries()].map(([key, entry]) => ({
      key,
      author: entry.fields.author,
      title: entry.fields.title,
      year: entry.fields.year,
      type: entry.type,
      fields: entry.fields,
    }))
    updateBibSuggestions(entries)
    updateBibHoverEntries(
      [...bibMap.entries()].map(([key, entry]) => ({
        key,
        type: entry.type,
        fields: entry.fields,
      })),
    )
  }, [bibMap])

  // ── Linter context (editor markers, background tab lint, quick fixes) ─────
  // Everything the linter reads about the vault, in one memo: file names, bib
  // keys, per-note labels and transclusions (cached per file in LintVaultIndex,
  // identity-stable until a note's labels change), image paths, macros and the
  // message table. The active document's path is added at call time.
  const [lintVaultIndex] = useState(() => new LintVaultIndex())
  // Until the vault's text cache has loaded every note reads as empty, which
  // would flag every cross-file reference; `undefined` keeps those rules quiet.
  const lintDocs = useMemo(
    () =>
      vaultTextCache.size > 0 || vaultFiles.length === 0
        ? lintVaultIndex.update(vaultFiles)
        : undefined,
    [lintVaultIndex, vaultFiles, vaultTextCache],
  )
  const lintShared = useMemo<Omit<LintContext, "docPath">>(
    () => ({
      vaultFileNames: wikiNames,
      bibKeys,
      messages: t.lint.messages,
      vaultPath: vault.vaultPath ?? undefined,
      vaultDocs: lintDocs,
      vaultFilePaths: vaultFilePathSet,
      macros,
      dataResolver: transclusionResolver,
    }),
    // vaultCsvFiles: the resolver reads through a ref, so new data files must
    // invalidate the context to re-lint `val()`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      wikiNames,
      bibKeys,
      t,
      vault.vaultPath,
      lintDocs,
      vaultFilePathSet,
      macros,
      transclusionResolver,
      vaultCsvFiles,
    ],
  )
  const lintSharedRef = useRef(lintShared)
  useEffect(() => {
    lintSharedRef.current = lintShared
    linterDisposableRef.current?.relint?.()
  }, [lintShared])

  // ── Background lint of all open tabs ─────────────────────────────────────
  // Debounced ~1000ms: `vault.openTabs` gets a new array identity on every
  // keystroke (useVault's updateContent maps the tabs array), so this used to
  // re-lint every open tab's full content on the main thread per keystroke.
  // A per-path cache also skips re-linting tabs whose content hasn't changed
  // since the last pass; the cache is invalidated wholesale when the lint
  // context (wikiNames/bibKeys) changes, since a stale-content skip would
  // otherwise reuse a summary computed against the old context.
  const lintCacheRef = useRef<Map<string, { content: string; summary: LintSummary }>>(new Map())
  const lintContextRef = useRef<Omit<LintContext, "docPath"> | null>(null)
  useEffect(() => {
    const timer = setTimeout(() => {
      // The shared context is a memo: a new identity means something the lint
      // reads (vault names, labels, bib keys, macros, language) changed, so the
      // per-tab summaries computed against the old one are stale.
      if (lintContextRef.current !== lintShared) {
        lintCacheRef.current.clear()
        lintContextRef.current = lintShared
      }
      const cache = lintCacheRef.current
      const counts: Record<string, LintSummary> = {}
      const seenPaths = new Set<string>()
      for (const tab of vault.openTabs) {
        seenPaths.add(tab.path)
        const cached = cache.get(tab.path)
        if (cached && cached.content === tab.content) {
          counts[tab.path] = cached.summary
          continue
        }
        const summary = lintFileSummary(tab.content, tab.name, { ...lintShared, docPath: tab.path })
        cache.set(tab.path, { content: tab.content, summary })
        counts[tab.path] = summary
      }
      // Drop cache entries for tabs that have since been closed.
      for (const path of cache.keys()) {
        if (!seenPaths.has(path)) cache.delete(path)
      }
      setTabLintCounts(counts)
    }, 1000)
    return () => clearTimeout(timer)
  }, [vault.openTabs, lintShared])

  // ── Close warning ─────────────────────────────────────────────────────────
  // (openTabsRef declared earlier; reused here to read latest tabs from
  // the close-request callback without subscribing to every keystroke)

  // Shared close logic for BOTH the custom TitleBar X and the WM-close
  // (onCloseRequested) path. First flushes every in-flight 800ms autosave
  // debounce so the user's last edits hit disk, THEN runs the dirty-tab
  // confirmation (a tab can still be dirty if its save failed). Returns true
  // when the app should proceed to close, false to abort.
  const confirmClose = useCallback(async (): Promise<boolean> => {
    // Flush pending autosaves before deciding: this both persists in-flight
    // edits and clears the dirty flag on tabs that save successfully.
    try {
      await vault.flushPending()
    } catch {
      /* best-effort */
    }
    const dirtyTabs = openTabsRef.current.filter((t) => t.isDirty)
    let proceed = true
    if (dirtyTabs.length > 0) {
      const names = dirtyTabs.map((t) => t.name).join(", ")
      try {
        proceed = await tauriConfirm(t.app.unsavedChanges(names), {
          title: "ComdTeX",
          kind: "warning",
        })
      } catch {
        // Dialog unavailable: allow the close (matches prior behavior).
        proceed = true
      }
    }
    // Send the last edits before the window goes, but never hold it for long:
    // anything not sent now is recorded and goes with the next sync.
    if (proceed && autoSyncOn) {
      showToast(t.gitSync.closing, "info", 10_000)
      await Promise.race([runSync("close"), new Promise((r) => setTimeout(r, CLOSE_SYNC_MS))])
    }
    return proceed
  }, [t, vault, autoSyncOn, runSync])

  // X-button handler: confirm, then close the window explicitly.
  const handleCloseRequest = useCallback(async () => {
    const win = currentTauriWindow()
    if (!win) return
    if (await confirmClose()) await win.close()
  }, [confirmClose])

  // WM-close path (window manager X / Cmd+Q): Tauri fires onCloseRequested and
  // closes by default. preventDefault() while we flush + confirm, then close
  // explicitly only if confirmed. Registered once; reuses confirmClose so both
  // close paths share one implementation.
  const confirmCloseRef = useRef(confirmClose)
  useLayoutEffect(() => {
    confirmCloseRef.current = confirmClose
  })
  useEffect(() => {
    const win = currentTauriWindow()
    if (!win) return
    let unlisten: (() => void) | undefined
    let cancelled = false
    let closing = false
    win
      .onCloseRequested(async (event) => {
        if (closing) return
        // Block the default close while we flush + confirm asynchronously.
        event.preventDefault()
        const proceed = await confirmCloseRef.current()
        if (proceed) {
          closing = true
          await win.close()
        }
      })
      .then((fn) => {
        if (cancelled) {
          safeUnlisten(fn)
          return
        }
        unlisten = fn
      })
    return () => {
      cancelled = true
      safeUnlisten(unlisten)
    }
  }, [])

  // ── Auto-refresh vault on window focus ────────────────────────────────────
  useEffect(() => {
    const win = currentTauriWindow()
    if (!win) return
    let unlisten: (() => void) | undefined
    let cancelled = false
    win
      .onFocusChanged(({ payload: focused }) => {
        // Only refresh the file tree on refocus: NOT loadVault(). loadVault runs
        // restoreTabs(), which rebuilds every tab from disk/draft and would
        // clobber unsaved in-memory edits (drafts flush at 300ms, autosave at
        // 800ms, so recent keystrokes aren't persisted yet). On Wayland/Sway
        // focus events fire constantly, so this was silently discarding edits.
        if (focused && vault.vaultPath) vault.refreshTree(vault.vaultPath)
      })
      .then((fn) => {
        // If the effect was cleaned up before the listener finished registering,
        // immediately tear down the listener instead of leaking it.
        if (cancelled) {
          safeUnlisten(fn)
          return
        }
        unlisten = fn
      })
    return () => {
      cancelled = true
      safeUnlisten(unlisten)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vault.vaultPath])

  // ── Window state persistence (size + position) ───────────────────────────
  useEffect(() => {
    const win = currentTauriWindow()
    if (!win) return
    let cancelled = false
    const unlisteners: Array<() => void> = []
    let saveTimer: ReturnType<typeof setTimeout> | undefined

    const saveState = async () => {
      try {
        const size = await win.innerSize()
        const pos = await win.outerPosition()
        const isMaximized = await win.isMaximized()
        if (cancelled) return
        const state = {
          width: size.width,
          height: size.height,
          x: pos.x,
          y: pos.y,
          maximized: isMaximized,
        }
        localStorage.setItem(STORAGE_KEYS.WINDOW_STATE, JSON.stringify(state))
      } catch {
        /* ignore */
      }
    }

    const scheduleSave = () => {
      if (saveTimer) clearTimeout(saveTimer)
      saveTimer = setTimeout(saveState, 400)
    }

    const restore = async () => {
      try {
        const raw = localStorage.getItem(STORAGE_KEYS.WINDOW_STATE)
        if (!raw) return
        const state = JSON.parse(raw) as {
          width?: number
          height?: number
          x?: number
          y?: number
          maximized?: boolean
        }
        if (cancelled) return
        if (
          typeof state.width === "number" &&
          typeof state.height === "number" &&
          state.width > 200 &&
          state.height > 200
        ) {
          await win.setSize(new PhysicalSize(state.width, state.height))
        }
        if (typeof state.x === "number" && typeof state.y === "number") {
          await win.setPosition(new PhysicalPosition(state.x, state.y))
        }
        if (state.maximized) await win.maximize()
      } catch {
        /* ignore */
      }
    }

    void restore()

    win.onResized(scheduleSave).then((fn) => {
      if (cancelled) safeUnlisten(fn)
      else unlisteners.push(fn)
    })
    win.onMoved(scheduleSave).then((fn) => {
      if (cancelled) safeUnlisten(fn)
      else unlisteners.push(fn)
    })

    return () => {
      cancelled = true
      if (saveTimer) clearTimeout(saveTimer)
      unlisteners.forEach(safeUnlisten)
      // Save final state on unmount
      void saveState()
    }
  }, [])

  const nextTab = useCallback(() => {
    const tabs = vault.openTabs
    const idx = tabs.findIndex((t) => t.path === vault.activeTabPath)
    if (tabs.length <= 1) return
    const next = idx === tabs.length - 1 ? 0 : idx + 1
    vault.switchTab(tabs[next].path)
  }, [vault])

  const prevTab = useCallback(() => {
    const tabs = vault.openTabs
    const idx = tabs.findIndex((t) => t.path === vault.activeTabPath)
    if (tabs.length <= 1) return
    const next = idx <= 0 ? tabs.length - 1 : idx - 1
    vault.switchTab(tabs[next].path)
  }, [vault])

  // ── Focus mode + Ctrl+P + Ctrl+Shift+P + ? ───────────────────────────────
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      // Ctrl/Cmd+Shift+F: open vault search. The Monaco command only fires when
      // the editor is focused, but the palette/menu present this as a global
      // shortcut, so handle it here (regardless of focus) too. Both paths call
      // openPanel("search").
      if (modalBlocksShortcut(e)) return
      const key = e.key?.toLowerCase() ?? ""
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && key === "f") {
        e.preventDefault()
        openPanel("search")
        return
      }
      handleGlobalShortcut(
        e,
        {
          focusMode,
          isTextInputTarget:
            e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement,
        },
        {
          toggleFocusMode: () => {
            const next = !focusMode
            setFocusMode(next)
            showToast(next ? t.app.focusModeOn : t.app.focusModeOff, "info")
          },
          exitFocusMode: () => setFocusMode(false),
          openCommandPalette: () => openPalette("commands"),
          openFilesPalette: () => openPalette("files"),
          toggleBookmark: (slot: number) => {
            if (!editorRef.current || !vault.activeTabPath) return
            const line = editorRef.current.getPosition()?.lineNumber ?? 1
            setBookmarks((prev) => {
              const next = { ...prev }
              // Ctrl+Shift+N is a stable toggle on slot N: clear it if it
              // already points at this line, otherwise (re)assign it here.
              if (next[slot] === line) {
                delete next[slot]
              } else {
                next[slot] = line
              }
              saveBookmarks(next)
              return next
            })
            showToast(t.app.bookmarkToggled, "info")
          },
          goToBookmark: (slot: number) => {
            const line = bookmarksRef.current[slot]
            if (!line || !editorRef.current) return false
            editorRef.current.revealLineInCenter(line)
            editorRef.current.setPosition({ lineNumber: line, column: 1 })
            editorRef.current.focus()
            return true
          },
          showBookmarks: () => setBookmarksOpen(true),
          togglePreview: () => updateSettings({ previewVisible: !settings.previewVisible }),
          zoomIn: () =>
            updateSettings({
              fontSize: Math.min(24, settings.fontSize + 1),
              previewFontSize: Math.min(24, settings.previewFontSize + 1),
            }),
          zoomOut: () =>
            updateSettings({
              fontSize: Math.max(11, settings.fontSize - 1),
              previewFontSize: Math.max(11, settings.previewFontSize - 1),
            }),
          resetZoom: () => updateSettings({ fontSize: 15, previewFontSize: 15 }),
          openHelp: () => setHelpOpen(true),
          saveAs: () => {
            const editor = editorRef.current
            if (!editor) return
            void (async () => {
              const path = await save({
                title: t.menus.saveAs,
                filters: [{ name: t.menus.documentsFilter, extensions: ["md", "tex"] }],
                defaultPath: suggestedSavePath(vault.openFile),
              })
              if (!path) return
              // Faithful save (masked, extension-aware): not a lossy export.
              await writeTextFileAtomic(path, toDiskContent(path, editor.getValue()))
              await vault.loadVault()
            })()
          },
          openVault: () => {
            void vault.selectVault()
          },
          nextTab,
          prevTab,
          closeTab: () => {
            if (vault.activeTabPath) vault.closeTab(vault.activeTabPath)
          },
          reopenTab: () => {
            const closed = vault.getClosedTabs()
            if (closed.length > 0) {
              setRecentlyClosed(closed)
              setClosedTabsOpen(true)
            }
          },
          openAiPanel: () => openPanel("ai"),
          insertToc: () => {
            const editor = editorRef.current
            if (!editor) return
            const pos = editor.getPosition()
            editor.executeEdits("insert-toc", [
              {
                range: {
                  startLineNumber: pos?.lineNumber ?? 1,
                  startColumn: pos?.column ?? 1,
                  endLineNumber: pos?.lineNumber ?? 1,
                  endColumn: pos?.column ?? 1,
                },
                text: "[[toc]]\n",
              },
            ])
            editor.focus()
          },
          toggleOutline: () => {
            setSidebarMode((m) => {
              const next = m === "outline" ? "files" : "outline"
              if (next === "outline") setSidebarCollapsed(false)
              return next
            })
          },
        },
      )
    }
    window.addEventListener("keydown", handler)
    return () => window.removeEventListener("keydown", handler)
  }, [
    focusMode,
    settings.previewVisible,
    settings.fontSize,
    settings.previewFontSize,
    t,
    updateSettings,
    vault,
    nextTab,
    prevTab,
    openPanel,
    openPalette,
  ])

  // ── Linter + math hover + pending-timer cleanup on unmount ────────────────
  useEffect(
    () => () => {
      linterDisposableRef.current?.dispose()
      mathHoverDisposableRef.current?.dispose()
      mathPreviewDisposableRef.current?.dispose()
      commentDecorationsRef.current?.dispose()
      keepMarkDecorationsRef.current?.dispose()
      criticDecorationsRef.current?.dispose()
      criticActionsRef.current?.()
      if (cursorSaveRef.current) clearTimeout(cursorSaveRef.current)
      if (cursorUiTimerRef.current) clearTimeout(cursorUiTimerRef.current)
      if (previewDebounceRef.current) clearTimeout(previewDebounceRef.current)
    },
    [],
  )

  // ── Macros + BibTeX ───────────────────────────────────────────────────────
  useEffect(() => {
    vault.loadVault()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const loadMacros = useCallback(async (vaultPath: string, signal?: { cancelled: boolean }) => {
    try {
      const mp = await pathJoin(vaultPath, MACROS_FILENAME)
      if (signal?.cancelled) return
      if (await exists(mp)) {
        const text = await readTextFile(mp)
        if (!signal?.cancelled) {
          setMacros(parseMacros(text))
          // Extract macro names for Monaco completions
          const macroNames =
            text
              .match(/\\newcommand\{(\\[a-zA-Z]+)\}/g)
              ?.map((m) => m.replace(/\\newcommand\{/, "").replace(/\}/, "")) ?? []
          updateMacroCompletions(macroNames)
        }
      } else {
        if (!signal?.cancelled) {
          setMacros({})
          updateMacroCompletions([])
        }
      }
    } catch {
      if (!signal?.cancelled) {
        setMacros({})
        updateMacroCompletions([])
      }
    } finally {
      if (!signal?.cancelled) setMacrosReady(true)
    }
  }, [])

  const loadBib = useCallback(async (vaultPath: string, signal?: { cancelled: boolean }) => {
    try {
      const bp = await pathJoin(vaultPath, BIBTEX_FILENAME)
      if (signal?.cancelled) return
      if (await exists(bp)) {
        const text = await readTextFile(bp)
        if (!signal?.cancelled) setBibMap(parseBibtex(text))
      } else {
        if (!signal?.cancelled) setBibMap(new Map())
      }
    } catch {
      if (!signal?.cancelled) setBibMap(new Map())
    }
  }, [])

  useEffect(() => {
    if (!vault.vaultPath) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- no vault: reset the loaded macros and bib before the early return; loading below is async file I/O
      setMacros({})
      setBibMap(new Map())
      setMacrosReady(true)
      return
    }
    setMacrosReady(false)
    const signal = { cancelled: false }
    loadMacros(vault.vaultPath, signal)
    loadBib(vault.vaultPath, signal)
    return () => {
      signal.cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vault.vaultPath])

  useEffect(() => {
    if (vault.openFile?.name === MACROS_FILENAME && !vault.openFile.isDirty && vault.vaultPath)
      // eslint-disable-next-line react-hooks/set-state-in-effect -- reloads macros.md after the user saves it; the setState happens after async file I/O
      loadMacros(vault.vaultPath)
    if (vault.openFile?.name === BIBTEX_FILENAME && !vault.openFile.isDirty && vault.vaultPath)
      loadBib(vault.vaultPath)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vault.openFile?.isDirty])

  // ── Per-line comments: load on vault change ──────────────────────────────
  useEffect(() => {
    if (!vault.vaultPath) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- no vault: clear the comments loaded for the previous vault
      setComments([])
      return
    }
    let cancelled = false
    loadComments(vault.vaultPath)
      .then((loaded) => {
        if (!cancelled) setComments(loaded)
      })
      .catch(() => {
        if (!cancelled) setComments([])
      })
    return () => {
      cancelled = true
    }
  }, [vault.vaultPath])

  // ── Per-line comments: refresh gutter glyphs whenever comments / file change
  useEffect(() => {
    const handle = commentDecorationsRef.current
    if (!handle) return
    const activePath = vault.openFile?.path ?? null
    if (!activePath || !vault.vaultPath) {
      handle.update([])
      return
    }
    const activeContent = vault.openFile?.content ?? ""
    const markers: CommentMarker[] = comments
      .filter((c) => commentToAbsolute(c.filePath, vault.vaultPath!) === activePath)
      .map((c) => ({
        id: c.id,
        line: c.line,
        body: c.body,
        resolved: c.resolved,
        lineSnippet: c.lineSnippet,
        drifted: !isCommentInSync(c, activeContent),
      }))
    handle.update(markers)
  }, [comments, vault.vaultPath, vault.openFile?.path, vault.openFile?.content])

  // ── Hot-reload macros.md / references.bib whenever they hit disk ──────────
  // Fires from any code path: autosave of an unfocused tab, manual Ctrl+S,
  // close-tab flush, or an external editor (via the focus-refresh listener).
  // Without this, the preview + Monaco completions would keep using the
  // pre-edit macros until the app was restarted.
  useEffect(() => {
    afterSaveRef.current = (_path, basename) => {
      if (!vault.vaultPath) return
      if (basename === MACROS_FILENAME) loadMacros(vault.vaultPath)
      else if (basename === BIBTEX_FILENAME) loadBib(vault.vaultPath)
    }
    return () => {
      afterSaveRef.current = undefined
    }
  }, [vault.vaultPath, loadMacros, loadBib])

  // Bump on each successful mermaid render so the next memoized previewHtml
  // re-runs and picks up the cached SVGs (embedded inline by environments.ts).
  const [mermaidVersion, setMermaidVersion] = useState(0)

  // A theme switch changes the design tokens the diagrams are drawn with. The
  // SVG cache is keyed on source AND palette (`setFlowchartThemeKey` drops every
  // entry drawn with another palette), so bump the version to make the embedded
  // `:::flowchart` / pseudocode SVGs fall back to source and re-render. Raw
  // ```mermaid fences are covered by `settings.theme` in the commit and mermaid
  // effects' deps below.
  useEffect(() => {
    const el = previewPaneRef.current ?? document.querySelector(".app")
    const key = mermaidThemeKey(buildMermaidConfig(el, mermaidThemeName(settings.theme)))
    if (setFlowchartThemeKey(key)) setMermaidVersion((v) => v + 1)
  }, [settings.theme])

  // The Monaco themes are built from the CSS tokens: re-read them on a theme change.
  useEffect(() => {
    refreshMonacoThemes(settings.theme)
  }, [settings.theme])

  // `costSink`, when passed, receives the elapsed ms of THIS call's
  // renderMarkdown + sanitize pipeline: written in a `finally` so it's
  // recorded even when rendering throws (renderErrorHtml is then what the
  // user sees, and its own refresh should still get a fresh, non-stale
  // delay). Only the main preview pane passes a sink (`renderCostRef`); the
  // split reference pane calls this same function but passes nothing, so it
  // can never poison the main pane's adaptive debounce.
  const renderPreviewHtml = useCallback(
    (content: string, costSink?: { current: number }, docPath?: string | null) => {
      // Defer rendering until the macros file has been loaded once for this
      // vault. Without this gate the first paint of a freshly-opened file uses
      // `macros = {}`, so any equation that relies on a user-defined macro
      // renders as red `\macro` source text (KaTeX's `throwOnError: false`
      // fallback). The async `loadMacros` then completes and triggers a second
      // render that fixes things: exactly the "top renders raw, scroll/edit
      // makes it correct" symptom users were reporting.
      if (!macrosReady) return ""
      const t0 = performance.now()
      try {
        // RAW pipeline output: NOT sanitized and NOT line-annotated here. The
        // commit effects hand this string to commitPreview() (previewMorph.ts),
        // which sanitizes to a DocumentFragment, annotates it in place, and
        // morphs, so the (KaTeX-heavy, potentially multi-MB) document HTML is
        // parsed ONCE per refresh instead of three times with two re-serializes.
        // This string must never reach the DOM by any other path.
        return renderMarkdown(
          content,
          macros,
          vault.vaultPath ?? undefined,
          wikiNames,
          bibMap,
          transclusionResolver,
          envRefResolver,
          {
            annotate: false,
            docPath: docPath ?? undefined,
            fileExists: imageExists,
            showChanges: true,
          },
        )
      } catch (e) {
        return renderErrorHtml(e)
      } finally {
        if (costSink) costSink.current = performance.now() - t0
      }
      // mermaidVersion / excalidrawVersion: deliberate cache-busters. They are not
      // read inside the callback; bumping them changes its identity so re-renders
      // that follow a mermaid/excalidraw SVG cache population read the freshly
      // stored SVGs and embed them inline.
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      macros,
      macrosReady,
      vault.vaultPath,
      wikiNames,
      bibMap,
      transclusionResolver,
      envRefResolver,
      imageExists,
      settings.language,
      mermaidVersion,
      excalidrawVersion,
    ],
  )

  const deferredPreviewContent = useDeferredValue(previewContent)

  // Skip the full renderMarkdown() entirely when the preview pane is hidden.
  // Previously this ran on every (debounced) keystroke regardless of visibility,
  // so drafting with the preview collapsed still paid the whole render cost.
  const previewHtml = useMemo(
    () =>
      settings.previewVisible
        ? // eslint-disable-next-line react-hooks/refs -- renderPreviewHtml reads vault files through refs on purpose so its identity stays stable while typing
          renderPreviewHtml(deferredPreviewContent, renderCostRef, vault.activeTabPath)
        : "",
    // vaultFilePathSet: a new or renamed image must refresh the preview.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      settings.previewVisible,
      renderPreviewHtml,
      deferredPreviewContent,
      vault.activeTabPath,
      vaultFilePathSet,
      // Results files rewritten by a pipeline: new content re-renders `val()`.
      vaultCsvFiles,
    ],
  )

  // Commit previewHtml via `commitPreview` (sanitize → annotate → block-level
  // morph, single parse) instead of `dangerouslySetInnerHTML`. Only the
  // top-level blocks that actually changed are replaced; unchanged blocks
  // (and their already-rendered diagram SVGs) keep their live DOM nodes, so a
  // one-character edit no longer re-parses + re-lays-out the whole document.
  // Deps include `deferredPreviewContent` (previewHtml's own source text) so
  // an edit that shifts source lines WITHOUT changing the rendered HTML byte
  // for byte (e.g. a blank line inserted) still re-annotates `data-source-line`
  // instead of leaving click-to-jump/scroll-sync pointing at stale lines.
  useLayoutEffect(() => {
    const el = previewContentRef.current
    if (!el) return
    // Measure the WHOLE commit (sanitize parse + annotate + morph + the layout
    // that follows, via rAF); it feeds the ADAPTIVE preview debounce below so
    // heavy docs re-render less often while light docs stay snappy.
    const t0 = performance.now()
    commitPreview(el, previewHtml, deferredPreviewContent)
    const id = requestAnimationFrame(() => {
      previewCostRef.current = performance.now() - t0
    })
    return () => cancelAnimationFrame(id)
    // settings.theme: diagrams are drawn with the active theme's tokens, so a
    // switch must replace the live SVGs even when the HTML string is unchanged.
  }, [previewHtml, deferredPreviewContent, settings.theme])

  const splitTab = useMemo(
    () => vault.openTabs.find((t) => t.path === splitFile) ?? null,
    [vault.openTabs, splitFile],
  )

  const deferredSplitContent = useDeferredValue(splitTab?.content ?? "")
  const splitLang = useMemo(
    () => previewLangTag(extractFrontmatter(deferredSplitContent)?.data, settings.language),
    [deferredSplitContent, settings.language],
  )

  const splitPreviewHtml = useMemo(
    // eslint-disable-next-line react-hooks/refs -- renderPreviewHtml reads vault files through refs on purpose so its identity stays stable while typing
    () => (splitTab ? renderPreviewHtml(deferredSplitContent, undefined, splitTab.path) : ""),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [renderPreviewHtml, splitTab, deferredSplitContent, vaultFilePathSet],
  )

  // Same single-parse commit (sanitize → annotate → morph) for the split
  // reference pane. Deps include `deferredSplitContent` for the same
  // stale-annotation reason as the main pane's commit effect above.
  useLayoutEffect(() => {
    const el = splitContentRef.current
    if (!el) return
    commitPreview(el, splitPreviewHtml, deferredSplitContent)
  }, [splitPreviewHtml, deferredSplitContent])

  // While the preview pane is hidden, `previewHtml` short-circuits to "" (see
  // the memo above): a refresh is just a cheap string state update, not a
  // real render/commit. Freezing the cost refs at their last (possibly heavy)
  // measured value would pin the adaptive preview delay near its ceiling for
  // consumers that keep reading `previewContent` while hidden (OutlinePanel,
  // breadcrumb heading, spellcheck lang, StatusBar counts): a 10x staleness
  // regression vs. the intended 150ms floor. Reset to 0 on hide; the refs
  // re-learn real costs once the preview is shown again.
  useEffect(() => {
    if (!settings.previewVisible) {
      renderCostRef.current = 0
      previewCostRef.current = 0
    }
  }, [settings.previewVisible])

  const previewNeedsMermaid = useMemo(() => previewHtml.includes("language-mermaid"), [previewHtml])

  const splitNeedsMermaid = useMemo(
    () => splitPreviewHtml.includes("language-mermaid"),
    [splitPreviewHtml],
  )

  // ── Mermaid diagram rendering ─────────────────────────────────────────────
  // Singleton init: importing mermaid is a ~600KB chunk and `initialize` is
  // not free. Cache both the module and the init promise so subsequent
  // re-renders (one per debounced keystroke!) don't redo this work.
  // (`mermaidVersion` is declared earlier so `renderPreviewHtml` can read it.)
  useEffect(() => {
    let cancelled = false

    if (!previewNeedsMermaid && !splitNeedsMermaid) return

    const renderInContainer = async (container: HTMLDivElement | null, suffix: string) => {
      if (!container) return
      const blocks = [...container.querySelectorAll<HTMLElement>("pre code.language-mermaid")]
      if (blocks.length === 0) return

      const mermaid = await getMermaid(container, settings.theme)
      if (cancelled) return

      let storedAny = false
      await Promise.all(
        blocks.map(async (el, index) => {
          const pre = el.parentElement
          if (!pre) return

          const sourceAttr = pre.getAttribute("data-mermaid-source-b64") ?? ""
          // Use the EXACT mermaid source from the b64 attribute, NOT el.textContent.
          // After the escHtml → markdown-it → sanitize → DOM round-trip, textContent
          // can differ from the original source, so the cache key written below would
          // never match the one environments.ts reads with (`mermaidChart`) → the
          // mermaid effect re-renders forever, pegging CPU until the WebView OOMs.
          // The b64 attr is `btoa(mermaidChart)` verbatim, so this round-trips exactly.
          const diagram = sourceAttr
            ? decodeURIComponent(escape(atob(sourceAttr)))
            : (el.textContent ?? "")
          const div = document.createElement("div")
          div.className = "mermaid-diagram"
          if (sourceAttr) div.setAttribute("data-mermaid-source-b64", sourceAttr)
          pre.replaceWith(div)

          try {
            const { svg } = await mermaid.render(
              `mermaid-${suffix}-${index}-${Math.random().toString(36).slice(2)}`,
              diagram,
            )
            if (cancelled) return
            const safe = sanitizeRenderedHtml(svg)
            div.innerHTML = safe
            // Populate the cache so future re-renders embed the SVG inline, but
            // ONLY for ComdTeX-generated blocks that carry the b64 source attr
            // (whose key matches what environments.ts reads). For a raw ```mermaid
            // fence there's no such attr, so caching under el.textContent would
            // never be hit and would just re-render every pass; skip it.
            if (sourceAttr) {
              setFlowchartSvg(diagram, safe)
              storedAny = true
            }
          } catch (err) {
            console.warn("Mermaid render failed", err)
            const fallback = document.createElement("pre")
            fallback.textContent = diagram
            const button = document.createElement("button")
            button.className = "mermaid-rerender-btn"
            button.textContent = "Re-render"
            button.onclick = () => setMermaidVersion((v) => v + 1)
            div.replaceChildren(button, fallback)
          }
        }),
      )

      // If we stored at least one fresh SVG, bump the version so the next
      // render of `previewHtml` (already debounced) reads the cache and
      // embeds the SVG directly into the markup, eliminating the flash of
      // source code that used to appear on every keystroke.
      if (storedAny) setMermaidVersion((v) => v + 1)
    }

    Promise.all([
      previewNeedsMermaid
        ? renderInContainer(previewPaneRef.current, "preview")
        : Promise.resolve(),
      splitNeedsMermaid ? renderInContainer(splitPreviewRef.current, "split") : Promise.resolve(),
    ]).catch((err) => console.error("Mermaid rendering failed", err))

    return () => {
      cancelled = true
    }
  }, [previewHtml, splitPreviewHtml, previewNeedsMermaid, splitNeedsMermaid, settings.theme])
  // mermaidVersion participates only as a trigger for renderPreviewHtml deps
  // (read below), not as a dep of this effect; it would cause a re-render loop.
  void mermaidVersion

  // ── Excalidraw static SVG rendering ───────────────────────────────────────
  // `:::excalidraw` blocks render to a placeholder in environments.ts (sync).
  // Here we lazy-import Excalidraw's `exportToSvg` (its own heavy chunk, only
  // fetched when a drawing is actually present in the preview), render each
  // scene to a static SVG, cache it, and bump a version so the next preview
  // render embeds the SVG inline. Mirrors the mermaid effect above.
  useEffect(() => {
    let cancelled = false
    const placeholders = previewPaneRef.current
      ? [
          ...previewPaneRef.current.querySelectorAll<HTMLElement>(
            ".excalidraw-block .excalidraw-placeholder",
          ),
        ]
      : []
    // Only blocks with a non-empty scene that isn't already cached need rendering.
    const pending = placeholders
      .map((el) => el.closest<HTMLElement>(".excalidraw-block"))
      .filter((block): block is HTMLElement => {
        const b64 = block?.getAttribute("data-excalidraw-scene") ?? ""
        return !!block && !!b64 && !getExcalidrawSvg(b64)
      })
    if (pending.length === 0) return

    ;(async () => {
      const { exportToSvg } = await import("@excalidraw/excalidraw")
      if (cancelled) return
      let storedAny = false
      for (const block of pending) {
        const b64 = block.getAttribute("data-excalidraw-scene") ?? ""
        try {
          const json = decodeURIComponent(escape(atob(b64)))
          const parsed = JSON.parse(json)
          const elements = Array.isArray(parsed.elements) ? parsed.elements : []
          if (elements.length === 0) continue
          const svgEl = await exportToSvg({
            elements,
            appState: { ...(parsed.appState ?? {}), exportBackground: true },
            files: parsed.files ?? null,
          })
          if (cancelled) return
          setExcalidrawSvg(b64, sanitizeRenderedHtml(svgEl.outerHTML))
          storedAny = true
        } catch (err) {
          console.warn("Excalidraw render failed", err)
        }
      }
      if (storedAny && !cancelled) setExcalidrawVersion((v) => v + 1)
    })().catch((err) => console.warn("Excalidraw export failed", err))

    return () => {
      cancelled = true
    }
  }, [previewHtml, excalidrawVersion])

  // Keep the renderer's placeholder text in sync with the active language.
  useEffect(() => {
    setExcalidrawPlaceholderText(t.excalidraw.placeholder)
  }, [t.excalidraw.placeholder])

  // ── Save the outgoing tab's view state ───────────────────────────────────
  // This runs during RENDER on purpose. The Editor is keyed by the active tab
  // path, so React disposes the old editor while committing this render; an
  // effect would fire too late and `editorRef.current` would already be the new
  // instance (or gone). Snapshotting here, synchronously, is also what fixes a
  // fast Ctrl+Tab landing on the wrong line: the old debounced save never ran.
  // `saveViewState` is idempotent, so StrictMode's double-render is harmless.
  const previousTabPathRef = useRef<string | null>(null)
  {
    const nextPath = vault.activeTabPath ?? null
    /* eslint-disable react-hooks/refs -- deliberate render-phase snapshot, see the comment above */
    if (previousTabPathRef.current !== nextPath) {
      const outgoing = previousTabPathRef.current
      previousTabPathRef.current = nextPath
      if (outgoing && editorRef.current) saveViewState(outgoing, editorRef.current)
    }
    /* eslint-enable react-hooks/refs */
  }

  // A local agent CLI runs with the open vault as its working directory.
  useEffect(() => {
    setAiVaultDir(vault.vaultPath)
  }, [vault.vaultPath])

  // ── Sync preview ─────────────────────────────────────────────────────────
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- shows the newly opened file at once; paired with the debounce cancel below so a stale timer cannot overwrite it
    setPreviewContent(vault.openFile ? vault.openFile.content : noFileContent(settings.language))
    // Cancel a pending preview debounce from the PREVIOUS file. Otherwise,
    // typing in file A and switching to file B within the debounce window lets
    // A's queued setPreviewContent fire after this effect set B's content; the
    // preview would render A while the editor shows B until the next keystroke.
    if (previewDebounceRef.current) {
      clearTimeout(previewDebounceRef.current)
      previewDebounceRef.current = undefined
    }
    // The cursor/scroll/fold restore now happens synchronously in the editor's
    // onMount (see `restoreEditorPlacement`): no timer, so it can neither race
    // the user's first keystrokes nor visibly jump after the file appears.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vault.openFile?.path, settings.language])

  // ── Vim mode ─────────────────────────────────────────────────────────────
  useEffect(() => {
    const editor = editorRef.current
    if (!editor || !vimStatusRef.current) return

    if (settings.vimMode) {
      enableVimMode(editor, vimStatusRef.current)
        .then((vm) => {
          vimRef.current = vm
        })
        .catch(console.error)
    } else {
      vimRef.current?.dispose()
      vimRef.current = null
    }
  }, [settings.vimMode])

  // ── Editor setup ─────────────────────────────────────────────────────────
  const handleBeforeMount: BeforeMount = useCallback((m) => {
    setupMonaco(m)
    setupMonacoTheming(m)
  }, [])

  /**
   * Put a freshly mounted editor back where the user left it: caret, scroll and
   * collapsed regions. Called from onMount, synchronously: the old 100 ms timer
   * both jumped visibly and raced the first keystrokes after a tab switch.
   */
  const restoreEditorPlacement = useCallback((editor: monaco.editor.IStandaloneCodeEditor) => {
    // A navigation jump (definition, link, usage in another note) names a spot.
    const reveal = activeFilePathRef.current
      ? vaultRef.current.takePendingReveal(activeFilePathRef.current)
      : null
    if (reveal) {
      editor.setPosition({ lineNumber: reveal.line, column: reveal.column })
      editor.revealLineInCenter(reveal.line)
      editor.focus()
      return
    }
    // An explicit jump (search hit, outline click, backlink) outranks the
    // remembered position: the user asked to go somewhere specific.
    if (pendingJumpRef.current !== null) {
      const line = pendingJumpRef.current
      pendingJumpRef.current = null
      editor.revealLineInCenter(line)
      editor.setPosition({ lineNumber: line, column: 1 })
      return
    }
    const path = activeFilePathRef.current
    if (!path) return
    if (restoreViewState(path, editor)) return

    // No stored state: this file is new to us. Honour the legacy cursor-only
    // map (pre-view-state builds) so upgrading users don't lose their place.
    const legacy = readLegacyCursor(path)
    if (legacy) {
      editor.setPosition({ lineNumber: legacy.line, column: legacy.col })
      editor.revealLineInCenter(legacy.line)
    }
    // Collapse the blocks that would otherwise bury the prose. An Excalidraw
    // scene is one base64 line that word-wraps into dozens of screen lines.
    const model = editor.getModel()
    if (!model) return
    if (!autoFoldExcalidrawRef.current) return
    const starts = findSpecialBlockStarts(model.getLinesContent(), AUTO_FOLD_BLOCKS)
    if (starts.length > 0) editor.trigger("comdtex", "editor.fold", { selectionLines: starts })
  }, [])

  const handleEditorMount: OnMount = useCallback(
    (editor, monaco) => {
      editorRef.current = editor
      setEditorInstance(editor)
      setCompletionCurrentFile(activeFilePathRef.current)
      setupEditorCommands(editor, monaco, () => listContinuationRef.current)
      // Palette keys on the editor itself: Monaco owns F1 and monaco-vim owns
      // Ctrl+P, so the window listener alone is not enough while it has focus.
      registerPaletteKeys(editor, monaco, () => ({
        openCommands: () => openPalette("commands"),
        openFiles: () => openPalette("files"),
        togglePreview: () =>
          updateSettings({ previewVisible: !settingsRef.current.previewVisible }),
      }))
      // Note: Monaco has built-in spell-check via browser (no config needed)
      linterDisposableRef.current?.dispose()
      linterDisposableRef.current = setupContentLinter(editor, monaco, () => ({
        ...lintSharedRef.current,
        docPath: vaultRef.current.openFile?.path,
        spellcheck: lintSpellEnabledRef.current,
        spellLang: lintSpellLangRef.current,
        spellMessage: lintSpellMessageRef.current,
      }))

      editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () => {
        const f = vault.openFile
        // PDF tabs are read-only: Ctrl+S would otherwise call saveFile with the
        // empty placeholder content and destroy the underlying PDF.
        if (f && f.mode !== "pdf") vault.saveFile(f.path, editor.getValue())
      })
      editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyMod.Shift | monaco.KeyCode.KeyS, () => {
        void (async () => {
          const path = await save({
            title: t.menus.saveAs,
            filters: [{ name: t.menus.documentsFilter, extensions: ["md", "tex"] }],
            defaultPath: suggestedSavePath(vault.openFile),
          })
          if (!path) return
          // Faithful save (masked, extension-aware): not a lossy export.
          await writeTextFileAtomic(path, toDiskContent(path, editor.getValue()))
          await vault.loadVault()
        })()
      })
      editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyO, () => {
        void vault.selectVault()
      })
      editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyMod.Shift | monaco.KeyCode.KeyF, () =>
        openPanel("search"),
      )
      // Ctrl/Cmd+B / Ctrl/Cmd+I: bold / italic. The command palette advertises
      // these shortcuts but Monaco has no default binding for them; wire them to
      // the same selection-aware insert the palette uses so they wrap the current
      // selection (matching the palette's snippets exactly).
      editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyB, () =>
        insertSnippet(editorRef.current, `**\${1:${tRef.current.toolbar.ph.text}}**`),
      )
      editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyI, () =>
        insertSnippet(editorRef.current, `_\${1:${tRef.current.toolbar.ph.text}}_`),
      )
      // Ctrl/Cmd+K inline AI edit. Monaco reserves Ctrl+K as a CHORD prefix
      // (Ctrl+K Ctrl+0 folds everything, Ctrl+K Ctrl+J unfolds); a plain Ctrl+K
      // command overrides it. Bound only while the AI assistant is on, through a
      // context key, so with AI off the chords work as documented.
      // Routed through a ref so this once-bound command always calls the latest handler.
      const aiCtx = editor.createContextKey("comdtexAiEnabled", aiEnabledRef.current)
      aiEnabledCtxRef.current = aiCtx
      editor.addCommand(
        monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyK,
        () => openCmdkRef.current(),
        "comdtexAiEnabled",
      )
      editor.onDidChangeCursorPosition((e) => {
        const nextCursor = { line: e.position.lineNumber, col: e.position.column }
        const previousCursor = cursorPosRef.current
        cursorPosRef.current = nextCursor
        if (nextCursor.line !== previousCursor.line) {
          if (cursorUiTimerRef.current) clearTimeout(cursorUiTimerRef.current)
          cursorUiTimerRef.current = undefined
          setCursorPos(nextCursor)
        } else {
          if (cursorUiTimerRef.current) clearTimeout(cursorUiTimerRef.current)
          cursorUiTimerRef.current = setTimeout(() => {
            cursorUiTimerRef.current = undefined
            setCursorPos(cursorPosRef.current)
          }, 100)
        }
        // Debounced view-state snapshot, so closing the app (or crashing) keeps
        // the place without waiting for a tab switch. The switch itself saves
        // synchronously during render: this timer is only the "still here" case,
        // and aborting on a path change keeps file A's state off file B's key.
        if (cursorSaveRef.current) clearTimeout(cursorSaveRef.current)
        const scheduledPath = activeFilePathRef.current
        cursorSaveRef.current = setTimeout(() => {
          const currentPath = activeFilePathRef.current
          if (!currentPath || currentPath !== scheduledPath) return
          saveViewState(currentPath, editor)
        }, 500)
      })
      // Expose a ref to current scroll state for syncScroll
      ;(editor as unknown as { _comdtexSyncRef?: boolean })._comdtexSyncRef = true
      editor.onDidChangeCursorSelection(() => {
        const model = editor.getModel()
        const sel = editor.getSelection()
        let nextSelectedWords = 0
        if (model && sel && !sel.isEmpty()) {
          const text = model.getValueInRange(sel)
          nextSelectedWords = text.trim() ? text.trim().split(/\s+/).length : 0
        }
        if (nextSelectedWords !== selectedWordsRef.current) {
          selectedWordsRef.current = nextSelectedWords
          setSelectedWords(nextSelectedWords)
        }
      })

      // Math hover preview
      mathHoverDisposableRef.current?.dispose()
      mathHoverDisposableRef.current = setupMathHover(
        editor,
        () => macrosRef.current,
        () => mathPreviewEnabledRef.current,
      )

      mathPreviewDisposableRef.current?.dispose()
      mathPreviewDisposableRef.current = setupDisplayMathPreview(
        editor,
        () => macrosRef.current,
        () => mathPreviewEnabledRef.current,
      )

      // Per-line comment gutter glyphs
      commentDecorationsRef.current?.dispose()
      commentDecorationsRef.current = setupCommentDecorations(editor, monaco, () => {
        // Click on a glyph: surface the comments panel.
        openPanel("comments")
      })

      // Keep-mark decorations: the ONLY place a `^^…^^` mark is visible.
      keepMarkDecorationsRef.current?.dispose()
      keepMarkDecorationsRef.current = setupKeepMarkDecorations(editor, monaco, () => {
        openPanel("keep")
      })

      // Tracked changes: decorations for CriticMarkup marks and the context
      // menu entries (the palette commands live in commands.ts).
      criticDecorationsRef.current?.dispose()
      criticDecorationsRef.current = setupCriticDecorations(editor, monaco, () => tRef.current)
      criticActionsRef.current?.()
      criticActionsRef.current = registerCriticActions(editor, tRef.current)

      // ── Editor → Preview double-click sync ───────────────────────────────────
      editor.onMouseDown((e) => {
        if (e.event.detail !== 2) return // only double-click
        const lineNum = e.target.position?.lineNumber
        if (!lineNum) return

        const preview = document.querySelector(".preview-content")
        if (!preview) return

        const annotated = Array.from(
          preview.querySelectorAll("[data-source-line]"),
        ) as HTMLElement[]
        if (annotated.length === 0) return

        let best: HTMLElement | null = null
        let bestLine = 0
        for (const el of annotated) {
          const l = parseInt(el.dataset.sourceLine ?? "0")
          if (l <= lineNum && l >= bestLine) {
            bestLine = l
            best = el
          }
        }

        if (best) {
          best.scrollIntoView({ behavior: "smooth", block: "center" })
          best.classList.add("sync-highlight")
          setTimeout(() => best?.classList.remove("sync-highlight"), 800)
        }
      })

      editor.focus()

      // Put the caret, the scroll and the collapsed regions back: synchronously,
      // while the editor is fresh and before the user can type into it.
      restoreEditorPlacement(editor)

      // Apply vim mode if already enabled in settings
      if (settings.vimMode && vimStatusRef.current) {
        enableVimMode(editor, vimStatusRef.current)
          .then((vm) => {
            vimRef.current = vm
          })
          .catch(console.error)
      }

      // Apply typewriter mode from settings
      applyTypewriterMode(editor, settings.typewriterMode)
    },
    [
      vault,
      settings.vimMode,
      settings.typewriterMode,
      t,
      openPanel,
      restoreEditorPlacement,
      openPalette,
      updateSettings,
    ],
  )

  const handleChange = useCallback(
    (value: string | undefined) => {
      const content = value ?? ""
      // Record what the user just typed so the external-content-sync effect can
      // tell "the editor already has this" (O(1) reference check) from a genuine
      // external change (conflict reload / replace / programmatic edit).
      lastEditorContentRef.current = content
      // Ignore onChange fires on mount / programmatic value change
      // Compare against the LIVE buffer (pending keystrokes), not React state,
      // which lags typing by up to 250ms: a stale comparison could swallow an
      // edit that reverts to the last committed text.
      const livePath = vault.openFile?.path
      const liveContent = livePath ? vault.getLiveContent(livePath) : undefined
      if (content !== (liveContent ?? vault.openFile?.content ?? "")) {
        vault.updateContent(content)
      }
      // Debounce preview 150ms to avoid re-rendering on every keystroke
      if (previewDebounceRef.current) clearTimeout(previewDebounceRef.current)
      previewDebounceRef.current = setTimeout(() => setPreviewContent(content), previewDelayMs())
    },
    [vault],
  )

  // Push EXTERNAL content changes into the Monaco model. The editor is now
  // uncontrolled (`defaultValue` + `key` per tab), so the user's own keystrokes
  // never round-trip through React's `value` (which made the library serialize
  // the whole document via `getValue()` on every keystroke). This effect only
  // does work when `openFile.content` differs from what the editor already has
  // (i.e. a conflict reload, vault-wide replace, todo/wikilink/backlink edit, or
  // a tab switch), all rare relative to typing.
  useEffect(() => {
    const ed = editorRef.current
    const file = vault.openFile
    if (!ed || !file || file.mode === "pdf") return
    if (file.content === lastEditorContentRef.current) return // O(1): the user's own typing
    // The editor is authoritative while the user is typing into it and their
    // edits have not reached disk yet. Anything we'd push in now (a tree
    // refresh, a re-read, a stale patch) is OLDER than what they can see, and
    // applying it is exactly the "text pastes/deletes itself mid-sentence" bug.
    // Leave `lastEditorContentRef` alone so the update is reconsidered, not lost.
    if (ed.hasTextFocus() && vault.hasPendingSave(file.path)) return
    lastEditorContentRef.current = file.content
    try {
      const model = ed.getModel()
      if (!model) return
      const current = model.getValue()
      if (current === file.content) return // already in sync (e.g. just switched tabs)
      // Smallest edit that reconciles the two, applied through the model's edit
      // stack: undo, folding, decorations and the selection all survive, where
      // `setValue()` would reset every one of them.
      const edit = minimalEdit(current, file.content)
      if (!edit) return
      const range = monacoRange(model, edit.start, edit.end)
      ed.executeEdits("externalSync", [{ range, text: edit.text }])
    } catch {
      /* editor disposed mid-swap: the key remount re-seeds it */
    }
    // Intentionally key on the content/mode PRIMITIVES, not the `vault.openFile`
    // object (whose identity changes every keystroke; depending on it would run
    // this effect per keystroke, defeating the purpose).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vault.openFile?.content, vault.openFile?.mode])

  // ── Ctrl/Cmd+K inline AI edit: open the floating prompt at the selection. ──
  const openCmdk = useCallback(() => {
    const editor = editorRef.current
    if (!editor) return
    // Gated when AI is off: a short hint, nothing else.
    if (!aiEnabledRef.current) {
      showToast(t.ai.cmdk.disabledHint, "info")
      return
    }
    const model = editor.getModel()
    if (!model) return
    const sel = editor.getSelection()
    const hasSelection = !!(sel && !sel.isEmpty())
    let range: monaco.IRange
    let selectionText = ""
    if (hasSelection && sel) {
      range = sel
      selectionText = model.getValueInRange(sel)
    } else {
      // Insert mode: a zero-width range at the cursor.
      const pos = editor.getPosition() ?? { lineNumber: 1, column: 1 }
      range = {
        startLineNumber: pos.lineNumber,
        startColumn: pos.column,
        endLineNumber: pos.lineNumber,
        endColumn: pos.column,
      }
    }
    setCmdkAnchor({ range, hasSelection, selectionText })
  }, [t])
  useEffect(() => {
    openCmdkRef.current = openCmdk
  }, [openCmdk])

  // ── FrontmatterPanel: write changed content back to the editor ────────────
  const handleFrontmatterChange = useCallback(
    (newContent: string) => {
      const editor = editorRef.current
      if (!editor) return
      editor.setValue(newContent)
      vault.updateContent(newContent)
      if (previewDebounceRef.current) clearTimeout(previewDebounceRef.current)
      previewDebounceRef.current = setTimeout(() => setPreviewContent(newContent), previewDelayMs())
    },
    [vault],
  )

  // ── OutlinePanel: drag-to-reorder document sections ──────────────────────
  // Move the dragged heading's whole section to before the target heading,
  // applied as a single full-document replace via executeEdits so it is a
  // single undoable change. Renumbering (equations/figures) happens at render.
  const handleOutlineReorder = useCallback(
    (fromLine: number, toLine: number) => {
      const editor = editorRef.current
      if (!editor) return
      const model = editor.getModel()
      if (!model) return
      const current = model.getValue()
      const next = reorderSection(current, fromLine, toLine)
      if (next === current) return
      const fullRange = model.getFullModelRange()
      editor.pushUndoStop()
      editor.executeEdits("outline-reorder", [{ range: fullRange, text: next }])
      editor.pushUndoStop()
      vault.updateContent(next)
      if (previewDebounceRef.current) clearTimeout(previewDebounceRef.current)
      previewDebounceRef.current = setTimeout(() => setPreviewContent(next), previewDelayMs())
    },
    [vault],
  )

  // ── Recent files ─────────────────────────────────────────────────────────
  const trackRecent = useCallback((path: string) => {
    setRecentFiles((prev) => {
      const next = [path, ...prev.filter((p) => p !== path)].slice(0, MAX_RECENT)
      saveRecentFiles(next)
      return next
    })
  }, [])

  const handleOpenFileNode = useCallback(
    (node: Parameters<typeof vault.openFileNode>[0]) => {
      if (node.type === "file" && vault.activeTabPath && vault.activeTabPath !== node.path) {
        setNavHistory((h) => [...h.slice(-49), vault.activeTabPath!])
        setNavFuture([])
      }
      vault.openFileNode(node)
      if (node.type === "file") trackRecent(node.path)
      // Depend on the stable methods (not the `vault` object, which is a fresh
      // literal every render) so this prop stays stable across keystrokes and
      // FileTree's React.memo actually holds. activeTabPath only changes on tab
      // switch (not while typing).
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [vault.openFileNode, vault.activeTabPath, trackRecent],
  )

  const goBack = useCallback(() => {
    if (navHistory.length === 0) return
    const prev = navHistory[navHistory.length - 1]
    const node = findVaultNodeByPath(prev)
    if (!node) return
    setNavHistory((h) => h.slice(0, -1))
    if (vaultRef.current.activeTabPath)
      setNavFuture((f) => [vaultRef.current.activeTabPath!, ...f.slice(0, 49)])
    vaultRef.current.openFileNode(node)
  }, [navHistory, findVaultNodeByPath])

  const goForward = useCallback(() => {
    if (navFuture.length === 0) return
    const next = navFuture[0]
    const node = findVaultNodeByPath(next)
    if (!node) return
    setNavFuture((f) => f.slice(1))
    if (vaultRef.current.activeTabPath)
      setNavHistory((h) => [...h.slice(-49), vaultRef.current.activeTabPath!])
    vaultRef.current.openFileNode(node)
  }, [navFuture, findVaultNodeByPath])

  // ── Editor navigation: definitions, links and usages (editorNavigation.ts) ──
  // Jumps to another note go through the same back/forward history as a tree
  // click; a jump inside the current note only moves the caret.
  const openEditorLocation = useCallback(
    (path: string, line: number, column: number) => {
      const current = vaultRef.current
      if (current.activeTabPath === path) {
        const editor = editorRef.current
        editor?.setPosition({ lineNumber: line, column })
        editor?.revealLineInCenter(line)
        editor?.focus()
        return
      }
      if (current.activeTabPath) {
        setNavHistory((h) => [...h.slice(-49), current.activeTabPath!])
        setNavFuture([])
      }
      void current.openFileAt(path, line, column)
      trackRecent(path)
    },
    [trackRecent],
  )
  useEffect(() => {
    configureEditorNavigation({
      getActivePath: () => activeFilePathRef.current,
      getFiles: () => vaultFilesRef.current,
      getLiveText: (path) => vaultRef.current.getLiveContent(path),
      // The same join the tabs use, so the opened tab matches on Windows too.
      getBibPath: async () =>
        vaultRef.current.vaultPath ? pathJoin(vaultRef.current.vaultPath, BIBTEX_FILENAME) : null,
      readText: async (path) => {
        try {
          return await readTextFile(path)
        } catch {
          return null
        }
      },
      openLocation: openEditorLocation,
      getStrings: () => t.editorNav,
      getLang: () => settings.language,
    })
  }, [openEditorLocation, t, settings.language])

  // ── Per-line comment handlers ─────────────────────────────────────────────
  const handleAddCommentAtCursor = useCallback(async () => {
    const vaultPath = vaultRef.current.vaultPath
    if (!vaultPath) {
      showToast(t.comments.noVault, "error")
      return
    }
    const editor = editorRef.current
    const file = vaultRef.current.openFile
    if (!editor || !file) {
      showToast(t.comments.noFile, "error")
      return
    }
    const pos = editor.getPosition()
    if (!pos) return
    const line = pos.lineNumber
    const lineText = file.content.split("\n")[line - 1] ?? ""
    // The app's own dialog: native prompts are blocked or ugly in Tauri webviews.
    const trimmed = await askText({
      title: t.naming.commentDialogTitle,
      label: t.comments.promptForBody,
      multiline: true,
    })
    if (!trimmed) return
    const comment: Comment = {
      id: generateCommentId(),
      filePath: commentToRelative(file.path, vaultPath),
      line,
      lineSnippet: makeLineSnippet(lineText),
      body: trimmed,
      author: "user",
      createdAt: new Date().toISOString(),
      resolved: false,
    }
    setComments((prev) => [...prev, comment])
    try {
      await addCommentToVault(vaultPath, comment)
      showToast(t.comments.addedToast, "success")
      openPanel("comments")
    } catch (e) {
      // Roll back on failure to keep state in sync with disk.
      setComments((prev) => prev.filter((c) => c.id !== comment.id))
      showToast(e instanceof Error ? e.message : String(e), "error")
    }
  }, [t, openPanel, askText])

  const handleDeleteComment = useCallback(
    async (id: string) => {
      if (!vault.vaultPath) return
      const removed = comments.find((c) => c.id === id)
      setComments((prev) => prev.filter((c) => c.id !== id))
      try {
        await deleteCommentInVault(vault.vaultPath, id)
        showToast(t.comments.deletedToast, "info")
      } catch (e) {
        // Roll back if write failed.
        if (removed) setComments((prev) => [...prev, removed])
        showToast(e instanceof Error ? e.message : String(e), "error")
      }
    },
    [vault.vaultPath, comments, t],
  )

  const handleToggleCommentResolved = useCallback(
    async (id: string) => {
      if (!vault.vaultPath) return
      const target = comments.find((c) => c.id === id)
      if (!target) return
      const next = !target.resolved
      setComments((prev) => prev.map((c) => (c.id === id ? { ...c, resolved: next } : c)))
      try {
        await updateCommentInVault(vault.vaultPath, id, { resolved: next })
      } catch (e) {
        setComments((prev) => prev.map((c) => (c.id === id ? { ...c, resolved: !next } : c)))
        showToast(e instanceof Error ? e.message : String(e), "error")
      }
    },
    [vault.vaultPath, comments],
  )

  const handleEditCommentBody = useCallback(
    async (id: string, body: string) => {
      if (!vault.vaultPath) return
      const original = comments.find((c) => c.id === id)
      if (!original) return
      setComments((prev) => prev.map((c) => (c.id === id ? { ...c, body } : c)))
      try {
        await updateCommentInVault(vault.vaultPath, id, { body })
      } catch (e) {
        setComments((prev) => prev.map((c) => (c.id === id ? { ...c, body: original.body } : c)))
        showToast(e instanceof Error ? e.message : String(e), "error")
      }
    },
    [vault.vaultPath, comments],
  )

  const handleToggleCommentAtCursor = useCallback(() => {
    const vaultPath = vaultRef.current.vaultPath
    if (!vaultPath) return
    const editor = editorRef.current
    const file = vaultRef.current.openFile
    if (!editor || !file) return
    const pos = editor.getPosition()
    if (!pos) return
    const filePath = file.path
    const match = comments.find(
      (c) => commentToAbsolute(c.filePath, vaultPath) === filePath && c.line === pos.lineNumber,
    )
    if (!match) {
      showToast(t.comments.noCommentAtCursor, "info")
      return
    }
    void handleToggleCommentResolved(match.id)
  }, [comments, handleToggleCommentResolved, t])

  const handleJumpToComment = useCallback(
    (absolutePath: string, line: number) => {
      const editor = editorRef.current
      const targetTab = vault.openTabs.find((tab) => tab.path === absolutePath)
      if (targetTab) {
        vault.switchTab(absolutePath)
        // Wait a tick for the tab switch to mount the new model.
        setTimeout(() => {
          editor?.revealLineInCenter(line)
          editor?.setPosition({ lineNumber: line, column: 1 })
          editor?.focus()
        }, 50)
        return
      }
      // File not open: open via the vault.
      const node = findVaultNodeByPath(absolutePath)
      if (node) {
        pendingJumpRef.current = line
        vault.openFileNode(node)
      } else {
        // Out-of-vault: just show the line in the current editor when paths match.
        if (vault.openFile?.path === absolutePath) {
          editor?.revealLineInCenter(line)
          editor?.setPosition({ lineNumber: line, column: 1 })
          editor?.focus()
        }
      }
    },
    [vault, findVaultNodeByPath],
  )

  // ── Navigation keyboard shortcuts ─────────────────────────────────────────
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (modalBlocksShortcut(e)) return
      if (e.altKey && e.key === "ArrowLeft") {
        e.preventDefault()
        goBack()
      }
      if (e.altKey && e.key === "ArrowRight") {
        e.preventDefault()
        goForward()
      }
      // Ctrl/Cmd + Shift + M → add a comment on the current line.
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key?.toLowerCase() === "m") {
        e.preventDefault()
        void handleAddCommentAtCursor()
      }
    }
    window.addEventListener("keydown", handler)
    return () => window.removeEventListener("keydown", handler)
  }, [goBack, goForward, handleAddCommentAtCursor])

  const searchVault = useCallback(() => openPanel("search"), [openPanel])

  // ── PDF preview: click-to-source ──────────────────────────────────────────
  // Two tiers. When the PDF came from a LOCAL engine, the panel resolves the
  // click through real SyncTeX and hands us the generated-tex line; the
  // texToSrc map (texLineMap.ts) turns that into an editor line. When the PDF
  // came from the WASM engine (which emits no SyncTeX), we fall back to the
  // heading shim below: match the nearest text snippet against headings.
  // The PDF viewer wrote a note (its annotations, exported): show it.
  const handlePdfNoteCreated = useCallback(
    (path: string) => {
      void (async () => {
        if (vault.vaultPath) await vault.refreshTree(vault.vaultPath)
        await vault.openFilePath(path)
      })()
    },
    [vault],
  )

  const handlePdfClickSource = useCallback(
    (
      page: number,
      _x: number,
      _y: number,
      nearestText: string,
      sync?: { file: string; line: number },
    ) => {
      void page
      void _x
      void _y
      const editor = editorRef.current
      if (!editor) return
      if (sync && syncTex) {
        const srcLine = syncTex.texToSrc[sync.line] ?? 0
        if (srcLine > 0) {
          const model = editor.getModel()
          const clamped = model ? Math.min(srcLine, model.getLineCount()) : srcLine
          editor.revealLineInCenter(clamped)
          editor.setPosition({ lineNumber: clamped, column: 1 })
          editor.focus()
          showToast(t.pdfPreview.jumpedToLine(clamped), "success", 2000)
          return
        }
      }
      if (!nearestText) return
      const model = editor.getModel()
      if (!model) return
      // Walk the document for a heading that matches the nearest text snippet.
      const needle = nearestText.toLowerCase().trim()
      if (needle.length < 2) return
      const lineCount = model.getLineCount()
      let bestLine = -1
      for (let i = 1; i <= lineCount; i++) {
        const line = model.getLineContent(i)
        const m = /^#{1,6}\s+(.+)$/.exec(line)
        if (!m) continue
        const heading = m[1].trim().toLowerCase()
        if (heading === needle || heading.startsWith(needle) || needle.startsWith(heading)) {
          bestLine = i
          break
        }
      }
      if (bestLine === -1) {
        // Fallback: any line containing the snippet.
        for (let i = 1; i <= lineCount; i++) {
          if (model.getLineContent(i).toLowerCase().includes(needle)) {
            bestLine = i
            break
          }
        }
      }
      if (bestLine > 0) {
        editor.revealLineInCenter(bestLine)
        editor.setPosition({ lineNumber: bestLine, column: 1 })
        editor.focus()
        showToast(t.pdfPreview.jumpedToHeading(nearestText), "success", 2000)
      } else {
        showToast(t.pdfPreview.headingNotFound(nearestText), "info", 2000)
      }
    },
    [t, syncTex],
  )

  // ── Forward sync: editor line -> PDF page (local compiles only) ───────────
  const handleShowInPdf = useCallback(() => {
    if (!syncTex) {
      showToast(t.pdfPreview.syncUnavailable, "info", 3500)
      return
    }
    const editor = editorRef.current
    const position = editor?.getPosition()
    if (!editor || !position) return
    const texLine = nearestTexLine(syncTex.texToSrc, position.lineNumber)
    if (texLine == null) {
      showToast(t.pdfPreview.syncNoMatch, "info", 2500)
      return
    }
    const data = parseSyncTex(syncTex.synctex)
    // The compiled job is a single generated .tex; the main input is tag 1 in
    // every engine's output, and forwardSync falls back across tags anyway.
    const box = forwardSync(data, 1, texLine)
    if (!box) {
      showToast(t.pdfPreview.syncNoMatch, "info", 2500)
      return
    }
    if (sidebarMode !== "pdfPreview") openPanel("pdfPreview")
    setPdfFocusPage((prev) => ({ page: box.page, seq: (prev?.seq ?? 0) + 1 }))
  }, [syncTex, t, sidebarMode, openPanel])

  const goToDefinition = useCallback(() => {
    const editor = editorRef.current
    if (!editor) return
    const position = editor.getPosition()
    if (!position) return
    const model = editor.getModel()
    if (!model) return
    const word = model.getWordAtPosition(position)
    if (!word) return

    // Try wikilink or citation first
    const line = model.getLineContent(position.lineNumber)
    const wikiMatch = /\[\[([^\]]+)\]\]/.exec(line)
    if (wikiMatch) {
      const targetName = wikiMatch[1].trim()
      const targetNode = vaultFileNodes.find(
        (f) => f.name === targetName || f.name === targetName + ".md",
      )
      if (targetNode) {
        handleOpenFileNode(targetNode)
        return
      }
    }

    const citeMatch = /@([a-zA-Z0-9_-]+)/.exec(line)
    if (citeMatch) {
      setCitationManagerOpen(true)
      return
    }

    // Try structural label
    const labelMatch = /@([a-zA-Z0-9_-]+):/.exec(line)
    if (labelMatch) {
      openPanel("labels")
      return
    }
  }, [handleOpenFileNode, vaultFileNodes, openPanel])

  useTouchpadGestures(
    {
      openCommandPalette: () => openPalette("commands"),
      nextTab,
      prevTab,
      searchVault,
      goToDefinition,
      zoomIn: () =>
        updateSettings({
          fontSize: Math.min(24, settings.fontSize + 1),
          previewFontSize: Math.min(24, settings.previewFontSize + 1),
        }),
      zoomOut: () =>
        updateSettings({
          fontSize: Math.max(11, settings.fontSize - 1),
          previewFontSize: Math.max(11, settings.previewFontSize - 1),
        }),
      resetZoom: () => updateSettings({ fontSize: 15, previewFontSize: 15 }),
    },
    settings.touchpadGestures && !!vault.vaultPath,
  )

  const handleOpenRecent = useCallback(
    (path: string) => {
      const node = findVaultNodeByPath(path)
      if (node) {
        handleOpenFileNode(node)
        return
      }
      // File not in current tree: show a helpful message
      showToast(t.app.fileNotInVault(displayBasename(path)), "error")
    },
    [findVaultNodeByPath, handleOpenFileNode, t],
  )

  const clearRecent = useCallback(() => {
    setRecentFiles([])
    localStorage.removeItem(RECENT_KEY)
  }, [])

  // ── Wikilink click in preview ─────────────────────────────────────────────
  const handlePreviewClick = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      const el = e.target as HTMLElement
      const editor = editorRef.current

      // ── In-page cross-reference: scroll the preview to the target ──────────
      // Must come first: a cross-reference link (@tbl:/@fig:/@sec:/@thm:, TOC
      // entries) sits inside a paragraph carrying `data-source-line`, so without
      // this branch the fallback at the bottom hijacks the click and jumps the
      // editor to the line the *reference* is written on instead of the target.
      // Wikilinks (`href="#"`) and cross-file env refs (`#env-x` names an id in
      // ANOTHER note) also start with `#`; they have their own branches below.
      // Until 1.33 this branch caught them first and did nothing, so clicking
      // [[note]] or `@doc@thm:x` in the preview went nowhere.
      const anchor = el.closest(
        'a[href^="#"]:not(.wikilink):not(.env-ref-cross)',
      ) as HTMLAnchorElement | null
      if (anchor) {
        e.preventDefault()
        const id = decodeURIComponent(anchor.getAttribute("href")?.slice(1) ?? "")
        // Attribute selector, not `#id`: ids like `env-thm:main` contain a colon,
        // which is a pseudo-class separator in a CSS id selector.
        const target = id
          ? previewPaneRef.current?.querySelector<HTMLElement>(
              `[id="${id.replace(/["\\]/g, "\\$&")}"]`,
            )
          : null
        if (target) {
          target.scrollIntoView({ behavior: "smooth", block: "center" })
          // A target already on screen cannot scroll; the flash shows where it is.
          target.classList.remove("sync-highlight")
          void target.offsetWidth
          target.classList.add("sync-highlight")
          setTimeout(() => target.classList.remove("sync-highlight"), 900)
        }
        return
      }

      // ── Any other link: never let the webview navigate away from the app ───
      // http(s)/mailto open in the system handler; wikilinks fall through to
      // their own branch below; everything else (relative, file:, etc.) is
      // swallowed because navigating would replace the whole UI.
      const linkEl = el.closest("a[href]") as HTMLAnchorElement | null
      if (linkEl && !linkEl.classList.contains("wikilink")) {
        e.preventDefault()
        const href = (linkEl.getAttribute("href") ?? "").trim()
        if (/^(https?:|mailto:)/i.test(href)) {
          openUrl(href).catch(() => showToast(href, "error"))
        }
        return
      }

      // Copy LaTeX from KaTeX
      const katexWrapper = el.closest(".katex-wrapper") as HTMLElement | null
      if (katexWrapper) {
        const expr = katexWrapper.dataset.expr
        if (expr) {
          navigator.clipboard.writeText(decodeURIComponent(expr)).then(() => {
            katexWrapper.classList.add("copied")
            showToast(t.app.copiedLatex, "success")
            setTimeout(() => katexWrapper.classList.remove("copied"), 1500)
          })
        }
        return
      }

      const heading = el.closest("h1, h2, h3, h4") as HTMLElement | null
      if (heading && editor && vault.openFile) {
        const headingText = (heading.textContent || "")
          .replace(/^\d+(?:\.\d+)*\s+/, "")
          .trim()
          .toLowerCase()
        const lines = vault.openFile.content.split("\n")
        const targetLine = lines.findIndex((line) => {
          const match = /^#{1,4}\s+(.+)$/.exec(line.trim())
          return match?.[1].trim().toLowerCase() === headingText
        })
        if (targetLine >= 0) {
          suppressPreviewScrollOnce.current = true
          editor.revealLineInCenter(targetLine + 1, 0) // smooth
          editor.setPosition({ lineNumber: targetLine + 1, column: 1 })
          editor.focus()
          return
        }
      }

      // ── Clickable checkboxes ───────────────────────────────────────────────
      if (el.classList.contains("preview-checkbox")) {
        const input = el as HTMLInputElement
        const lineIdx = parseInt(input.dataset.line ?? "-1")
        if (lineIdx >= 0 && vault.openFile) {
          // Edit the editor's OWN buffer: vault.openFile.content is React state
          // that lags typing by up to 250ms, and setValue() would wipe undo.
          const editor = editorRef.current
          const model = editor?.getModel()
          const toggle = (line: string) =>
            input.checked
              ? line.replace(/^(\s*)-\s\[ \]/, "$1- [x]")
              : line.replace(/^(\s*)-\s\[x\]/i, "$1- [ ]")
          // The browser has already flipped `checked`; the source line still
          // holds the previous state.
          const wasChecked = !input.checked
          if (editor && model) {
            const target = findTaskLineToToggle(
              model.getLineCount(),
              (i) => model.getLineContent(i + 1),
              lineIdx,
              wasChecked,
            )
            if (target >= 0) {
              const lineNo = target + 1
              const line = model.getLineContent(lineNo)
              const newLine = toggle(line)
              if (newLine !== line) {
                editor.pushUndoStop()
                editor.executeEdits("preview-checkbox", [
                  {
                    range: {
                      startLineNumber: lineNo,
                      startColumn: 1,
                      endLineNumber: lineNo,
                      endColumn: line.length + 1,
                    },
                    text: newLine,
                  },
                ])
                editor.pushUndoStop()
              }
            }
          } else {
            const lines = (
              vault.getLiveContent(vault.openFile.path) ?? vault.openFile.content
            ).split("\n")
            const target = findTaskLineToToggle(lines.length, (i) => lines[i], lineIdx, wasChecked)
            if (target >= 0) {
              lines[target] = toggle(lines[target])
              vault.updateContent(lines.join("\n"))
            }
          }
        }
        return
      }

      // ── Excalidraw: open the drawing editor for this block ─────────────────
      const exEdit = el.closest(".excalidraw-edit") as HTMLElement | null
      if (exEdit) {
        e.preventDefault()
        e.stopPropagation()
        const sceneB64 =
          exEdit.closest<HTMLElement>(".excalidraw-block")?.getAttribute("data-excalidraw-scene") ??
          ""
        const line = parseInt(exEdit.dataset.line ?? "", 10)
        setExcalidraw({
          open: true,
          sceneB64,
          targetLine: Number.isFinite(line) && line > 0 ? line : null,
        })
        return
      }

      // ── Cross-file environment ref navigation ──────────────────────────────
      // `@gp/calendario@def:x` → open the target file and jump to the env.
      // Must run BEFORE the `data-source-line` fallback below, which would
      // otherwise just move the cursor within the CURRENT file.
      const envCross = el.closest(".env-ref-cross") as HTMLElement | null
      if (envCross) {
        e.preventDefault()
        const docPath = envCross.dataset.target
        if (!docPath) return
        const node = findByVaultRelPath(vault.tree, docPath)
        if (!node) return
        const envLabel = envCross.dataset.envLabel
        if (envLabel) {
          const content = vaultFiles.find((file) => file.path === node.path)?.content ?? ""
          const line = content
            .split("\n")
            .findIndex((candidate) => candidate.includes(`{#${envLabel}}`))
          if (line >= 0) pendingJumpRef.current = line + 1
        }
        handleOpenFileNode(node)
        return
      }

      // ── Wikilink navigation ────────────────────────────────────────────────
      const link = el.closest(".wikilink") as HTMLElement | null
      if (link) {
        e.preventDefault()
        const wikiTarget = link.dataset.target
        if (!wikiTarget) return
        const node = findByName(vault.tree, wikiTarget)
        if (node) {
          const heading = link.dataset.heading
          if (heading) {
            const content = vaultFiles.find((file) => file.path === node.path)?.content ?? ""
            const line = content.split("\n").findIndex((candidate) => {
              const match = /^#{1,6}\s+(.+)$/.exec(candidate)
              return (
                match?.[1]
                  .replace(/\s*\{#[\w:.-]+\}\s*$/, "")
                  .trim()
                  .toLowerCase() === heading.toLowerCase()
              )
            })
            if (line >= 0) pendingJumpRef.current = line + 1
          }
          handleOpenFileNode(node)
        } else {
          // A link to a note that does not exist yet: offer to create it, saying
          // exactly where (next to this note, or where the link's own path says).
          const linkNotes = linkNotesRef.current
          const plan = linkNotes?.plan(wikiTarget, vault.openFile?.path)
          if (linkNotes && plan && !plan.problem) {
            void (async () => {
              let ok = false
              try {
                ok = await tauriConfirm(
                  `${t.naming.missingNoteCreate(plan.bare)}\n${t.naming.newNoteDestination(plan.rel)}`,
                  { title: "ComdTeX" },
                )
              } catch {
                /* dialog failed: create nothing */
              }
              if (ok) await linkNotes.create(wikiTarget, vault.openFile?.path, true)
            })()
          }
        }
        return
      }

      // ── Transclusion: click header / block to jump to source file ──────────
      const transclusion = el.closest(".transclusion") as HTMLElement | null
      if (transclusion && el.closest(".transclusion-header")) {
        const source = transclusion.dataset.source
        if (source) {
          const node = findByName(vault.tree, source)
          if (node) handleOpenFileNode(node)
        }
        return
      }

      // ── Fallback: jump editor to the source line of any annotated block ────
      // Single click anywhere inside an element (or descendant) carrying
      // `data-source-line` reveals that line in the editor and focuses it.
      if (editor) {
        let sourceEl = (e.target as Element).closest("[data-source-line]") as HTMLElement | null
        // A block without a line of its own (a generated caption, a table
        // cell) takes the nearest annotated block before it.
        if (!sourceEl) {
          const pane = (e.target as Element).closest(".preview-content")
          if (pane) {
            for (const el of pane.querySelectorAll<HTMLElement>("[data-source-line]")) {
              if (el.compareDocumentPosition(e.target as Node) & Node.DOCUMENT_POSITION_FOLLOWING)
                sourceEl = el
              else break
            }
          }
        }
        if (sourceEl) {
          const lineNum = parseInt(sourceEl.dataset.sourceLine ?? "", 10)
          if (Number.isFinite(lineNum) && lineNum > 0) {
            // Mark the cursor change as preview-originated so the scroll-sync
            // effect doesn't yank the preview back up to the section heading.
            suppressPreviewScrollOnce.current = true
            // ScrollType.Smooth = 0 (vs default Immediate = 1).
            editor.revealLineInCenter(lineNum, 0)
            editor.setPosition({ lineNumber: lineNum, column: 1 })
            editor.focus()
          }
        }
      }
    },
    [vault, vaultFiles, handleOpenFileNode, t],
  )

  // ── Wikilink hover preview ────────────────────────────────────────────────
  // Show a floating preview card with the first ~10 non-empty lines of the
  // target note when the user hovers (~300ms) over a rendered [[wikilink]].
  // The handler reads everything through refs so the effect's dep list stays
  // small: without this guard the listeners detach + reattach on every
  // keystroke (vaultFiles → macros → bibMap → transclusionResolver all churn
  // when the active tab content changes).
  const wikiHoverDataRef = useRef({
    tree: vault.tree,
    vaultFiles,
    vaultPath: vault.vaultPath,
    macros,
    wikiNames,
    bibMap,
    transclusionResolver,
    hoverLoading: t.preview.hoverLoading,
    hoverNotFound: t.preview.hoverNotFound,
  })
  useEffect(() => {
    wikiHoverDataRef.current = {
      tree: vault.tree,
      vaultFiles,
      vaultPath: vault.vaultPath,
      macros,
      wikiNames,
      bibMap,
      transclusionResolver,
      hoverLoading: t.preview.hoverLoading,
      hoverNotFound: t.preview.hoverNotFound,
    }
  })

  useEffect(() => {
    const pane = previewPaneRef.current
    if (!pane) return

    let timer: ReturnType<typeof setTimeout> | null = null
    let card: HTMLDivElement | null = null
    let currentLink: HTMLElement | null = null

    const removeCard = () => {
      if (timer) {
        clearTimeout(timer)
        timer = null
      }
      if (card && card.parentNode) card.parentNode.removeChild(card)
      card = null
      currentLink = null
    }

    const showCard = (link: HTMLElement, x: number, y: number) => {
      const target = link.dataset.target
      if (!target) return
      const data = wikiHoverDataRef.current
      const isBroken = link.classList.contains("wikilink-broken")
      card = document.createElement("div")
      card.className = "wikilink-hover-card"
      const W = 400,
        H = 300
      const left = Math.min(x + 12, window.innerWidth - W - 8)
      const top = Math.min(y + 16, window.innerHeight - H - 8)
      card.style.left = `${Math.max(8, left)}px`
      card.style.top = `${Math.max(8, top)}px`

      let html = ""
      if (isBroken) {
        html = `<div class="wikilink-hover-empty">${escapeHoverText(data.hoverNotFound)}</div>`
      } else {
        const node = findByName(data.tree, target)
        const fileEntry = node ? data.vaultFiles.find((f) => f.path === node.path) : undefined
        const content = fileEntry?.content
        if (content == null || content === "") {
          html = `<div class="wikilink-hover-empty">${escapeHoverText(data.hoverLoading)}</div>`
        } else {
          const parsed = extractFrontmatter(content)
          const body = parsed?.content ?? content
          const lines = body
            .split("\n")
            .filter((l) => l.trim() !== "")
            .slice(0, 10)
            .join("\n")
          try {
            const rendered = renderMarkdown(
              lines,
              data.macros,
              data.vaultPath ?? undefined,
              data.wikiNames,
              data.bibMap,
              data.transclusionResolver,
              undefined,
              { annotate: false },
            )
            html = sanitizeRenderedHtml(rendered)
          } catch {
            html = `<div class="wikilink-hover-empty">${escapeHoverText(data.hoverNotFound)}</div>`
          }
        }
      }
      card.innerHTML = html
      // Inside .app so the card resolves the active theme's tokens.
      ;(document.querySelector(".app") ?? document.body).appendChild(card)
    }

    const onOver = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null
      const link = target?.closest(".wikilink") as HTMLElement | null
      if (!link) return
      if (link === currentLink) return
      removeCard()
      currentLink = link
      const x = e.clientX,
        y = e.clientY
      timer = setTimeout(() => {
        timer = null
        showCard(link, x, y)
      }, 300)
    }

    const onOut = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null
      const link = target?.closest(".wikilink") as HTMLElement | null
      if (!link) return
      const related = e.relatedTarget as HTMLElement | null
      if (related && link.contains(related)) return
      removeCard()
    }

    pane.addEventListener("mouseover", onOver)
    pane.addEventListener("mouseout", onOut)
    return () => {
      pane.removeEventListener("mouseover", onOver)
      pane.removeEventListener("mouseout", onOut)
      removeCard()
    }
  }, [])

  // ── Preview → Editor double-click sync ───────────────────────────────────
  const handlePreviewDblClick = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      let el: HTMLElement | null = e.target as HTMLElement
      while (el && el !== e.currentTarget) {
        const line = el.dataset.sourceLine
        if (line) {
          const lineNum = parseInt(line)
          if (!isNaN(lineNum) && editorRef.current) {
            editorRef.current.revealLineInCenter(lineNum)
            editorRef.current.setPosition({ lineNumber: lineNum, column: 1 })
            editorRef.current.focus()
          }
          return
        }
        el = el.parentElement
      }
    },
    [editorRef],
  )

  // ── File actions ──────────────────────────────────────────────────────────
  const handleSave = useCallback(() => {
    const f = vaultRef.current.openFile
    const editor = editorRef.current
    // PDF tabs render via PdfPreviewPanel, not the Monaco editor: calling
    // editor.getValue() on a PDF tab returns the text-tab placeholder content
    // ("") and writing that back overwrites the user's PDF. Block save.
    if (f && f.mode !== "pdf" && editor) vaultRef.current.saveFile(f.path, editor.getValue())
  }, [])

  const handleSaveAs = useCallback(async () => {
    const editor = editorRef.current
    if (!editor) return
    const path = await save({
      title: t.menus.saveAs,
      filters: [{ name: t.menus.documentsFilter, extensions: ["md", "tex"] }],
      defaultPath: suggestedSavePath(vaultRef.current.openFile),
    })
    if (!path) return
    // Save As must persist the document faithfully (round-trippable), so write
    // the masked CMDX via toDiskContent (extension-aware, .md / .tex), never a
    // lossy Obsidian transform. (Obsidian/GFM export is handled by Export Markdown.)
    await writeTextFileAtomic(path, toDiskContent(path, editor.getValue()))
    await vaultRef.current.loadVault()
  }, [t])

  // Debounced: when autoRebuildPdf is on, the PDF panel is active, and there
  // is an existing pdfPath, recompile ~3s after content changes.
  useEffect(() => {
    if (!settings.autoRebuildPdf) return
    if (sidebarMode !== "pdfPreview") return
    if (!pdfPath) return
    const timer = setTimeout(() => {
      rebuildPdfInPlace()
    }, 3000)
    return () => clearTimeout(timer)
  }, [settings.autoRebuildPdf, sidebarMode, pdfPath, vault.openFile?.content, rebuildPdfInPlace])

  const handleVaultBackup = useCallback(async () => {
    if (!vault.vaultPath) return
    if (deps && !deps.zip) {
      showToast(t.app.zipMissing, "error", 6000)
      return
    }
    // ISO-style timestamp with safe characters: YYYY-MM-DD-HHmm
    const now = new Date()
    const pad = (n: number) => String(n).padStart(2, "0")
    const stamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}`
    const defaultName = `vault-backup-${stamp}.zip`
    const outPath = await save({
      filters: [{ name: "ZIP Archive", extensions: ["zip"] }],
      // Beside the vault folder, not wherever the dialog last was.
      defaultPath: `${pathDirname(vault.vaultPath)}/${defaultName}`,
    })
    if (!outPath) return
    try {
      const vaultName = vault.vaultPath.split(/[/\\]/).filter(Boolean).pop() ?? "vault"
      // Exclude noise: VCS, dependencies, agent state, drafts, LaTeX intermediates.
      const excludes = [
        `${vaultName}/.git/*`,
        `${vaultName}/node_modules/*`,
        `${vaultName}/.claude/*`,
        `${vaultName}/.comdtex-drafts/*`,
        `${vaultName}/*.log`,
        `${vaultName}/*.aux`,
        `${vaultName}/*.bbl`,
        `${vaultName}/*.blg`,
        // Also catch the same patterns at any nested depth
        `${vaultName}/**/.git/*`,
        `${vaultName}/**/node_modules/*`,
        `${vaultName}/**/*.log`,
        `${vaultName}/**/*.aux`,
        `${vaultName}/**/*.bbl`,
        `${vaultName}/**/*.blg`,
      ]
      const args = ["-r", outPath, vaultName, "-x", ...excludes]
      const cmd = Command.create("zip", args, { cwd: vault.vaultPath + "/.." })
      const result = await cmd.execute()
      if (result.code !== 0) throw new Error(result.stderr)
      showToast(t.app.backupSuccess, "success")
      await openPath(outPath)
    } catch (e) {
      showToast(t.app.backupError, "error")
      console.error(e)
    }
  }, [vault.vaultPath, t, deps])

  const handleCopyHtml = useCallback(async () => {
    const file = vaultRef.current.openFile
    if (!file) return
    try {
      const html = renderMarkdown(
        file.content,
        macros,
        vaultRef.current.vaultPath ?? undefined,
        wikiNames,
        bibMap,
        transclusionResolver,
        undefined,
        {
          annotate: false,
          docPath: file.path,
          fileExists: imageExists,
        },
      )
      await navigator.clipboard.writeText(sanitizeRenderedHtml(html))
      showToast(t.app.copiedHtml, "success")
    } catch {
      showToast(t.app.copyError ?? "Error al copiar", "error")
    }
  }, [macros, wikiNames, bibMap, transclusionResolver, imageExists, t])

  const handleCopyLatex = useCallback(async () => {
    const file = vaultRef.current.openFile
    if (!file) return
    try {
      let macrosText = ""
      const vaultPath = vaultRef.current.vaultPath
      if (vaultPath) {
        try {
          const mp = await pathJoin(vaultPath, MACROS_FILENAME)
          if (await exists(mp)) macrosText = await readTextFile(mp)
        } catch {
          /* ok */
        }
      }
      const title = file.name.replace(/\.[^.]+$/, "")
      const parsed = extractFrontmatter(file.content)
      const fm = parsed?.data
      const author = fm?.author as string | undefined
      const tex = (await import("./exporter")).exportToTex(
        resolveTransclusions(file.content, transclusionResolver),
        macrosText,
        (fm?.title as string) || title,
        author,
        {
          headerLeft: fm?.headerLeft as string,
          headerCenter: fm?.headerCenter as string,
          headerRight: fm?.headerRight as string,
          footerLeft: fm?.footerLeft as string,
          footerCenter: fm?.footerCenter as string,
          footerRight: fm?.footerRight as string,
        },
      )
      await navigator.clipboard.writeText(tex)
      showToast(t.app.copiedLatex, "success")
    } catch {
      showToast(t.app.copyError ?? "Error al copiar", "error")
    }
  }, [transclusionResolver, t])

  const handleSaveBib = useCallback(
    async (bibtexString: string) => {
      if (!vault.vaultPath) return
      const bibPath = await pathJoin(vault.vaultPath, BIBTEX_FILENAME)
      await writeTextFileAtomic(bibPath, bibtexString)
      await vault.loadVault()
      showToast(t.app.bibSaved, "success")
    },
    [vault, t],
  )

  // Persist references.bib without closing the manager and refresh the
  // in-memory bib map (used by "Add by DOI" for immediate availability).
  const handlePersistBib = useCallback(
    async (bibtexString: string) => {
      if (!vault.vaultPath) return
      const bibPath = await pathJoin(vault.vaultPath, BIBTEX_FILENAME)
      await writeTextFileAtomic(bibPath, bibtexString)
      setBibMap(parseBibtex(bibtexString))
    },
    [vault.vaultPath],
  )

  const handleFind = useCallback(() => editorRef.current?.trigger("menu", "actions.find", null), [])

  // ── Search & Replace: replace in a single file ───────────────────────────
  const handleReplaceInFile = useCallback(
    async (
      filePath: string,
      search: string,
      replace: string,
      opts: SearchReplaceOptions,
      target?: SearchReplaceTarget,
    ): Promise<number> => {
      try {
        // Prefer the open tab's in-memory content over disk: if the file has
        // unsaved edits, reading disk would run the replace against stale bytes
        // and then overwrite the user's edits. Route the write through
        // writeFileSafe so the pending autosave is cancelled (otherwise it could
        // fire after our write and clobber the replacement with the pre-edit
        // buffer) and the tab/draft/mtime stay consistent.
        const text = await currentText(filePath)
        const re = buildSearchRegExp(search, opts)
        if (!re) return 0
        const { count, content: newContent } = target
          ? replaceMatchAt(text, re, replace, target, opts)
          : replaceMatches(text, re, replace, opts)
        if (count === 0) return 0
        await vault.writeFileSafe(filePath, newContent)
        return count
      } catch (e) {
        showToast(t.app.replaceError((e as Error).message), "error")
        return 0
      }
    },
    [vault, t, currentText],
  )

  const handleBreadcrumbNavigate = useCallback(
    (path: string) => {
      const node = findVaultNodeByPath(path)
      if (node) {
        handleOpenFileNode(node)
        return
      }
      setSidebarMode("files")
    },
    [findVaultNodeByPath, handleOpenFileNode],
  )

  // ── Table editor: insert markdown at cursor ───────────────────────────────
  const handleInsertTable = useCallback((markdown: string) => {
    const editor = editorRef.current
    if (!editor) return
    const pos = editor.getPosition()
    editor.executeEdits("insert-table", [
      {
        range: {
          startLineNumber: pos?.lineNumber ?? 1,
          startColumn: pos?.column ?? 1,
          endLineNumber: pos?.lineNumber ?? 1,
          endColumn: pos?.column ?? 1,
        },
        text: markdown + "\n",
      },
    ])
    editor.focus()
    setTableEditorOpen(false)
  }, [])

  // ── Excalidraw drawing: open empty (insert) / save back into source ───────
  const handleInsertExcalidraw = useCallback(() => {
    setExcalidraw({ open: true, sceneB64: "", targetLine: null })
  }, [])

  const handleSaveExcalidraw = useCallback((sceneB64: string) => {
    const editor = editorRef.current
    setExcalidraw((prev) => {
      if (!editor) return { open: false, sceneB64: "", targetLine: null }
      const model = editor.getModel()
      if (!model) return { open: false, sceneB64: "", targetLine: null }

      if (prev.targetLine != null) {
        // Replace the body line of the existing `:::excalidraw` block. The block
        // is `:::excalidraw[title]\n<base64>\n:::`, so the source line at
        // `targetLine` is the OPENING fence; its body is the next line.
        const bodyLine = prev.targetLine + 1
        const lineCount = model.getLineCount()
        if (bodyLine <= lineCount) {
          const range = {
            startLineNumber: bodyLine,
            startColumn: 1,
            endLineNumber: bodyLine,
            endColumn: model.getLineMaxColumn(bodyLine),
          }
          editor.executeEdits("excalidraw-save", [{ range, text: sceneB64 }])
        }
      } else {
        // Insert a fresh block at the cursor.
        const pos = editor.getPosition()
        const line = pos?.lineNumber ?? 1
        const col = pos?.column ?? 1
        const text = `\n:::excalidraw\n${sceneB64}\n:::\n`
        editor.executeEdits("excalidraw-insert", [
          {
            range: { startLineNumber: line, startColumn: col, endLineNumber: line, endColumn: col },
            text,
          },
        ])
      }
      editor.focus()
      return { open: false, sceneB64: "", targetLine: null }
    })
  }, [])

  // ── Insert TOC ────────────────────────────────────────────────────────────
  // Inserts the live `[[toc]]` marker, which the renderer expands into an
  // always-current table of contents (auto-generated on every render) rather
  // than a one-off static snapshot that goes stale as headings change.
  // Selection-aware snippet insert used by palette "Insertar" commands. Shares
  // the exact wrap-when-selection logic the Toolbar uses.
  const palInsert = useCallback((snippet: string) => {
    insertSnippet(editorRef.current, snippet)
  }, [])

  const handleInsertToc = useCallback(() => {
    const editor = editorRef.current
    if (!editor) return
    const pos = editor.getPosition()
    editor.executeEdits("insert-toc", [
      {
        range: {
          startLineNumber: pos?.lineNumber ?? 1,
          startColumn: pos?.column ?? 1,
          endLineNumber: pos?.lineNumber ?? 1,
          endColumn: pos?.column ?? 1,
        },
        text: "[[toc]]\n",
      },
    ])
    editor.focus()
  }, [])

  /**
   * Run one of the editor's built-in edit commands from the menu bar.
   *
   * Paste is the odd one out: Chromium refuses `editor.action.clipboardPasteAction`
   * when it is not driven by a real paste gesture, so it silently does nothing.
   * Reading the clipboard ourselves and inserting through `executeEdits` gives a
   * working menu entry that still lands in the native undo stack.
   */
  const runEditorAction = useCallback(
    (id: EditorActionId) => {
      const editor = editorRef.current
      if (!editor) return
      editor.focus()

      if (id === "paste") {
        void navigator.clipboard
          .readText()
          .then((text) => {
            if (!text) return
            const selection = editor.getSelection()
            if (!selection) return
            editor.executeEdits("menu-paste", [{ range: selection, text }])
          })
          .catch(() => showToast(t.app.copyError, "error"))
        return
      }

      const ACTIONS: Record<Exclude<EditorActionId, "paste">, string> = {
        undo: "undo",
        redo: "redo",
        cut: "editor.action.clipboardCutAction",
        copy: "editor.action.clipboardCopyAction",
        selectAll: "editor.action.selectAll",
        duplicateLine: "editor.action.duplicateSelection",
        moveLineUp: "editor.action.moveLinesUpAction",
        moveLineDown: "editor.action.moveLinesDownAction",
        toggleComment: "editor.action.commentLine",
      }
      editor.trigger("menu", ACTIONS[id], null)
    },
    [t],
  )

  /**
   * Pad the table under the cursor so every row has the header's column count,
   * and re-align the pipes. Rows with missing cells still render (GFM just
   * fills them in silently), so this is a tidy-up, not a repair of broken output.
   */
  const handleNormalizeTable = useCallback(() => {
    const editor = editorRef.current
    const model = editor?.getModel()
    const pos = editor?.getPosition()
    if (!editor || !model || !pos) return

    const lines = model.getLinesContent()
    const block = findTableBlock(lines, pos.lineNumber - 1)
    if (!block) {
      showToast(t.palette.normalizeTableNone, "info")
      return
    }

    const normalized = normalizeTableBlock(lines.slice(block.start, block.end + 1))
    const original = lines.slice(block.start, block.end + 1)
    if (normalized.join("\n") === original.join("\n")) {
      showToast(t.palette.normalizeTableDone, "info")
      return
    }
    // One executeEdits over the whole block: a single undo step, and the caret
    // stays on the same row even though every line's width changed.
    editor.executeEdits("normalize-table", [
      {
        range: {
          startLineNumber: block.start + 1,
          startColumn: 1,
          endLineNumber: block.end + 1,
          endColumn: lines[block.end].length + 1,
        },
        text: normalized.join(model.getEOL()),
      },
    ])
    editor.setPosition({ lineNumber: pos.lineNumber, column: 1 })
    editor.focus()
    showToast(t.palette.normalizeTableDone, "success")
  }, [t])

  const handleOpenMacros = useCallback(async () => {
    const vaultPath = vaultRef.current.vaultPath
    if (!vaultPath) return
    const mp = await pathJoin(vaultPath, MACROS_FILENAME)
    if (!(await exists(mp))) await writeTextFileAtomic(mp, macrosTemplate(settings.language))
    await vaultRef.current.loadVault()
    await vaultRef.current.openFilePath(mp)
  }, [settings.language])

  // Dismiss the focus popover on Escape or a click outside it. The toolbar
  // button is excluded: it toggles, and letting this handler also fire would
  // close and reopen on the same press.
  useEffect(() => {
    if (!focusPopoverOpen) return
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node
      if (focusPopoverRef.current?.contains(target)) return
      if ((target as HTMLElement).closest?.(".menubar-direct-btn, .menubar-focus-clock")) return
      setFocusPopoverOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setFocusPopoverOpen(false)
    }
    document.addEventListener("mousedown", onDown)
    document.addEventListener("keydown", onKey)
    return () => {
      document.removeEventListener("mousedown", onDown)
      document.removeEventListener("keydown", onKey)
    }
  }, [focusPopoverOpen])

  // ── Folder rules ──────────────────────────────────────────────────────────
  const folderRules = useFolderRules(vault.vaultPath)
  /** The open rules editor, with the folder's rules already read from disk. */
  const [folderRulesEditor, setFolderRulesEditor] = useState<{
    dirPath: string
    rules: FolderRules | null
  } | null>(null)
  /** Folder preselected as the destination by "New from template" on a folder. */

  // Read the rules BEFORE opening: the modal seeds its form from them on mount,
  // so handing it a null that fills in later would leave the form blank.
  const handleEditFolderRules = useCallback(
    async (dirPath: string) => {
      const rules = await folderRules.readOwn(dirPath)
      setFolderRulesEditor({ dirPath, rules })
    },
    [folderRules],
  )

  // FileTree is memoised and re-renders with the whole vault; every prop it
  // gets must keep a stable identity or the memo does nothing. This wrapper
  // exists only to drop the promise without creating a new arrow in JSX.
  const editFolderRules = useCallback(
    (dir: string) => {
      void handleEditFolderRules(dir)
    },
    [handleEditFolderRules],
  )

  const handleSaveFolderRules = useCallback(
    async (dirPath: string, rules: FolderRules) => {
      try {
        await folderRules.write(dirPath, rules)
        showToast(t.folderRules.saved, "success")
      } catch (e) {
        showToast(e instanceof Error ? e.message : String(e), "error")
      }
    },
    [folderRules, t],
  )

  /**
   * Create a file honouring the destination folder's rules: filename pattern,
   * default template and default frontmatter.
   *
   * `explicitContent` short-circuits the template lookup: the template picker
   * already resolved which template to use, and the folder's default must not
   * override the user's explicit choice.
   */
  const createFileWithRules = useCallback(
    async (
      name: string,
      parentDir?: string,
      explicitContent?: string,
      opts?: { open?: boolean },
    ): Promise<string | null> => {
      const dir = parentDir ?? vaultRef.current.vaultPath
      const rules = dir ? await folderRules.resolve(dir) : null

      const fileName = applyFilenamePattern(rules, name)
      let content = explicitContent
      if (content === undefined) {
        const templateId = rules?.defaultTemplate
        const template = templateId
          ? [...TEMPLATES, ...loadCustomTemplates()].find((tpl) => tpl.id === templateId)
          : undefined
        content = template ? processTemplateVariables(templateBody(template), fileName) : ""
      }
      return vaultRef.current.createFile(
        fileName,
        applyFolderFrontmatter(rules, content),
        parentDir,
        opts,
      )
    },
    [folderRules],
  )

  // ── Where new things go ───────────────────────────────────────────────────
  // ONE rule for every create flow (tree buttons, context menu, palette,
  // template picker, quick fix): the selected folder, else the folder of the
  // selected or active file, else the vault root (fileNaming.targetFolder).
  // The tree owns the selection and reports it here.
  const treeSelectionRef = useRef<{ path: string | null; isDir: boolean }>({
    path: null,
    isDir: false,
  })
  const handleTreeSelection = useCallback((path: string | null, isDir: boolean) => {
    treeSelectionRef.current = { path, isDir }
  }, [])
  const resolveCreateDir = useCallback((): string => {
    const root = vaultRef.current.vaultPath ?? ""
    return targetFolder({
      vaultRoot: root,
      selectedPath: treeSelectionRef.current.path,
      selectedIsDir: treeSelectionRef.current.isDir,
      activePath: vaultRef.current.openFile?.path,
    })
  }, [])
  const getCreateFolderRel = useCallback(
    () => relativeFolder(vaultRef.current.vaultPath ?? "", resolveCreateDir()),
    [resolveCreateDir],
  )

  const [treeCreateReq, setTreeCreateReq] = useState<TreeCreateRequest | null>(null)
  const [treeRevealReq, setTreeRevealReq] = useState<TreeRevealRequest | null>(null)
  const treeNonce = useRef(0)
  /** Open the inline "new file / folder" row in the tree, in the target folder. */
  const startInlineCreate = useCallback(
    (kind: "file" | "folder") => {
      openPanel("files")
      setTreeCreateReq({ kind, nonce: ++treeNonce.current })
    },
    [openPanel],
  )
  /** Select a path in the tree, expanding to it and scrolling it into view. */
  const revealInTree = useCallback((path: string) => {
    setTreeRevealReq({ path, nonce: ++treeNonce.current })
  }, [])

  const handleTreeCreateFile = useCallback(
    async (name: string, parentDir?: string) => {
      await createFileWithRules(name, parentDir)
    },
    [createFileWithRules],
  )

  const handleTreeCreateFolder = useCallback(
    (name: string, parentDir?: string) => vaultRef.current.createFolder(name, parentDir),
    [],
  )

  const [templateFolderDefault, setTemplateFolderDefault] = useState("")
  /** Opens the template picker aimed at `dir`, or at the shared target folder. */
  const openTemplatePicker = useCallback(
    (dir?: string) => {
      setTemplateFolderDefault(dir ?? resolveCreateDir())
      setTemplateOpen(true)
    },
    [resolveCreateDir],
  )
  const handleNewFromTemplateIn = useCallback(
    (parentDir: string) => openTemplatePicker(parentDir),
    [openTemplatePicker],
  )
  const setTemplateOpenAtTarget = useCallback(
    (open: boolean) => (open ? openTemplatePicker() : setTemplateOpen(false)),
    [openTemplatePicker],
  )
  // Every folder of the vault, root first, with the names already in it.
  const templateFolders = useMemo(() => {
    const root = vault.vaultPath
    if (!root) return []
    const out = [{ path: root, rel: "", names: vault.tree.map((n) => n.name) }]
    const walk = (nodes: FileNode[]) => {
      for (const n of nodes) {
        if (n.type !== "dir") continue
        out.push({
          path: n.path,
          rel: relativeFolder(root, n.path),
          names: (n.children ?? []).map((c) => c.name),
        })
        if (n.children) walk(n.children)
      }
    }
    walk(vault.tree)
    return out
  }, [vault.tree, vault.vaultPath])

  const handleCreateFromTemplate = useCallback(
    async (name: string, content: string, parentDir: string) => {
      const root = vaultRef.current.vaultPath
      await createFileWithRules(name, parentDir === root ? undefined : parentDir, content)
    },
    [createFileWithRules],
  )

  /**
   * Create the note a `[[link]]` points to. It goes where the link says (a path
   * such as `physics/intro` names its folder), otherwise next to the note that
   * holds the link, otherwise the vault root; the tree reveals it afterwards.
   * `open: false` leaves the writer where they are (quick fix).
   */
  /** Where `[[link]]` would be created, vault-relative (null: no vault or a bad name). */
  const planNoteFromLink = useCallback(
    (link: string, fromPath: string | null | undefined) => {
      const root = vaultRef.current.vaultPath
      if (!root) return null
      const bare = link.trim().replace(/\.(md|tex|typ)$/i, "")
      const segs = bare.split("/").filter(Boolean)
      const name = segs.pop() ?? ""
      const folderRel = segs.length
        ? segs.join("/")
        : relativeFolder(root, targetFolder({ vaultRoot: root, activePath: fromPath }))
      let problem: string | null = null
      for (const part of [...segs, name]) {
        const p = validateName(part, "folder", [])
        if (p) {
          problem = nameProblemText(t.naming.problems, p, part)
          break
        }
      }
      return { bare, name, folderRel, rel: displayDestination(folderRel, `${name}.md`), problem }
    },
    [t],
  )

  const createNoteFromLink = useCallback(
    async (link: string, fromPath: string | null | undefined, open: boolean) => {
      const v = vaultRef.current
      const root = v.vaultPath
      const plan = planNoteFromLink(link, fromPath)
      if (!root || !plan) return null
      if (findByName(v.tree, plan.bare)) {
        showToast(t.vault.alreadyExists(plan.bare), "error")
        return null
      }
      if (plan.problem) {
        showToast(plan.problem, "error")
        return null
      }
      const { name } = plan
      const dir = plan.folderRel ? await pathJoin(root, ...plan.folderRel.split("/")) : root
      const created = await createFileWithRules(
        name,
        dir === root ? undefined : dir,
        `# ${name}\n`,
        { open },
      )
      if (created) revealInTree(created)
      return created
    },
    [createFileWithRules, revealInTree, planNoteFromLink, t],
  )
  useEffect(() => {
    linkNotesRef.current = { plan: planNoteFromLink, create: createNoteFromLink }
  }, [planNoteFromLink, createNoteFromLink])

  /**
   * Split the active document at its H2s into sibling files, replacing each
   * section with a `![[transclusion]]`.
   *
   * The intended use is the long "one file per subject, written class by class"
   * note: it keeps rendering identically (the transclusions inline the parts)
   * while each class becomes independently editable and linkable.
   */
  const handleSplitIntoSections = useCallback(async () => {
    const file = vaultRef.current.openFile
    const vaultPath = vaultRef.current.vaultPath
    if (!file || !vaultPath) return

    const { preamble, sections } = splitIntoSections(file.content, 2)
    if (sections.length < 2) {
      showToast(t.splitSections.needSections, "info")
      return
    }

    const dir = pathDirname(file.path)
    const stem = displayBasename(file.path).replace(/\.[^.]+$/, "")
    const ok = await tauriConfirm(t.splitSections.confirm(sections.length, stem), {
      title: t.splitSections.title,
      kind: "warning",
    })
    if (!ok) return

    try {
      const links: string[] = []
      for (const [i, section] of sections.entries()) {
        const name = `${stem}-${sectionSlug(section.title, i)}`
        const target = await pathJoin(dir, `${name}.md`)
        // Never clobber: a name collision means an existing note, and losing it
        // would be far worse than refusing to split.
        if (await exists(target)) {
          showToast(t.splitSections.exists(`${name}.md`), "error")
          return
        }
        await vaultRef.current.writeFileSafe(target, section.text)
        links.push(`![[${name}]]`)
      }
      // The original keeps its preamble and becomes an index of transclusions,
      // so the rendered output is unchanged.
      const rewritten = `${preamble.replace(/\s+$/, "")}\n\n${links.join("\n\n")}\n`
      await vaultRef.current.writeFileSafe(file.path, rewritten)
      await vaultRef.current.refreshTree(vaultPath)
      showToast(t.splitSections.done(sections.length), "success")
    } catch (e) {
      showToast(e instanceof Error ? e.message : String(e), "error")
    }
  }, [t])

  /**
   * Fill `{{?}}` gaps with the AI.
   *
   * With no argument it fills the gap under the cursor; `"all"` sweeps the whole
   * document. Every replacement goes through `executeEdits`, so the result is a
   * normal undo step and never touches the disk directly; the project's
   * standing rule for AI edits.
   */
  const handleFillGaps = useCallback(
    async (scope: "cursor" | "all" = "cursor") => {
      const editor = editorRef.current
      const model = editor?.getModel()
      if (!editor || !model) return
      if (!isAiReady(settingsRef.current)) {
        showToast(t.ai.cmdk.disabledHint, "info")
        return
      }

      const initialText = model.getValue()
      const cursorGap = gapAtOffset(
        initialText,
        model.getOffsetAt(editor.getPosition() ?? { lineNumber: 1, column: 1 }),
      )
      const remaining = scope === "all" ? findGaps(initialText).length : cursorGap ? 1 : 0

      if (remaining === 0) {
        showToast(scope === "all" ? t.aiGaps.noneFound : t.aiGaps.noGapAtCursor, "info")
        return
      }

      setFillingGaps(true)
      let filled = 0
      // Leading gaps the model returned nothing for. A successful fill REMOVES its
      // marker, so the list shrinks and this index keeps pointing at the next
      // unprocessed gap; without it, one unanswerable gap was re-sent on every
      // remaining iteration and the rest were never reached.
      let skipped = 0
      try {
        // Offsets are re-derived from the CURRENT model on every iteration:
        // filling one gap shifts every later offset, so precomputed ranges would
        // land in the wrong place.
        for (let n = 0; n < remaining; n++) {
          const current = model.getValue()
          const gap =
            scope === "all"
              ? findGaps(current)[skipped]
              : gapAtOffset(
                  current,
                  model.getOffsetAt(editor.getPosition() ?? { lineNumber: 1, column: 1 }),
                )
          if (!gap) break

          const answer = cleanGapCompletion(
            await sendInlineEdit(settingsRef.current, {
              instruction: gap.hint
                ? `Fill in the gap. The author's hint for what belongs here: ${gap.hint}`
                : "Fill in the gap with the text that belongs at this position.",
              selection: "",
              hasSelection: false,
              documentContext: gapContext(current, gap),
            }),
          )
          if (!answer) {
            skipped++
            continue
          }

          editor.executeEdits("fill-gap", [
            {
              range: monacoRange(model, gap.start, gap.end),
              text: answer,
            },
          ])
          filled++
        }
        showToast(
          filled > 0 ? t.aiGaps.filled(filled) : t.aiGaps.nothingGenerated,
          filled > 0 ? "success" : "info",
        )
      } catch (e) {
        showToast(e instanceof Error ? e.message : String(e), "error")
      } finally {
        setFillingGaps(false)
      }
    },
    [t],
  )

  // ── Quick fixes of the linter (codeActions.ts) ────────────────────────────
  // The fixes that leave the open document go through the vault's own write
  // paths: `createFile` (refuses to overwrite) and the references.bib write used
  // by the citation manager. Text fixes are Monaco edits and need nothing here.
  useEffect(() => {
    setCodeActionHost({
      getContext: () => ({
        ...lintSharedRef.current,
        docPath: vaultRef.current.openFile?.path,
      }),
      getActions: () => t.lint.actions,
      aiEnabled: () => isAiReady(settingsRef.current),
      fillGapAt: (line, column) => {
        editorRef.current?.setPosition({ lineNumber: line, column })
        void handleFillGaps("cursor")
      },
      // Next to the referring note (or where the link's own path says), without
      // leaving the document; the tree selects the new file.
      createNote: async (name) => {
        const v = vaultRef.current
        const created = await createNoteFromLink(name, v.openFile?.path, false)
        if (!created || !v.vaultPath) return false
        showToast(
          t.lint.actions.noteCreated(
            displayDestination(
              relativeFolder(v.vaultPath, pathDirname(created)),
              displayBasename(created),
            ),
          ),
          "success",
        )
        return true
      },
      addBibStub: async (key) => {
        const v = vaultRef.current
        if (!v.vaultPath) return false
        try {
          const bibPath = await pathJoin(v.vaultPath, BIBTEX_FILENAME)
          const open = v.openTabs.find((tab) => tab.path === bibPath)
          // The live buffer, not React state that lags typing by ~250 ms.
          const current = open
            ? (v.getLiveContent(bibPath) ?? open.content)
            : (await exists(bibPath))
              ? await readTextFile(bibPath)
              : BIB_TEMPLATE
          if (parseBibtex(current).has(key)) return true
          const next = `${current.replace(/\s+$/, "")}\n\n${bibStubFor(key)}\n`
          if (open) await v.writeFileSafe(bibPath, next)
          else await writeTextFileAtomic(bibPath, next)
          setBibMap(parseBibtex(next))
          showToast(t.lint.actions.bibStubAdded(key), "success")
          return true
        } catch {
          showToast(t.lint.actions.bibStubFailed, "error")
          return false
        }
      },
    })
    return () => setCodeActionHost(null)
  }, [t, handleFillGaps, createNoteFromLink])

  /** Turn an existing note into a reusable custom template. */
  const handleSaveAsTemplate = useCallback(
    async (node: FileNode) => {
      try {
        // Prefer the open tab's buffer: it may hold edits not yet on disk.
        const openTab = openTabsRef.current.find((tab) => tab.path === node.path)
        const raw = openTab
          ? openTab.content
          : toEditorContent(node.path, await readTextFile(node.path))
        const suggested = node.name.replace(/\.[^.]+$/, "")
        const name = await askText({
          title: t.naming.templateNameDialogTitle,
          label: t.folderRules.templateNamePrompt,
          initial: suggested,
        })
        if (!name) return
        saveCustomTemplate({
          name,
          description: t.templateModal.defaultDescription,
          icon: "file-text",
          content: parameterizeDocument(raw, node.name),
        })
        showToast(t.folderRules.savedAsTemplate(name), "success")
      } catch (e) {
        showToast(e instanceof Error ? e.message : String(e), "error")
      }
    },
    [t, askText],
  )

  /**
   * Rewrite the generated files declared by the folder under the cursor.
   *
   * A target that already holds hand-written content is skipped with a toast
   * rather than overwritten: regeneration must never destroy prose.
   */
  const handleRegenerateFolderFiles = useCallback(
    async (dirPath?: string) => {
      const vaultPath = vaultRef.current.vaultPath
      if (!vaultPath) return
      const dir =
        dirPath ?? (activeFilePathRef.current ? pathDirname(activeFilePathRef.current) : vaultPath)

      const rules = await folderRules.resolve(dir)
      if (!rules?.generated || rules.generated.length === 0) {
        showToast(t.folderRules.regenerateNoRules, "info")
        return
      }

      let written = 0
      for (const rule of rules.generated) {
        const targetPath = await pathJoin(dir, rule.file)
        try {
          if (await exists(targetPath)) {
            const current = await readTextFile(targetPath)
            if (!isGeneratedFile(current)) {
              showToast(t.folderRules.skippedNotGenerated(rule.file), "error")
              continue
            }
          }
          // The generated file must never feed itself: excluding it keeps a task
          // list from re-collecting the tasks it just wrote out.
          const scopeRoot = rule.scope === "vault" ? vaultPath : dir
          const sources = (await collectSourceFiles(scopeRoot, rule.scope === "vault")).filter(
            (file) => file.path !== targetPath,
          )
          await vaultRef.current.writeFileSafe(
            targetPath,
            runGenerator(rule.type, sources, undefined, settings.language),
          )
          written++
        } catch (e) {
          showToast(e instanceof Error ? e.message : String(e), "error")
        }
      }
      if (written > 0) {
        await vaultRef.current.refreshTree(vaultPath)
        showToast(t.folderRules.regenerated(written), "success")
      }
    },
    [folderRules, t, settings.language],
  )

  // ── Rename with wikilink refactor ─────────────────────────────────────────
  // ── Todo panel handlers ────────────────────────────────────────────────────
  const handleTodoNavigate = useCallback(
    (path: string, line: number) => {
      const node = findVaultNodeByPath(path)
      if (node) {
        pendingJumpRef.current = line
        handleOpenFileNode(node)
        setSidebarMode("files")
      }
    },
    [findVaultNodeByPath, handleOpenFileNode],
  )

  const handleTodoToggle = useCallback(
    (task: TaskItem) => {
      // toggleTask re-validates the task against the file as it is now (tab
      // buffer or fresh disk read) and writes through writeFileSafe, which
      // masks special blocks, cancels the per-path autosave and refreshes the
      // index. Surface failures instead of swallowing them.
      vault.toggleTask(task).catch((e) => {
        showToast(t.vault.errorSaving(e instanceof Error ? e.message : String(e)), "error")
      })
    },
    [vault, t],
  )

  const handleRenameFile = useCallback(
    async (oldPath: string, newName: string): Promise<string | null> => {
      const oldBasename = displayBasename(oldPath).replace(/\.[^.]+$/, "")
      const newBasename = newName.replace(/\.[^.]+$/, "")

      // Only offer refactor for .md files where the base name actually changes.
      // The question is asked first, but links are rewritten only AFTER the
      // rename succeeded: a refused rename (name taken, invalid) must not leave
      // every [[old]] pointing at a note that does not exist.
      let refactor: { re: RegExp; paths: string[] } | null = null
      if (oldBasename !== newBasename && oldPath.endsWith(".md")) {
        const re = new RegExp(
          `\\[\\[${oldBasename.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}((?:#[^\\]|]+)?)((?:\\|[^\\]]+)?)\\]\\]`,
          "g",
        )
        const markdownFiles = vaultFileNodes.filter(
          (file) => file.path !== oldPath && file.ext === "md",
        )
        const paths: string[] = []
        for (const file of markdownFiles) {
          const source = await currentText(file.path)
          re.lastIndex = 0
          if (source && re.test(source)) paths.push(file.path)
        }
        if (paths.length > 0) {
          try {
            const ok = await tauriConfirm(
              t.vault.renameRefactorConfirm(oldBasename, newBasename, paths.length),
              { title: "ComdTeX" },
            )
            if (ok) refactor = { re, paths }
          } catch {
            /* dialog cancelled */
          }
        }
      }

      const renamed = await vault.renameFile(oldPath, newName)
      if (!renamed) return null
      if (!refactor) return renamed

      let refactorCount = 0
      for (const path of refactor.paths) {
        // Re-read now: the user may have typed while the dialog was open.
        const source = await currentText(path)
        refactor.re.lastIndex = 0
        const matches = source.match(refactor.re)
        refactor.re.lastIndex = 0
        const updated = source.replace(refactor.re, `[[${newBasename}$1$2]]`)
        if (updated === source) continue
        // writeFileSafe masks special blocks, cancels the pending autosave
        // (lost-update guard), patches the open tab + refreshes mtime.
        await vault.writeFileSafe(path, updated)
        refactorCount += matches ? matches.length : 0
      }
      if (refactorCount > 0) showToast(t.vault.renameRefactorDone(refactorCount), "success")
      return renamed
      // Stable deps (open tabs read via ref) so FileTree's React.memo holds while typing.
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [t, vaultFileNodes, vault.renameFile, vault.writeFileSafe, currentText],
  )

  const handleOpenBib = useCallback(async () => {
    const vaultPath = vaultRef.current.vaultPath
    if (!vaultPath) return
    const bp = await pathJoin(vaultPath, BIBTEX_FILENAME)
    if (!(await exists(bp))) await writeTextFileAtomic(bp, BIB_TEMPLATE)
    await vaultRef.current.loadVault()
    await vaultRef.current.openFilePath(bp)
  }, [])

  // ── Helpers ───────────────────────────────────────────────────────────────
  /** Strips path components to prevent traversal (../../../ etc.) */
  const sanitizeFileName = (name: string) =>
    name
      .replace(/[/\\]/g, "_")
      .replace(/\.\./g, "__")
      .replace(/[<>:"|?*]/g, "_") || "file"

  /**
   * `name`, or `name-2`, `name-3`… until it does not exist inside `dir`.
   * Pasted screenshots very often share a name, and overwriting one silently
   * would destroy an image already referenced by another note.
   */
  const uniqueAssetName = useCallback(async (dir: string, name: string): Promise<string> => {
    const dot = name.lastIndexOf(".")
    const stem = dot > 0 ? name.slice(0, dot) : name
    const ext = dot > 0 ? name.slice(dot) : ""
    for (let n = 1; n < 1000; n++) {
      const candidate = n === 1 ? name : `${stem}-${n}${ext}`
      if (!(await exists(await pathJoin(dir, candidate)))) return candidate
    }
    return `${stem}-${timestampSlug()}${ext}`
  }, [])

  // ── Drag-and-drop images ──────────────────────────────────────────────────
  const handleDragOver = useCallback(
    (e: React.DragEvent) => {
      const hasFiles = Array.from(e.dataTransfer.items).some((i) => i.kind === "file")
      if (!hasFiles || !vault.vaultPath) return
      e.preventDefault()
      setDragOver(true)
    },
    [vault.vaultPath],
  )

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    if (!(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node)) {
      setDragOver(false)
    }
  }, [])

  const handleDrop = useCallback(
    async (e: React.DragEvent) => {
      e.preventDefault()
      setDragOver(false)
      if (!vault.vaultPath) return

      const IMAGE_EXTS = new Set(["png", "jpg", "jpeg", "gif", "svg", "webp", "bmp"])
      const files = Array.from(e.dataTransfer.files)

      for (const file of files) {
        const ext = file.name.split(".").pop()?.toLowerCase() ?? ""
        if (!IMAGE_EXTS.has(ext)) continue

        // @ts-expect-error Tauri/Chromium expose real path on File
        const sourcePath: string | undefined = file.path
        if (!sourcePath) {
          showToast(t.app.noFilePath, "error")
          continue
        }

        try {
          const assetsDir = await pathJoin(vault.vaultPath, "assets")
          await mkdir(assetsDir, { recursive: true })
          // Never clobber an asset already in assets/ (same rule as paste).
          const safeFileName = await uniqueAssetName(assetsDir, sanitizeFileName(file.name))
          const destPath = await pathJoin(assetsDir, safeFileName)
          await copyFile(sourcePath, destPath)
          await vault.loadVault()

          const editor = editorRef.current
          if (editor) {
            const pos = editor.getPosition()
            const insertion = `![${safeFileName.replace(/\.[^.]+$/, "")}](assets/${safeFileName})`
            editor.executeEdits("drag-drop", [
              {
                range: {
                  startLineNumber: pos?.lineNumber ?? 1,
                  startColumn: pos?.column ?? 1,
                  endLineNumber: pos?.lineNumber ?? 1,
                  endColumn: pos?.column ?? 1,
                },
                text: insertion,
              },
            ])
          }
          showToast(t.app.imageAdded(safeFileName), "success")
        } catch (err) {
          showToast(t.app.errCopyImage(err instanceof Error ? err.message : String(err)), "error")
        }
      }
    },
    [vault, t, uniqueAssetName],
  )

  // ── Image paste from clipboard (Ctrl+V) ──────────────────────────────────
  useEffect(() => {
    const handlePaste = async (e: ClipboardEvent) => {
      if (!vault.vaultPath) return
      const files = Array.from(e.clipboardData?.files ?? [])
      const images = files.filter((f) => f.type.startsWith("image/"))
      if (images.length === 0) return
      e.preventDefault()

      const IMAGE_EXTS: Record<string, string> = {
        "image/png": "png",
        "image/jpeg": "jpg",
        "image/gif": "gif",
        "image/webp": "webp",
        "image/svg+xml": "svg",
        "image/bmp": "bmp",
      }

      for (const file of images) {
        const ext = IMAGE_EXTS[file.type] ?? "png"
        // A screenshot pasted straight from the clipboard has no name at all;
        // a timestamp keeps successive pastes apart.
        const rawName = file.name || `pegada-${timestampSlug()}.${ext}`
        try {
          const assetsDir = await pathJoin(vault.vaultPath, "assets")
          await mkdir(assetsDir, { recursive: true })
          // Never clobber an existing asset: two screenshots both called
          // "image.png" would otherwise silently overwrite each other.
          const fileName = await uniqueAssetName(assetsDir, sanitizeFileName(rawName))
          const destPath = await pathJoin(assetsDir, fileName)

          // @ts-expect-error Tauri exposes file.path on clipboard File objects
          const sourcePath: string | undefined = file.path
          if (sourcePath) {
            await copyFile(sourcePath, destPath)
          } else {
            // No backing file on disk: the clipboard holds raw bytes (the normal
            // case for a screenshot). Write them ourselves rather than giving up,
            // which is what made "pegar imágenes" look unimplemented.
            await writeFile(destPath, new Uint8Array(await file.arrayBuffer()))
          }

          await vault.refreshTree(vault.vaultPath)
          const editor = editorRef.current
          if (editor) {
            const selection = editor.getSelection()
            const insertion = `![${fileName.replace(/\.[^.]+$/, "")}](assets/${fileName})`
            editor.executeEdits("paste", [
              {
                range: selection ?? {
                  startLineNumber: 1,
                  startColumn: 1,
                  endLineNumber: 1,
                  endColumn: 1,
                },
                text: insertion,
              },
            ])
          }
          showToast(t.app.imagePasted(fileName), "success")
        } catch (err) {
          showToast(t.app.errPasteImage(err instanceof Error ? err.message : String(err)), "error")
        }
      }
    }
    window.addEventListener("paste", handlePaste)
    return () => window.removeEventListener("paste", handlePaste)
  }, [vault, t, uniqueAssetName])

  // ── Resizers ──────────────────────────────────────────────────────────────
  const handleSidebarResize = useCallback((dx: number) => {
    setSidebarWidth((w) => Math.max(SIDEBAR_MIN, Math.min(SIDEBAR_MAX, w + dx)))
  }, [])

  const handleEditorResize = useCallback(
    (dx: number) => {
      const main = mainRef.current
      if (!main) return
      const available = main.clientWidth - sidebarWidth
      setEditorWidth((w) =>
        Math.max(EDITOR_MIN, Math.min(available * 0.75, (w || available / 2) + dx)),
      )
    },
    [sidebarWidth],
  )

  // ── Auto-update check ────────────────────────────────────────────────────
  useEffect(() => {
    const timer = setTimeout(() => {
      checkForUpdate().then((info) => {
        if (info.available) setUpdateInfo(info)
      })
    }, 3000)
    return () => clearTimeout(timer)
  }, [])

  // ── First-launch onboarding tour ────────────────────────────────────────
  useEffect(() => {
    if (!vault.vaultPath) return
    try {
      const seen = localStorage.getItem(STORAGE_KEYS.ONBOARDING_SEEN) === "true"
      if (!seen) {
        // small delay so the layout settles before the modal appears
        const timer = setTimeout(() => setOnboardingOpen(true), 600)
        return () => clearTimeout(timer)
      }
    } catch {
      /* localStorage unavailable */
    }
  }, [vault.vaultPath])

  const handleOnboardingClose = useCallback(() => {
    setOnboardingOpen(false)
    try {
      localStorage.setItem(STORAGE_KEYS.ONBOARDING_SEEN, "true")
    } catch {
      /* ignore */
    }
  }, [])

  // ── Daily notes ─────────────────────────────────────────────────────────
  const handleOpenDailyNote = useCallback(async () => {
    const vaultPath = vaultRef.current.vaultPath
    if (!vaultPath) {
      showToast(t.app.dailyNoteNoVault, "error")
      return
    }
    try {
      const date = new Date()
      const pad = (n: number) => String(n).padStart(2, "0")
      const dateStr = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
      const folder = (settings.dailyNotesFolder || "").trim()
      const filename = `${dateStr}.md`

      let filePath: string
      if (folder) {
        const dir = await pathJoin(vaultPath, folder)
        if (!(await exists(dir))) await mkdir(dir, { recursive: true })
        filePath = await pathJoin(dir, filename)
      } else {
        filePath = await pathJoin(vaultPath, filename)
      }

      const fileExists = await exists(filePath)
      if (!fileExists) {
        const tplRaw = settings.dailyNotesTemplate || "# {{date:YYYY-MM-DD}}\n\n"
        const content = processTemplateVariables(tplRaw, filename)
        await writeTextFileAtomic(filePath, content)
        await vaultRef.current.loadVault()
        showToast(t.app.dailyNoteCreated(displayDestination(folder, filename)), "success")
      } else {
        showToast(t.app.dailyNoteOpened(displayDestination(folder, filename)), "info")
      }
      await vaultRef.current.openFilePath(filePath)
    } catch (err) {
      showToast(t.app.dailyNoteError(err instanceof Error ? err.message : String(err)), "error")
    }
  }, [t, settings.dailyNotesFolder, settings.dailyNotesTemplate])

  // Daily notes shortcut (Ctrl+Shift+D)
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "d") {
        if (!settings.dailyNotesEnabled) return
        e.preventDefault()
        void handleOpenDailyNote()
      }
    }
    window.addEventListener("keydown", handler)
    return () => window.removeEventListener("keydown", handler)
  }, [settings.dailyNotesEnabled, handleOpenDailyNote])

  const handleInstallUpdate = async () => {
    setInstalling(true)
    try {
      await downloadAndInstallUpdate()
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      showToast(t.app.updateInstallFailed(msg), "error")
    } finally {
      setInstalling(false)
    }
  }

  // ── Command palette entries ───────────────────────────────────────────────
  // Memoized because AppContent re-renders per keystroke (~30/s during held-key
  // deletion); all ctx fields are stable callbacks/setters or rarely-changing
  // values, so recomputing the ~130-entry command list on every keystroke would
  // be wasted work.
  const paletteCommands: PaletteCommand[] = useMemo(
    () =>
      // eslint-disable-next-line react-hooks/refs -- openCmdkRef is only stored by the builder and read when a command runs, never during render
      buildPaletteCommands({
        t,
        deps,
        exportActions,
        handleSave,
        handleSaveAs,
        handleFind,
        openPanel,
        palInsert,
        setTableEditorOpen,
        handleNormalizeTable,
        handleRegenerateFolderFiles,
        handleSplitIntoSections,
        handleFillGaps,
        toggleFocusPopover,
        handleInsertToc,
        handleInsertExcalidraw,
        setCitationManagerOpen,
        setFocusMode,
        typewriterMode,
        syncScroll,
        wordWrap,
        minimapEnabled,
        spellcheck,
        updateSettings,
        handleCopyHtml,
        handleCopyLatex,
        handleVaultBackup,
        openCmdkRef,
        selectVault: vault.selectVault,
        openFromGit,
        setTemplateOpen: setTemplateOpenAtTarget,
        startInlineCreate,
        handleOpenDailyNote,
        handleOpenMacros,
        restoreExampleFiles: vault.restoreExampleFiles,
        handleOpenBib,
        setSettingsOpen,
        checkForUpdate,
        setUpdateInfo,
        handleAddCommentAtCursor,
        handleToggleCommentAtCursor,
        setOnboardingOpen,
        setHelpOpen,
        goBack,
        goForward,
        handleShowInPdf,
        openPalette,
        editorRef,
      }),
    [
      t,
      setTemplateOpenAtTarget,
      startInlineCreate,
      deps,
      exportActions,
      handleSave,
      handleSaveAs,
      handleFind,
      openPanel,
      palInsert,
      handleNormalizeTable,
      handleRegenerateFolderFiles,
      handleSplitIntoSections,
      handleFillGaps,
      toggleFocusPopover,
      handleInsertToc,
      handleInsertExcalidraw,
      typewriterMode,
      syncScroll,
      wordWrap,
      minimapEnabled,
      spellcheck,
      updateSettings,
      handleCopyHtml,
      handleCopyLatex,
      handleVaultBackup,
      vault.selectVault,
      openFromGit,
      handleOpenDailyNote,
      handleOpenMacros,
      vault.restoreExampleFiles,
      handleOpenBib,
      handleAddCommentAtCursor,
      handleToggleCommentAtCursor,
      goBack,
      goForward,
      handleShowInPdf,
      openPalette,
    ],
  )

  // ── Menu ──────────────────────────────────────────────────────────────────
  const hasFile = !!vault.openFile
  const hasVault = !!vault.vaultPath

  const recentEntries: MenuEntry[] = useMemo(
    () =>
      recentFiles.length > 0
        ? [
            { separator: true } as MenuEntry,
            { label: t.menus.recent, disabled: true, action: () => {} } as MenuEntry,
            ...recentFiles.map(
              (p) =>
                ({
                  label: displayBasename(p),
                  action: () => handleOpenRecent(p),
                }) as MenuEntry,
            ),
            { separator: true } as MenuEntry,
            { label: t.menus.clearRecent, action: clearRecent } as MenuEntry,
          ]
        : [],
    [recentFiles, t, handleOpenRecent, clearRecent],
  )

  const menus: MenuDef[] = useMemo(
    () =>
      buildMenus({
        t,
        hasFile,
        hasVault,
        deps,
        exportActions,
        selectVault: vault.selectVault,
        openFromGit,
        setTemplateOpen: setTemplateOpenAtTarget,
        startInlineCreate,
        handleSave,
        handleSaveAs,
        handleFind,
        openPanel,
        openPalette,
        setFocusMode,
        handleOpenMacros,
        handleOpenBib,
        setSettingsOpen,
        setHelpOpen,
        recentEntries,
        runEditorAction,
        handleNormalizeTable,
        handleRegenerateFolderFiles,
      }),
    [
      t,
      setTemplateOpenAtTarget,
      startInlineCreate,
      hasFile,
      hasVault,
      deps,
      exportActions,
      vault.selectVault,
      openFromGit,
      handleSave,
      handleSaveAs,
      handleFind,
      openPanel,
      handleOpenMacros,
      handleOpenBib,
      recentEntries,
      runEditorAction,
      handleNormalizeTable,
      handleRegenerateFolderFiles,
      openPalette,
    ],
  )

  const currentContent = vault.openFile?.content ?? noFileContent(settings.language)
  const editorFlex = editorWidth || undefined
  const showWelcome = !vault.vaultPath

  // Stable element so MenuBar's memo isn't defeated by a fresh child
  // element identity on every keystroke re-render.
  // Lets the Sync settings hand the user over to the Git panel instead of
  // telling them where to click.
  const [gitOpenSignal, setGitOpenSignal] = useState(0)
  // "Compare with round N" in the Git panel: the open note, vault-relative,
  // read live from the editor when asked.
  const reviewPath = vault.openFile?.path ?? null
  const reviewName = vault.openFile?.name ?? ""
  const reviewNote = useMemo(() => {
    const root = vault.vaultPath?.replace(/\\/g, "/").replace(/\/+$/, "")
    const abs = reviewPath?.replace(/\\/g, "/")
    if (!root || !abs || !abs.startsWith(root + "/")) return null
    return {
      relPath: abs.slice(root.length + 1),
      name: reviewName,
      getText: () => editorRef.current?.getValue() ?? vaultRef.current.openFile?.content ?? "",
    }
  }, [vault.vaultPath, reviewPath, reviewName])
  const renderChangesHtml = useCallback(
    (markdown: string) =>
      sanitizeRenderedHtml(
        renderMarkdown(
          markdown,
          macros,
          vault.vaultPath ?? undefined,
          wikiNames,
          bibMap,
          transclusionResolver,
          undefined,
          { annotate: false, showChanges: true },
        ),
      ),
    [macros, vault.vaultPath, wikiNames, bibMap, transclusionResolver],
  )
  const gitBarEl = useMemo(
    () => (
      <LazyRegion region="git-bar">
        <GitBar
          vaultPath={vault.vaultPath}
          openSignal={gitOpenSignal}
          reviewNote={reviewNote}
          renderChangesHtml={renderChangesHtml}
        />
      </LazyRegion>
    ),
    [vault.vaultPath, gitOpenSignal, reviewNote, renderChangesHtml],
  )

  // ── Command palette wiring ───────────────────────────────────────────────
  // Everything the palette's modes read comes from state the app already holds
  // (file tree, label index, bib map, open buffers); nothing here scans the disk.
  const paletteCtx = {
    getDocumentText: () => editorRef.current?.getValue() ?? vault.openFile?.content ?? null,
    // The live buffer first: an open note's cached copy is whatever the vault
    // last read, not what the user has typed since.
    // `vaultFiles` holds "" for a note nobody has read yet, which must read as
    // "not cached" so the palette loads it instead of reporting no headings.
    getFileText: (path: string) => {
      const live = vaultRef.current.getLiveContent(path)
      if (live !== undefined) return live
      return vaultFilesRef.current.find((f) => f.path === path)?.content || null
    },
    loadFileText: currentText,
    getCursorContext: () => {
      const editor = editorRef.current
      const model = editor?.getModel()
      const pos = editor?.getPosition()
      if (!editor || !model || !pos) return null
      return {
        ...computeCursorContext(
          model.getValue(),
          pos.lineNumber,
          pos.column,
          !editor.getSelection()?.isEmpty(),
        ),
        modelUri: model.uri.toString(),
      }
    },
    lineCount: () => editorRef.current?.getModel()?.getLineCount() ?? 1,
    onGoToLine: (line: number, column = 1) => {
      const editor = editorRef.current
      editor?.setPosition({ lineNumber: line, column })
      editor?.revealLineInCenter(line)
      editor?.focus()
    },
    onOpenPath: (path: string, line?: number) => {
      // A jump to a line goes through the same open-at path as every other
      // navigation: its target expires on its own and a failed open leaves
      // nothing behind to fire on a later one.
      if (line) {
        openEditorLocation(path, line, 1)
        return
      }
      const node = findVaultNodeByPath(path)
      if (!node) return
      handleOpenFileNode(node)
    },
    onInsertCitation: (key: string) => {
      const editor = editorRef.current
      const model = editor?.getModel()
      const pos = editor?.getPosition()
      if (!editor || !model || !pos) return
      const edit = citationInsertEdit(model.getLineContent(pos.lineNumber), pos.column, key)
      if (edit) {
        editor.executeEdits("palette-cite", [
          {
            range: {
              startLineNumber: pos.lineNumber,
              endLineNumber: pos.lineNumber,
              startColumn: edit.startColumn,
              endColumn: edit.endColumn,
            },
            text: edit.text,
          },
        ])
      }
      editor.focus()
    },
    onInsertReference: (text: string) => {
      const editor = editorRef.current
      const selection = editor?.getSelection()
      if (!editor || !selection) return
      editor.executeEdits("palette-ref", [{ range: selection, text, forceMoveMarkers: true }])
      editor.focus()
    },
    onInsertSymbol: (latex: string) => {
      const editor = editorRef.current
      const model = editor?.getModel()
      const selection = editor?.getSelection()
      if (!editor || !model || !selection) return
      const line = model.getLineContent(selection.startLineNumber)
      const before = line.slice(0, selection.startColumn - 1)
      const inMath = isInMath(model, selection.startLineNumber, before)
      // A command followed directly by a letter would read as a longer command.
      const next = model.getLineContent(selection.endLineNumber)[selection.endColumn - 1] ?? ""
      const text = inMath ? (/[A-Za-z]/.test(next) ? latex + " " : latex) : "$" + latex + "$"
      editor.pushUndoStop()
      editor.executeEdits("palette-symbol", [{ range: selection, text, forceMoveMarkers: true }])
      editor.pushUndoStop()
      editor.focus()
    },
    onOpenSetting: (section: string) => {
      setSettingsSection(section)
      setSettingsOpen(true)
    },
    // With no vault there is nowhere to write: the palette explains instead.
    onCreateNote: vault.vaultPath
      ? (fileName: string, folderRel: string) => {
          const root = vault.vaultPath
          if (!root) return
          void (async () => {
            const parentDir = folderRel ? await pathJoin(root, ...folderRel.split("/")) : root
            // The note opens with the cursor in it; the tree selects it through the active tab.
            await createFileWithRules(fileName, parentDir === root ? undefined : parentDir)
          })()
        }
      : undefined,
    getCreateFolderRel,
  }
  const cloneEl = cloneOpen ? (
    <CloneVaultModal
      open
      onClose={() => setCloneOpen(false)}
      onCloned={(path) => {
        void vault.selectVault(path)
      }}
    />
  ) : null

  const paletteEl = (
    <CommandPalette
      key={paletteReq.nonce}
      open={paletteReq.open}
      initialMode={paletteReq.mode}
      intent={paletteReq.intent}
      onClose={closePalette}
      files={vaultFileNodes}
      vaultRoot={vault.vaultPath}
      commands={paletteCommands}
      recentFiles={recentFiles.map((p) => ({ path: p, name: displayBasename(p) }))}
      activeFilePath={vault.activeTabPath}
      labels={paletteLabels}
      bib={bibMap}
      {...paletteCtx}
    />
  )

  const themeAttr =
    settings.theme === "vs" ? "light" : settings.theme === "hc-black" ? "hc" : "dark"

  if (showWelcome) {
    return (
      <div className={`app${focusMode ? " focus-mode" : ""}`} data-theme={themeAttr}>
        <div className="app-header">
          <TitleBar
            filename={undefined}
            isDirty={false}
            onClose={handleCloseRequest}
            onSettingsClick={() => setSettingsOpen(true)}
          />
        </div>
        <WelcomeScreen
          onOpenVault={() => {
            void vault.selectVault()
          }}
          onCreateVault={() => {
            void vault.createVault()
          }}
          onOpenFromGit={openFromGit}
          recentVaults={vault.recentVaults}
          onOpenRecent={(path) => {
            void vault.selectVault(path)
          }}
        />
        <ToastContainer />
        {paletteEl}
        <LazyRegion region="dialog">
          <SettingsModal
            key={settingsSection ?? "default"}
            open={settingsOpen}
            settings={settings}
            initialSection={settingsSection}
            cloudProvider={cloudInfo?.provider ?? null}
            syncPosture={vaultSyncPosture}
            onOpenGit={() => {
              setSettingsOpen(false)
              setSettingsSection(undefined)
              setGitOpenSignal((n) => n + 1)
            }}
            onClose={() => {
              setSettingsOpen(false)
              setSettingsSection(undefined)
            }}
            onChange={updateSettings}
          />
          <HelpModal open={helpOpen} onClose={() => setHelpOpen(false)} />
          {cloneEl}
        </LazyRegion>
      </div>
    )
  }

  return (
    <div className={`app${focusMode ? " focus-mode" : ""}`} data-theme={themeAttr}>
      <div className="app-header">
        <MenuBar menus={menus}>{gitBarEl}</MenuBar>
        <TitleBar
          filename={vault.openFile?.name}
          isDirty={vault.openFile?.isDirty}
          onClose={handleCloseRequest}
          onSettingsClick={() => setSettingsOpen(true)}
        />
      </div>
      {deps && (!deps.pandoc || !deps.zip) && (
        <DepsWarning
          deps={deps}
          useWasmTex={settings.useWasmTex}
          dismissed={depsDismissed}
          onDismiss={dismissDep}
        />
      )}
      {settings.cloudSyncBannerEnabled &&
        cloudSuggestion &&
        !cloudBannerDismissed &&
        vault.vaultPath && (
          <CloudSyncBanner provider={cloudSuggestion} onDismiss={dismissCloudBanner} />
        )}
      <div className="topbar">
        <Toolbar
          editorRef={editorRef}
          sidebarMode={sidebarMode}
          setSidebarMode={togglePanel}
          focusClock={focusClock}
          focusOpen={focusPopoverOpen}
          onToggleFocus={toggleFocusPopover}
        />
      </div>

      <div className="main" ref={mainRef}>
        {/* ── Sidebar ── */}
        <div
          className={`sidebar${sidebarCollapsed ? " sidebar-collapsed" : ""}`}
          style={sidebarCollapsed ? undefined : { width: sidebarWidth, overflow: "auto" }}
        >
          <div className="sidebar-header">
            <button
              className="sidebar-collapse-btn"
              onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
              title={sidebarCollapsed ? t.sidebar.expand : t.sidebar.collapse}
              aria-label={sidebarCollapsed ? t.sidebar.expand : t.sidebar.collapse}
              aria-expanded={!sidebarCollapsed}
            >
              {sidebarCollapsed ? "»" : "«"}
            </button>
          </div>
          {!sidebarCollapsed && (
            <>
              <div className="sidebar-content">
                {sidebarMode === "files" && (
                  <FileTree
                    vaultPath={vault.vaultPath}
                    tree={vault.tree}
                    activePath={vault.openFile?.path ?? null}
                    isLoading={vault.isLoading}
                    onSelectVault={handleSelectVault}
                    onOpenFile={handleOpenFileNode}
                    onCreateFile={handleTreeCreateFile}
                    onCreateFolder={handleTreeCreateFolder}
                    onNewFromTemplate={handleNewFromTemplateIn}
                    onEditFolderRules={editFolderRules}
                    onSaveAsTemplate={handleSaveAsTemplate}
                    onDeleteFile={vault.deleteFile}
                    onRenameFile={handleRenameFile}
                    onMoveFile={vault.moveFile}
                    conflictPaths={cloudConflictPaths}
                    onConflictClick={handleConflictClick}
                    createRequest={treeCreateReq}
                    revealRequest={treeRevealReq}
                    onSelectionChange={handleTreeSelection}
                  />
                )}
                {sidebarMode === "search" && (
                  <SearchPanel
                    onSearch={vault.search}
                    onOpenResult={(path, line) => {
                      const node = findVaultNodeByPath(path)
                      if (!node) return
                      if (line !== undefined) pendingJumpRef.current = line
                      handleOpenFileNode(node)
                      setSidebarMode("files")
                    }}
                    onReplaceAll={async (query, replacement, opts) => {
                      const count = await vault.replaceInVault(query, replacement, opts)
                      if (count > 0) showToast(t.search.replaced(count), "success")
                      return count
                    }}
                  />
                )}
                {sidebarMode === "searchReplace" && vault.vaultPath && (
                  <LazyRegion region="panel">
                    <SearchReplacePanel
                      vaultPath={vault.vaultPath}
                      onOpenFile={(path, line) => {
                        const node = findVaultNodeByPath(path)
                        if (!node) return
                        if (line !== undefined) pendingJumpRef.current = line
                        handleOpenFileNode(node)
                        setSidebarMode("files")
                      }}
                      onReplaceInFile={handleReplaceInFile}
                      state={searchReplaceState}
                    />
                  </LazyRegion>
                )}
                {sidebarMode === "outline" && (
                  <OutlinePanel
                    content={previewContent}
                    editorRef={editorRef}
                    activeLine={cursorPos.line}
                    onReorder={handleOutlineReorder}
                  />
                )}
                {sidebarMode === "backlinks" && (
                  <BacklinksPanel
                    currentFile={vault.openFile}
                    tree={vault.tree}
                    onSearch={vault.search}
                    onOpenFile={(node, line) => {
                      if (line !== undefined) pendingJumpRef.current = line
                      handleOpenFileNode(node)
                      setSidebarMode("files")
                    }}
                  />
                )}
                {sidebarMode === "tags" && (
                  <TagPanel
                    files={vaultFiles}
                    onOpenFile={(path, line) => {
                      const node = findVaultNodeByPath(path)
                      if (node) {
                        if (line !== undefined) pendingJumpRef.current = line
                        handleOpenFileNode(node)
                        setSidebarMode("files")
                      }
                    }}
                  />
                )}
                {sidebarMode === "labels" && (
                  <LabelsPanel
                    files={vaultFiles}
                    onOpenFile={(path, line) => {
                      const node = findVaultNodeByPath(path)
                      if (node) {
                        if (line !== undefined) pendingJumpRef.current = line
                        handleOpenFileNode(node)
                        setSidebarMode("files")
                      }
                    }}
                  />
                )}
                {sidebarMode === "keep" && (
                  <KeepPanel
                    files={vaultFiles}
                    onOpenFile={(path, line) => {
                      const node = findVaultNodeByPath(path)
                      if (node) {
                        if (line !== undefined) pendingJumpRef.current = line
                        handleOpenFileNode(node)
                        setSidebarMode("files")
                      }
                    }}
                  />
                )}
                {sidebarMode === "quality" && (
                  <DocumentLabPanel
                    files={vaultFiles}
                    activePath={vault.activeTabPath}
                    activeContent={vault.openFile?.content ?? ""}
                    bibKeys={bibKeys}
                    assetPaths={vaultAssetPaths}
                    vaultPath={vault.vaultPath}
                    onOpenFile={(path, line) => {
                      const node = findVaultNodeByPath(path)
                      if (node) {
                        if (line !== undefined) pendingJumpRef.current = line
                        handleOpenFileNode(node)
                        setSidebarMode("files")
                      }
                    }}
                  />
                )}
                {sidebarMode === "properties" && (
                  <FrontmatterPanel
                    content={vault.openFile?.content ?? ""}
                    onChange={handleFrontmatterChange}
                  />
                )}
                {sidebarMode === "graph" && (
                  <LazyRegion region="panel">
                    <GraphPanel
                      tree={vault.tree}
                      openTabs={vault.openTabs}
                      loadDiskSources={vault.loadVaultSources}
                      activePath={vault.activeTabPath}
                      onOpenFile={(path) => {
                        const node = findVaultNodeByPath(path)
                        if (node) handleOpenFileNode(node)
                      }}
                    />
                  </LazyRegion>
                )}
                {sidebarMode === "todo" && (
                  <LazyRegion region="panel">
                    <TodoPanel
                      openTabs={vault.openTabs}
                      loadDiskSources={vault.loadVaultSources}
                      reloadKey={vault.contentVersion}
                      onNavigate={handleTodoNavigate}
                      onToggle={handleTodoToggle}
                    />
                  </LazyRegion>
                )}
                {sidebarMode === "equations" && (
                  <LazyRegion region="panel">
                    <EquationsPanel content={vault.openFile?.content ?? ""} editorRef={editorRef} />
                  </LazyRegion>
                )}
                {sidebarMode === "environments" && (
                  <LazyRegion region="panel">
                    <EnvironmentsPanel
                      openTabs={vault.openTabs}
                      editorRef={editorRef}
                      activeTabPath={vault.activeTabPath}
                      onOpenFile={(path) => {
                        const node = findVaultNodeByPath(path)
                        if (node) handleOpenFileNode(node)
                      }}
                    />
                  </LazyRegion>
                )}
                {sidebarMode === "stats" && (
                  <LazyRegion region="panel">
                    <VaultStatsPanel
                      tree={vault.tree}
                      openTabs={vault.openTabs}
                      wikiNames={wikiNames}
                      onOpenFile={(path, line) => {
                        const node = findVaultNodeByPath(path)
                        if (!node) return
                        if (line !== undefined) pendingJumpRef.current = line
                        handleOpenFileNode(node)
                        setSidebarMode("files")
                      }}
                      onCreateNote={async (name, fromPath) =>
                        (await createNoteFromLink(name, fromPath, true)) !== null
                      }
                      onRemoveLink={async (path, line, link) => {
                        const content = await currentText(path)
                        const lines = content.split("\n")
                        const idx = line - 1
                        if (idx < 0 || idx >= lines.length) return
                        const pattern = `[[${link}]]`
                        if (!lines[idx].includes(pattern)) return
                        lines[idx] = lines[idx].split(pattern).join("")
                        const updated = lines.join("\n")
                        // writeFileSafe masks special blocks (toDiskContent), cancels
                        // the pending autosave so it can't clobber this write, patches
                        // the open tab, and refreshes mtime.
                        try {
                          await vault.writeFileSafe(path, updated)
                        } catch (e) {
                          showToast(
                            t.vault.errorSaving(e instanceof Error ? e.message : String(e)),
                            "error",
                          )
                        }
                      }}
                    />
                  </LazyRegion>
                )}
                {sidebarMode === "help" && (
                  <LazyRegion region="panel">
                    <HelpPanel />
                  </LazyRegion>
                )}
                {sidebarMode === "symbols" && (
                  <LazyRegion region="panel">
                    <SymbolPickerPanel
                      onInsert={(latex) => {
                        const editor = editorRef.current
                        if (!editor) return
                        editor.focus()
                        editor.trigger("keyboard", "type", { text: latex })
                      }}
                    />
                  </LazyRegion>
                )}
                {sidebarMode === "pdfPreview" && (
                  <LazyRegion region="panel">
                    <PdfPreviewPanel
                      pdfPath={pdfPath}
                      vaultPath={vault.vaultPath}
                      onNoteCreated={handlePdfNoteCreated}
                      onClickSource={handlePdfClickSource}
                      synctex={syncTex?.synctex ?? null}
                      focusPage={pdfFocusPage}
                      invert={
                        settings.pdfDarkMode &&
                        (settings.theme === "vs-dark" || settings.theme === "hc-black")
                      }
                    />
                  </LazyRegion>
                )}
                {sidebarMode === "cloudSync" && (
                  <CloudSyncPanel
                    conflicts={cloudConflicts}
                    onOpenFile={(path) => {
                      const node = findVaultNodeByPath(path)
                      if (node) handleOpenFileNode(node)
                    }}
                    onResolved={() => {
                      if (vault.vaultPath) vault.refreshTree(vault.vaultPath)
                    }}
                    provider={cloudInfo?.provider ?? null}
                    detectEnabled={settings.cloudSyncDetectEnabled}
                    posture={vaultSyncPosture}
                    onOpenGit={() => setGitOpenSignal((n) => n + 1)}
                    onOpenSettings={() => {
                      setSettingsSection("sync")
                      setSettingsOpen(true)
                    }}
                  />
                )}
                {sidebarMode === "council" && (
                  <CouncilPanel
                    council={council}
                    onOpenFile={(rel) => {
                      const node = findVaultNodeByPath(`${vault.vaultPath ?? ""}/${rel}`)
                      if (node) handleOpenFileNode(node)
                    }}
                    onOpenSettings={() => {
                      setSettingsSection("council")
                      setSettingsOpen(true)
                    }}
                    readNote={(rel) => tauriVaultFs(vault.vaultPath ?? "").read(rel)}
                  />
                )}
                {sidebarMode === "comments" && (
                  <LazyRegion region="panel">
                    <CommentsPanel
                      comments={comments}
                      vaultPath={vault.vaultPath}
                      activeFilePath={vault.openFile?.path ?? null}
                      onJumpTo={handleJumpToComment}
                      onAdd={() => {
                        void handleAddCommentAtCursor()
                      }}
                      onToggleResolved={(id) => {
                        void handleToggleCommentResolved(id)
                      }}
                      onDelete={(id) => {
                        void handleDeleteComment(id)
                      }}
                      onEditBody={(id, body) => {
                        void handleEditCommentBody(id, body)
                      }}
                    />
                  </LazyRegion>
                )}
                {sidebarMode === "ai" && (
                  <LazyRegion region="panel">
                    <AiPanel
                      settings={settings}
                      editor={editorInstance}
                      fileContent={vault.openFile?.content ?? null}
                      fileName={vault.openFile?.name ?? null}
                      renderHtml={aiRenderHtml}
                      onOpenSettings={() => {
                        setSettingsSection("ai")
                        setSettingsOpen(true)
                      }}
                    />
                  </LazyRegion>
                )}
              </div>
            </>
          )}
        </div>

        {!sidebarCollapsed && <Resizer onDrag={handleSidebarResize} />}

        {/* ── Editor ── */}
        <div
          className={`pane editor-pane${dragOver ? " drag-over" : ""}`}
          id="editor-pane"
          style={
            focusMode ? undefined : editorFlex ? { width: editorFlex, flex: "none" } : { flex: 1 }
          }
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
        >
          {dragOver && (
            <div className="drag-overlay">
              <span>{t.app.dropImage}</span>
            </div>
          )}
          <TabBar
            tabs={vault.openTabs}
            activeTabPath={vault.activeTabPath}
            onSwitch={vault.switchTab}
            onClose={vault.closeTab}
            lintCounts={tabLintCounts}
            pinnedPaths={vault.pinnedPaths}
            onTogglePin={vault.togglePin}
            onReorder={vault.reorderTabs}
          />
          <Breadcrumb
            vaultPath={vault.vaultPath}
            filePath={vault.openFile?.path ?? null}
            currentHeading={currentHeading ?? undefined}
            canGoBack={navHistory.length > 0}
            canGoForward={navFuture.length > 0}
            onGoBack={goBack}
            onGoForward={goForward}
            onNavigate={handleBreadcrumbNavigate}
          />
          {vault.openFile?.mode === "pdf" ? (
            <LazyRegion region="panel" fallback={<div className="region-fallback" />}>
              <PdfPreviewPanel
                pdfPath={vault.openFile.path}
                primary
                vaultPath={vault.vaultPath}
                onNoteCreated={handlePdfNoteCreated}
              />
            </LazyRegion>
          ) : (
            <LazyRegion region="editor" fallback={<div className="region-fallback" />}>
              <MonacoEditor
                key={vault.activeTabPath ?? "welcome"}
                defaultLanguage={
                  vault.openFile?.mode === "tex"
                    ? "latex"
                    : vault.openFile?.mode === "typ"
                      ? "typst"
                      : "markdown"
                }
                defaultValue={currentContent}
                onChange={handleChange}
                beforeMount={handleBeforeMount}
                onMount={handleEditorMount}
                theme={monacoThemeName(settings.theme)}
                options={editorOptions}
              />
            </LazyRegion>
          )}
          {/* Ctrl/Cmd+K inline AI edit: floating prompt anchored at the selection. */}
          {cmdkAnchor && editorInstance && (
            <LazyRegion region="dialog">
              <CmdKEdit
                settings={settings}
                editor={editorInstance}
                anchor={cmdkAnchor}
                onClose={() => setCmdkAnchor(null)}
              />
            </LazyRegion>
          )}
          {/* Vim mode status bar */}
          <div ref={vimStatusRef} className={`vim-statusbar${settings.vimMode ? "" : " hidden"}`} />
        </div>

        {settings.previewVisible &&
          vault.openFile?.mode !== "pdf" &&
          vault.openFile?.mode !== "typ" && <Resizer onDrag={handleEditorResize} />}

        {/* ── Preview (suppressed for PDF tabs, where the PDF viewer takes the
             full pane, and for Typst sources, whose preview is the compiled PDF) ── */}
        {settings.previewVisible &&
          vault.openFile?.mode !== "pdf" &&
          vault.openFile?.mode !== "typ" && (
            <ErrorBoundary region="preview">
              <div
                className={`pane preview-pane doc-${settings.documentStyle}${settings.previewTheme === "light" ? " preview-light" : settings.previewTheme === "dark" ? " preview-dark" : ""}`}
                id="preview-pane"
                ref={previewPaneRef}
              >
                {customCss && <style>{customCss}</style>}
                <div
                  className="preview-content"
                  lang={previewLang}
                  style={previewPaneStyle}
                  onClick={handlePreviewClick}
                  onDoubleClick={handlePreviewDblClick}
                  ref={previewContentRef}
                />
              </div>
            </ErrorBoundary>
          )}

        {/* ── Split view: reference panel ── */}
        {splitTab &&
          (() => {
            return (
              <>
                <Resizer onDrag={() => {}} />
                <div
                  className={`pane preview-pane split-pane doc-${settings.documentStyle}`}
                  ref={splitPreviewRef}
                >
                  <div className="split-pane-header">
                    <span className="split-pane-title">{splitTab?.name ?? ""}</span>
                    <button
                      className="split-pane-close"
                      onClick={() => setSplitFile(null)}
                      title={t.app.closeSplitPane}
                      aria-label={t.app.closeSplitPane}
                    >
                      <Icon icon={X} size={14} />
                    </button>
                  </div>
                  <div
                    className="preview-content"
                    lang={splitLang}
                    style={previewPaneStyle}
                    ref={splitContentRef}
                  />
                </div>
              </>
            )
          })()}
      </div>

      <StatusBar
        mode={vault.openFile?.mode ?? null}
        line={cursorPos.line}
        col={cursorPos.col}
        content={previewContent}
        isDirty={vault.openFile?.isDirty ?? false}
        macroCount={Object.keys(macros).length}
        selectedWords={selectedWords}
        wordGoal={settings.wordGoal > 0 ? settings.wordGoal : undefined}
        texEngine={settings.useWasmTex ? "wasm" : "local"}
        texEngineState={texEngineState}
        cloudSync={settings.cloudSyncDetectEnabled ? cloudInfo : null}
        cloudConflictCount={cloudConflicts.length}
        readingWpm={settings.readingWpm}
        fillingGaps={fillingGaps}
        onCloudSyncClick={() => openPanel("cloudSync")}
        gitSync={gitSyncBadge}
        councilSync={council.badge}
        onCouncilSyncClick={() => openPanel("council")}
        onGitSyncClick={() => {
          setSettingsSection("sync")
          setSettingsOpen(true)
        }}
        onGoToLine={(line) => {
          const editor = editorRef.current
          editor?.setPosition({ lineNumber: line, column: 1 })
          editor?.revealLineInCenter(line)
          editor?.focus()
        }}
      />

      {paletteEl}

      <ClosedTabsPopup
        open={closedTabsOpen}
        paths={recentlyClosed}
        onSelect={(path) => vault.reopenTab(path)}
        onClose={() => setClosedTabsOpen(false)}
      />

      <BookmarksPopup
        open={bookmarksOpen}
        bookmarks={Object.entries(bookmarks).map(([slot, line]) => ({
          slot: parseInt(slot),
          line,
        }))}
        onGoTo={(line) => {
          const editor = editorRef.current
          editor?.setPosition({ lineNumber: line, column: 1 })
          editor?.revealLineInCenter(line)
          editor?.focus()
        }}
        onRemove={(slot) =>
          setBookmarks((prev) => {
            const next = { ...prev }
            delete next[slot]
            saveBookmarks(next)
            return next
          })
        }
        onClose={() => setBookmarksOpen(false)}
      />

      <OnboardingTour open={onboardingOpen} onClose={handleOnboardingClose} />

      <LazyRegion region="dialog">
        <SettingsModal
          key={settingsSection ?? "default"}
          open={settingsOpen}
          settings={settings}
          initialSection={settingsSection}
          cloudProvider={cloudInfo?.provider ?? null}
          syncPosture={vaultSyncPosture}
          vaultPath={vault.vaultPath}
          runSync={runSync}
          council={council}
          councilFolderSuggestions={councilFolderSuggestions}
          onRepoChanged={refreshGitFacts}
          onOpenGit={() => {
            setSettingsOpen(false)
            setSettingsSection(undefined)
            setGitOpenSignal((n) => n + 1)
          }}
          onClose={() => {
            setSettingsOpen(false)
            setSettingsSection(undefined)
          }}
          onChange={updateSettings}
        />
        <HelpModal open={helpOpen} onClose={() => setHelpOpen(false)} />
      </LazyRegion>

      <ToastContainer />

      <LazyRegion region="dialog">
        <TemplateModal
          open={templateOpen}
          onClose={() => setTemplateOpen(false)}
          onCreate={handleCreateFromTemplate}
          folders={templateFolders}
          defaultFolder={templateFolderDefault}
        />
        <TextPromptModal request={textPrompt} onResult={handlePromptResult} />
        {cloneEl}

        {/* Focus view, detached from the top bar. Deliberately NOT a sidebar
            panel: starting or resetting a timer is a glance-and-click action,
            and it should not cost the file tree its place on screen. */}
        {focusPopoverOpen && (
          <div
            className="focus-popover"
            ref={focusPopoverRef}
            role="dialog"
            aria-label={t.sidebar.focusTimer}
          >
            <LazyRegion region="dialog">
              <FocusTimerPanel
                content={vault.openFile?.content ?? ""}
                config={pomodoroConfig}
                focusTimer={focusTimer}
                wordGoal={settings.wordGoal}
                onConfigChange={(patch) =>
                  updateSettings({
                    ...(patch.workMin !== undefined && { pomodoroWorkMin: patch.workMin }),
                    ...(patch.breakMin !== undefined && { pomodoroBreakMin: patch.breakMin }),
                    ...(patch.longBreakMin !== undefined && {
                      pomodoroLongBreakMin: patch.longBreakMin,
                    }),
                    ...(patch.cyclesBeforeLongBreak !== undefined && {
                      pomodoroCyclesBeforeLongBreak: patch.cyclesBeforeLongBreak,
                    }),
                  })
                }
              />
            </LazyRegion>
          </div>
        )}

        <FolderRulesModal
          dirPath={folderRulesEditor?.dirPath ?? null}
          rules={folderRulesEditor?.rules ?? null}
          onClose={() => setFolderRulesEditor(null)}
          onSave={handleSaveFolderRules}
        />

        <CitationManager
          open={citationManagerOpen}
          bibMap={bibMap}
          onSave={handleSaveBib}
          onPersist={handlePersistBib}
          onClose={() => setCitationManagerOpen(false)}
        />
      </LazyRegion>
      <TableEditor
        open={tableEditorOpen}
        onClose={() => setTableEditorOpen(false)}
        onInsert={handleInsertTable}
      />

      {excalidraw.open && (
        <LazyRegion region="dialog">
          <ExcalidrawModal
            open={excalidraw.open}
            sceneB64={excalidraw.sceneB64}
            theme={settings.theme === "vs" ? "light" : "dark"}
            onSave={handleSaveExcalidraw}
            onClose={() => setExcalidraw({ open: false, sceneB64: "", targetLine: null })}
          />
        </LazyRegion>
      )}

      {latexDiagnostics && (
        <LatexErrorModal diagnostics={latexDiagnostics} onClose={() => setLatexDiagnostics(null)} />
      )}

      {updateInfo?.available && !updaterDismissed && (
        <LazyRegion region="dialog">
          <UpdateChecker
            updateInfo={updateInfo}
            onInstall={handleInstallUpdate}
            onDismiss={() => setUpdaterDismissed(true)}
            installing={installing}
          />
        </LazyRegion>
      )}
    </div>
  )
}
