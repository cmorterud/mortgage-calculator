import staticFifteenYearRate from "./data/mortgage15us.json";
import staticThirtyYearRate from "./data/mortgage30us.json";
import type { StaticRateResult } from "./types";

const RATE_WARNING = "Could not load the latest national average rate. Enter a rate manually.";

type RateSource = "FRED MORTGAGE30US" | "FRED MORTGAGE15US";

interface StaticMortgageRate {
  source: RateSource;
  sourceUrl: string;
  date: string;
  rate: number;
  fetchedAt: string;
}

export function getStaticThirtyYearFixedRate(): StaticRateResult {
  return getStaticRate(staticThirtyYearRate, "FRED MORTGAGE30US");
}

export function getStaticFifteenYearFixedRate(): StaticRateResult {
  return getStaticRate(staticFifteenYearRate, "FRED MORTGAGE15US");
}

function getStaticRate(value: unknown, source: RateSource): StaticRateResult {
  const rateFile = validateStaticMortgageRate(value, source);

  if (!rateFile) {
    return {
      rate: null,
      source,
      asOf: null,
      warning: RATE_WARNING,
    };
  }

  return {
    rate: rateFile.rate,
    source: rateFile.source,
    asOf: rateFile.date,
    warning: null,
  };
}

export function getDefaultInterestRate(fallbackRate: number): number {
  return getStaticThirtyYearFixedRate().rate ?? fallbackRate;
}

export function validateStaticMortgageRate(
  value: unknown,
  source: RateSource = "FRED MORTGAGE30US",
): StaticMortgageRate | null {
  if (!isStaticMortgageRate(value, source)) {
    return null;
  }

  if (!isIsoDate(value.date) || Number.isNaN(Date.parse(value.fetchedAt))) {
    return null;
  }

  return value;
}

function isStaticMortgageRate(value: unknown, source: RateSource): value is StaticMortgageRate {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  const candidate = value as Record<string, unknown>;

  return (
    candidate.source === source &&
    typeof candidate.sourceUrl === "string" &&
    typeof candidate.date === "string" &&
    typeof candidate.rate === "number" &&
    Number.isFinite(candidate.rate) &&
    candidate.rate >= 0 &&
    typeof candidate.fetchedAt === "string"
  );
}

function isIsoDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`));
}
