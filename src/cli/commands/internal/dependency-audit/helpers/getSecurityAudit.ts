import type { ObjectValue } from "@alextheman/utility";

import { assertNotUndefined, az, escapeHTML, normaliseIndents, sortBy } from "@alextheman/utility";
import { execa } from "execa";
import z from "zod";

import { readFile } from "node:fs/promises";
import path from "node:path";

import ALEX_C_LINE_PACKAGE_ROOT from "src/utility/constants/ALEX_C_LINE_PACKAGE_ROOT";
import ProgramError from "src/utility/errors/ProgramError";
import maybeFormatStringAsVersionNumber from "src/utility/miscellaneous/maybeFormatStringAsVersionNumber";

const AuditSeverity = {
  INFO: "info",
  LOW: "low",
  MODERATE: "moderate",
  HIGH: "high",
  CRITICAL: "critical",
} as const;
type AuditSeverity = ObjectValue<typeof AuditSeverity>;

const auditSchema = z.object({
  advisories: z.record(
    z.string(),
    z.object({
      title: z.string(),
      findings: z.array(
        z.object({
          version: z.string().transform(maybeFormatStringAsVersionNumber), // In case it may be pre-release
          paths: z.array(z.string()),
        }),
      ),
      module_name: z.string(),
      vulnerable_versions: z.string(),
      patched_versions: z.string().nullable(),
      patched_versions_unpublished: z.boolean().optional(),
      severity: z.enum(AuditSeverity),
      url: z.url(),
    }),
  ),
  metadata: z.object({
    vulnerabilities: z.object({
      info: z.number(),
      low: z.number(),
      moderate: z.number(),
      high: z.number(),
      critical: z.number(),
    }),
  }),
});
type SecurityAudit = z.infer<typeof auditSchema>;
function parseSecurityAudit(input: unknown): SecurityAudit {
  return az.with(auditSchema).parse(input);
}

function resolvePatchedVersions(advisory: ObjectValue<SecurityAudit["advisories"]>) {
  if (advisory.patched_versions_unpublished) {
    return "Not patched yet.";
  }

  if (advisory.patched_versions === null) {
    return "Unknown.";
  }

  return advisory.patched_versions;
}

async function getSecurityAudit(): Promise<string> {
  const { stdout, stderr, exitCode } = await execa({ reject: false })`pnpm audit --json`;

  if (!([0, 1] as Array<number | undefined>).includes(exitCode)) {
    assertNotUndefined(exitCode);
    throw new ProgramError(exitCode, "SECURITY_AUDIT_ERROR", stderr ?? stdout);
  }

  const securityAudit = parseSecurityAudit(JSON.parse(stdout));

  const auditTemplatesPath = path.join(
    await ALEX_C_LINE_PACKAGE_ROOT,
    "templates",
    "dependencyAudit",
    "securityAudit",
  );

  const tableTemplate = await readFile(path.join(auditTemplatesPath, "table.html"), "utf-8");
  const tableRowTemplate = await readFile(path.join(auditTemplatesPath, "tableRow.html"), "utf-8");

  const listTemplate = await readFile(path.join(auditTemplatesPath, "list.html"), "utf-8");
  const listItemTemplate = await readFile(path.join(auditTemplatesPath, "listItem.html"), "utf-8");

  if (Object.keys(securityAudit.advisories).length === 0) {
    return "No security issues found";
  }

  const severityOrder: Record<AuditSeverity, number> = {
    critical: 5,
    high: 4,
    moderate: 3,
    low: 2,
    info: 1,
  };

  const auditTable = tableTemplate.replace(
    "{{tableRows}}",
    Object.entries(securityAudit.advisories)
      .toSorted(
        sortBy(([_, advisory]) => {
          return severityOrder[advisory.severity];
        }, "desc"),
      )
      .map(([id, data]) => {
        return tableRowTemplate
          .replaceAll("{{advisoryId}}", escapeHTML(id))
          .replaceAll("{{severity}}", escapeHTML(data.severity))
          .replaceAll("{{packageName}}", escapeHTML(data.module_name))
          .replaceAll("{{title}}", escapeHTML(data.title))
          .replaceAll("{{affected}}", escapeHTML(data.vulnerable_versions))
          .replaceAll("{{patched}}", escapeHTML(resolvePatchedVersions(data)))
          .replaceAll("{{url}}", escapeHTML(data.url))
          .replaceAll(
            "{{installed}}",
            data.findings
              .map(({ version }) => {
                return version;
              })
              .join(", "),
          )
          .replaceAll(
            "{{paths}}",
            data.findings
              .map((finding) => {
                return listTemplate
                  .replaceAll("{{count}}", escapeHTML(finding.paths.length.toString()))
                  .replaceAll("{{s}}", finding.paths.length === 1 ? "" : "s")
                  .replaceAll("{{packageName}}", escapeHTML(data.module_name))
                  .replaceAll("{{version}}", escapeHTML(finding.version))
                  .replaceAll(
                    "{{listItems}}",
                    finding.paths
                      .map((affectedPath) => {
                        return listItemTemplate.replaceAll("{{path}}", escapeHTML(affectedPath));
                      })
                      .join("\n"),
                  );
              })
              .join("\n"),
          );
      })
      .join("\n"),
  );

  const summaryList = Object.entries({
    Critical: securityAudit.metadata.vulnerabilities.critical.toString(),
    High: securityAudit.metadata.vulnerabilities.high,
    Moderate: securityAudit.metadata.vulnerabilities.moderate,
    Low: securityAudit.metadata.vulnerabilities.low,
    Info: securityAudit.metadata.vulnerabilities.info,
  })
    .map(([severity, count]) => {
      return `${severity}: ${escapeHTML(count.toString())}`;
    })
    .join(", ");

  return normaliseIndents`
    <details open>
      <summary>${summaryList}</summary>

      ${auditTable}
    </details>
  `;
}

export default getSecurityAudit;
