import type { ObjectValue } from "@alextheman/utility";
import type { Command } from "commander";

import { az } from "@alextheman/utility";
import z from "zod";

import noFileDependencies from "src/cli/commands/package-json/check/noFileDependencies";
import noPreReleaseDependencies from "src/cli/commands/package-json/check/noPreReleaseDependencies";
import SUCCESS_PREFIX from "src/utility/constants/SUCCESS_PREFIX";

const RuleName = {
  NO_FILE_DEPENDENCIES: "no-file-dependencies",
  NO_PRE_RELEASE_DEPENDENCIES: "no-pre-release-dependencies",
} as const;
type RuleName = ObjectValue<typeof RuleName>;

function packageJsonCheck(program: Command) {
  program
    .command("check")
    .description("Run checks on your package.json file")
    .option("--rules <rules>", "The name of the rule to check", (rawRules) => {
      const rawRuleNamesArray = rawRules.split(",");
      return az.with(z.array(z.enum(RuleName))).parse(rawRuleNamesArray);
    })
    .option(
      "--ignore <package>",
      "The names of the packages you want to ignore in `no-pre-release-dependencies` and `no-file-dependencies`.",
      (value, previous: Array<string>) => {
        return [...previous, value];
      },
      [],
    )
    .action(async ({ rules, ignore }) => {
      if (rules?.includes("no-pre-release-dependencies")) {
        await noPreReleaseDependencies(ignore);
      }
      if (rules?.includes("no-file-dependencies")) {
        await noFileDependencies(ignore);
      }
      console.info(`${SUCCESS_PREFIX} Success! All checks passed!`);
    });
}

export default packageJsonCheck;
