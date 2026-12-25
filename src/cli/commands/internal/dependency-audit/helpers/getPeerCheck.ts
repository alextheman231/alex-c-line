import { assertNotUndefined, az, escapeHTML, normaliseIndents } from "@alextheman/utility";
import { execa } from "execa";
import z from "zod";

import { readFile } from "node:fs/promises";
import path from "node:path";

import ALEX_C_LINE_PACKAGE_ROOT from "src/utility/constants/ALEX_C_LINE_PACKAGE_ROOT";
import ProgramError from "src/utility/errors/ProgramError";

const pnpmPeerCheckSchema = z.object({
  ".": z.object({
    bad: z.record(
      z.string(),
      z.array(
        z.object({
          parents: z.array(
            z.object({
              name: z.string(),
              version: az.versionNumber(),
            }),
          ),
          optional: z.boolean(),
          wantedRange: z.string(),
          foundVersion: az.versionNumber(),
        }),
      ),
    ),
  }),
});
type PeerCheck = z.infer<typeof pnpmPeerCheckSchema>;
function parsePeerCheck(input: unknown): PeerCheck {
  return az.with(pnpmPeerCheckSchema).parse(input);
}

async function getPeerCheck(): Promise<string> {
  const { stdout, stderr, exitCode } = await execa({ reject: false })`pnpm peers check --json`;

  if (!([0, 1] as Array<number | undefined>).includes(exitCode)) {
    assertNotUndefined(exitCode);
    throw new ProgramError(exitCode, "PEER_CHECK_ERROR", stderr ?? stdout);
  }

  const peerCheck = parsePeerCheck(JSON.parse(stdout));

  const auditTemplatesPath = path.join(
    await ALEX_C_LINE_PACKAGE_ROOT,
    "templates",
    "dependencyAudit",
    "peerCheck",
  );

  const peerCheckTableTemplate = await readFile(
    path.join(auditTemplatesPath, "table.html"),
    "utf-8",
  );
  const peerCheckTableRowTemplate = await readFile(
    path.join(auditTemplatesPath, "tableRow.html"),
    "utf-8",
  );

  const totalPeerIssues = Object.keys(peerCheck["."].bad).length;

  if (totalPeerIssues === 0) {
    return "No peer dependency issues found";
  }

  const peerCheckTable = peerCheckTableTemplate.replace(
    "{{tableRows}}",
    Object.entries(peerCheck["."].bad)
      .flatMap(([packageName, data]) => {
        return data.map((item) => {
          return peerCheckTableRowTemplate
            .replace("{{packageName}}", escapeHTML(packageName))
            .replace("{{currentVersion}}", escapeHTML(item.foundVersion.toString()))
            .replace("{{wantedRange}}", escapeHTML(item.wantedRange))
            .replace(
              "{{parentDependencies}}",
              item.parents
                .map((parent) => {
                  return `${escapeHTML(parent.name)}@${parent.version}`;
                })
                .join(", "),
            );
        });
      })
      .join("\n"),
  );

  return normaliseIndents`
    <details open>
      <summary>Total: ${totalPeerIssues}</summary>
      
      ${peerCheckTable}
    </details>
  `;
}

export default getPeerCheck;
