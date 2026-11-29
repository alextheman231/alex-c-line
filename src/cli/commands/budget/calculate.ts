import type { Command } from "commander";

import type { BudgetInputs } from "src/services/budget/BudgetInputs";

import { az, isOneOf } from "@alextheman/utility";
import Decimal from "decimal.js";
import z from "zod";

import path from "node:path";

import createBudgetCsv from "src/services/budget/createBudgetCsv";
import createBudgetJson from "src/services/budget/createBudgetJson";
import loadExpenses from "src/services/budget/loadExpenses";
import logBudget from "src/services/budget/logBudget";
import UserError from "src/utility/errors/UserError";

const ALLOWED_FILE_EXTENSIONS = [".csv", ".json"] as const;
const allowedFileList = ALLOWED_FILE_EXTENSIONS.map((extension) => {
  return `\`${extension}\``;
}).join(", ");

function budgetCalculate(program: Command) {
  program
    .command("calculate")
    .description(
      "Calculate how much money you could potentially save given your budget and expenses.",
    )
    .option(
      "-e, --expense <expense>",
      "An additional expense to include.",
      (expense, previous: Record<string, Decimal>) => {
        if (!expense.includes("=")) {
          throw new UserError(
            "INVALID_FORMAT",
            "Expenses must be provided in the format `name=value`.",
          );
        }

        const parts = expense.split("=");
        if (parts.length !== 2) {
          throw new UserError(
            "INVALID_FORMAT",
            "There must not be more than one `=` in an expense argument.",
          );
        }

        const [name, value] = parts;

        if (name === "") {
          throw new UserError("INVALID_INPUT", "The expense name must not be empty.");
        }

        const newExpenses: Record<string, Decimal> = {
          ...previous,
          [name]: az
            .with(
              az.decimal().refine((value) => {
                return value.isFinite();
              }),
            )
            .parse(value),
        };
        return newExpenses;
      },
      {},
    )
    .option("-s, --salary <salary>", "Your monthly salary.", (rawValue) => {
      return az
        .with(
          az.decimal().refine((value) => {
            return value.isFinite();
          }),
        )
        .parse(rawValue);
    })
    .option(
      "-b, --balance-forward <balanceForward>",
      "The total amount brought forward from the previous month; the amount in the bank the day before payday.",
      (rawValue) => {
        return az
          .with(
            az.decimal().refine((value) => {
              return value.isFinite();
            }),
          )
          .parse(rawValue);
      },
      new Decimal("0"),
    )
    .option(
      "-o, --output <path>",
      `The file path to output the results to. Must have a file extension of one of the following: ${allowedFileList}.`,
      (rawValue) => {
        if (!isOneOf(ALLOWED_FILE_EXTENSIONS, path.extname(rawValue))) {
          throw new UserError(
            "INVALID_FILE_EXTENSION",
            `The output path must be one of ${allowedFileList}`,
          );
        }

        return rawValue;
      },
    )
    .action(async ({ salary, balanceForward, expense: additionalExpenses, output }) => {
      if (salary === undefined) {
        throw new UserError("SALARY_NOT_FOUND", "Salary must be provided");
      }

      const constantExpenses = (await loadExpenses()) ?? {};
      const allExpenses: Record<string, Decimal> = { ...constantExpenses, ...additionalExpenses };

      const inputs: BudgetInputs = { salary, balanceForward, expenses: allExpenses };

      logBudget(inputs);

      if (output !== undefined) {
        const fileExtension = az.with(z.enum(ALLOWED_FILE_EXTENSIONS)).parse(path.extname(output));

        switch (fileExtension) {
          case ".csv": {
            await createBudgetCsv(inputs, output);
            break;
          }
          case ".json": {
            await createBudgetJson(inputs, output);
            break;
          }
          default: {
            throw fileExtension satisfies never;
          }
        }
      }
    });
}

export default budgetCalculate;
