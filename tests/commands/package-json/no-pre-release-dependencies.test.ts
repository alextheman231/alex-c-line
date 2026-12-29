import type { DependencyGroup } from "@alextheman/utility/internal";

import { temporaryDirectoryTask } from "tempy";
import { describe, expect, test } from "vitest";

import { writeFile } from "node:fs/promises";
import path from "node:path/posix";

import setDirectory from "tests/helpers/setDirectory";
import alexCLineTestClient from "tests/testClients/alexCLineTestClient";

import ERROR_PREFIX from "src/utility/constants/ERROR_PREFIX";
import SUCCESS_PREFIX from "src/utility/constants/SUCCESS_PREFIX";
import stringifyJSON from "src/utility/miscellaneous/stringifyJSON";

describe("no-pre-release-dependencies", () => {
  test("Exits with exit code 0 if there are no pre-release versions", async () => {
    await temporaryDirectoryTask(async (temporaryPath) => {
      await writeFile(
        path.join(temporaryPath, "package.json"),
        stringifyJSON({
          dependencies: {
            "@alextheman/utility": "^5.1.0",
          },
          devDependencies: {
            eslint: "^10.0.2",
          },
        }),
      );

      const testClient = alexCLineTestClient(setDirectory(temporaryPath));

      const { exitCode, stdout: message } =
        await testClient`package-json check --rules no-pre-release-dependencies`;
      expect(exitCode).toBe(0);
      expect(message).toContain(`${SUCCESS_PREFIX} No pre-release versions found!`);
    });
  });

  test.each<[DependencyGroup, string]>([
    ["dependencies", "1.2.3-alpha.1"],
    ["devDependencies", "0.21.0-beta.3"],
    ["dependencies", "^1.2.3-alpha.1"],
    ["devDependencies", "^0.21.0-beta.3"],
  ])(
    "Exits with exit code 2 if there are pre-release versions in %s (testing pre-release %s)",
    async (dependencyGroup, preReleaseRange) => {
      await temporaryDirectoryTask(async (temporaryPath) => {
        await writeFile(
          path.join(temporaryPath, "package.json"),
          stringifyJSON({
            dependencies: {
              "@alextheman/utility":
                dependencyGroup === "dependencies" ? preReleaseRange : "^5.1.0",
            },
            devDependencies: {
              tsdown: dependencyGroup === "devDependencies" ? preReleaseRange : "^10.0.2",
            },
          }),
        );

        const testClient = alexCLineTestClient({ ...setDirectory(temporaryPath), reject: false });

        const { exitCode, stderr: errorMessage } =
          await testClient`package-json check --rules no-pre-release-dependencies`;
        expect(exitCode).toBe(2);
        expect(errorMessage).toContain(ERROR_PREFIX);
        expect(errorMessage).toContain(dependencyGroup);
        expect(errorMessage).toContain(
          dependencyGroup === "dependencies" ? "@alextheman/utility" : "tsdown",
        );
        expect(errorMessage).toContain(preReleaseRange);
      });
    },
  );
  test("Ignores ignored dependencies", async () => {
    await temporaryDirectoryTask(async (temporaryPath) => {
      await writeFile(
        path.join(temporaryPath, "package.json"),
        stringifyJSON({
          dependencies: {
            "@alextheman/utility": "^5.1.0",
            typedoc: "npm:typedoc-ts7@0.28.21",
            ignored: "1.2.3-alpha.4",
          },
          devDependencies: {
            eslint: "^10.0.2",
            ignoredDev: "1.2.3-alpha.4",
          },
        }),
      );

      const testClient = alexCLineTestClient(setDirectory(temporaryPath));

      const { exitCode } =
        await testClient`package-json check --rules no-pre-release-dependencies --ignore typedoc --ignore ignored --ignore ignoredDev`;
      expect(exitCode).toBe(0);
    });
  });
});
