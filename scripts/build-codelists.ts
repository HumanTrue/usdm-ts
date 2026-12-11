/**
 * Build src/codelist_index.json (`usdm-ts/codelists`) and src/codelist_source.json
 * from the pinned CDISC CT package in scripts/cdisc-ct.ts.
 *
 * Usage: pnpm update-codelists
 *
 * Downloads the package files into references/cdisc-ct/ when they are missing,
 * verifies their SHA-256, parses them, and rewrites both files. Every code that
 * was added or dropped, and every field that changed, is printed, so a refresh
 * never changes a published value silently.
 */

import { existsSync, readFileSync, writeFileSync } from "fs"
import {
  buildCodelistIndex,
  buildCodelistSource,
  CODELIST_INDEX_PATH,
  CODELIST_SOURCE_PATH,
  CT_PACKAGE,
  downloadCtFiles,
  formatJson,
  loadCtPackage,
  TEMPLATE_KEY
} from "./cdisc-ct"
import type { CodelistIndexEntry } from "./cdisc-ct"

type Index = Record<string, CodelistIndexEntry>

const COMPARED_FIELDS = ["term", "synonyms", "definition", "preferredTerm"] as const

/** Print what changed between the previous index and the new one. */
function reportChanges(previous: Index, next: Index): void {
  const lines: string[] = []
  for (const key of Object.keys(previous)) {
    if (key !== TEMPLATE_KEY && !Object.hasOwn(next, key)) lines.push(`${key}: key removed`)
  }
  for (const [key, entry] of Object.entries(next)) {
    if (key === TEMPLATE_KEY) continue
    const before = previous[key]
    if (before === undefined) {
      lines.push(`${key}: key added (${entry.codelist_code}, ${entry.values.length} terms)`)
      continue
    }
    if (before.codelist_code !== entry.codelist_code) {
      lines.push(`${key}: codelist ${before.codelist_code} -> ${entry.codelist_code}`)
    }
    if (before.extensible !== entry.extensible) {
      lines.push(`${key}: extensible ${before.extensible} -> ${entry.extensible}`)
    }
    const oldValues = new Map(before.values.map(value => [value.code, value]))
    const newValues = new Map(entry.values.map(value => [value.code, value]))
    for (const [code, value] of oldValues) {
      if (!newValues.has(code)) lines.push(`${key}: ${code} dropped (was "${value.term}")`)
    }
    for (const [code, value] of newValues) {
      const old = oldValues.get(code)
      if (old === undefined) {
        lines.push(`${key}: ${code} added ("${value.term}")`)
        continue
      }
      for (const field of COMPARED_FIELDS) {
        // A field the previous index did not have yet is an addition, not a change
        if (!Object.hasOwn(old, field)) continue
        if (old[field] !== value[field]) {
          lines.push(`${key}: ${code} ${field} ${JSON.stringify(old[field])} -> ${JSON.stringify(value[field])}`)
        }
      }
    }
  }
  console.log(lines.length === 0 ? "No changes to existing codes or terms." : `Changes to existing codes or terms:\n  ${lines.join("\n  ")}`)
}

async function main(): Promise<void> {
  console.log(`CDISC CT package ${CT_PACKAGE.version}`)
  await downloadCtFiles(message => console.log(message))
  const packages = loadCtPackage()
  for (const { packageType, codelists } of packages) {
    console.log(`  ${packageType}: ${codelists.size} codelists`)
  }

  const index = buildCodelistIndex(packages)

  const missingPreferredTerms = Object.entries(index)
    .filter(([key]) => key !== TEMPLATE_KEY)
    .flatMap(([key, entry]) => entry.values.filter(value => value.preferredTerm.trim() === "").map(value => `${key}: ${value.code}`))
  if (missingPreferredTerms.length > 0) {
    console.warn(`Terms the package gives no NCI preferred term for:\n  ${missingPreferredTerms.join("\n  ")}`)
  }

  if (existsSync(CODELIST_INDEX_PATH)) {
    reportChanges(JSON.parse(readFileSync(CODELIST_INDEX_PATH, "utf-8")) as Index, index)
  }

  writeFileSync(CODELIST_INDEX_PATH, formatJson(index))
  writeFileSync(CODELIST_SOURCE_PATH, formatJson(buildCodelistSource()))
  console.log(`Wrote ${Object.keys(index).length - 1} attributes to ${CODELIST_INDEX_PATH}`)
  console.log(`Wrote ${CODELIST_SOURCE_PATH}`)
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
})
