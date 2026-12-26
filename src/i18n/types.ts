export type Lang = "en" | "es"

// ── Translation shape ─────────────────────────────────────────────────────────

export interface T {
  toolbar: {
    bold: string
    italic: string
    strikethrough: string
    inlineCode: string
    underline: string
    highlight: string
    hlDefault: string
    hlGreen: string
    hlBlue: string
    hlPurple: string
    hlOrange: string
    hlRed: string
    hlPink: string
    headings: string
    heading1: string
    heading2: string
    heading3: string
    insert: string
    quote: string
    separator: string
    list: string
    insertToc: string
    taskList: string
    link: string
    codeBlock: string
    mathInline: string
    mathBlock: string
    mathOps: string
    superscript: string
    subscript: string
    science: string
    lbl_quantity: string
    lbl_number: string
    lbl_unit: string
    lbl_chem: string
    fraction: string
    sqrt: string
    nthRoot: string
    sum: string
    integral: string
    limit: string
    partialDer: string
    derivative: string
    gradient: string
    inverse: string
    transpose: string
    decorators: string
    mathFonts: string
    greekLetters: string
    operators: string
    arrows: string
    environments: string
    theorem: string
    lemma: string
    corollary: string
    proposition: string
    definition: string
    example: string
    exercise: string
    proof: string
    remark: string
    note: string
    table: string
    matAuto: string
    matFixed: string
    matLiteral: string
    lbl_csv: string
    lbl_data: string
    lbl_dataplot: string
    more: string
    math: string
    togglePreview: string
    symbolPicker: string
    // labels inside dropdowns
    lbl_heading1: string
    lbl_heading2: string
    lbl_heading3: string
    lbl_separator: string
    lbl_list: string
    lbl_orderedList: string
    lbl_taskList: string
    lbl_link: string
    lbl_codeBlock: string
    lbl_superscript: string
    lbl_subscript: string
    lbl_fraction: string
    lbl_sqrt: string
    lbl_nthRoot: string
    lbl_sum: string
    lbl_integral: string
    lbl_limit: string
    lbl_partialDer: string
    lbl_derivative: string
    lbl_gradient: string
    lbl_inverse: string
    lbl_transpose: string
    lbl_theorem: string
    lbl_lemma: string
    lbl_corollary: string
    lbl_proposition: string
    lbl_definition: string
    lbl_example: string
    lbl_exercise: string
    lbl_proof: string
    lbl_remark: string
    lbl_note: string
    lbl_matAuto: string
    lbl_matFixed: string
    lbl_matLiteral: string
    // trig / math functions
    sin: string
    cos: string
    tan: string
    cot: string
    sec: string
    csc: string
    exp: string
    ln: string
    log: string
    // unified menu bar section titles
    secFiles: string
    secTexts: string
    secMath: string
    /** Placeholder words inside the snippets the menu bar inserts. */
    ph: {
      text: string
      code: string
      title: string
      item: string
      task: string
      data: string
      file: string
      time: string
      statement: string
      definition: string
      proof: string
    }
    secViews: string
    symbols: string
  }

  fileTree: {
    noVault: string
    openFolder: string
    newFile: string
    newFolder: string
    changeVault: string
    loading: string
    noFiles: string
    filenamePlaceholder: string
    folderPlaceholder: string
    open: string
    rename: string
    delete: string
    deleteFolder: string
    confirmDelete: (name: string) => string
    confirmDeleteTitle: string
    vaultFiles: string
    newFileLabel: string
    newFolderLabel: string
    renamingLabel: (name: string) => string
    folderLabel: (name: string) => string
    sortAZ: string
    sortZA: string
    filterPlaceholder: string
    clearFilter: string
    newFileHere: string
    newFolderHere: string
    newFromTemplateHere: string
    folderRules: string
    saveAsTemplate: string
    newFolderInline: string
    revealLabel: string
  }

  naming: {
    /** Inline validation messages under a name input (file tree, dialogs). */
    problems: {
      empty: string
      tooLong: string
      invalidChars: string
      dotOnly: string
      edge: string
      reserved: string
      exists: (name: string) => string
      existsCase: (name: string) => string
    }
    ok: string
    cancel: string
    commentDialogTitle: string
    templateNameDialogTitle: string
    newNoteDestination: (path: string) => string
    missingNoteCreate: (name: string) => string
  }

  search: {
    placeholder: string
    ariaLabel: string
    searching: string
    noResults: string
    limit: string
    count: (n: number) => string
    lineAriaLabel: (line: number, content: string) => string
    showLess: string
    toggleGroup: string
    more: (n: number) => string
    toggleReplace: string
    replacePlaceholder: string
    replaceAll: string
    replaced: (n: number) => string
    regexTitle: string
    caseSensitiveTitle: string
    errorPattern: string
    errorSearching: string
    searchPlaceholder: string
    replaceWithPlaceholder: string
  }

  outline: {
    filterPlaceholder: string
    lineTitle: (n: number) => string
    totalWords: string
    wordsAbbr: string
    dragToReorder: string
  }

  backlinks: {
    noFile: string
    searching: string
    links: (n: number) => string
  }

  settings: {
    title: string
    language: string
    editorFont: string
    previewFont: string
    autosave: string
    theme: string
    vimMode: string
    typewriterMode: string
    touchpadGestures: string
    mathPreview: string
    previewTheme: string
    previewThemeSame: string
    documentStyle: string
    documentStylePaper: string
    documentStyleSans: string
    dark: string
    light: string
    highContrast: string
    wordGoal: string
    wordGoalOff: string
    words: string
    wordWrap: string
    minimap: string
    spellcheck: string
    syncScroll: string
    previewVisible: string
    listContinuation: string
    listContinuationDesc: string
    autoFoldExcalidraw: string
    autoFoldExcalidrawDesc: string
    readingWpm: string
    readingWpmDesc: string
    closeAriaLabel: string
    adsToken: string
    adsTokenPlaceholder: string
    adsTokenNote: string
    sectionPreview: string
    sectionGeneral: string
    dailyNotesEnabled: string
    dailyNotesFolder: string
    dailyNotesFolderPlaceholder: string
    dailyNotesTemplate: string
    dailyNotesTemplateHint: string
    useWasmTex: string
    useWasmTexDesc: string
    texliveUrl: string
    texliveUrlDesc: string
    autoRebuildPdf: string
    autoRebuildPdfDesc: string
    pdfDarkMode: string
    pdfDarkModeDesc: string
    wasmTexInitializing: string
    wasmTexCompiling: string
    wasmTexFallback: string
    wasmTexUnavailable: string
    searchPlaceholder: string
    searchNoResults: string
    docsLink: string
    hints: {
      language: string
      theme: string
      touchpadGestures: string
      fontSize: string
      autoSaveMs: string
      wordGoal: string
      vimMode: string
      typewriterMode: string
      wordWrap: string
      minimapEnabled: string
      previewFontSize: string
      previewVisible: string
      syncScroll: string
      mathPreview: string
      previewTheme: string
      documentStyle: string
      dailyNotesEnabled: string
      dailyNotesFolder: string
      aiProviderId: string
      aiBaseUrl: string
    }
    sections: {
      general: string
      editor: string
      preview: string
      dailyNotes: string
      pdf: string
      sync: string
      council: string
    }
  }

  typography: {
    interfaceFont: string
    editorFont: string
    previewFont: string
    hintInterface: string
    hintEditor: string
    hintPreview: string
    defaultOption: string
    groupSuggested: string
    groupInstalled: string
    groupInstalledMono: string
    scanning: string
    noInstalled: string
    sample: string
    sampleCode: string
  }
  help: {
    title: string
    file: string
    edit: string
    view: string
    editor: string
    math: string
    save: string
    saveAs: string
    commandPalette: string
    quickSwitcher: string
    findInFile: string
    searchVault: string
    undo: string
    redo: string
    selectNextOccurrence: string
    focusMode: string
    exitFocus: string
    togglePreview: string
    thisHelp: string
    zoomInOut: string
    resetZoom: string
    nextTab: string
    prevTab: string
    closeTab: string
    expandShorthand: string
    navigatePlaceholders: string
    autocompleteWikilink: string
    autoMatrix: string
    fixedMatrix: string
    markdownTable: string
    searchPlaceholder: string
    noMatches: string
    dailyNote: string
    openAiAssistant: string
    insertTocShortcut: string
    toggleOutline: string
  }

  onboarding: {
    title: string
    step: (current: number, total: number) => string
    skip: string
    next: string
    back: string
    done: string
    step1Title: string
    step1Text: string
    step2Title: string
    step2Text: string
    step3Title: string
    step3Text: string
    step4Title: string
    step4Text: string
  }

  emptyStates: {
    todoMessage: string
    backlinksMessage: string
    equationsMessage: string
    environmentsMessage: string
    labelsMessage: string
    tagsMessage: string
    outlineMessage: string
    bookmarksMessage: string
    closedTabsMessage: string
  }

  aiGaps: {
    fillAtCursor: string
    fillAll: string
    noGapAtCursor: string
    noneFound: string
    nothingGenerated: string
    filled: (n: number) => string
    working: string
    insertGap: string
  }

  splitSections: {
    title: string
    needSections: string
    confirm: (n: number, name: string) => string
    exists: (file: string) => string
    done: (n: number) => string
    command: string
  }

  panelSearch: {
    placeholder: string
    helpPlaceholder: string
    clear: string
    count: (shown: number, total: number) => string
  }

  folderRules: {
    title: (folder: string) => string
    close: string
    intro: string
    defaultTemplate: string
    noTemplate: string
    filenamePattern: string
    filenameHint: string
    frontmatter: string
    frontmatterHint: string
    generatedFiles: string
    generatedHint: string
    addGenerated: string
    removeGenerated: string
    generatedFileName: string
    generatedType: string
    generatedScope: string
    scopeFolder: string
    scopeVault: string
    generatorNames: { tasks: string; calendar: string; index: string }
    save: string
    cancel: string
    saved: string
    regenerate: string
    regenerated: (n: number) => string
    regenerateNoRules: string
    skippedNotGenerated: (file: string) => string
    savedAsTemplate: (name: string) => string
    templateNamePrompt: string
  }

  templateModal: {
    title: string
    filenameLabel: string
    filenamePlaceholder: string
    folderLabel: string
    folderRoot: string
    cancel: string
    create: string
    useTemplates: string
    createTemplate: string
    namePlaceholder: string
    descriptionPlaceholder: string
    saveTemplate: string
    defaultDescription: string
    customBadge: string
    variablesHint: string
    closeAriaLabel: string
    sectionBasics: string
    sectionJournals: string
  }

  titleBar: {
    minimize: string
    maximize: string
    close: string
    settings: string
  }

  statusBar: {
    macrosLoaded: string
    macros: (n: number) => string
    words: (n: number) => string
    chars: (n: number) => string
    selectedWords: (n: number) => string
    selectionTitle: string
    readingTimeTitle: string
    modeMarkdown: string
    modeTex: string
    ln: string
    col: string
    goToLineTitle: string
    wordGoalTitle: (current: number, goal: number) => string
    texEngineWasm: string
    texEngineLocal: string
    texEngineCompiling: string
    texEngineTitle: string
  }

  palette: {
    placeholder: string
    noResults: string
    save: string
    saveAs: string
    exportTex: string
    exportPdf: string
    exportHtml: string
    findInFile: string
    searchVault: string
    focusMode: string
    newFromTemplate: string
    newFile: string
    newFolder: string
    editMacros: string
    restoreExamples: string
    editBib: string
    settings: string
    shortcuts: string
    openVault: string
    openFromGit: string
    viewOutline: string
    viewBacklinks: string
    viewProperties: string
    viewGraph: string
    viewEquations: string
    viewStats: string
    insertToc: string
    typewriterMode: string
    syncScroll: string
    wordWrap: string
    minimap: string
    exportDocx: string
    spellcheck: string
    exportBeamer: string
    goBack: string
    goForward: string
    citationManager: string
    vaultBackup: string
    copyHtml: string
    copyLatex: string
    searchReplace: string
    tableEditor: string
    exportReveal: string
    normalizeTable: string
    normalizeTableNone: string
    normalizeTableDone: string
    checkUpdates: string
    exportAnkiCards: string
    symbolPicker: string
    exportProjectTex: string
    compileLatexPdf: string
    compileWasmPdf: string
    showInPdf: string
    openDailyNote: string
    showOnboarding: string
    viewPdf: string
    addComment: string
    viewComments: string
    toggleCommentResolved: string
    importDoc: string
    exportTypst: string
    exportTypstPdf: string
    compileTypstFilePdf: string
    insertExcalidraw: string
    insertWikilink: string
    insertTransclusion: string
    insertFootnote: string
    insertCallout: string
    insertCitation: string
    insertFigure: string
    insertFrontmatter: string
    insertEnvRef: string
    back: string
    openPanel: (name: string) => string
    insertCodeBlock: string
    openAi: string
    aiInlineEdit: string
    exportObsidian: string
    lineBreak: string
    quickFix: string
    lineBreakHint: string
    snippets: string
    snippetsHint: string
    ph: {
      text: string
      code: string
      item: string
      task: string
      title: string
      statement: string
      content: string
      noteName: string
      footnote: string
      key: string
      hint: string
      remark: string
      caption: string
      imageFile: string
      label: string
      quote: string
      definition: string
      proof: string
      exercise: string
      example: string
      author: string
    }
    here: {
      group: string
      mathToDisplay: string
      changeEnvType: string
      /** Toast when the buffer changed between opening the palette and applying an edit. */
      staleEdit: string
    }
    groups: {
      pinned: string
      recent: string
      recentFiles: string
      files: string
      categories: string
      commands: string
      headings: string
      labels: string
      citations: string
      settings: string
      similarFiles: string
      symbols: string
    }
    pin: string
    unpin: string
    /** Screen-reader label of the mark on an enabled toggle row. */
    checked: string
    foldAll: string
    unfoldAll: string
    modes: Record<
      "files" | "commands" | "outline" | "labels" | "cite" | "line" | "help",
      { name: string; placeholder: string; hint: string }
    >
    modesTitle: string
    listLabel: string
    resultCount: (n: number) => string
    showingFirst: (shown: number, total: number) => string
    createNote: (name: string) => string
    createNoteBlocked: (reason: string) => string
    noteCreateFailed: string
    goToLine: (line: number, column?: number) => string
    lineHint: (count: number) => string
    noDocument: string
    noLabels: string
    noCitations: string
    noHeadings: (note: string) => string
    loadingNote: string
    /** Shown where "Create note" would be when no vault is open. */
    createNeedsVault: string
    noteNotFound: (note: string) => string
    inThisFile: string
    insertCitationHint: string
    insertReferenceHint: string
    footer: {
      navigate: string
      run: string
      open: string
      jump: string
      insert: string
      insertAlt: string
      pin: string
      create: string
      close: string
      modes: string
    }
    categories: {
      Edición: string
      Insertar: string
      Matemáticas: string
      Vista: string
      Exportar: string
      IA: string
      Vault: string
      Navegación: string
    }
  }

  excalidraw: {
    modalTitle: string
    save: string
    cancel: string
    loading: string
    placeholder: string
    unsavedPrompt: string
    discard: string
    keepEditing: string
  }

  ankiExport: {
    exportAnkiCards: string
    ankiNoCards: string
    ankiExported: (n: number) => string
  }

  sidebar: {
    council: string
    files: string
    search: string
    outline: string
    backlinks: string
    help: string
    tags: string
    properties: string
    graph: string
    todo: string
    equations: string
    stats: string
    environments: string
    searchReplace: string
    collapse: string
    expand: string
    symbols: string
    labels: string
    quality: string
    pdfPreview: string
    comments: string
    cloudSync: string
    focusTimer: string
    ai: string
    keep: string
    more: string
  }

  keepPanel: {
    title: string
    filterPlaceholder: string
    allCategories: string
    uncategorized: string
    count: (n: number) => string
    exportGlossary: string
    exportDialogTitle: string
    exported: string
    glossaryTitle: string
    emptyMessage: string
  }

  ai: {
    title: string
    disabledTitle: string
    disabledBody: string
    openSettings: string
    inputPlaceholder: string
    send: string
    sendHint: string
    clearThread: string
    newConversation: string
    conversations: string
    deleteConversation: string
    settingsShortcut: string
    stop: string
    you: string
    assistant: string
    insertAtCursor: string
    replaceSelection: string
    copy: string
    copied: string
    noEditor: string
    noSelection: string
    emptyThread: string
    ctxCurrentFile: string
    ctxSelection: (n: number) => string
    quickActions: string
    errMissingApiKey: string
    errMissingBaseUrl: string
    errMissingModel: string
    errMissingCli: string
    errGeneric: (msg: string) => string
    // Slash quick-actions: label + the instruction sent to the model.
    actions: {
      proofread: string
      proofreadInstr: string
      shorten: string
      shortenInstr: string
      latexify: string
      latexifyInstr: string
      explain: string
      explainInstr: string
      counterexample: string
      counterexampleInstr: string
      translate: string
      translateInstr: string
      summarize: string
      summarizeInstr: string
    }
    // Ctrl/Cmd+K inline AI edit widget.
    cmdk: {
      dialogLabel: string
      placeholderEdit: string
      placeholderInsert: string
      disabledHint: string
      generating: string
      accept: string
      reject: string
      submit: string
      cancel: string
      original: string
      proposed: string
      emptyResult: string
    }
  }

  aiSettings: {
    section: string
    enabled: string
    enabledDesc: string
    provider: string
    baseUrl: string
    baseUrlPlaceholder: string
    model: string
    modelPlaceholder: string
    apiKey: string
    apiKeyPlaceholder: string
    apiKeyNote: string
    cliCommand: string
    cliCommandPlaceholder: string
    cliNote: string
    warmup: string
    warmupDesc: string
    test: string
    testing: string
    testOk: string
    testIncomplete: string
    testBadUrl: string
    testUnauthorized: string
    testNoModel: string
    testUnreachable: string
    testFailed: string
    hostNote: string
  }

  todo: {
    empty: string
    all: string
    pending: string
    done: string
    summary: (done: number, total: number) => string
    markDone: string
    markPending: string
    lineTitle: (n: number) => string
  }

  equations: { empty: string; count: (n: number) => string; lineTitle: (n: number) => string }

  environments: {
    empty: string
    count: (n: number) => string
    types: Record<string, string>
    fileLineTitle: (fileName: string, line: number) => string
  }

  stats: {
    vault: string
    content: string
    files: string
    open: string
    words: string
    tags: string
    equations: string
    figures: string
    citations: string
    wikilinks: string
    broken: (n: number) => string
  }

  focusTimer: {
    title: string
    phaseWork: string
    phaseBreak: string
    phaseLongBreak: string
    start: string
    pause: string
    reset: string
    cycles: string
    durations: string
    workMin: string
    breakMin: string
    longBreakMin: string
    cyclesLabel: string
    session: string
    wordsThisSession: string
    peakWords: string
    activeTime: string
    pausedTime: string
    activeWpm: string
    pomodorosDone: string
    wordsPerPomodoro: string
    filesTouched: string
    barTitle: string
    elapsed: string
    wpm: string
    goalProgress: string
    today: string
    wordsToday: string
    activeToday: string
    pomodorosToday: string
    wordsLast7Days: string
    phaseDone: (phase: string) => string
  }

  brokenLinks: {
    createNote: (name: string) => string
    removeLink: string
    ignore: string
    noteCreated: (name: string) => string
    linkRemoved: string
    removeLinkError: (msg: string) => string
  }

  git: {
    noVault: string
    notRepo: string
    notRepoHint: string
    gitNotFoundTitle: string
    gitNotFoundHint: string
    statusError: (msg: string) => string
    refresh: string
    summaryClean: string
    summaryStaged: (n: number) => string
    summaryModified: (n: number) => string
    summaryNew: (n: number) => string
    staged: string
    changes: string
    untracked: string
    commitPlaceholder: string
    commit: string
    stageAll: string
    unstageAll: string
    stageOne: string
    unstageOne: string
    discard: string
    recentCommits: string
    initSuccess: string
    commitSuccess: string
    // remote
    fetch: string
    push: string
    pull: string
    fetchSuccess: string
    pushSuccess: string
    pullSuccess: string
    fetchError: (msg: string) => string
    pushError: (msg: string) => string
    pullError: (msg: string) => string
    // branches
    switchBranch: string
    newBranchPlaceholder: string
    newBranchSuccess: (name: string) => string
    newBranchError: (msg: string) => string
    // stash
    stash: string
    stashPop: string
    stashDrop: string
    stashList: string
    stashSuccess: string
    stashPopSuccess: string
    noStashes: string
    review: {
      title: string
      start: string
      startConfirm: (n: number) => string
      started: (n: number, committed: boolean) => string
      none: string
      explain: string
      round: (n: number) => string
      compare: string
      compareWith: (n: number) => string
      noNote: string
      noSuchNote: (n: number) => string
      tooDifferent: string
      identical: (n: number) => string
      notRepo: string
      empty: string
      error: (msg: string) => string
      commitMessage: (n: number) => string
      cantShow: string
      dialogTitle: (n: number, file: string) => string
      inexact: string
      legend: string
      copy: string
      copied: string
      close: string
    }
    stashError: (msg: string) => string
    // panel
    // remotes section
    remotes: string
    reloadRemotes: string
    noRemotes: string
    editRemoteUrl: string
    saveUrl: string
    cancel: string
    removeRemote: string
    addRemote: string
    remoteNamePlaceholder: string
    remoteUrlPlaceholder: string
    remoteUpdated: (name: string) => string
    remoteAdded: (name: string) => string
    remoteRemoved: (name: string) => string
    confirmRemoveRemote: (name: string) => string
    remoteError: (msg: string) => string
    // config section
    configSection: string
    configSaved: string
    saveLocal: string
    // commits
    loadCommits: string
    // init state
    initGitRepo: string
    recheckRepo: string
    // Guided collaboration (plain language over git)
    collabTitle: string
    collabNoRemoteIntro: string
    collabCreateRepo: string
    collabPasteUrl: string
    collabConnect: string
    collabConnected: string
    collabConnectError: (err: string) => string
    collabSyncedMsg: string
    collabAheadMsg: (n: number) => string
    collabBehindMsg: (n: number) => string
    collabDirtyMsg: string
    collabSaveMsgPlaceholder: string
    collabSaveAndSend: string
    collabBring: string
    collabSend: string
    collabSent: string
    collabBrought: string
    collabPushRejected: string
    collabConflictIntro: string
    collabKeepMine: string
    collabKeepTheirs: string
    collabResolved: (path: string) => string
    collabFinishMerge: string
    collabMergeDone: string
    collabError: (err: string) => string
    // errors
    discardConfirm: (name: string) => string
    commitError: (msg: string) => string
    stageError: (msg: string) => string
    unstageError: (msg: string) => string
  }

  menus: {
    /** Name of the .md/.tex filter in the Save As dialog. */
    documentsFilter: string
    file: string
    edit: string
    view: string
    vault: string
    openVault: string
    openFromGit: string
    newFromTemplate: string
    save: string
    saveAs: string
    exportMd: string
    exportTex: string
    exportPdf: string
    exportDocx: string
    exportBeamer: string
    exportReveal: string
    importDoc: string
    exportTypst: string
    exportTypstPdf: string
    recent: string
    clearRecent: string
    findInFile: string
    searchVault: string
    commandPalette: string
    goToFile: string
    undo: string
    redo: string
    cut: string
    copy: string
    paste: string
    selectAll: string
    duplicateLine: string
    moveLineUp: string
    moveLineDown: string
    toggleComment: string
    focusMode: string
    files: string
    search: string
    outline: string
    editMacros: string
    editBib: string
    settings: string
    shortcuts: string
  }

  app: {
    openFolder: string
    dropImage: string
    f2: string
    f3: string
    f4: string
    f5: string
    pandocMissing: string
    generatingPdf: string
    pdfDone: string
    pandocError: (e: string) => string
    unsavedChanges: (names: string) => string
    imageAdded: (f: string) => string
    imagePasted: (f: string) => string
    errCopyImage: (e: string) => string
    errPasteImage: (e: string) => string
    noFilePath: string
    fileNotInVault: (name: string) => string
    dialogExportMd: string
    dialogExportTex: string
    dialogExportPdf: string
    exportDocxSuccess: string
    exportDocxError: string
    exportBeamerSuccess: string
    exportBeamerError: string
    backupSuccess: string
    backupError: string
    exportLossWarning: (items: string) => string
    copiedHtml: string
    copiedLatex: string
    copyError: string
    bibSaved: string
    revealExportSuccess: string
    revealExportError: string
    focusModeOn: string
    focusModeOff: string
    upToDate: string
    bookmarks: string
    noBookmarks: string
    line: string
    removeBookmark: string
    bookmarkToggled: string
    noMainDocument: string
    pdfCompiledLocal: string
    compilationFailed: (err: string) => string
    pandocMissingDocx: string
    pandocMissingBeamer: string
    zipMissing: string
    htmlExported: string
    replaceError: (err: string) => string
    closeSplitPane: string
    dailyNoteCreated: (name: string) => string
    dailyNoteOpened: (name: string) => string
    dailyNoteError: (err: string) => string
    dailyNoteNoVault: string
    updateInstallFailed: (err: string) => string
    importDocTitle: string
    importing: string
    importSuccess: (name: string) => string
    importError: (err: string) => string
    pandocMissingImport: string
    typstExportTitle: string
    typstGenerating: string
    typstSuccess: string
    typstError: (err: string) => string
    typstPdfSuccess: string
    typstPdfError: (err: string) => string
    pandocMissingTypst: string
    typstBinaryMissing: string
    /** Spell-check marker message for an unknown word. */
    spellError: (word: string) => string
    /** Shown after a .tex export copies referenced images and/or references.bib beside it. */
    texAssetsCopied: (n: number) => string
  }

  welcome: {
    tagline: string
    openExisting: string
    createNew: string
    openFromGit: string
    features: string
    recents: string
    hint: string
    featureMath: string
    featureMathDesc: string
    featureBib: string
    featureBibDesc: string
    featureEnv: string
    featureEnvDesc: string
    featureExport: string
    featureExportDesc: string
    featureWasmTex: string
    featureWasmTexDesc: string
  }

  vault: {
    createVaultTitle: string
    newVaultName: string
    nameEmpty: string
    nameTooLong: string
    nameInvalidChars: string
    nameStartsDot: string
    nameReserved: string
    errorReading: (e: string) => string
    errorCreatingReadme: (e: string) => string
    welcomeUpdated: string
    welcomeUpdatedKept: (backup: string) => string
    examplesRestored: string
    examplesRestoredKept: (backups: string) => string
    binaryFile: (name: string) => string
    conversionWarning: (
      count: number,
      phase: "opening" | "saving",
      name: string,
      line: number,
      detail: string,
    ) => string
    conversionDetail: {
      "unclosed-cmdx-environment": string
      "unsupported-latex-environment": string
      "latex-preamble-preserved": string
      "custom-latex-macro-preserved": string
      "unbalanced-shorthand": string
      "size-prefix-dropped": string
    }
    errorOpening: (name: string, e: string) => string
    errorCreating: (e: string) => string
    errorDeleting: (e: string) => string
    renamed: (name: string) => string
    errorRenaming: (e: string) => string
    errorCreatingFolder: (e: string) => string
    errorSaving: (e: string) => string
    fileChangedExternally: (name: string) => string
    conflictDiff: (added: number, removed: number) => string
    conflictReload: string
    conflictKeepMine: string
    conflictCancel: string
    conflictReloadHint: string
    conflictKeepHint: string
    conflictCancelHint: string
    recentlyClosed: string
    copiedLatex: string
    bookmarkToggled: string
    bookmarks: string
    noBookmarks: string
    removeBookmark: string
    line: string
    renameRefactorConfirm: (old: string, newName: string, count: number) => string
    renameRefactorDone: (count: number) => string
    moved: (name: string) => string
    moveError: string
    replaceError: string
    closeTabSaveError: (name: string, err: string) => string
    closeTabUnsaved: (name: string) => string
    alreadyExists: (name: string) => string
    invalidPath: (path: string) => string
    invalidPathSystem: string
    selectVaultError: (err: string) => string
  }

  helpPanel: {
    docsLink: string
    resultValues: string
    resultValuesIntro: string
    resultValuesCell: string
    resultValuesJson: string
    resultValuesFormat: string
    resultValuesP: string
    environments: string
    shorthands: string
    equations: string
    macros: string
    bibtex: string
    frontmatter: string
    wikilinks: string
    tplFromFile: string
    tplFromFileDesc: string
    folderRules: string
    folderRulesDesc: string
    frOpen: string
    frOpenDesc: string
    frTemplate: string
    frTemplateDesc: string
    frPattern: string
    frPatternDesc: string
    frFrontmatter: string
    frFrontmatterDesc: string
    frGeneratedLabel: string
    frGeneratedDesc: string
    frTasks: string
    frTasksDesc: string
    frCalendar: string
    frCalendarDesc: string
    frIndex: string
    frIndexDesc: string
    frRegenerate: string
    frRegenerateDesc: string
    frMarker: string
    frMarkerDesc: string
    longDocs: string
    longDocsDesc: string
    ldFold: string
    ldFoldDesc: string
    ldSplit: string
    ldSplitDesc: string
    ldEnter: string
    ldEnterDesc: string
    ldNormalizeTable: string
    ldNormalizeTableDesc: string
    templates: string
    greekLetters: string
    operators: string
    // markdown formatting section
    formatting: string
    formattingIntro: string
    fmtBoldDesc: string
    fmtItalicDesc: string
    fmtStrikeDesc: string
    fmtUnderlineDesc: string
    fmtHighlightDesc: string
    fmtHighlightColorDesc: string
    fmtInlineCodeDesc: string
    fmtCommentDesc: string
    fmtAnnotationDesc: string
    fmtTocDesc: string
    // environment card labels
    theorem1: string
    lemma1: string
    corollary1: string
    proposition1: string
    definition1: string
    example1: string
    exercise1: string
    proofLabel: string
    remarkLabel: string
    noteLabel: string
    // environment card bodies
    thmBody: string
    lemBody: string
    corBody: string
    propBody: string
    defBody: string
    exBody: string
    exerBody: string
    proofBody: string
    remarkBody: string
    noteBody: string
    // sizes
    compact: string
    normal: string
    large: string
    numbered: string
    unnumbered: string
    // shorthand section
    intro1: string
    intro2: string
    intro3: string
    // operation groups
    operations: string
    fraction: string
    sqrt: string
    nthRoot: string
    abs: string
    norm: string
    ceil: string
    floor: string
    superSub: string
    superscript: string
    subscript: string
    inverse: string
    transpose: string
    decorators: string
    hat: string
    bar: string
    tilde: string
    dot: string
    ddot: string
    vector: string
    mathFonts: string
    bold: string
    calligraphic: string
    blackboard: string
    sumsLimits: string
    sum: string
    integral: string
    limit: string
    derivative: string
    partialDer: string
    matrices: string
    matAuto: string
    matFixed: string
    matTable: string
    matLiteral: string
    nesting: string
    // trig / math functions
    trigFunctions: string
    hpSin: string
    hpCos: string
    hpTan: string
    hpCot: string
    hpSec: string
    hpCsc: string
    hpExp: string
    hpLn: string
    hpLog: string
    // units and chemistry
    unitsChemistry: string
    hpSi: string
    hpNum: string
    hpUnit: string
    hpCe: string
    // equations section
    numberedEq: string
    numberedNoLabel: string
    refLabel: string
    directRef: string
    inlineNumberedDesc: string
    structuralLabels: string
    structuralLabelsDesc: string
    sectionLabelDesc: string
    tableLabelDesc: string
    envLabelDesc: string
    labelsPanelDesc: string
    labelAutocompleteDesc: string
    qualityWorkflow: string
    qualityWorkflowDesc: string
    projectMainDesc: string
    projectTransclusionDesc: string
    projectExportDesc: string
    localLatexCompileDesc: string
    mathBacklinksDesc: string
    // macros
    macrosDesc: string
    noArgs: string
    withArgs: string
    // bibtex
    bibtexDesc: string
    cite: string
    citeNote: string
    // frontmatter
    fmTitle: string
    fmAuthor: string
    fmDate: string
    fmTags: string
    biology: string
    bioDesc: string
    bioItalicRow: string
    bioAccessionRow: string
    bioAccessionDesc: string
    bioDataAvailDesc: string
    fmDomainDesc: string
    fmOrganismDesc: string
    // wikilinks
    wikilinkRow: string
    /** Sample words shown inside code examples, so the examples read in the interface language. */
    sample: {
      text: string
      code: string
      comment: string
      heading: string
      headingId: string
      caption: string
      figId: string
      envTitle: string
      labelEnergy: string
      crossFileNote: string
      crossFileValue: string
      chapter: string
      noteName: string
      fmTitleValue: string
      fmTagsValue: string
    }
    wikilinkDesc: string
    transclusionFile: string
    transclusionFileDesc: string
    transclusionHeading: string
    transclusionHeadingDesc: string
    transclusionBlock: string
    transclusionBlockDesc: string
    blockIdRow: string
    blockIdDesc: string
    wikilinkHoverDesc: string
    // templates
    templatesDesc: string
    tplArticle: string
    tplArticleDesc: string
    tplNotes: string
    tplNotesDesc: string
    tplHomework: string
    tplHomeworkDesc: string
    tplTheorems: string
    tplTheoremsDesc: string
    tplResearch: string
    tplResearchDesc: string
    // misc
    headingsNote: string
    headingsPurpose: string
    // env intro
    envSyntaxCode: string
    envSyntaxMid: string
    envCapabilities: string
    envRefs: string
    envRefLabelDesc: string
    envRefLocalDesc: string
    envRefCrossDesc: string
    envRefSpacesDesc: string
    // eq code block
    eqCodeBlock: string
    // env card syntax titles
    syntaxPythagoras: string
    syntaxUniqueness: string
    syntaxContinuity: string
    syntaxEvenFunction: string
    // inline example
    inlineExample: string
    // example title in environment card
    exampleTitle: string
    // mermaid diagrams section
    mermaid: string
    mermaidDesc: string
    mermaidFlow: string
    mermaidSeq: string
    mermaidGantt: string
    // callouts section
    callouts: string
    calloutsDesc: string
    calloutNote: string
    calloutNoteDesc: string
    calloutWarning: string
    calloutWarningDesc: string
    calloutTip: string
    calloutTipDesc: string
    calloutImportant: string
    calloutImportantDesc: string
    // footnotes section
    footnotes: string
    footnotesDesc: string
    footnoteInline: string
    footnoteInlineDesc: string
    footnoteDef: string
    footnoteDefDesc: string
    // checkboxes section
    checkboxes: string
    checkboxesDesc: string
    checkboxUnchecked: string
    checkboxUncheckedDesc: string
    checkboxChecked: string
    checkboxCheckedDesc: string
    // figures section
    figures: string
    figuresDesc: string
    figureLabel: string
    figureLabelDesc: string
    figureCaptionSample: string
    figureRef: string
    figureRefDesc: string
    supplementMarker: string
    supplementMarkerDesc: string
    // user snippets section
    userSnippets: string
    userSnippetsDesc: string
    userSnippetFormat: string
    userSnippetFormatDesc: string
    userSnippetExample: string
    userSnippetExampleDesc: string
    // html & media section
    htmlMedia: string
    htmlMediaDesc: string
    htmlImg: string
    htmlImgDesc: string
    htmlVideo: string
    htmlVideoDesc: string
    htmlYoutube: string
    htmlYoutubeDesc: string
    htmlDetails: string
    htmlDetailsDesc: string
    htmlMark: string
    htmlMarkDesc: string
    htmlAllowed: string
    htmlBlocked: string
    specialBlocksNote: string
    blockAutocompleteNote: string
    // pseudocode section
    pseudocode: string
    pseudocodeDesc: string
    pseudocodeExample: string
    pseudocodeKeywords: string
    pseudocodeSyntax: string
    pseudocodeSyntaxAlt: string
    // truth table section
    truthTable: string
    truthTableDesc: string
    truthTableExample: string
    // sequence section
    seq: string
    seqDesc: string
    seqExample: string
    // graph visualizer section
    graphViz: string
    graphVizDesc: string
    graphVizExample: string
    // function plotter section
    functionPlot: string
    functionPlotDesc: string
    functionPlotExample: string
    // commutative diagram section
    commDiag: string
    commDiagDesc: string
    commDiagExample: string
    // flowchart section
    flowchart: string
    flowchartDesc: string
    flowchartExample: string
    // excalidraw section
    excalidraw: string
    excalidrawDesc: string
    excalidrawExample: string
    // AI assistant section
    aiAssistant: string
    aiAssistantDesc: string
    aiPanelRow: string
    aiPanelRowDesc: string
    aiGapRow: string
    aiGapRowDesc: string
    aiInlineRow: string
    aiInlineRowDesc: string
    // symbol picker / math preview section
    symbolPickerHelp: string
    symbolPickerDesc: string
    mathPreviewHelp: string
    mathPreviewDesc: string
    // editor toggles & sidebar panels section
    editorToggles: string
    editorTogglesIntro: string
    sidebarPanels: string
    sidebarPanelsIntro: string
    toggleTypewriter: string
    toggleTypewriterDesc: string
    toggleSyncScroll: string
    toggleSyncScrollDesc: string
    toggleWordWrap: string
    toggleWordWrapDesc: string
    toggleMinimap: string
    toggleMinimapDesc: string
    toggleSpellcheck: string
    toggleSpellcheckDesc: string
    panelEnvironments: string
    panelEnvironmentsDesc: string
    panelLabels: string
    panelLabelsDesc: string
    panelQuality: string
    panelQualityDesc: string
  }

  labelsPanel: {
    title: string
    filterPlaceholder: string
    allTypes: string
    broken: string
    duplicates: string
    unused: string
    brokenSection: string
    duplicateChip: string
    unusedChip: string
    /** Section headings, keyed by label kind (sec, eq, fig, ...). */
    kindTitles: Record<string, string>
  }

  /** Text of the folder files ComdTeX generates (tasks, calendar, index). */
  generatedFiles: {
    regenerateNotice: string
    tasksTitle: string
    calendarTitle: string
    indexTitle: string
    noTasks: string
    noNotes: string
    noDate: string
    pending: (n: number) => string
    completed: (n: number) => string
  }

  /** Words the document itself prints (preview and non-LaTeX exports). */
  docTerms: {
    /** Heading of each environment type, keyed by environment name. */
    env: Record<string, string>
    collapsed: string
    figure: string
    table: string
    /** Lower-case in Spanish ("sección 2"), as it reads inside a sentence. */
    section: string
    /** Warning printed in place of an embed that would include itself. */
    circularEmbed: (target: string) => string
    /** Names the preview gives tracked changes (tooltips and screen readers). */
    changes: { added: string; deleted: string; comment: string; highlight: string }
    bibliography: {
      heading: string
      untitled: string
      missing: string
      keyNotFound: (key: string) => string
    }
  }

  citationManager: {
    adsTokenMissing: string
    title: string
    close: string
    noEntries: string
    noTitle: string
    confirmDelete: string
    deleteEntry: string
    addEntry: string
    yearPlaceholder: string
    titlePlaceholder: string
    authorPlaceholder: string
    keyPlaceholder: string
    add: string
    cancel: string
    save: string
    keyRequired: string
    keyExists: (key: string) => string
    venueJournal: string
    venueBooktitle: string
    venueSource: string
    doiPlaceholder: string
    doiAdd: string
    doiFetching: string
    doiSuccess: (key: string) => string
    doiError: string
    doiExists: (key: string) => string
    zoteroHeading: string
    zoteroPlaceholder: string
    zoteroSearch: string
    zoteroSearching: string
    zoteroFetching: string
    zoteroNoResults: string
    zoteroImportAll: string
    zoteroUnavailable: string
    zoteroImported: (n: number) => string
    zoteroDuplicate: (key: string) => string
  }

  graphPanel: {
    noFiles: string
    resetView: string
    graphInfo: (nodes: number, edges: number) => string
    root: string
    searchPlaceholder: string
    filterPlaceholder: string
    modeLocal: string
    modeGlobal: string
    depthLabel: string
    canvasLabel: (nodes: number, links: number, mode: string) => string
    neighboursLabel: (name: string) => string
    noNeighbours: string
    layoutPending: string
    moreFolders: (n: number) => string
  }

  preview: {
    hoverLoading: string
    hoverNotFound: string
  }

  frontmatterPanel: {
    fieldTitle: string
    fieldAuthor: string
    fieldDate: string
    fieldAbstract: string
    fieldTags: string
    removeField: string
    addField: string
    fieldKeyPlaceholder: string
    fieldValuePlaceholder: string
    layoutSection: string
    paperSize: string
    paperA4: string
    paperLetter: string
    paperA5: string
    paperA3: string
    paperLegal: string
    headerLabel: string
    footerLabel: string
    headerFooterHint: string
    orientation: string
    portrait: string
    landscape: string
    left: string
    center: string
    right: string
  }

  tagPanel: {
    noFiles: string
    filterPlaceholder: string
    typeAriaLabel: string
    allTypes: string
    fileCount: (n: number) => string
  }

  tabBar: {
    warningCount: (n: number) => string
    pin: string
    unpin: string
    pinAriaLabel: string
    unpinAriaLabel: string
  }

  tableEditor: {
    alignLeft: string
    alignCenter: string
    alignRight: string
    copyLatex: string
    latexCopied: string
    addRow: string
    removeRow: string
    addColumn: string
    removeColumn: string
    preview: string
    cancel: string
    insert: string
  }

  latexErrors: {
    title: string
    noDetails: string
    errorLabel: string
    warningLabel: string
    line: string
    context: string
    suggestion: string
    close: string
  }

  documentLab: {
    /** Messages produced by documentDiagnostics.ts. */
    diag: {
      brokenRef: (id: string) => string
      duplicateLabel: (id: string) => string
      unusedLabel: (id: string) => string
      citationNotFound: (key: string) => string
      imageNotFound: (src: string) => string
      unclosedMath: string
      tableColumns: (cells: number, expected: number) => string
      exportHtml: string
      exportMermaid: string
      exportCallout: string
      exportTransclusion: string
      noTitle: string
      theoremNoProof: string
    }
    /** Messages produced by exportCompatibility.ts. */
    compat: {
      html: string
      mermaid: string
      callout: string
      wikilink: string
      label: string
      structuralRef: string
      structuralLabel: string
      envRef: string
      crossEnvRef: string
      bibtex: string
      macros: string
      seqHighlights: string
    }
    diagnostics: string
    compatibility: string
    project: string
    structure: string
    mathlinks: string
    quality: string
    errors: string
    warnings: string
    info: string
    noIssues: string
    noIssuesCompat: string
    noIssuesStructure: string
    noMathBacklinks: string
    noMainDoc: string
    mainDocument: string
    included: string
    missingEmbeds: string
    includedFiles: string
    missingEmbed: (name: string) => string
    references: (n: number) => string
    line: string
    searching: string
    replacing: string
    search: string
    replaceAll: string
    replace: string
  }

  /** Tracked changes (CriticMarkup): editor commands, hovers and notices. */
  tracked: {
    insertAddition: string
    insertDeletion: string
    insertReplacement: string
    insertComment: string
    acceptChange: string
    rejectChange: string
    acceptAll: string
    rejectAll: string
    added: string
    deleted: string
    replaced: string
    comment: string
    highlight: string
    noneHere: string
    none: string
    overlap: string
    delimiter: string
    acceptedN: (n: number) => string
    rejectedN: (n: number) => string
  }

  /** Editor navigation (go to definition, usages, links) and its hover cards. */
  editorNav: {
    followLink: string
    goToDefinition: string
    findUsages: string
    unresolved: (what: string) => string
    equation: (n: number) => string
    inFile: (file: string, line: number) => string
    footnote: string
    emptyNote: string
  }

  breadcrumb: {
    location: string
    back: string
    backTitle: string
    forward: string
    forwardTitle: string
  }

  searchReplace: {
    searchAriaLabel: string
    replaceAriaLabel: string
  }

  deps: {
    intro: string
    troubleshooting: string
    pandocFeatureWasm: string
    pandocFeatureNoWasm: string
    zipFeature: string
    install: string
    ignore: string
    ignoreTitle: (label: string) => string
  }

  updateBanner: {
    available: (version: string | undefined) => string
    installing: string
    installRestart: string
    later: string
    releaseNotes: string
    manualHint: string
    copyCommand: string
    commandCopied: string
  }

  comments: {
    title: string
    addAriaLabel: string
    addAtCursor: string
    save: string
    cancel: string
    resolved: string
    unresolved: string
    all: string
    deleteAriaLabel: string
    noComments: string
    noResolved: string
    noUnresolved: string
    atLine: (line: number) => string
    jumpTitle: (line: number) => string
    count: (n: number) => string
    markResolved: string
    markUnresolved: string
    editTitle: string
    emptyBody: string
    filterAriaLabel: string
    promptForBody: string
    addedToast: string
    deletedToast: string
    noVault: string
    noFile: string
    noCommentAtCursor: string
  }

  templates: Record<string, { name: string; description: string }>

  symbolPicker: {
    title: string
    searchPlaceholder: string
    all: string
  }

  pdfPreview: {
    title: string
    loading: string
    noPdf: string
    error: string
    zoomIn: string
    zoomOut: string
    fitWidth: string
    fitPage: string
    zoomLevel: string
    goToPage: string
    find: string
    findPlaceholder: string
    findCount: (current: number, total: number) => string
    findSearching: string
    findNone: string
    findPrevious: string
    findNext: string
    findClose: string
    openExternal: string
    moreTools: string
    toolHighlight: string
    toolText: string
    toolDraw: string
    toolImage: string
    toolColor: string
    hintHighlight: string
    hintText: string
    hintDraw: string
    colors: Record<
      "yellow" | "green" | "blue" | "pink" | "black" | "red" | "navy" | "forest",
      string
    >
    undo: string
    redo: string
    save: string
    saving: string
    saved: string
    saveFailed: (error: string) => string
    highlightMenu: string
    removeHighlight: string
    previousPage: string
    nextPage: string
    page: string
    jumpedToHeading: (heading: string) => string
    headingNotFound: (heading: string) => string
    jumpedToLine: (line: number) => string
    syncUnavailable: string
    syncNoMatch: string
    selectionMenu: string
    highlightIn: (color: string) => string
    comment: string
    copy: string
    copyQuote: string
    copied: string
    quoteCopied: string
    print: string
    printing: (done: number, total: number) => string
    printFailed: (error: string) => string
    annotations: string
    noAnnotations: string
    closeAnnotations: string
    copyAllMarkdown: string
    exportToNote: string
    exported: (name: string) => string
    exportFailed: (error: string) => string
    markdownCopied: string
    goToAnnotation: string
    addComment: string
    editComment: string
    deleteAnnotation: string
    deleteComment: string
    commentDialog: string
    commentPlaceholder: string
    commentSave: string
    commentCancel: string
    pageHeading: (page: number) => string
    pageAbbrev: string
    noteTitle: (name: string) => string
    noteEmpty: string
    kinds: Record<"highlight" | "text" | "ink" | "image" | "note", string>
  }

  cloneVault: {
    title: string
    intro: string
    urlLabel: string
    urlPlaceholder: string
    folderLabel: string
    chooseFolder: string
    pickerTitle: string
    nameLabel: string
    willCreate: (path: string) => string
    sshHint: string
    clone: string
    cancel: string
    close: string
    cancelling: string
    working: string
    phase: Record<
      "starting" | "counting" | "compressing" | "receiving" | "resolving" | "checkout",
      string
    >
    received: (size: string) => string
    done: (name: string) => string
    problem: Record<
      "empty" | "option" | "helper" | "unsupported" | "spaces" | "noScheme" | "credentials",
      string
    >
    error: Record<
      | "gitMissing"
      | "auth"
      | "notFound"
      | "network"
      | "destNotEmpty"
      | "destInvalid"
      | "tooLarge"
      | "stalled"
      | "other",
      string
    >
    details: string
    cancelled: string
  }

  councilSync: {
    title: string
    intro: string
    privacy: string
    connectTitle: string
    tokenLabel: string
    tokenHint: string
    tokenPlaceholder: string
    connect: string
    checking: string
    disconnect: string
    connectedAs: (name: string) => string
    connected: string
    keychainYes: string
    keychainNo: string
    disconnectHint: string
    connectedToast: string
    disconnectedToast: string
    connectError: {
      invalid: string
      unauthorized: string
      scope: (missing: string) => string
      offline: string
      address: string
      error: (message: string) => string
    }
    advanced: string
    host: string
    hostHint: string
    foldersTitle: string
    foldersHint: string
    noFolders: string
    wholeVault: string
    addFolder: string
    folderPlaceholder: string
    useCouncilFolder: string
    removeFolder: (name: string) => string
    intakeLabel: string
    intakeHint: string
    privateNote: string
    auto: string
    autoHint: string
    syncNow: string
    syncing: string
    lastSync: (when: string) => string
    neverSynced: string
    attachmentsNote: string
    exportNote: string
    badge: { syncing: string; synced: string; attention: string; offline: string; error: string }
    badgeTitle: string
    outcome: {
      level: string
      synced: (pulled: number, pushed: number) => string
      attention: (conflicts: number, deletions: number) => string
      offline: string
      unauthorized: string
      scope: string
      rateLimited: (seconds: number) => string
      noFolders: string
      notConnected: string
      tooLarge: (paths: string) => string
      error: (message: string) => string
    }
    panel: {
      title: string
      notConnected: string
      openSettings: string
      noNotes: string
      decide: string
      conflictTitle: (name: string) => string
      conflictBody: string
      mine: string
      council: string
      both: string
      mineHint: string
      councilHint: string
      bothHint: string
      yourVersion: string
      councilVersion: string
      deletionLocal: (name: string) => string
      deletionRemote: (name: string) => string
      deleteInCouncil: string
      keepInCouncil: string
      deleteFile: string
      keepFile: string
      notes: string
      status: {
        synced: string
        waiting: string
        conflict: string
        deletion: string
        new: string
        tooLarge: string
      }
      open: string
    }
    palette: { sync: string; open: string }
    help: {
      title: string
      intro: string
      connectRow: string
      connectDesc: string
      foldersRow: string
      foldersDesc: string
      keysRow: string
      keysDesc: string
      conflictRow: string
      conflictDesc: string
      deleteRow: string
      deleteDesc: string
      offRow: string
      offDesc: string
    }
  }

  gitSync: {
    title: string
    intro: string
    remote: (url: string) => string
    branch: (name: string) => string
    pending: (changes: number, ahead: number, behind: number) => string
    level: string
    lastSync: (when: string) => string
    neverSynced: string
    justNow: string
    minutesAgo: (n: number) => string
    syncNow: string
    syncing: string
    autoSync: string
    autoSyncDesc: string
    autoDelay: string
    autoDelayDesc: string
    minutes: (n: number) => string
    autoPaused: string
    startIntro: string
    start: string
    startDone: string
    startFailed: (err: string) => string
    connectIntro: string
    createOnGitHub: string
    urlPlaceholder: string
    connect: string
    connected: string
    connectFailed: (err: string) => string
    resolveInGit: string
    syncedBoth: string
    syncedBrought: string
    syncedSent: string
    syncedLevel: string
    broughtToast: string
    conflict: (files: number) => string
    conflictInProgress: string
    skippedDetached: string
    skippedNoRemote: string
    pushRejected: string
    timedOut: string
    errorStage: { commit: string; fetch: string; merge: string; push: string }
    closing: string
    status: { syncing: string; synced: string; conflict: string; error: string }
    statusTitle: string
    cloudHeading: string
  }
  cloudSync: {
    statusBadge: (provider: string) => string
    statusBadgeTitle: (provider: string, root: string) => string
    bannerTitle: (provider: string) => string
    bannerBody: string
    bannerOpenFolder: string
    bannerDismiss: string
    panelTitle: string
    panelEmpty: string
    panelEmptyIn: (provider: string) => string
    panelNotInCloud: string
    panelDetectOff: string
    panelOpenSettings: string
    panelHelp: string
    conflictWith: (provider: string) => string
    conflictMissingOriginal: string
    conflictBadge: string
    actionOpenBoth: string
    actionKeepMine: string
    actionKeepCopy: string
    actionDeleteCopy: string
    actionRevealInFolder: string
    confirmDeleteCopy: (name: string) => string
    confirmKeepCopy: (name: string) => string
    deletedToast: (name: string) => string
    keptCopyToast: (name: string) => string
    errorAction: (err: string) => string
    settings: {
      bannerEnabled: string
      bannerEnabledDesc: string
      detectEnabled: string
      detectEnabledDesc: string
      providerDetected: (provider: string) => string
      providerNone: string
      resetDismissed: string
      resetDismissedDesc: string
      resetDismissedDone: string
      posture: string
      postureGitShared: string
      postureGitLocal: string
      postureGitInCloud: string
      postureCloudOnly: string
      postureLocalOnly: string
      stepMoveOutOfCloud: string
      stepAddRemote: string
      stepStartGit: string
      openGit: string
      safetyNet: string
    }
  }
  /** Editor diagnostics (contentLinter.ts) and their quick fixes (codeActions.ts). */
  lint: {
    messages: {
      displayMathUnclosed: () => string
      envUnclosed: (name: string) => string
      envStrayClose: () => string
      envUnknownType: (name: string) => string
      /** `ref` is the full reference as written, e.g. `@thm:main`. */
      refUndefined: (ref: string) => string
      refInOtherNote: (ref: string, file: string) => string
      refInOtherNoteEnv: (ref: string, file: string) => string
      refDocMissing: (ref: string, path: string) => string
      refLabelMissing: (ref: string, path: string) => string
      wikilinkMissing: (target: string) => string
      citeUndefined: (key: string) => string
      shorthandUnclosed: (name: string) => string
      shorthandArity: (name: string, expected: number, got: number) => string
      shorthandEmpty: (name: string, latex: string) => string
      tableRagged: (actual: number, expected: number) => string
      gapPending: (hint: string | null) => string
      footnoteUndefined: (id: string) => string
      footnoteUnused: (id: string) => string
      labelDuplicate: (id: string) => string
      imageMissing: (src: string) => string
      mathError: (detail: string) => string
      dataDuplicate: (id: string) => string
      dataUndeclared: (id: string) => string
      valueUndeclared: (id: string) => string
      valueSourceMissing: (file: string) => string
      valueSourceUnreadable: (file: string) => string
      valueCellMissing: (cell: string) => string
      valueNotNumber: (text: string) => string
      seqEmpty: () => string
      seqInvalidChar: (char: string, position: number) => string
      seqBadOption: (detail: string) => string
      seqBadRange: (detail: string) => string
      spellUnknown: (word: string) => string
      bioItalic: (text: string, suggestion: string) => string
      bioDataAvailability: (accession: string | null) => string
      bioAbbrevFirst: (abbreviated: string, full: string) => string
      bioGeneCase: (text: string, suggestion: string, organism: string) => string
      bioProteinItalic: (text: string, suggestion: string, organism: string) => string
      /** Organism names as the messages above use them, keyed by `comdtex.organism` value. */
      bioOrganisms: Record<
        "human" | "mouse" | "rat" | "zebrafish" | "drosophila" | "yeast" | "bacteria",
        string
      >
      bibUnclosed: (type: string, close: string) => string
      bibUnknownType: (type: string) => string
      bibNoKey: (type: string) => string
      bibDuplicateKey: (key: string) => string
      bibMissingField: (type: string, key: string, fields: string[]) => string
      macroDuplicate: (name: string) => string
      macroBraceClose: () => string
      macroBraceOpen: () => string
      macroUnknownLine: () => string
    }
    actions: {
      closeMath: string
      closeEnv: (name: string) => string
      removeStrayClose: string
      replaceWith: (text: string) => string
      useCrossFileRef: (ref: string) => string
      createNote: (name: string) => string
      addBibStub: (key: string) => string
      normalizeTable: string
      fillGap: string
      addMissingArgs: (name: string) => string
      replaceWithBareOperator: (latex: string) => string
      trimExtraArgs: (name: string, expected: number) => string
      addFootnoteDef: (id: string) => string
      renameLabel: (id: string) => string
      italicize: (text: string) => string
      unitalicize: (text: string) => string
      noteCreated: (name: string) => string
      bibStubAdded: (key: string) => string
      bibStubFailed: string
    }
  }
  errorBoundary: {
    title: string
    retry: string
    unexpectedBackground: string
    regionFailed: (region: string) => string
    /** Display names for the `region` keys: preview, editor, panel, dialog. */
    regions: Record<"preview" | "editor" | "panel" | "dialog", string>
  }
  /** Editor autocomplete: details and documentation shown next to suggestions. */
  completion: {
    userMacro: string
    /** Display names for label kinds (eq, fig, tbl, sec, data). */
    kindNames: Record<string, string>
    otherFileLine: (file: string, line: number) => string
    thisFile: string
    /** Detail of a dataset name offered inside val(. */
    valDataset: string
    nextFootnote: string
    footnoteDefined: (line: number) => string
    footnoteUndefined: string
    column: (letter: string) => string
    todayDate: string
    wikilinkHeading: string
    citeKey: string
    frontmatterKeys: Record<string, string>
    langValues: Record<string, string>
    domainValues: Record<string, string>
    organismValues: Record<string, string>
    texclassValues: Record<string, string>
    citestyleValues: Record<string, string>
  }
}
