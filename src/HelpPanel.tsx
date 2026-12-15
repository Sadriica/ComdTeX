import {
  Children,
  createContext,
  isValidElement,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react"
import katex from "katex"
// mhchem extension: teaches KaTeX \ce{} so chemistry renders in the preview
// exactly as it will in the LaTeX export (which loads the mhchem package).
import "katex/contrib/mhchem"
import { useT } from "./i18n"
import PanelSearch, { matchesQuery } from "./PanelSearch"
import { openUrl } from "@tauri-apps/plugin-opener"
import { docsUrl } from "./docsLinks"

/**
 * Active filter text, read by `Section` so it can drop the rows that do not
 * match. A context rather than prop-drilling: the panel is ~130 rows spread over
 * a dozen sections written as literal JSX, and threading a prop through every
 * one of them would be pure noise.
 */
const HelpQueryContext = createContext("")

function math(tex: string, display = false) {
  try {
    return katex.renderToString(tex, { displayMode: display, throwOnError: false })
  } catch {
    return tex
  }
}

// ── Collapsible section ───────────────────────────────────────────────────────

/**
 * The `Row`s inside `children` that match `query`.
 *
 * When filtering, only rows survive: the surrounding prose, labels and examples
 * are dropped. That is the right trade for a search result: the user asked for
 * the entries that mention a term, not for the chapters around them.
 */
function matchingRows(children: ReactNode, query: string): ReactNode[] {
  const out: ReactNode[] = []
  Children.forEach(children, (child) => {
    if (!isValidElement(child)) return
    if (child.type === Row) {
      const { code, desc } = child.props as { code: string; desc: string }
      if (matchesQuery(code, query) || matchesQuery(desc, query)) out.push(child)
      return
    }
    // Sections nest rows one level deep inside fragments in a few places.
    const nested = (child.props as { children?: ReactNode }).children
    if (nested) out.push(...matchingRows(nested, query))
  })
  return out
}

function Section({
  title,
  defaultOpen = false,
  children,
}: {
  title: string
  defaultOpen?: boolean
  children: React.ReactNode
}) {
  const query = useContext(HelpQueryContext)
  const filtering = query.trim().length > 0
  // A section whose TITLE matches keeps all of its content: the user is asking
  // for the whole topic, not for individual rows inside it.
  const titleMatches = filtering && matchesQuery(title, query)
  const body = useMemo(
    () => (!filtering || titleMatches ? children : matchingRows(children, query)),
    [children, query, filtering, titleMatches],
  )
  const [open, setOpen] = useState(defaultOpen)

  // Nothing matched here: hide the section entirely rather than leaving an
  // empty header the user has to click to discover is empty.
  if (filtering && !titleMatches && (body as ReactNode[]).length === 0) return null

  // While filtering, every surviving section is expanded: results the user has
  // to go hunting for behind a chevron are not results.
  const isOpen = filtering || open
  return (
    <div className={`hp-section ${isOpen ? "hp-section-open" : ""}`}>
      <button className="hp-section-title" onClick={() => setOpen((o) => !o)}>
        <span>{title}</span>
        <span className="hp-section-chevron">{isOpen ? "▾" : "▸"}</span>
      </button>
      {isOpen && <div className="hp-section-body">{body}</div>}
    </div>
  )
}

// ── Shorthand row ─────────────────────────────────────────────────────────────

function Row({ code, desc, render }: { code: string; desc: string; render?: string }) {
  return (
    <div className="hp-row">
      <code className="hp-code">{code}</code>
      <span className="hp-desc">{desc}</span>
      {render && <span className="hp-render" dangerouslySetInnerHTML={{ __html: render }} />}
    </div>
  )
}

// ── Environment card ──────────────────────────────────────────────────────────

function EnvCard({
  type,
  syntaxTitle,
  envLabel,
  body,
}: {
  type: string
  syntaxTitle?: string
  envLabel: string
  body: string
}) {
  const titlePart = syntaxTitle ? `[${syntaxTitle}]` : ""
  return (
    <div className="hp-env-card">
      <pre className="hp-env-syntax">{`:::${type}${titlePart}\n${body}\n:::`}</pre>
      <div className={`math-env math-env-${type} hp-env-preview`}>
        <div className="math-env-header">
          <span className="math-env-label">{envLabel}</span>
        </div>
        <div className="math-env-body">{body}</div>
      </div>
    </div>
  )
}

// ── Main panel ────────────────────────────────────────────────────────────────

export default function HelpPanel() {
  const t = useT()
  const hp = t.helpPanel
  const [query, setQuery] = useState("")

  return (
    <HelpQueryContext.Provider value={query}>
      <div className="hp-panel">
        <PanelSearch
          value={query}
          onChange={setQuery}
          placeholder={t.panelSearch.helpPlaceholder}
        />

        {/* This panel is the reference you reach for mid-sentence; the site is
          where the same things are explained at length. Nothing in the app
          used to point there. */}
        <button
          className="hp-docs-link"
          onClick={() => {
            void openUrl(docsUrl()).catch(() => {})
          }}
        >
          {t.helpPanel.docsLink} ↗
        </button>

        {/* ── Math environments ── */}
        <Section title={hp.environments} defaultOpen>
          <p className="hp-intro">
            <code className="hp-code">{hp.envSyntaxCode}</code> {hp.envSyntaxMid}{" "}
            <code className="hp-code">:::</code>
            <br />
            {hp.envCapabilities}
          </p>
          <div className="hp-label">{hp.normal.split(":")[0].trim()}</div>
          <Row code=":::sm remark" desc={hp.compact} />
          <Row code={`:::theorem[${hp.exampleTitle}]`} desc={hp.normal} />
          <Row code=":::lg definition" desc={hp.large} />

          <div className="hp-label">{hp.numbered}</div>
          <div className="hp-env-grid2">
            <EnvCard
              type="theorem"
              syntaxTitle={hp.syntaxPythagoras}
              envLabel={hp.theorem1}
              body={hp.thmBody}
            />
            <EnvCard type="lemma" envLabel={hp.lemma1} body={hp.lemBody} />
            <EnvCard
              type="corollary"
              syntaxTitle={hp.syntaxUniqueness}
              envLabel={hp.corollary1}
              body={hp.corBody}
            />
            <EnvCard type="proposition" envLabel={hp.proposition1} body={hp.propBody} />
            <EnvCard
              type="definition"
              syntaxTitle={hp.syntaxContinuity}
              envLabel={hp.definition1}
              body={hp.defBody}
            />
            <EnvCard
              type="example"
              syntaxTitle={hp.syntaxEvenFunction}
              envLabel={hp.example1}
              body={hp.exBody}
            />
            <EnvCard type="exercise" envLabel={hp.exercise1} body={hp.exerBody} />
          </div>

          <div className="hp-label">{hp.unnumbered}</div>
          <div className="hp-env-grid2">
            <EnvCard type="proof" envLabel={hp.proofLabel} body={hp.proofBody} />
            <EnvCard type="remark" envLabel={hp.remarkLabel} body={hp.remarkBody} />
            <EnvCard type="note" envLabel={hp.noteLabel} body={hp.noteBody} />
          </div>

          <p className="hp-intro">
            <strong>{hp.headingsNote}</strong> <code className="hp-code">## </code>,{" "}
            <code className="hp-code">### </code>, <code className="hp-code">#### </code>
            {hp.headingsPurpose}
          </p>

          <div className="hp-label">{hp.envRefs}</div>
          <Row code=":::definition[Valor absoluto]{#def:valor}" desc={hp.envRefLabelDesc} />
          <Row
            code="@def:valor"
            desc={hp.envRefLocalDesc}
            render={`${t.docTerms.env.definition} 1`}
          />
          <Row
            code="@gp/calendario@def:valor"
            desc={hp.envRefCrossDesc}
            render={`${t.docTerms.env.definition} 2`}
          />
          <Row
            code={`@[${hp.sample.crossFileNote}]@def:${hp.sample.crossFileValue}`}
            desc={hp.envRefSpacesDesc}
            render={`${t.docTerms.env.definition} 3`}
          />

          <p className="hp-intro">{hp.specialBlocksNote}</p>
          <p className="hp-intro">{hp.blockAutocompleteNote}</p>

          <div className="hp-label">{hp.pseudocode}</div>
          <p className="hp-intro">{hp.pseudocodeDesc}</p>
          <Row code={hp.pseudocodeSyntax} desc={hp.pseudocodeDesc} />
          <p className="hp-intro hp-intro-note">{hp.pseudocodeSyntaxAlt}</p>
          <p className="hp-intro hp-intro-note">{hp.pseudocodeKeywords}</p>
          <pre className="hp-code hp-code-block">{hp.pseudocodeExample}</pre>

          <div className="hp-label">{hp.truthTable}</div>
          <p className="hp-intro">{hp.truthTableDesc}</p>
          <Row code=":::truth[title]" desc={hp.truthTableDesc} />
          <pre className="hp-code hp-code-block">{hp.truthTableExample}</pre>

          <div className="hp-label">{hp.seq}</div>
          <p className="hp-intro">{hp.seqDesc}</p>
          <Row code=":::seq[title]" desc={hp.seqDesc} />
          <pre className="hp-code hp-code-block">{hp.seqExample}</pre>

          <div className="hp-label">{hp.graphViz}</div>
          <p className="hp-intro">{hp.graphVizDesc}</p>
          <Row code=":::graph[title]" desc={hp.graphVizDesc} />
          <pre className="hp-code hp-code-block">{hp.graphVizExample}</pre>

          <div className="hp-label">{hp.functionPlot}</div>
          <p className="hp-intro">{hp.functionPlotDesc}</p>
          <Row code=":::plot[title]" desc={hp.functionPlotDesc} />
          <pre className="hp-code hp-code-block">{hp.functionPlotExample}</pre>

          <div className="hp-label">{hp.commDiag}</div>
          <p className="hp-intro">{hp.commDiagDesc}</p>
          <Row code=":::commdiag[title]" desc={hp.commDiagDesc} />
          <pre className="hp-code hp-code-block">{hp.commDiagExample}</pre>

          <div className="hp-label">{hp.flowchart}</div>
          <p className="hp-intro">{hp.flowchartDesc}</p>
          <Row code=":::flowchart[title]" desc={hp.flowchartDesc} />
          <pre className="hp-code hp-code-block">{hp.flowchartExample}</pre>

          <div className="hp-label">{hp.excalidraw}</div>
          <p className="hp-intro">{hp.excalidrawDesc}</p>
          <Row code=":::excalidraw[title]" desc={hp.excalidrawDesc} />
          <pre className="hp-code hp-code-block">{hp.excalidrawExample}</pre>

          <div className="hp-label">{hp.symbolPickerHelp}</div>
          <p className="hp-intro">{hp.symbolPickerDesc}</p>

          <div className="hp-label">{hp.mathPreviewHelp}</div>
          <p className="hp-intro">{hp.mathPreviewDesc}</p>
        </Section>

        {/* ── Markdown text formatting ── */}
        <Section title={hp.formatting}>
          <p className="hp-intro">{hp.formattingIntro}</p>
          <Row
            code={`**${hp.sample.text}**`}
            desc={hp.fmtBoldDesc}
            render={`<strong>${hp.sample.text}</strong>`}
          />
          <Row
            code={`_${hp.sample.text}_`}
            desc={hp.fmtItalicDesc}
            render={`<em>${hp.sample.text}</em>`}
          />
          <Row
            code={`~~${hp.sample.text}~~`}
            desc={hp.fmtStrikeDesc}
            render={`<s>${hp.sample.text}</s>`}
          />
          <Row
            code={`<u>${hp.sample.text}</u>`}
            desc={hp.fmtUnderlineDesc}
            render={`<u>${hp.sample.text}</u>`}
          />
          <Row
            code={`==${hp.sample.text}==`}
            desc={hp.fmtHighlightDesc}
            render={`<mark>${hp.sample.text}</mark>`}
          />
          <Row
            code={`<mark class="hl-green">${hp.sample.text}</mark>`}
            desc={hp.fmtHighlightColorDesc}
            render={`<mark class="hl-green">${hp.sample.text}</mark>`}
          />
          <Row
            code={`\`${hp.sample.code}\``}
            desc={hp.fmtInlineCodeDesc}
            render={`<code>${hp.sample.code}</code>`}
          />
          <Row code={`<!-- ${hp.sample.comment} -->`} desc={hp.fmtCommentDesc} />
          <Row code="Ctrl+Shift+M" desc={hp.fmtAnnotationDesc} />
          <Row code="[[toc]]" desc={hp.fmtTocDesc} />
        </Section>

        {/* ── Math shorthands ── */}
        <Section title={hp.shorthands}>
          <p className="hp-intro">
            {hp.intro1} <kbd className="hp-kbd">Tab</kbd>. {hp.intro2}{" "}
            <code className="hp-code">$...$</code>. {hp.intro3}{" "}
            <code className="hp-code">frac(sqrt(x), abs(y))</code>.
          </p>

          <div className="hp-label">{hp.operations}</div>
          <Row code="frac(a, b)" desc={hp.fraction} render={math("\\dfrac{a}{b}")} />
          <Row code="sqrt(x)" desc={hp.sqrt} render={math("\\sqrt{x}")} />
          <Row code="root(n, x)" desc={hp.nthRoot} render={math("\\sqrt[n]{x}")} />
          <Row code="abs(x)" desc={hp.abs} render={math("\\left|x\\right|")} />
          <Row code="norm(v)" desc={hp.norm} render={math("\\left\\|v\\right\\|")} />
          <Row code="ceil(x)" desc={hp.ceil} render={math("\\lceil x\\rceil")} />
          <Row code="floor(x)" desc={hp.floor} render={math("\\lfloor x\\rfloor")} />

          <div className="hp-label">{hp.superSub}</div>
          <Row code="sup(x, n)" desc={hp.superscript} render={math("x^{n}")} />
          <Row code="sub(x, n)" desc={hp.subscript} render={math("x_{n}")} />
          <Row code="inv(A)" desc={hp.inverse} render={math("A^{-1}")} />
          <Row code="trans(A)" desc={hp.transpose} render={math("A^{\\top}")} />

          <div className="hp-label">{hp.decorators}</div>
          <Row code="hat(x)" desc={hp.hat} render={math("\\hat{x}")} />
          <Row code="bar(x)" desc={hp.bar} render={math("\\overline{x}")} />
          <Row code="tilde(x)" desc={hp.tilde} render={math("\\tilde{x}")} />
          <Row code="dot(x)" desc={hp.dot} render={math("\\dot{x}")} />
          <Row code="ddot(x)" desc={hp.ddot} render={math("\\ddot{x}")} />
          <Row code="vec(v)" desc={hp.vector} render={math("\\vec{v}")} />

          <div className="hp-label">{hp.mathFonts}</div>
          <Row code="bf(x)" desc={hp.bold} render={math("\\mathbf{x}")} />
          <Row code="cal(A)" desc={hp.calligraphic} render={math("\\mathcal{A}")} />
          <Row code="bb(R)" desc={hp.blackboard} render={math("\\mathbb{R}")} />

          <div className="hp-label">{hp.sumsLimits}</div>
          <Row code="sum(i=0, n)" desc={hp.sum} render={math("\\sum_{i=0}^{n}")} />
          <Row code="int(a, b)" desc={hp.integral} render={math("\\int_{a}^{b}")} />
          <Row code="lim(x, 0)" desc={hp.limit} render={math("\\lim_{x\\to 0}")} />
          <Row code="der(f, x)" desc={hp.derivative} render={math("\\frac{df}{dx}")} />
          <Row
            code="pder(f, x)"
            desc={hp.partialDer}
            render={math("\\frac{\\partial f}{\\partial x}")}
          />

          <div className="hp-label">{hp.matrices}</div>
          <Row
            code="mat(1,0,0,1)"
            desc={hp.matAuto}
            render={math("\\begin{bmatrix}1&0\\\\0&1\\end{bmatrix}")}
          />
          <Row
            code="matf(2,3, a,b,c, d,e,f)"
            desc={hp.matFixed}
            render={math("\\begin{bmatrix}a&b&c\\\\d&e&f\\end{bmatrix}")}
          />
          <Row
            code="table(Col1, Col2)"
            desc={hp.matTable}
            render="<table><thead><tr><th>Col1</th><th>Col2</th></tr></thead><tbody><tr><td>&nbsp;</td><td>&nbsp;</td></tr></tbody></table>"
          />
          <Row
            code="[[1,2],[3,4]]"
            desc={hp.matLiteral}
            render={math("\\begin{bmatrix}1&2\\\\3&4\\end{bmatrix}")}
          />

          <div className="hp-label">{hp.trigFunctions}</div>
          <Row code="sin(x)" desc={hp.hpSin} render={math("\\sin(x)")} />
          <Row code="cos(x)" desc={hp.hpCos} render={math("\\cos(x)")} />
          <Row code="tan(x)" desc={hp.hpTan} render={math("\\tan(x)")} />
          <Row code="cot(x)" desc={hp.hpCot} render={math("\\cot(x)")} />
          <Row code="sec(x)" desc={hp.hpSec} render={math("\\sec(x)")} />
          <Row code="csc(x)" desc={hp.hpCsc} render={math("\\csc(x)")} />
          <Row code="exp(x)" desc={hp.hpExp} render={math("\\exp(x)")} />
          <Row code="ln(x)" desc={hp.hpLn} render={math("\\ln(x)")} />
          <Row code="log(x)" desc={hp.hpLog} render={math("\\log(x)")} />

          <div className="hp-label">{hp.unitsChemistry}</div>
          <Row code="si(9.81, m/s^2)" desc={hp.hpSi} render={math("9.81\\,\\mathrm{m\\,s^{-2}}")} />
          <Row code="num(6.022e23)" desc={hp.hpNum} render={math("6.022 \\times 10^{23}")} />
          <Row code="unit(mol/L)" desc={hp.hpUnit} render={math("\\mathrm{mol\\,L^{-1}}")} />
          <Row code="ce(H2O)" desc={hp.hpCe} render={math("\\ce{H2O}")} />

          <p className="hp-intro">
            <strong>{hp.nesting}</strong>{" "}
            <code className="hp-code">{"frac(sqrt(abs(x)), 1 + norm(vec(x)))"}</code>
            {" → "}
            <span
              dangerouslySetInnerHTML={{ __html: math("\\dfrac{\\sqrt{|x|}}{1+\\|\\vec{x}\\|}") }}
            />
          </p>
        </Section>

        {/* ── Equations ── */}
        <Section title={hp.equations}>
          <div className="hp-codeblock">{hp.eqCodeBlock}</div>
          <Row code="$$ ... $$ {#eq:etq}" desc={hp.numberedEq} render="(1)" />
          <Row code="$$ ... $$" desc={hp.numberedNoLabel} render="(2)" />
          <Row code="@eq:etq" desc={hp.refLabel} render="(1)" />
          <Row code="@eq:3" desc={hp.directRef} render="(3)" />
          <Row
            code="$E = mc^2$ {#eq:masa}"
            desc={hp.inlineNumberedDesc}
            render={math("E=mc^2") + " (4)"}
          />
          <p className="hp-intro">
            {hp.inlineExample} <code className="hp-code">{"$x^2 + y^2 = r^2$"}</code>
            {" → "}
            <span dangerouslySetInnerHTML={{ __html: math("x^2+y^2=r^2") }} />
          </p>
        </Section>

        {/* ── Structural labels ── */}
        <Section title={hp.structuralLabels}>
          <p className="hp-intro">{hp.structuralLabelsDesc}</p>
          <Row
            code={`# ${hp.sample.heading} {#sec:${hp.sample.headingId}}`}
            desc={hp.sectionLabelDesc}
            render={`@sec:${hp.sample.headingId} → ${t.docTerms.section} 1`}
          />
          <Row
            code={`![${hp.sample.caption}](img.png){#fig:${hp.sample.figId}}`}
            desc={hp.figureLabelDesc}
            render={`@fig:${hp.sample.figId} → ${t.docTerms.figure} 1`}
          />
          <Row
            code={"| A | B |\n|---|---|\n| 1 | 2 |\n{#tbl:constants}"}
            desc={hp.tableLabelDesc}
            render={`@tbl:constants → ${t.docTerms.table} 1`}
          />
          <Row
            code={`:::theorem[${hp.sample.envTitle}]{#thm:main}`}
            desc={hp.envLabelDesc}
            render={`@thm:main → ${t.docTerms.env.theorem} 1`}
          />
          <Row
            code={`@eq:${hp.sample.labelEnergy}, @fig:${hp.sample.figId}, @tbl:constants`}
            desc={hp.labelAutocompleteDesc}
          />
          <Row code={t.labelsPanel.title} desc={hp.labelsPanelDesc} />
        </Section>

        {/* ── Quality workflow ── */}
        <Section title={hp.qualityWorkflow}>
          <p className="hp-intro">{hp.qualityWorkflowDesc}</p>
          <Row code="comdtex.main: true" desc={hp.projectMainDesc} />
          <Row code={`![[${hp.sample.chapter}]]`} desc={hp.projectTransclusionDesc} />
          <Row code={t.palette.exportProjectTex} desc={hp.projectExportDesc} />
          <Row code={t.palette.compileLatexPdf} desc={hp.localLatexCompileDesc} />
          <Row code={t.documentLab.mathlinks} desc={hp.mathBacklinksDesc} />
        </Section>

        {/* ── Custom macros ── */}
        <Section title={hp.macros}>
          <p className="hp-intro">{hp.macrosDesc}</p>
          <div className="hp-codeblock">{`\\newcommand{\\R}{\\mathbb{R}}\n\\newcommand{\\norm}[1]{\\left\\|#1\\right\\|}\n\\newcommand{\\inner}[2]{\\langle #1, #2\\rangle}`}</div>
          <Row code="\\newcommand{\\cmd}{def}" desc={hp.noArgs} />
          <Row code="\\newcommand{\\cmd}[1]{…#1}" desc={hp.withArgs} />
        </Section>

        {/* ── BibTeX ── */}
        <Section title={hp.bibtex}>
          <p className="hp-intro">{hp.bibtexDesc}</p>
          <div className="hp-codeblock">{`@article{einstein05,\n  author = {Einstein, Albert},\n  title  = {Zur Elektrodynamik…},\n  year   = {1905},\n}`}</div>
          <Row code="[@einstein05]" desc={hp.cite} render="<sup>[1]</sup>" />
          <Row code="[@einstein05, p. 42]" desc={hp.citeNote} render="<sup>[1, p. 42]</sup>" />
        </Section>

        {/* ── Front matter ── */}
        <Section title={hp.frontmatter}>
          <div className="hp-codeblock">{`---\ntitle: ${hp.sample.fmTitleValue}\nauthor: Ada Lovelace\ndate: 2024-03-15\ntags: [${hp.sample.fmTagsValue}]\n---`}</div>
          <Row code="title" desc={hp.fmTitle} />
          <Row code="author" desc={hp.fmAuthor} />
          <Row code="date" desc={hp.fmDate} />
          <Row code="tags" desc={hp.fmTags} />
          <Row code="comdtex.domain: biology" desc={hp.fmDomainDesc} />
          <Row code="comdtex.organism: mouse" desc={hp.fmOrganismDesc} />
        </Section>

        {/* ── Biology ── */}
        <Section title={hp.biology}>
          <p className="hp-intro">{hp.bioDesc}</p>
          <div className="hp-codeblock">{`---\ncomdtex.domain: biology\n---`}</div>
          <Row code="E. coli, TP53" desc={hp.bioItalicRow} />
          <Row code="MN908947.3, SRR1234567, GSE12345" desc={hp.bioAccessionRow} />
          <p className="hp-intro">{hp.bioAccessionDesc}</p>
          <Row code="## Data availability" desc={hp.bioDataAvailDesc} />
        </Section>

        {/* ── Results values ── */}
        <Section title={hp.resultValues}>
          <p className="hp-intro">{hp.resultValuesIntro}</p>
          <div className="hp-codeblock">{`:::data{#data:stats}\nstats.csv\n:::\n\nn = val(stats, n), (val(stats, pvalue, p))`}</div>
          <Row code="val(stats, pvalue)" desc={hp.resultValuesCell} />
          <Row code="val(fit, metrics.auc)" desc={hp.resultValuesJson} />
          <Row code="val(stats, effect, 3sf)" desc={hp.resultValuesFormat} />
          <Row code="si(val(stats, effect, 3sf), mg/L)" desc={hp.resultValuesP} />
        </Section>

        {/* ── Wikilinks & backlinks ── */}
        <Section title={hp.wikilinks}>
          <Row
            code={`[[${hp.sample.noteName}]]`}
            desc={hp.wikilinkRow}
            render={`<u>${hp.sample.noteName}</u>`}
          />
          <Row code={hp.transclusionFile} desc={hp.transclusionFileDesc} />
          <Row code={hp.transclusionHeading} desc={hp.transclusionHeadingDesc} />
          <Row code={hp.transclusionBlock} desc={hp.transclusionBlockDesc} />
          <Row code={hp.blockIdRow} desc={hp.blockIdDesc} />
          <p className="hp-intro">{hp.wikilinkDesc}</p>
          <p className="hp-intro">{hp.wikilinkHoverDesc}</p>
        </Section>

        {/* ── Templates ── */}
        <Section title={hp.templates}>
          <p className="hp-intro">{hp.templatesDesc}</p>
          <Row code={hp.tplArticle} desc={hp.tplArticleDesc} />
          <Row code={hp.tplNotes} desc={hp.tplNotesDesc} />
          <Row code={hp.tplHomework} desc={hp.tplHomeworkDesc} />
          <Row code={hp.tplTheorems} desc={hp.tplTheoremsDesc} />
          <Row code={hp.tplResearch} desc={hp.tplResearchDesc} />
          <Row code={hp.tplFromFile} desc={hp.tplFromFileDesc} />
        </Section>

        {/* ── Per-folder rules & generated files ── */}
        <Section title={hp.folderRules}>
          <p className="hp-intro">{hp.folderRulesDesc}</p>
          <Row code={hp.frOpen} desc={hp.frOpenDesc} />
          <Row code={hp.frTemplate} desc={hp.frTemplateDesc} />
          <Row code={hp.frPattern} desc={hp.frPatternDesc} />
          <Row code={hp.frFrontmatter} desc={hp.frFrontmatterDesc} />
          <div className="hp-label">{hp.frGeneratedLabel}</div>
          <p className="hp-intro">{hp.frGeneratedDesc}</p>
          <Row code={hp.frTasks} desc={hp.frTasksDesc} />
          <Row code={hp.frCalendar} desc={hp.frCalendarDesc} />
          <Row code={hp.frIndex} desc={hp.frIndexDesc} />
          <Row code={hp.frRegenerate} desc={hp.frRegenerateDesc} />
          <Row code={hp.frMarker} desc={hp.frMarkerDesc} />
        </Section>

        {/* ── Long documents ── */}
        <Section title={hp.longDocs}>
          <p className="hp-intro">{hp.longDocsDesc}</p>
          <Row code={hp.ldFold} desc={hp.ldFoldDesc} />
          <Row code={hp.ldSplit} desc={hp.ldSplitDesc} />
          <Row code={hp.ldEnter} desc={hp.ldEnterDesc} />
          <Row code={hp.ldNormalizeTable} desc={hp.ldNormalizeTableDesc} />
        </Section>

        {/* ── Mermaid diagrams ── */}
        <Section title={hp.mermaid}>
          <p className="hp-intro">{hp.mermaidDesc}</p>
          <Row code={"```mermaid\ngraph LR\n  A --> B --> C\n```"} desc={hp.mermaidFlow} />
          <Row
            code={"```mermaid\nsequenceDiagram\n  Alice->>Bob: Hello\n  Bob-->>Alice: Hi\n```"}
            desc={hp.mermaidSeq}
          />
          <Row
            code={"```mermaid\ngantt\n  Task 1: a1, 2024-01-01, 7d\n```"}
            desc={hp.mermaidGantt}
          />
        </Section>

        {/* ── Callouts ── */}
        <Section title={hp.callouts}>
          <p className="hp-intro">{hp.calloutsDesc}</p>
          <Row code={hp.calloutNote} desc={hp.calloutNoteDesc} render="📝" />
          <Row code={hp.calloutWarning} desc={hp.calloutWarningDesc} render="⚠️" />
          <Row code={hp.calloutTip} desc={hp.calloutTipDesc} render="💡" />
          <Row code={hp.calloutImportant} desc={hp.calloutImportantDesc} render="❗" />
        </Section>

        {/* ── Footnotes ── */}
        <Section title={hp.footnotes}>
          <p className="hp-intro">{hp.footnotesDesc}</p>
          <Row
            code={hp.footnoteInline}
            desc={hp.footnoteInlineDesc}
            render={`${hp.sample.text}<sup>1</sup>`}
          />
          <Row code={hp.footnoteDef} desc={hp.footnoteDefDesc} />
        </Section>

        {/* ── Checkboxes ── */}
        <Section title={hp.checkboxes}>
          <p className="hp-intro">{hp.checkboxesDesc}</p>
          <Row code={hp.checkboxUnchecked} desc={hp.checkboxUncheckedDesc} render="☐" />
          <Row code={hp.checkboxChecked} desc={hp.checkboxCheckedDesc} render="☑" />
        </Section>

        {/* ── Figures ── */}
        <Section title={hp.figures}>
          <p className="hp-intro">{hp.figuresDesc}</p>
          <Row
            code={hp.figureLabel}
            desc={hp.figureLabelDesc}
            render={`${t.docTerms.figure} 1: ${hp.figureCaptionSample}`}
          />
          <Row code={hp.figureRef} desc={hp.figureRefDesc} render={`${t.docTerms.figure} 1`} />
          <Row
            code={hp.supplementMarker}
            desc={hp.supplementMarkerDesc}
            render={`${t.docTerms.figure} S1`}
          />
        </Section>

        {/* ── User snippets ── */}
        <Section title={hp.userSnippets}>
          <p className="hp-intro">{hp.userSnippetsDesc}</p>
          <Row code={hp.userSnippetFormat} desc={hp.userSnippetFormatDesc} />
          <Row code={hp.userSnippetExample} desc={hp.userSnippetExampleDesc} />
        </Section>

        {/* ── HTML & media ── */}
        <Section title={hp.htmlMedia}>
          <p className="hp-intro">{hp.htmlMediaDesc}</p>
          <Row code={hp.htmlImg} desc={hp.htmlImgDesc} />
          <Row code={hp.htmlVideo} desc={hp.htmlVideoDesc} />
          <Row code={hp.htmlYoutube} desc={hp.htmlYoutubeDesc} />
          <Row code={hp.htmlDetails} desc={hp.htmlDetailsDesc} />
          <Row code={hp.htmlMark} desc={hp.htmlMarkDesc} />
          <p className="hp-intro hp-intro-ok">{hp.htmlAllowed}</p>
          <p className="hp-intro hp-intro-bad">{hp.htmlBlocked}</p>
        </Section>

        {/* ── Greek letters ── */}
        <Section title={hp.greekLetters}>
          <div className="hp-greek-grid">
            {[
              "\\alpha",
              "\\beta",
              "\\gamma",
              "\\delta",
              "\\epsilon",
              "\\varepsilon",
              "\\zeta",
              "\\eta",
              "\\theta",
              "\\vartheta",
              "\\iota",
              "\\kappa",
              "\\lambda",
              "\\mu",
              "\\nu",
              "\\xi",
              "\\pi",
              "\\rho",
              "\\sigma",
              "\\tau",
              "\\phi",
              "\\varphi",
              "\\chi",
              "\\psi",
              "\\omega",
              "\\Gamma",
              "\\Delta",
              "\\Theta",
              "\\Lambda",
              "\\Pi",
              "\\Sigma",
              "\\Phi",
              "\\Psi",
              "\\Omega",
            ].map((cmd) => (
              <div key={cmd} className="hp-greek-item">
                <code className="hp-code-sm">{cmd}</code>
                <span dangerouslySetInnerHTML={{ __html: math(cmd) }} />
              </div>
            ))}
          </div>
        </Section>

        {/* ── Operators ── */}
        <Section title={hp.operators}>
          <div className="hp-sym-grid">
            {[
              "\\infty",
              "\\partial",
              "\\nabla",
              "\\forall",
              "\\exists",
              "\\in",
              "\\notin",
              "\\subset",
              "\\subseteq",
              "\\cup",
              "\\cap",
              "\\emptyset",
              "\\times",
              "\\cdot",
              "\\pm",
              "\\leq",
              "\\geq",
              "\\neq",
              "\\approx",
              "\\equiv",
              "\\sim",
              "\\to",
              "\\Rightarrow",
              "\\Leftrightarrow",
              "\\oplus",
              "\\otimes",
              "\\ldots",
              "\\cdots",
            ].map((cmd) => (
              <div key={cmd} className="hp-greek-item">
                <code className="hp-code-sm">{cmd}</code>
                <span dangerouslySetInnerHTML={{ __html: math(cmd) }} />
              </div>
            ))}
          </div>
        </Section>

        {/* ── Editor toggles ── */}
        <Section title={hp.editorToggles}>
          <p className="hp-intro">{hp.editorTogglesIntro}</p>
          <Row code={hp.toggleTypewriter} desc={hp.toggleTypewriterDesc} />
          <Row code={hp.toggleSyncScroll} desc={hp.toggleSyncScrollDesc} />
          <Row code={hp.toggleWordWrap} desc={hp.toggleWordWrapDesc} />
          <Row code={hp.toggleMinimap} desc={hp.toggleMinimapDesc} />
          <Row code={hp.toggleSpellcheck} desc={hp.toggleSpellcheckDesc} />
        </Section>

        {/* ── Sidebar panels ── */}
        <Section title={hp.sidebarPanels}>
          <p className="hp-intro">{hp.sidebarPanelsIntro}</p>
          <Row code={hp.panelEnvironments} desc={hp.panelEnvironmentsDesc} />
          <Row code={hp.panelLabels} desc={hp.panelLabelsDesc} />
          <Row code={hp.panelQuality} desc={hp.panelQualityDesc} />
        </Section>

        {/* ── AI assistant ── */}
        <Section title={hp.aiAssistant}>
          <p className="hp-intro">{hp.aiAssistantDesc}</p>
          <Row code={hp.aiPanelRow} desc={hp.aiPanelRowDesc} />
          <Row code={hp.aiInlineRow} desc={hp.aiInlineRowDesc} />
          <Row code={hp.aiGapRow} desc={hp.aiGapRowDesc} />
        </Section>

        {/* ── Council sync ── */}
        <Section title={t.councilSync.help.title}>
          <p className="hp-intro">{t.councilSync.help.intro}</p>
          <Row code={t.councilSync.help.connectRow} desc={t.councilSync.help.connectDesc} />
          <Row code={t.councilSync.help.foldersRow} desc={t.councilSync.help.foldersDesc} />
          <Row code={t.councilSync.help.keysRow} desc={t.councilSync.help.keysDesc} />
          <Row code={t.councilSync.help.conflictRow} desc={t.councilSync.help.conflictDesc} />
          <Row code={t.councilSync.help.deleteRow} desc={t.councilSync.help.deleteDesc} />
          <Row code={t.councilSync.help.offRow} desc={t.councilSync.help.offDesc} />
        </Section>
      </div>
    </HelpQueryContext.Provider>
  )
}
