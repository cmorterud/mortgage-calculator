import type { CompareRates } from "./compare";
import type { MortgageInput } from "./types";

export const SHARE_PARAM = "view";

export interface SharedViewState {
  input: Partial<MortgageInput>;
  chartMode: "balance" | "principalInterest";
  /** Present when the shared link opens the 15 vs 30 comparison. */
  compareRates?: CompareRates;
}

interface EncodedSharedViewState extends SharedViewState {
  version: 1;
}

export function encodeSharedView(state: SharedViewState): string {
  return JSON.stringify({
    version: 1,
    input: state.input,
    chartMode: state.chartMode,
    compareRates: state.compareRates,
  } satisfies EncodedSharedViewState);
}

export function decodeSharedView(value: string | null): SharedViewState | null {
  if (!value) {
    return null;
  }

  try {
    const parsed = JSON.parse(value) as Partial<EncodedSharedViewState>;

    if (parsed.version !== 1 || typeof parsed.input !== "object" || parsed.input === null) {
      return null;
    }

    const shared: SharedViewState = {
      input: parsed.input,
      chartMode: parsed.chartMode === "principalInterest" ? "principalInterest" : "balance",
    };

    if (isCompareRates(parsed.compareRates)) {
      shared.compareRates = parsed.compareRates;
    }

    return shared;
  } catch {
    return null;
  }
}

function isCompareRates(value: unknown): value is CompareRates {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  const candidate = value as Record<string, unknown>;
  return Number.isFinite(candidate.thirtyYear) && Number.isFinite(candidate.fifteenYear);
}

export function buildShareUrl(state: SharedViewState, href = window.location.href): string {
  const url = new URL(href);
  url.searchParams.set(SHARE_PARAM, encodeSharedView(state));
  return url.toString();
}
