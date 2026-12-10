import assert from "node:assert/strict"
import { describe, test } from "node:test"
import type {
  InterventionalStudyDesign,
  ObservationalStudyDesign,
  PopulationDefinition,
  StudyCohort,
  StudyDesign,
  StudyDesignPopulation
} from "../src/generated/types"
import { PopulationDefinitionSchema, StudyDesignSchema } from "../src/generated/zod"

// Checked by `tsc -p test`, which `pnpm test` runs first
type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends (<T>() => T extends B ? 1 : 2) ? true : false
type Expect<T extends true> = T

export type StudyDesignTags = Expect<Equal<StudyDesign["instanceType"], "InterventionalStudyDesign" | "ObservationalStudyDesign">>
export type StudyDesignNarrowsToInterventional = Expect<Equal<Extract<StudyDesign, { instanceType: "InterventionalStudyDesign" }>, InterventionalStudyDesign>>
export type StudyDesignNarrowsToObservational = Expect<Equal<Extract<StudyDesign, { instanceType: "ObservationalStudyDesign" }>, ObservationalStudyDesign>>
export type PopulationTags = Expect<Equal<PopulationDefinition["instanceType"], "StudyCohort" | "StudyDesignPopulation">>
export type PopulationNarrowsToCohort = Expect<Equal<Extract<PopulationDefinition, { instanceType: "StudyCohort" }>, StudyCohort>>
export type PopulationNarrowsToStudyDesignPopulation = Expect<Equal<Extract<PopulationDefinition, { instanceType: "StudyDesignPopulation" }>, StudyDesignPopulation>>

describe("StudyDesign and population unions", () => {
  test("the Zod schemas discriminate on instanceType", () => {
    for (const schema of [StudyDesignSchema, PopulationDefinitionSchema]) {
      assert.equal(schema.def.discriminator, "instanceType")
      const result = schema.safeParse({ instanceType: "Study" })
      assert.equal(result.success, false)
      assert.deepEqual(result.error?.issues.map(issue => [issue.code, issue.path]), [["invalid_union", ["instanceType"]]])
    }
  })
})
