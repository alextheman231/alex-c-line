import { assertNotUndefined, az, escapeHTML, isOneOf, normaliseIndents } from "@alextheman/utility";
import { execa } from "execa";
import z from "zod";

import { readFile } from "node:fs/promises";
import path from "node:path";

import ALEX_C_LINE_PACKAGE_ROOT from "src/utility/constants/ALEX_C_LINE_PACKAGE_ROOT";
import ProgramError from "src/utility/errors/ProgramError";

const deprecatedSchema = z.array(
  z.object({
    name: z.string(),
    version: az.versionNumber(),
    deprecated: z.string(),
    via: z.array(z.string()),
  }),
);

async function getDeprecatedDependencies(): Promise<string> {
  const { exitCode, stdout, stderr } = await execa({
    reject: false,
  })`pnpm audit deprecations --json`;

  if (!isOneOf([0, 1], exitCode)) {
    assertNotUndefined(exitCode);
    throw new ProgramError(exitCode, "DEPRECATED_DEPENDENCIES_ERROR", stderr ?? stdout);
  } else if (exitCode === 1 && stderr.includes("ERR_PNPM_AUDIT_UNKNOWN_SUBCOMMAND")) {
    return "Not supported with current PNPM version.";
  }

  const deprecatedDependencies = az.with(deprecatedSchema).parse(JSON.parse(stdout.trim()));

  if (deprecatedDependencies.length === 0) {
    return "No deprecated dependencies found";
  }

  const deprecatedTemplatesPath = path.join(
    await ALEX_C_LINE_PACKAGE_ROOT,
    "templates",
    "dependencyAudit",
    "deprecated",
  );

  const tableTemplate = await readFile(path.join(deprecatedTemplatesPath, "table.html"), "utf-8");
  const tableRowTemplate = await readFile(
    path.join(deprecatedTemplatesPath, "tableRow.html"),
    "utf-8",
  );

  const table = tableTemplate.replace(
    "{{tableRows}}",
    deprecatedDependencies
      .map((data) => {
        return tableRowTemplate
          .replaceAll("{{packageName}}", escapeHTML(data.name))
          .replaceAll("{{version}}", data.version.format({ omitPrefix: false }))
          .replaceAll("{{reason}}", escapeHTML(data.deprecated))
          .replaceAll("{{usedBy}}", escapeHTML(data.via.join(", ")));
      })
      .join("\n"),
  );

  return normaliseIndents`
    <details open>
        <summary>Total: ${deprecatedDependencies.length}</summary>

        ${table}
    </details>
  `;
}

export default getDeprecatedDependencies;
