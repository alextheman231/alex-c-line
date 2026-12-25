import { assertNotUndefined, az, escapeHTML, normaliseIndents } from "@alextheman/utility";
import { execa } from "execa";
import z from "zod";

import { readFile } from "node:fs/promises";
import path from "node:path";

import { DependencyGroup } from "src/configs";
import ALEX_C_LINE_PACKAGE_ROOT from "src/utility/constants/ALEX_C_LINE_PACKAGE_ROOT";
import ProgramError from "src/utility/errors/ProgramError";
import maybeFormatStringAsVersionNumber from "src/utility/miscellaneous/maybeFormatStringAsVersionNumber";

const pnpmOutdatedSchema = z.record(
  z.string(),
  z.object({
    current: z.string().transform(maybeFormatStringAsVersionNumber),
    latest: z.string().transform(maybeFormatStringAsVersionNumber),
    isDeprecated: z.boolean(),
    dependencyType: z.enum(DependencyGroup),
  }),
);
type OutdatedDependencies = z.infer<typeof pnpmOutdatedSchema>;
function parseOutdated(input: unknown): OutdatedDependencies {
  return az.with(pnpmOutdatedSchema).parse(input);
}

async function getOutdatedDependencies(): Promise<string> {
  const { exitCode, stdout, stderr } = await execa({ reject: false })`pnpm outdated --json`;
  if (!([0, 1] as Array<number | undefined>).includes(exitCode)) {
    assertNotUndefined(exitCode);
    throw new ProgramError(exitCode, "OUTDATED_DEPENDENCIES_ERROR", stderr ?? stdout);
  }

  const outdatedDependencies = parseOutdated(JSON.parse(stdout.trim()));

  const totalOutdated = Object.keys(outdatedDependencies).length;

  if (totalOutdated === 0) {
    return "No outdated dependencies found.";
  }

  const outdatedTemplatesPath = path.join(
    await ALEX_C_LINE_PACKAGE_ROOT,
    "templates",
    "dependencyAudit",
    "outdated",
  );

  const tableTemplate = await readFile(path.join(outdatedTemplatesPath, "table.html"), "utf-8");
  const tableRowTemplate = await readFile(
    path.join(outdatedTemplatesPath, "tableRow.html"),
    "utf-8",
  );

  const table = tableTemplate.replace(
    "{{tableRows}}",
    Object.entries(outdatedDependencies)
      .map(([packageName, data]) => {
        return tableRowTemplate
          .replace("{{packageName}}", escapeHTML(packageName))
          .replace("{{currentVersion}}", escapeHTML(data.current))
          .replace("{{latestVersion}}", escapeHTML(data.latest))
          .replace("{{isDeprecated}}", data.isDeprecated ? "Yes" : "No")
          .replace("{{dependencyGroup}}", escapeHTML(data.dependencyType));
      })
      .join("\n"),
  );

  return normaliseIndents`
    <details open>
      <summary>Total: ${totalOutdated}</summary>

      ${table}
    </details>
  `;
}

export default getOutdatedDependencies;
