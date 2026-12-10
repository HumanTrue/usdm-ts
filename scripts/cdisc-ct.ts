/**
 * The CDISC controlled terminology package that `usdm-ts/codelists` is built from,
 * and the parser for it.
 *
 * CDISC publishes each quarterly CT release through NCI EVS as one file per
 * standard. USDM codes its attributes with codelists from two of them, SDTM and
 * DDF, so the package is the SDTM and DDF terminology files of one release date.
 * Each file is pinned by its archive URL and SHA-256, and every row is parsed
 * through the schemas below.
 *
 * Used by scripts/build-codelists.ts (`pnpm update-codelists`) and the tests.
 */

import { createHash } from "crypto"
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "fs"
import { join } from "path"
import { z } from "zod"

const ROOT_DIR = join(import.meta.dirname, "..")

export type CtPackageType = "SDTM" | "DDF"

export interface CtPackageFile {
  packageType: CtPackageType
  fileName: string
  url: string
  sha256: string
  bytes: number
}

/** The pinned release. Changing it is the only way to change the codelist content. */
export const CT_PACKAGE: { version: string; files: readonly CtPackageFile[] } = {
  version: "2026-09-25",
  files: [
    {
      packageType: "SDTM",
      fileName: "SDTM Terminology 2026-09-25.txt",
      url: "https://evs.nci.nih.gov/ftp1/CDISC/SDTM/Archive/SDTM/SDTM%20Terminology%202026-09-25.txt",
      sha256: "9e8117a90e28e5aade3ac2d52fe1b60adfcccc92a8894891f04ad05c7cf1f88d",
      bytes: 13848826
    },
    {
      packageType: "DDF",
      fileName: "DDF Terminology 2026-09-25.txt",
      url: "https://evs.nci.nih.gov/ftp1/CDISC/DDF/Archive/DDF%20Terminology%202026-09-25.txt",
      sha256: "3493ae2d5fdace071994eb6956413840e9ba643d737f6d700fa85e79da911af5",
      bytes: 156949
    }
  ]
}

/** Downloaded package files live here, outside git, like the other reference sources. */
export const CT_DIR = join(ROOT_DIR, "references", "cdisc-ct", CT_PACKAGE.version)

export const CODELIST_INDEX_PATH = join(ROOT_DIR, "src", "codelist_index.json")
export const CODELIST_SOURCE_PATH = join(ROOT_DIR, "src", "codelist_source.json")

/**
 * The `Entity.attribute` keys of `usdm-ts/codelists` and the codelist each one is
 * coded with, in output order. Only this mapping is maintained by hand; every
 * codelist's members come from the package.
 *
 * Keys from earlier releases stay even where the attribute is not in USDM 4.0
 * (e.g. `Unit.code`), so that no existing lookup disappears.
 */
export const ATTRIBUTE_CODELISTS: readonly (readonly [string, string])[] = [
  ["StudyDefinitionDocumentVersion.status", "C188723"],
  ["Organization.type", "C188724"],
  ["Objective.level", "C188725"],
  ["Endpoint.level", "C188726"],
  ["StudyArm.dataOriginType", "C188727"],
  ["Encounter.type", "C188728"],
  ["Timing.type", "C201264"],
  ["Timing.relativeToFrom", "C201265"],
  ["GeographicScope.type", "C207412"],
  ["GovernanceDate.type", "C207413"],
  ["StudyAmendmentReason.code", "C207415"],
  ["StudyDesign.characteristics", "C207416"],
  ["StudyIntervention.role", "C207417"],
  ["AdministrableProduct.productDesignation", "C207418"],
  ["StudyTitle.type", "C207419"],
  ["StudyDefinitionDocument.type", "C215477"],
  ["ReferenceIdentifier.type", "C215478"],
  ["AdministrableProductProperty.type", "C215479"],
  ["StudyRole.code", "C215480"],
  ["StudyAmendmentImpact.type", "C215481"],
  ["MedicalDevice.sourcing", "C215482"],
  ["AdministrableProduct.sourcing", "C215483"],
  ["MedicalDeviceIdentifier.type", "C215484"],
  ["ProductOrganizationRole.code", "C215485"],
  ["ObservationalStudyDesign.subTypes", "C215486"],
  ["ObservationalStudyDesign.observationalModel", "C127259"],
  ["ObservationalStudyDesign.samplingMethod", "C127260"],
  ["ObservationalStudyDesign.timePerspective", "C127261"],
  ["Encounter.environmentalSettings", "C127262"],
  ["Administration.route", "C66729"],
  ["StudyDesign.plannedSex", "C66732"],
  ["StudyDesignPopulation.plannedSex", "C66732"],
  ["StudyDesign.blindingSchema", "C66735"],
  ["InterventionalStudyDesign.intentTypes", "C66736"],
  ["StudyDesign.trialPhase", "C66737"],
  ["InterventionalStudyDesign.subTypes", "C66739"],
  ["Study.studyType", "C66742"],
  ["Range.ageUnit", "C66781"],
  ["EligibilityCriterion.category", "C66797"],
  ["Administration.frequency", "C71113"],
  ["Unit.code", "C71620"],
  ["StudyDesign.interventionModel", "C99076"],
  ["Study.studyType2", "C99077"],
  ["StudyIntervention.type", "C99078"],
  ["ResearchOrganization.type", "C99076"],
  ["Biomarker.category", "C99077"],
  ["AdministrableProduct.administrableDoseForm", "C66726"],
  ["Encounter.contactModes", "C171445"],
  // Study Arm Type, per the DDF valid value sets of schemas/USDM_CT_4_0.xlsx
  ["StudyArm.type", "C174222"]
]

/** The documentation row at the top of codelist_index.json. It is not an attribute. */
export const TEMPLATE_KEY = "Entity.Attribute"

const TEMPLATE_ENTRY: CodelistIndexEntry = {
  codelist_code: "Codelist C-code",
  extensible: false,
  values: [
    {
      code: "Concept C-code",
      term: "Preferred Term (CDISC Submission Value)",
      synonyms: "Synonym(s)",
      definition: "CDISC Definition",
      preferredTerm: "NCI Preferred Term"
    }
  ]
}

export interface CodelistIndexValue {
  code: string
  /** CDISC submission value. */
  term: string
  /** CDISC synonyms joined with ", ", or null when there are none. */
  synonyms: string | null
  /** CDISC definition. */
  definition: string
  /** NCI preferred term. */
  preferredTerm: string
}

export interface CodelistIndexEntry {
  codelist_code: string
  extensible: boolean
  values: CodelistIndexValue[]
}

export interface CodelistSource {
  ctPackageVersion: string
  files: { packageType: CtPackageType; url: string; sha256: string }[]
}

// ---------------------------------------------------------------------------
// Parsing

const HEADER = [
  "Code",
  "Codelist Code",
  "Codelist Extensible (Yes/No)",
  "Codelist Name",
  "CDISC Submission Value",
  "CDISC Synonym(s)",
  "CDISC Definition",
  "NCI Preferred Term"
] as const

const HeaderSchema = z.tuple(HEADER.map(name => z.literal(name)) as [z.ZodLiteral<string>, ...z.ZodLiteral<string>[]])

const conceptCode = z.string().regex(/^C\d+$/, "expected an NCI concept code")
const field = z.string().regex(/^[^\r\n\t]*$/, "unexpected control character")
const fields = z.tuple([field, field, field, field, field, field, field, field])

const rowFields = {
  code: conceptCode,
  codelistName: z.string().min(1),
  submissionValue: z.string().min(1),
  synonyms: z.string(),
  definition: z.string(),
  preferredTerm: z.string()
}

/** A codelist row: no codelist code of its own, and a Yes/No extensible flag. */
const CodelistRowSchema = z.object({
  ...rowFields,
  codelistCode: z.literal(""),
  extensible: z.enum(["Yes", "No"])
})

/** A term row: the code of its codelist, and no extensible flag. */
const TermRowSchema = z.object({
  ...rowFields,
  codelistCode: conceptCode,
  extensible: z.literal("")
})

const RowSchema = fields
  .transform(([code, codelistCode, extensible, codelistName, submissionValue, synonyms, definition, preferredTerm]) => ({
    code, codelistCode, extensible, codelistName, submissionValue, synonyms, definition, preferredTerm
  }))
  .pipe(z.discriminatedUnion("extensible", [CodelistRowSchema, TermRowSchema]))

export interface CtTerm {
  code: string
  submissionValue: string
  synonyms: string[]
  definition: string
  preferredTerm: string
}

export interface CtCodelist {
  code: string
  name: string
  extensible: boolean
  submissionValue: string
  preferredTerm: string
  terms: CtTerm[]
}

function splitSynonyms(synonyms: string): string[] {
  return synonyms === "" ? [] : synonyms.split("; ")
}

/** Parse one NCI EVS CDISC terminology text file into its codelists, keyed by codelist code. */
export function parseCtFile(text: string, label: string): Map<string, CtCodelist> {
  const lines = text.split("\n")
  if (lines.at(-1) === "") lines.pop()

  const header = HeaderSchema.safeParse((lines[0] ?? "").split("\t"))
  if (!header.success) {
    throw new Error(`${label}: unexpected header row: ${z.prettifyError(header.error)}`)
  }

  const codelists = new Map<string, CtCodelist>()
  for (let i = 1; i < lines.length; i++) {
    const where = `${label}:${i + 1}`
    const parsed = RowSchema.safeParse((lines[i] ?? "").split("\t"))
    if (!parsed.success) {
      throw new Error(`${where}: ${z.prettifyError(parsed.error)}`)
    }
    const row = parsed.data
    if (row.extensible !== "") {
      if (codelists.has(row.code)) throw new Error(`${where}: codelist ${row.code} is defined twice`)
      codelists.set(row.code, {
        code: row.code,
        name: row.codelistName,
        extensible: row.extensible === "Yes",
        submissionValue: row.submissionValue,
        preferredTerm: row.preferredTerm,
        terms: []
      })
    } else {
      const codelist = codelists.get(row.codelistCode)
      if (codelist === undefined) {
        throw new Error(`${where}: term ${row.code} belongs to codelist ${row.codelistCode}, which has no codelist row before it`)
      }
      if (codelist.terms.some(term => term.code === row.code)) {
        throw new Error(`${where}: term ${row.code} appears twice in codelist ${row.codelistCode}`)
      }
      codelist.terms.push({
        code: row.code,
        submissionValue: row.submissionValue,
        synonyms: splitSynonyms(row.synonyms),
        definition: row.definition,
        preferredTerm: row.preferredTerm
      })
    }
  }
  return codelists
}

// ---------------------------------------------------------------------------
// Files

function sha256(data: Buffer): string {
  return createHash("sha256").update(data).digest("hex")
}

function checkFile(file: CtPackageFile, data: Buffer): void {
  const actual = sha256(data)
  if (data.length !== file.bytes || actual !== file.sha256) {
    throw new Error(`${file.fileName}: expected ${file.bytes} bytes with SHA-256 ${file.sha256}, got ${data.length} bytes with ${actual}`)
  }
}

export function ctFilePath(file: CtPackageFile): string {
  return join(CT_DIR, file.fileName)
}

/** Whether every pinned file has been downloaded (not whether it is intact). */
export function ctFilesPresent(): boolean {
  return CT_PACKAGE.files.every(file => existsSync(ctFilePath(file)))
}

/** Download any pinned file that is missing. A download is kept only if its hash matches. */
export async function downloadCtFiles(log: (message: string) => void): Promise<void> {
  mkdirSync(CT_DIR, { recursive: true })
  for (const file of CT_PACKAGE.files) {
    const path = ctFilePath(file)
    if (existsSync(path)) continue
    log(`Downloading ${file.url}`)
    const response = await fetch(file.url)
    if (!response.ok) throw new Error(`${file.url}: HTTP ${response.status}`)
    const data = Buffer.from(await response.arrayBuffer())
    checkFile(file, data)
    writeFileSync(`${path}.partial`, data)
    renameSync(`${path}.partial`, path)
  }
}

export interface LoadedCtPackage {
  packageType: CtPackageType
  codelists: Map<string, CtCodelist>
}

/** Read, verify and parse every pinned file. */
export function loadCtPackage(): LoadedCtPackage[] {
  return CT_PACKAGE.files.map(file => {
    const path = ctFilePath(file)
    if (!existsSync(path)) {
      throw new Error(`${path} not found. Run 'pnpm update-codelists' to download the pinned CT package.`)
    }
    const data = readFileSync(path)
    checkFile(file, data)
    return { packageType: file.packageType, codelists: parseCtFile(data.toString("utf-8"), file.fileName) }
  })
}

// ---------------------------------------------------------------------------
// Output

/** The codelist with this code, from the one package file that has it. */
export function findCodelist(packages: readonly LoadedCtPackage[], code: string): { packageType: CtPackageType; codelist: CtCodelist } {
  const found = packages.flatMap(({ packageType, codelists }) => {
    const codelist = codelists.get(code)
    return codelist === undefined ? [] : [{ packageType, codelist }]
  })
  const [only] = found
  if (only === undefined) throw new Error(`codelist ${code} is not in the ${CT_PACKAGE.version} CT package`)
  if (found.length > 1) {
    throw new Error(`codelist ${code} is in more than one file of the ${CT_PACKAGE.version} CT package (${found.map(f => f.packageType).join(", ")})`)
  }
  return only
}

/** Build the content of codelist_index.json from the parsed package. */
export function buildCodelistIndex(packages: readonly LoadedCtPackage[]): Record<string, CodelistIndexEntry> {
  const index: Record<string, CodelistIndexEntry> = { [TEMPLATE_KEY]: TEMPLATE_ENTRY }
  for (const [key, code] of ATTRIBUTE_CODELISTS) {
    if (Object.hasOwn(index, key)) throw new Error(`${key} is listed twice in ATTRIBUTE_CODELISTS`)
    const { codelist } = findCodelist(packages, code)
    index[key] = {
      codelist_code: code,
      extensible: codelist.extensible,
      values: codelist.terms.map(term => ({
        code: term.code,
        term: term.submissionValue,
        synonyms: term.synonyms.length > 0 ? term.synonyms.join(", ") : null,
        definition: term.definition,
        preferredTerm: term.preferredTerm
      }))
    }
  }
  return index
}

export function buildCodelistSource(): CodelistSource {
  return {
    ctPackageVersion: CT_PACKAGE.version,
    files: CT_PACKAGE.files.map(({ packageType, url, sha256 }) => ({ packageType, url, sha256 }))
  }
}

/** JSON as written to src/, with the formatting the files already use. */
export function formatJson(data: unknown): string {
  return `${JSON.stringify(data, null, 2)}\n`
}
