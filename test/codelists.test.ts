import assert from "node:assert/strict"
import { before, describe, test } from "node:test"
import {
  CT_DIR,
  CT_PACKAGE,
  TEMPLATE_KEY,
  buildCodelistIndex,
  buildCodelistSource,
  ctFilesPresent,
  findCodelist,
  loadCtPackage,
  parseCtFile
} from "../scripts/cdisc-ct"
import type { LoadedCtPackage } from "../scripts/cdisc-ct"
import codelistSource from "../src/codelist_source.json" with { type: "json" }
import codelists, { CT_PACKAGE_VERSION } from "../src/codelists"
import { getCtAttributeCodelist, getCtCodelist } from "../src/ct-packages"

const attributeEntries = Object.entries(codelists).filter(([key]) => key !== TEMPLATE_KEY)

// Every key v0.12.0 published, with its codelist. None may disappear or change codelist.
const V0_12_0_KEYS: [string, string][] = [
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
  ["Encounter.contactModes", "C171445"]
]

const NEW_CODELISTS: [string, string][] = [
  ["AdministrableProduct.administrableDoseForm", "C66726"],
  ["StudyArm.type", "C174222"]
]

describe("usdm-ts/codelists", () => {
  test("records the CT package it was built from", () => {
    assert.equal(CT_PACKAGE_VERSION, CT_PACKAGE.version)
    assert.match(CT_PACKAGE_VERSION, /^\d{4}-\d{2}-\d{2}$/)
    assert.deepEqual(codelistSource, buildCodelistSource())
  })

  test("every value has a non-empty NCI preferred term", () => {
    const missing = attributeEntries.flatMap(([key, entry]) =>
      entry.values.filter(value => typeof value.preferredTerm !== "string" || value.preferredTerm.trim() === "").map(value => `${key} ${value.code}`))
    assert.deepEqual(missing, [])
  })

  test("values keep the v0.12.0 fields and their meaning", () => {
    for (const [key, entry] of attributeEntries) {
      assert.match(entry.codelist_code, /^C\d+$/, key)
      assert.equal(typeof entry.extensible, "boolean", key)
      assert.ok(entry.values.length > 0, `${key} has no values`)
      const codes = new Set<string>()
      for (const value of entry.values) {
        assert.match(value.code, /^C\d+$/, key)
        assert.ok(!codes.has(value.code), `${key} lists ${value.code} twice`)
        codes.add(value.code)
        assert.equal(typeof value.term, "string", `${key} ${value.code}`)
        assert.notEqual(value.term, "", `${key} ${value.code}`)
        assert.equal(typeof value.definition, "string", `${key} ${value.code}`)
        assert.ok(value.synonyms === null || (typeof value.synonyms === "string" && value.synonyms !== ""), `${key} ${value.code}`)
      }
    }
  })

  test("keeps every v0.12.0 key with the same codelist", () => {
    for (const [key, code] of V0_12_0_KEYS) {
      assert.equal(codelists[key]?.codelist_code, code, key)
    }
  })

  test("has the dose form and arm type codelists", () => {
    for (const [key, code] of NEW_CODELISTS) {
      assert.equal(codelists[key]?.codelist_code, code, key)
    }
  })
})

describe("usdm-ts/codelists and usdm-ts/ct-packages", () => {
  test("every key has the same codelist and, at CT_PACKAGE_VERSION, the same terms", () => {
    for (const [key, entry] of attributeEntries) {
      assert.equal(getCtAttributeCodelist(key)?.codelistCode, entry.codelist_code, key)
      const published = getCtCodelist(entry.codelist_code, CT_PACKAGE_VERSION)
      assert.ok(published !== undefined, `${entry.codelist_code} is not in ct-packages for ${CT_PACKAGE_VERSION}`)
      assert.equal(published.extensible, entry.extensible, key)
      const sortedTerms = (terms: [string, string, string | undefined][]): string[] => terms.map(term => term.join("\t")).sort()
      assert.deepEqual(
        sortedTerms(entry.values.map(value => [value.code, value.term, value.preferredTerm])),
        sortedTerms(published.terms.map(term => [term.code, term.submissionValue, term.preferredTerm])),
        key
      )
    }
  })
})

describe("usdm-ts/codelists against the pinned CT package files", () => {
  let packages: LoadedCtPackage[] = []

  before(() => {
    if (!ctFilesPresent()) {
      throw new Error(`The pinned CT package files are not in ${CT_DIR}. Run 'pnpm update-codelists' to download them.`)
    }
    packages = loadCtPackage()
  })

  test("every member of C66726 and C174222 resolves, with its preferred term", () => {
    for (const [key, code] of NEW_CODELISTS) {
      const { codelist } = findCodelist(packages, code)
      assert.ok(codelist.terms.length > 0, code)
      const values = new Map((codelists[key]?.values ?? []).map(value => [value.code, value]))
      for (const term of codelist.terms) {
        const value = values.get(term.code)
        assert.ok(value !== undefined, `${code} member ${term.code} does not resolve in ${key}`)
        assert.notEqual(term.preferredTerm.trim(), "", `${code} ${term.code}`)
        assert.equal(value.preferredTerm, term.preferredTerm, `${code} ${term.code}`)
        assert.equal(value.term, term.submissionValue, `${code} ${term.code}`)
      }
      assert.equal(values.size, codelist.terms.length, `${key} has members the package does not list`)
    }
  })

  test("codelist_index.json is exactly what the pinned package builds", () => {
    const built = buildCodelistIndex(packages)
    assert.deepEqual(Object.keys(codelists), Object.keys(built))
    assert.deepEqual(codelists, built)
  })
})

describe("CT package parser", () => {
  const header = "Code\tCodelist Code\tCodelist Extensible (Yes/No)\tCodelist Name\tCDISC Submission Value\tCDISC Synonym(s)\tCDISC Definition\tNCI Preferred Term"
  const codelistRow = "C174222\t\tYes\tStudy Arm Type\tStudy Arm Type\t\tArm types.\tCDISC DDF Study Arm Type Value Set Terminology"
  const termRow = "C174266\tC174222\t\tStudy Arm Type\tExperimental Arm\tInvestigational Arm; Test Arm\tAn arm.\tInvestigational Arm"
  const parse = (...rows: string[]): ReturnType<typeof parseCtFile> => parseCtFile(`${[header, ...rows].join("\n")}\n`, "fixture")

  test("reads codelists, terms, synonyms and preferred terms", () => {
    const codelist = parse(codelistRow, termRow).get("C174222")
    assert.equal(codelist?.extensible, true)
    assert.deepEqual(codelist?.terms, [{
      code: "C174266",
      submissionValue: "Experimental Arm",
      synonyms: ["Investigational Arm", "Test Arm"],
      definition: "An arm.",
      preferredTerm: "Investigational Arm"
    }])
  })

  test("rejects rows that do not fit the schema", () => {
    assert.throws(() => parseCtFile(`${header.replace("NCI Preferred Term", "Preferred Term")}\n`, "fixture"), /header/)
    assert.throws(() => parse(codelistRow, termRow.replace("C174266", "174266")), /fixture:3/)
    assert.throws(() => parse(codelistRow, termRow.replace("C174222\t\t", "C174222\tNo\t")), /fixture:3/)
    assert.throws(() => parse(codelistRow, `${termRow}\textra`), /fixture:3/)
    assert.throws(() => parse(termRow), /no codelist row before it/)
    assert.throws(() => parse(codelistRow, termRow, termRow), /appears twice/)
  })
})
