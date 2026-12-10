import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, test } from "node:test"
import ts from "typescript"
import * as yaml from "yaml"
import packageJson from "../package.json" with { type: "json" }
import { usdmClassDefinitions } from "../src/generated/definitions"
import type { UsdmAttributeDefinition, UsdmClassDefinition } from "../src/generated/definitions"

const ROOT = join(import.meta.dirname, "..")
const TYPES_INDEX = join(ROOT, "src", "generated", "types", "index.ts")
const DEFINITIONS = join(ROOT, "src", "generated", "definitions.ts")

// Also checks that the map is usable through a plain string index
const definitions: Partial<Record<string, UsdmClassDefinition>> = usdmClassDefinitions

interface ModelEntity {
  Definition?: string
  Attributes: Record<string, { Definition?: string }>
}

/** What the generated types declare: interfaces by class name, and the union aliases of abstract classes. */
function readGeneratedTypes(): { interfaces: Map<string, string[]>; unions: Map<string, string[]> } {
  const program = ts.createProgram([TYPES_INDEX], {
    strict: true,
    noEmit: true,
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    types: []
  })
  const checker = program.getTypeChecker()
  const source = program.getSourceFile(TYPES_INDEX)
  assert.ok(source !== undefined)
  const moduleSymbol = checker.getSymbolAtLocation(source)
  assert.ok(moduleSymbol !== undefined)

  const interfaces = new Map<string, string[]>()
  const unions = new Map<string, string[]>()
  for (const exported of checker.getExportsOfModule(moduleSymbol)) {
    const symbol = (exported.flags & ts.SymbolFlags.Alias) !== 0 ? checker.getAliasedSymbol(exported) : exported
    const type = checker.getDeclaredTypeOfSymbol(symbol)
    if ((symbol.flags & ts.SymbolFlags.Interface) !== 0) {
      // Abstract classes are generated as `<Class>Abstract` interfaces
      const className = symbol.name.replace(/Abstract$/, "")
      interfaces.set(className, checker.getPropertiesOfType(type).map(property => property.name))
    } else if ((symbol.flags & ts.SymbolFlags.TypeAlias) !== 0 && type.isUnion()) {
      unions.set(symbol.name, type.types.map(member => member.symbol.name))
    } else {
      assert.fail(`unexpected export ${symbol.name} from the generated types`)
    }
  }
  return { interfaces, unions }
}

const sorted = (values: Iterable<string>): string[] => [...values].sort()

describe("usdm-ts/definitions", () => {
  const { interfaces, unions } = readGeneratedTypes()

  test("covers every class in the generated types, with no orphans", () => {
    assert.ok(interfaces.size > 0)
    assert.deepEqual(sorted(Object.keys(definitions)), sorted(interfaces.keys()))
  })

  test("covers every attribute of every generated type, with no orphans", () => {
    for (const [className, properties] of interfaces) {
      const definition = definitions[className]
      assert.ok(definition !== undefined, className)
      assert.deepEqual(sorted(Object.keys(definition.attributes)), sorted(properties), className)
    }
  })

  test("abstract classes are the unions the generated types export", () => {
    const abstract = Object.values(usdmClassDefinitions).filter(definition => definition.modifier === "Abstract")
    assert.deepEqual(sorted(abstract.map(definition => definition.name)), sorted(unions.keys()))
    for (const definition of abstract) {
      assert.deepEqual(sorted(definition.subClasses), sorted(unions.get(definition.name) ?? []), definition.name)
    }
  })

  test("names and definitions are the model file's, null only where it has none", () => {
    const model = yaml.parse(readFileSync(join(ROOT, "src", "dataStructure.yml"), "utf-8")) as Record<string, ModelEntity>
    assert.deepEqual(sorted(Object.keys(definitions)), sorted(Object.keys(model)))
    for (const [className, entity] of Object.entries(model)) {
      const definition = definitions[className]
      assert.ok(definition !== undefined, className)
      assert.equal(definition.name, className)
      assert.equal(definition.definition, entity.Definition?.trim() ?? null, className)
      assert.deepEqual(Object.keys(definition.attributes), Object.keys(entity.Attributes), className)
      const attributes: Partial<Record<string, UsdmAttributeDefinition>> = definition.attributes
      for (const [attributeName, attribute] of Object.entries(entity.Attributes)) {
        const attributeDefinition = attributes[attributeName]
        assert.ok(attributeDefinition !== undefined, `${className}.${attributeName}`)
        assert.equal(attributeDefinition.name, attributeName)
        assert.equal(attributeDefinition.definition, attribute.Definition?.trim() ?? null, `${className}.${attributeName}`)
      }
    }
  })

  test("imports nothing, so a bundle that imports it gets only this module", () => {
    const source = ts.createSourceFile(DEFINITIONS, readFileSync(DEFINITIONS, "utf-8"), ts.ScriptTarget.ES2022, true)
    const dependencies: string[] = []
    const visit = (node: ts.Node): void => {
      if (ts.isImportDeclaration(node) || ts.isImportEqualsDeclaration(node)) dependencies.push(node.getText())
      if (ts.isExportDeclaration(node) && node.moduleSpecifier !== undefined) dependencies.push(node.getText())
      if (ts.isCallExpression(node) && (node.expression.kind === ts.SyntaxKind.ImportKeyword || node.expression.getText() === "require")) {
        dependencies.push(node.getText())
      }
      ts.forEachChild(node, visit)
    }
    visit(source)
    assert.deepEqual(dependencies, [])
  })

  test("is exported as usdm-ts/definitions", () => {
    assert.deepEqual(packageJson.exports["./definitions"], {
      types: "./dist/generated/definitions.d.ts",
      default: "./dist/generated/definitions.js"
    })
  })
})
