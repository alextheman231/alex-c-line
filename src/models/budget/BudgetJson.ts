import { az } from "@alextheman/utility";
import z from "zod";

const roundedDecimalString = az
  .decimal()
  .refine((value) => {
    return value.isFinite();
  })
  .transform((value) => {
    return value.toFixed(2);
  });

export const budgetJsonSchema = z.object({
  salary: roundedDecimalString,
  balanceForward: roundedDecimalString,
  expenses: z.record(z.string(), roundedDecimalString),
  totals: z.object({
    expenditure: roundedDecimalString,
    savings: roundedDecimalString,
  }),
});

export type BudgetJson = z.infer<typeof budgetJsonSchema>;

export function parseBudgetJson(input: unknown): BudgetJson {
  return az.with(budgetJsonSchema).parse(input);
}
