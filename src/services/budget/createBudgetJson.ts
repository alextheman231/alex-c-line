import type { BudgetInputs } from "src/services/budget/BudgetInputs";

import { writeFile } from "node:fs/promises";
import path from "node:path";

import { parseBudgetJson } from "src/models/budget/BudgetJson";
import calculateBudget from "src/services/budget/calculateBudget";
import stringifyJSON from "src/utility/miscellaneous/stringifyJSON";

async function createBudgetJson(
  { salary, balanceForward, expenses }: BudgetInputs,
  output: string,
) {
  const { totalExpenditure, totalSavings } = calculateBudget(
    salary.add(balanceForward),
    Object.values(expenses),
  );

  const json = parseBudgetJson({
    salary,
    balanceForward,
    expenses: Object.fromEntries(
      Object.entries(expenses).map(([name, value]) => {
        return [name, value];
      }),
    ),
    totals: {
      expenditure: totalExpenditure,
      savings: totalSavings,
    },
  });

  await writeFile(path.resolve(output), stringifyJSON(json));
}

export default createBudgetJson;
