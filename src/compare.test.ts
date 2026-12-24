import { describe, expect, it } from "vitest";
import { compareLoans, describeComparison } from "./compare";
import type { MortgageInput } from "./types";

const input: MortgageInput = {
  homePrice: 500000,
  downPaymentMode: "percent",
  downPaymentPercent: 20,
  downPaymentAmount: 100000,
  mortgageType: "15-year-fixed-conventional",
  manualInterestRate: 1,
  propertyTaxMode: "annualAmount",
  propertyTaxPercent: 1.2,
  propertyTaxAnnualAmount: 6000,
  insuranceMode: "annualAmount",
  insurancePercent: 0.24,
  insuranceAnnualAmount: 1200,
  pmiMode: "auto",
  pmiAnnualPercent: 0.5,
  hoaAmount: 100,
  hoaFrequency: "monthly",
  extraMonthlyPrincipal: 250,
};

describe("15 vs 30 comparison", () => {
  it("uses the comparison rates instead of the single-loan rate, term, and extra principal", () => {
    const { thirtyYear, fifteenYear } = compareLoans(input, { thirtyYear: 7, fifteenYear: 6 });

    expect(thirtyYear.principalAndInterest).toBeCloseTo(2661.21, 2);
    expect(fifteenYear.principalAndInterest).toBeCloseTo(3375.43, 2);
    expect(thirtyYear.totalMonthlyWithExtra).toBeCloseTo(2661.21 + 700, 2);
    expect(thirtyYear.payoffMonths).toBe(360);
    expect(fifteenYear.payoffMonths).toBe(180);
  });

  it("matches the 15-year monthly cost when paying extra on the 30-year", () => {
    const { fifteenYear, thirtyYear, thirtyYearPaidLikeFifteen } = compareLoans(input, {
      thirtyYear: 7,
      fifteenYear: 6,
    });

    expect(thirtyYearPaidLikeFifteen.totalMonthlyWithExtra).toBeCloseTo(fifteenYear.totalMonthlyWithExtra, 6);
    expect(thirtyYearPaidLikeFifteen.payoffMonths).toBeGreaterThan(180);
    expect(thirtyYearPaidLikeFifteen.totalInterest).toBeGreaterThan(fifteenYear.totalInterest);
    expect(thirtyYearPaidLikeFifteen.totalInterest).toBeLessThan(thirtyYear.totalInterest);
  });

  it("never applies negative extra principal", () => {
    const comparison = compareLoans(input, { thirtyYear: 24, fifteenYear: 0 });

    expect(comparison.monthlyDifference).toBeLessThan(0);
    expect(comparison.thirtyYearPaidLikeFifteen.extraMonthlyPrincipal).toBe(0);
    expect(describeComparison(comparison)).toBe("15-year and 30-year, side by side");
  });

  it("describes the tradeoff in whole dollars", () => {
    expect(describeComparison(compareLoans(input, { thirtyYear: 7, fifteenYear: 6 }))).toMatch(
      /^The 15-year costs \$714 more a month and saves \$\d{3},\d{3} in interest$/,
    );
  });
});
