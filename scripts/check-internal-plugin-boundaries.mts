import { readFileSync, readdirSync } from "node:fs";
import { relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const root = fileURLToPath(new URL("../", import.meta.url));
const violations: string[] = [];

function checkSources(
  directory: string,
  forbid: (name: string, folder: string, typeOnly: boolean) => boolean,
) {
  for (const entry of readdirSync(directory, {
    recursive: true,
    withFileTypes: true,
  })) {
    if (!entry.isFile() || !/\.[cm]?tsx?$/.test(entry.name)) continue;
    const path = resolve(entry.parentPath, entry.name);
    const file = ts.createSourceFile(
      path,
      readFileSync(path, "utf8"),
      ts.ScriptTarget.Latest,
      true,
    );
    const visit = (node: ts.Node) => {
      let specifier: ts.Expression | undefined;
      let typeOnly = false;
      if (ts.isImportDeclaration(node)) {
        specifier = node.moduleSpecifier;
        typeOnly = node.importClause?.isTypeOnly ?? false;
      } else if (ts.isExportDeclaration(node)) {
        specifier = node.moduleSpecifier;
        typeOnly = node.isTypeOnly;
      } else if (
        ts.isCallExpression(node) &&
        node.expression.kind === ts.SyntaxKind.ImportKeyword
      ) {
        specifier = node.arguments[0];
      }
      if (
        specifier &&
        ts.isStringLiteralLike(specifier) &&
        forbid(specifier.text, entry.parentPath, typeOnly)
      )
        violations.push(relative(root, path) + ": " + specifier.text);
      ts.forEachChild(node, visit);
    };
    visit(file);
  }
}

for (const feature of ["tasks", "chats"]) {
  const directory = resolve(root, "packages", feature);
  const manifest = JSON.parse(
    readFileSync(resolve(directory, "package.json"), "utf8"),
  );
  for (const section of [
    "dependencies",
    "devDependencies",
    "peerDependencies",
    "optionalDependencies",
  ]) {
    for (const name of Object.keys(manifest[section] ?? {})) {
      if (
        name.startsWith("@mux/") &&
        !["@mux/ui", "@mux/protocol"].includes(name)
      )
        violations.push(feature + ": dependency on " + name);
    }
  }
  checkSources(
    resolve(directory, "src"),
    (name, folder, typeOnly) =>
      name.startsWith("@/") ||
      name.startsWith("#") ||
      (name.startsWith("@mux/") &&
        !(name === "@mux/protocol" && typeOnly) &&
        !name.startsWith("@mux/ui/")) ||
      (name.startsWith(".") &&
        !resolve(folder, name).startsWith(directory + sep)),
  );
}

const featureImport = /^@mux\/(tasks|chats)(?:\/|$)/;
checkSources(
  resolve(root, "apps/web/src"),
  (name) => featureImport.test(name) && !name.endsWith("/ui"),
);
checkSources(
  resolve(root, "packages/hub/src"),
  (name) =>
    featureImport.test(name) &&
    !/\/(server|schema|internal-plugin)$/.test(name),
);

if (violations.length) {
  console.error(
    "Internal plugin import boundary violations:\n" + violations.join("\n"),
  );
  process.exitCode = 1;
}
