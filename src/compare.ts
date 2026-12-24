import { calculateMortgage } from "./calculations";
import { formatWholeCurrency } from "./format";
import type { MortgageInput, MortgageResult } from "./types";

export interface CompareRates {
  thirtyYear: number;
  fifteenYear: number;
}

export interface LoanComparison {
  thirtyYear: MortgageResult;
  fifteenYear: MortgageResult;
  thirtyYearPaidLikeFifteen: MortgageResult;
  monthlyDifference: number;
  interestDifference: number;
}

/**
 * Compares both terms on the same home, down payment, taxes, insurance, and HOA.
 * The single-loan rate, term, and extra principal are ignored.
 */
export function compareLoans(input: MortgageInput, rates: CompareRates): LoanComparison {
  const thirtyYearInput: MortgageInput = {
    ...input,
    mortgageType: "30-year-fixed-conventional",
    manualInterestRate: rates.thirtyYear,
    extraMonthlyPrincipal: 0,
  };
  const thirtyYear = calculateMortgage(thirtyYearInput);
  const fifteenYear = calculateMortgage({
    ...thirtyYearInput,
    mortgageType: "15-year-fixed-conventional",
    manualInterestRate: rates.fifteenYear,
  });
  const monthlyDifference = fifteenYear.principalAndInterest - thirtyYear.principalAndInterest;

  return {
    thirtyYear,
    fifteenYear,
    thirtyYearPaidLikeFifteen: calculateMortgage({
      ...thirtyYearInput,
      extraMonthlyPrincipal: Math.max(0, monthlyDifference),
    }),
    monthlyDifference,
    interestDifference: thirtyYear.totalInterest - fifteenYear.totalInterest,
  };
}

export function describeComparison(comparison: LoanComparison): string {
  const { monthlyDifference, interestDifference } = comparison;

  if (monthlyDifference < 0 || interestDifference < 0) {
    return "15-year and 30-year, side by side";
  }

  return `The 15-year costs ${formatWholeCurrency(monthlyDifference)} more a month and saves ${formatWholeCurrency(interestDifference)} in interest`;
}
