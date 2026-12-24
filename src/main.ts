import {
  calculateDownPayment,
  calculateMortgage,
  validateInput,
} from "./calculations";
import {
  destroyAmortizationChart,
  renderAmortizationChart,
  renderComparisonChart,
  type ChartMode,
} from "./charts";
import { compareLoans, describeComparison, type CompareRates, type LoanComparison } from "./compare";
import {
  formatCurrency,
  formatMonthsAsYearsAndMonths,
  formatPercent,
  formatWholeCurrency,
  parseNumberInput,
} from "./format";
import { getDefaultInterestRate, getStaticFifteenYearFixedRate, getStaticThirtyYearFixedRate } from "./rates";
import { buildShareUrl, decodeSharedView, SHARE_PARAM } from "./share";
import "./styles.css";
import type { MortgageInput, MortgageResult, ValidationError } from "./types";

const STORAGE_KEY = "mortgage-calculator-inputs-v1";
const COMPARE_STORAGE_KEY = "mortgage-calculator-compare-v1";
const FALLBACK_INTEREST_RATE = 6.75;
const FALLBACK_FIFTEEN_YEAR_RATE = 6;

type ViewMode = "single" | "compare";

interface CompareState {
  view: ViewMode;
  /** Only rates the user typed. Missing rates follow the national averages. */
  rates: Partial<CompareRates>;
}

const compareRateFields: Array<{ key: keyof CompareRates; name: string; label: string }> = [
  { key: "thirtyYear", name: "compareThirtyYearRate", label: "30-year interest rate" },
  { key: "fifteenYear", name: "compareFifteenYearRate", label: "15-year interest rate" },
];

const defaultInput: MortgageInput = {
  homePrice: 400000,
  downPaymentMode: "percent",
  downPaymentPercent: 20,
  downPaymentAmount: 80000,
  mortgageType: "30-year-fixed-conventional",
  manualInterestRate: getDefaultInterestRate(FALLBACK_INTEREST_RATE),
  propertyTaxMode: "percent",
  propertyTaxPercent: 1.25,
  propertyTaxAnnualAmount: 5000,
  insuranceMode: "percent",
  insurancePercent: 0.35,
  insuranceAnnualAmount: 1400,
  pmiMode: "auto",
  pmiAnnualPercent: 0.5,
  hoaAmount: 0,
  hoaFrequency: "monthly",
  extraMonthlyPrincipal: 0,
};

let rateLookup = getStaticThirtyYearFixedRate();
const initialSharedView = decodeSharedView(new URLSearchParams(window.location.search).get(SHARE_PARAM));
let state = loadInput(initialSharedView?.input);
let chartMode: ChartMode = initialSharedView?.chartMode ?? "balance";
let compareState = loadCompareState();

const app = document.querySelector<HTMLDivElement>("#app");

if (!app) {
  throw new Error("App root not found");
}

app.innerHTML = `
  <header class="page-header">
    <div>
      <p class="eyebrow">Personal mortgage planner</p>
      <h1>Mortgage calculator</h1>
      <p class="lede">Estimate total monthly housing cost and model how extra principal payments change payoff time.</p>
    </div>
    <div class="header-actions">
      <a class="secondary-button" href="https://codymorterud.com">Back to blog</a>
      <button class="secondary-button" type="button" data-action="share">Share</button>
      <button class="secondary-button" type="button" data-action="reset">Reset</button>
    </div>
    <p class="share-status" id="share-status" aria-live="polite"></p>
  </header>

  <div class="segmented-control view-control" role="group" aria-label="Calculator view">
    <button class="segment-button" type="button" data-view="single">Single loan</button>
    <button class="segment-button" type="button" data-view="compare">Compare 15 vs 30</button>
  </div>

  <form id="calculator-form" novalidate>
    <section class="panel">
      <h2>Home & Loan</h2>
      <div class="field-grid loan-field-grid">
        ${numberField("homePrice", "Home price", "$", "400,000")}
        <label class="field" data-view-only="single">
          <span>Mortgage type</span>
          <select name="mortgageType">
            <option value="30-year-fixed-conventional">30-year fixed conventional</option>
            <option value="15-year-fixed-conventional">15-year fixed conventional</option>
          </select>
        </label>
        <div data-view-only="single">
          ${numberField("manualInterestRate", "Annual interest rate", "%", String(defaultInput.manualInterestRate))}
        </div>
        ${compareRateFields.map(({ name, label }) => `
          <label class="field" for="${name}" data-view-only="compare">
            <span>${label}</span>
            <span class="input-shell">
              <span aria-hidden="true">%</span>
              <input id="${name}" inputmode="decimal" name="${name}" autocomplete="off" />
            </span>
            <span class="error" data-error-for="${name}"></span>
          </label>
        `).join("")}
      </div>
      <div class="field-grid down-payment-grid">
        <label class="field">
          <span>Down payment mode</span>
          <select name="downPaymentMode">
            <option value="percent">Percent</option>
            <option value="amount">Dollar amount</option>
          </select>
        </label>
        ${numberField("downPaymentPercent", "Down payment percent", "%", "20")}
        ${numberField("downPaymentAmount", "Down payment amount", "$", "80,000")}
      </div>
      <p class="helper rate-helper" id="rate-status">Default rate comes from static FRED data updated by GitHub Actions. You can edit it.</p>
    </section>

    <section class="panel cost-panel">
      <h2>Taxes, Insurance, PMI, HOA</h2>
      <div class="field-grid">
        <label class="field">
          <span>Property tax mode</span>
          <select name="propertyTaxMode">
            <option value="percent">Percent of home value per year</option>
            <option value="annualAmount">Manual annual amount</option>
          </select>
        </label>
        ${numberField("propertyTaxPercent", "Property tax percent", "%", "1.25", {
          visibleWhenField: "propertyTaxMode",
          visibleWhenValue: "percent",
        })}
        ${numberField("propertyTaxAnnualAmount", "Property tax annual amount", "$", "5,000", {
          visibleWhenField: "propertyTaxMode",
          visibleWhenValue: "annualAmount",
        })}
        <label class="field">
          <span>Insurance mode</span>
          <select name="insuranceMode">
            <option value="percent">Percent of home value per year</option>
            <option value="annualAmount">Manual annual amount</option>
          </select>
        </label>
        ${numberField("insurancePercent", "Insurance percent", "%", "0.35", {
          visibleWhenField: "insuranceMode",
          visibleWhenValue: "percent",
        })}
        ${numberField("insuranceAnnualAmount", "Insurance annual amount", "$", "1,400", {
          visibleWhenField: "insuranceMode",
          visibleWhenValue: "annualAmount",
        })}
        <label class="field">
          <span>PMI mode</span>
          <select name="pmiMode">
            <option value="auto">Auto</option>
            <option value="manual">Manual annual percent of loan</option>
            <option value="off">Off</option>
          </select>
        </label>
        ${numberField("pmiAnnualPercent", "Manual PMI annual percent", "%", "0.5")}
        <label class="field">
          <span>HOA frequency</span>
          <select name="hoaFrequency">
            <option value="monthly">Monthly</option>
            <option value="quarterly">Quarterly</option>
            <option value="annually">Annually</option>
          </select>
        </label>
        ${numberField("hoaAmount", "HOA amount for selected frequency", "$", "0")}
      </div>
      <div class="helper-list">
        <p class="helper">Insurance is only an estimate; replace it with a real quote when evaluating an actual property.</p>
        <p class="helper">PMI is simplified for planning and may differ from lender rules.</p>
        <p class="helper">HOA is included for budgeting but may not be escrowed.</p>
      </div>
    </section>

    <section class="panel" data-view-only="single">
      <h2>Extra Payments</h2>
      <div class="field-grid compact-grid">
        ${numberField("extraMonthlyPrincipal", "Extra monthly principal", "$", "0")}
      </div>
    </section>
  </form>

  <section class="results-panel" id="results" aria-live="polite"></section>
  <section class="panel" id="chart-section">
    <div class="section-heading-row">
      <div>
        <h2 id="chart-title">Amortization chart</h2>
        <p class="helper chart-helper" data-view-only="single">Charts are based on the same amortization model as the table.</p>
      </div>
      <div class="segmented-control" aria-label="Chart mode" data-view-only="single">
        <button class="segment-button active" type="button" data-chart-mode="balance">Balance over time</button>
        <button class="segment-button" type="button" data-chart-mode="principalInterest">Principal vs interest by year</button>
      </div>
    </div>
    <div id="chart-empty" class="empty-state" hidden>No amortization chart to show yet.</div>
    <div id="chart-wrap" class="chart-wrap">
      <canvas id="amortization-chart"></canvas>
    </div>
  </section>
  <section class="panel" id="amortization" data-view-only="single"></section>
`;

const form = getRequiredElement<HTMLFormElement>("#calculator-form");
const results = getRequiredElement<HTMLElement>("#results");
const chartWrap = getRequiredElement<HTMLElement>("#chart-wrap");
const chartEmpty = getRequiredElement<HTMLElement>("#chart-empty");
const amortizationChart = getRequiredElement<HTMLCanvasElement>("#amortization-chart");
const amortization = getRequiredElement<HTMLElement>("#amortization");
const rateStatus = getRequiredElement<HTMLElement>("#rate-status");
const shareStatus = getRequiredElement<HTMLElement>("#share-status");
const chartTitle = getRequiredElement<HTMLElement>("#chart-title");

form.addEventListener("input", handleFormChange);
form.addEventListener("change", handleFormChange);
form.addEventListener("focusout", syncCompareFields);
document.addEventListener("click", (event) => {
  const target = (event.target as HTMLElement).closest<HTMLElement>("[data-action], [data-chart-mode], [data-view]");

  if (!target) {
    return;
  }

  const action = target.dataset.action;
  const selectedChartMode = target.dataset.chartMode as ChartMode | undefined;

  if (action === "reset") {
    localStorage.removeItem(STORAGE_KEY);
    clearShareParam();
    rateLookup = getStaticThirtyYearFixedRate();
    state = getDefaultInput();
    chartMode = "balance";
    compareState = { view: compareState.view, rates: {} };
    saveCompareState();
    shareStatus.textContent = "";
    render();
  }

  if (action === "share") {
    void shareCurrentView();
  }

  if (target.dataset.view === "single" || target.dataset.view === "compare") {
    compareState = { ...compareState, view: target.dataset.view };
    saveCompareState();
    render();
  }

  if (selectedChartMode) {
    chartMode = selectedChartMode;
    render();
  }
});

render();

function numberField(
  name: keyof MortgageInput,
  label: string,
  prefix: string,
  placeholder: string,
  options: { visibleWhenField?: keyof MortgageInput; visibleWhenValue?: string } = {},
): string {
  const visibilityAttributes =
    options.visibleWhenField && options.visibleWhenValue
      ? ` data-visible-when-field="${options.visibleWhenField}" data-visible-when-value="${options.visibleWhenValue}"`
      : "";

  return `
    <label class="field" for="${name}"${visibilityAttributes}>
      <span>${label}</span>
      <span class="input-shell">
        <span aria-hidden="true">${prefix}</span>
        <input id="${name}" inputmode="decimal" name="${name}" placeholder="${placeholder}" autocomplete="off" />
      </span>
      <span class="error" data-error-for="${name}"></span>
    </label>
  `;
}

function getRequiredElement<T extends Element>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (!element) {
    throw new Error(`Required UI element not found: ${selector}`);
  }

  return element;
}

function handleFormChange(): void {
  const formData = new FormData(form);
  const next = { ...state };

  for (const key of Object.keys(defaultInput) as Array<keyof MortgageInput>) {
    const value = formData.get(key);
    if (value === null) {
      continue;
    }

    if (key === "pmiAnnualPercent" && next.pmiMode !== "manual") {
      continue;
    }

    if (typeof defaultInput[key] === "number") {
      (next[key] as number) = parseNumberInput(String(value));
    } else {
      (next[key] as string) = String(value);
    }
  }

  if (next.downPaymentMode === "percent") {
    next.downPaymentAmount = calculateDownPayment(next.homePrice, "percent", next.downPaymentPercent).amount;
  } else {
    next.downPaymentPercent = calculateDownPayment(next.homePrice, "amount", next.downPaymentAmount).percent;
  }

  if (next.propertyTaxMode === "percent") {
    next.propertyTaxAnnualAmount = next.homePrice * (next.propertyTaxPercent / 100);
  } else if (next.homePrice > 0) {
    next.propertyTaxPercent = (next.propertyTaxAnnualAmount / next.homePrice) * 100;
  }

  if (next.insuranceMode === "percent") {
    next.insuranceAnnualAmount = next.homePrice * (next.insurancePercent / 100);
  } else if (next.homePrice > 0) {
    next.insurancePercent = (next.insuranceAnnualAmount / next.homePrice) * 100;
  }

  const rates: Partial<CompareRates> = {};
  for (const { key, name } of compareRateFields) {
    const text = String(formData.get(name) ?? "").trim();
    const rate = parseNumberInput(text);

    // Clearing the field, or leaving the displayed average alone, keeps following the average.
    if (text !== "" && (compareState.rates[key] !== undefined || rate !== getAverageCompareRates()[key])) {
      rates[key] = rate;
    }
  }

  compareState = { ...compareState, rates };
  saveCompareState();
  state = next;
  saveInput(state);
  render();
}

function render(): void {
  syncForm();
  syncCompareFields();
  syncView();
  syncConditionalFields();
  syncEditableFields();
  renderRateStatus();

  if (compareState.view === "compare") {
    renderComparison();
    return;
  }

  const errors = validateInput(state);
  renderErrors(errors);

  if (errors.length > 0) {
    renderChart(null);
    results.innerHTML = `
      <h2>Results</h2>
      <div class="empty-state">
        Fix the highlighted inputs to view mortgage estimates.
      </div>
    `;
    amortization.innerHTML = `<h2>Amortization Summary</h2><div class="empty-state">No amortization summary to show yet.</div>`;
    return;
  }

  const result = calculateMortgage(state);
  renderChart(result);
  results.innerHTML = `
    <h2>Results</h2>
    <div class="headline-results">
      ${metric("Total monthly housing cost", formatCurrency(result.totalMonthlyHousingCost))}
      ${metric("With extra principal", formatCurrency(result.totalMonthlyWithExtra))}
      ${metric("Payoff time", formatMonthsAsYearsAndMonths(result.payoffMonths))}
      ${metric("Interest saved", formatCurrency(result.interestSaved))}
    </div>
    <div class="results-grid">
      ${resultRow("Home price", formatCurrency(result.homePrice))}
      ${resultRow("Down payment", `${formatCurrency(result.downPaymentAmount)} (${formatPercent(result.downPaymentPercent)})`)}
      ${resultRow("Loan amount", formatCurrency(result.loanAmount))}
      ${resultRow("Interest rate", formatPercent(result.interestRate))}
      ${resultRow("Monthly principal & interest", formatCurrency(result.principalAndInterest))}
      ${resultRow("Monthly property tax", formatCurrency(result.propertyTaxMonthly))}
      ${resultRow("Monthly home insurance", formatCurrency(result.insuranceMonthly))}
      ${resultRow("Monthly PMI", formatCurrency(result.pmiMonthly))}
      ${resultRow("Monthly HOA", formatCurrency(result.hoaMonthly))}
      ${resultRow("Mortgage payment subtotal", formatCurrency(result.mortgagePaymentSubtotal))}
      ${resultRow("Extra monthly principal", formatCurrency(result.extraMonthlyPrincipal))}
      ${resultRow("Time saved with extra payments", formatMonthsAsYearsAndMonths(result.monthsSaved))}
      ${resultRow("Total interest paid", formatCurrency(result.totalInterest))}
    </div>
  `;

  amortization.innerHTML = `
    <h2>Amortization Summary</h2>
    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Year</th>
            <th>Principal paid</th>
            <th>Interest paid</th>
            <th>Ending balance</th>
          </tr>
        </thead>
        <tbody>
          ${result.yearlySummary.map((year) => `
            <tr>
              <td>${year.year}</td>
              <td>${formatCurrency(year.principalPaid)}</td>
              <td>${formatCurrency(year.interestPaid)}</td>
              <td>${formatCurrency(year.endingBalance)}</td>
            </tr>
          `).join("")}
        </tbody>
      </table>
    </div>
  `;
}

function renderComparison(): void {
  const rates = getCompareRates();
  const errors: Array<{ field: string; message: string }> = validateInput({
    ...state,
    manualInterestRate: 0,
    extraMonthlyPrincipal: 0,
  });

  for (const { key, name } of compareRateFields) {
    if (!Number.isFinite(rates[key]) || rates[key] < 0) {
      errors.push({ field: name, message: "Enter an interest rate of 0% or more." });
    }
  }

  renderErrors(errors);

  if (errors.length > 0) {
    renderComparisonBalances(null);
    results.innerHTML = `
      <h2>15-year vs 30-year</h2>
      <div class="empty-state">Fix the highlighted inputs to compare loans.</div>
    `;
    return;
  }

  const comparison = compareLoans(state, rates);

  if (comparison.thirtyYear.loanAmount <= 0) {
    renderComparisonBalances(null);
    results.innerHTML = `
      <h2>15-year vs 30-year</h2>
      <div class="empty-state">The down payment covers the full price, so there is no loan to compare.</div>
    `;
    return;
  }

  const { thirtyYear, fifteenYear, thirtyYearPaidLikeFifteen } = comparison;
  const extra = thirtyYearPaidLikeFifteen.extraMonthlyPrincipal;
  const extraInterest = thirtyYearPaidLikeFifteen.totalInterest - fifteenYear.totalInterest;

  renderComparisonBalances(comparison);
  results.innerHTML = `
    <h2 class="compare-headline">${describeComparison(comparison)}</h2>
    <p class="helper">On a ${formatWholeCurrency(thirtyYear.loanAmount)} loan. Monthly totals include property tax, insurance, PMI, and HOA.</p>
    <div class="compare-grid">
      ${loanCard("30-year", thirtyYear)}
      ${loanCard("15-year", fifteenYear)}
      ${loanCard("30-year, paid like a 15", thirtyYearPaidLikeFifteen)}
    </div>
    ${extra > 0 ? `
      <p class="compare-note">
        Paying ${formatWholeCurrency(extra)} extra a month on the 30-year pays it off in
        ${formatMonthsAsYearsAndMonths(thirtyYearPaidLikeFifteen.payoffMonths)}. It costs
        ${formatWholeCurrency(Math.abs(extraInterest))} ${extraInterest >= 0 ? "more" : "less"} interest than the 15-year,
        but the extra is optional, so it can stop at any time.
      </p>
    ` : ""}
  `;
}

function loanCard(title: string, result: MortgageResult): string {
  const hasExtra = result.extraMonthlyPrincipal > 0;

  return `
    <div class="compare-card">
      <div class="metric">
        <span>${title}</span>
        <strong>${formatWholeCurrency(result.totalMonthlyWithExtra)}</strong>
        <span class="metric-unit">a month</span>
      </div>
      ${resultRow(hasExtra ? "Loan payment with extra" : "Loan payment", formatWholeCurrency(result.principalAndInterest + result.extraMonthlyPrincipal))}
      ${resultRow("Interest rate", formatPercent(result.interestRate))}
      ${resultRow("Total interest", formatWholeCurrency(result.totalInterest))}
      ${resultRow("Paid off in", formatMonthsAsYearsAndMonths(result.payoffMonths))}
    </div>
  `;
}

function renderComparisonBalances(comparison: LoanComparison | null): void {
  chartEmpty.hidden = comparison !== null;
  chartWrap.hidden = comparison === null;

  if (comparison) {
    renderComparisonChart(amortizationChart, comparison);
  } else {
    destroyAmortizationChart();
  }
}

function syncView(): void {
  document.body.classList.toggle("compare-view", compareState.view === "compare");
  document.querySelectorAll<HTMLElement>("[data-view-only]").forEach((element) => {
    element.hidden = element.dataset.viewOnly !== compareState.view;
  });
  document.querySelectorAll<HTMLButtonElement>("[data-view]").forEach((button) => {
    const isActive = button.dataset.view === compareState.view;
    button.classList.toggle("active", isActive);
    button.setAttribute("aria-pressed", String(isActive));
  });
  chartTitle.textContent = compareState.view === "compare" ? "Balance still owed" : "Amortization chart";
}

function syncCompareFields(): void {
  const rates = getCompareRates();

  for (const { key, name } of compareRateFields) {
    const control = form.elements.namedItem(name);

    if (control instanceof HTMLInputElement && document.activeElement !== control && Number.isFinite(rates[key])) {
      control.value = cleanNumber(rates[key]);
    }
  }
}

function getAverageCompareRates(): CompareRates {
  return {
    thirtyYear: getDefaultInterestRate(FALLBACK_INTEREST_RATE),
    fifteenYear: getStaticFifteenYearFixedRate().rate ?? FALLBACK_FIFTEEN_YEAR_RATE,
  };
}

function getCompareRates(): CompareRates {
  return { ...getAverageCompareRates(), ...compareState.rates };
}

function renderChart(result: ReturnType<typeof calculateMortgage> | null): void {
  document.querySelectorAll<HTMLButtonElement>("[data-chart-mode]").forEach((button) => {
    button.classList.toggle("active", button.dataset.chartMode === chartMode);
  });

  const hasData = Boolean(result?.yearlySummary.length);
  chartEmpty.hidden = hasData;
  chartWrap.hidden = !hasData;

  if (!hasData) {
    destroyAmortizationChart();
    return;
  }

  renderAmortizationChart(amortizationChart, chartMode, result);
}

function syncConditionalFields(): void {
  document.querySelectorAll<HTMLElement>("[data-visible-when-field]").forEach((element) => {
    const field = element.dataset.visibleWhenField as keyof MortgageInput | undefined;
    const value = element.dataset.visibleWhenValue;

    if (!field || value === undefined) {
      return;
    }

    element.hidden = String(state[field]) !== value;
  });
}

function syncEditableFields(): void {
  const readonlyFields = new Set<keyof MortgageInput>();

  if (state.downPaymentMode === "percent") {
    readonlyFields.add("downPaymentAmount");
  } else {
    readonlyFields.add("downPaymentPercent");
  }

  if (state.propertyTaxMode === "percent") {
    readonlyFields.add("propertyTaxAnnualAmount");
  } else {
    readonlyFields.add("propertyTaxPercent");
  }

  if (state.insuranceMode === "percent") {
    readonlyFields.add("insuranceAnnualAmount");
  } else {
    readonlyFields.add("insurancePercent");
  }

  if (state.pmiMode !== "manual") {
    readonlyFields.add("pmiAnnualPercent");
  }

  for (const key of Object.keys(defaultInput) as Array<keyof MortgageInput>) {
    const control = form.elements.namedItem(key);

    if (!(control instanceof HTMLInputElement)) {
      continue;
    }

    const isReadonly = readonlyFields.has(key);
    control.readOnly = isReadonly;
    control.setAttribute("aria-readonly", String(isReadonly));
    control.closest(".field")?.classList.toggle("readonly-field", isReadonly);
  }
}

function syncForm(): void {
  for (const [key, value] of Object.entries(state)) {
    const control = form.elements.namedItem(key);

    if (control instanceof HTMLInputElement && document.activeElement === control) {
      continue;
    }

    if (control instanceof HTMLInputElement || control instanceof HTMLSelectElement) {
      control.value = getControlDisplayValue(key as keyof MortgageInput, value);
    }
  }
}

function getControlDisplayValue(key: keyof MortgageInput, value: unknown): string {
  if (key === "pmiAnnualPercent" && state.pmiMode === "auto" && state.downPaymentPercent >= 20) {
    return "";
  }

  if (key === "pmiAnnualPercent" && state.pmiMode === "off") {
    return "";
  }

  if ((key === "hoaAmount" || key === "extraMonthlyPrincipal") && value === 0) {
    return "";
  }

  return typeof value === "number" ? cleanNumber(value) : String(value ?? "");
}

function renderErrors(errors: Array<Pick<ValidationError, "message"> & { field: string }>): void {
  document.querySelectorAll<HTMLElement>(".error").forEach((element) => {
    element.textContent = "";
  });

  for (const error of errors) {
    const element = document.querySelector<HTMLElement>(`[data-error-for="${error.field}"]`);
    if (element) {
      element.textContent = error.message;
    }
  }
}

function renderRateStatus(): void {
  if (compareState.view === "compare") {
    const fifteenYear = getStaticFifteenYearFixedRate();
    const averages = getAverageCompareRates();
    const isLoaded = rateLookup.rate !== null && fifteenYear.rate !== null;
    const asOf = rateLookup.asOf === fifteenYear.asOf ? ` dated ${rateLookup.asOf}` : "";

    rateStatus.classList.toggle("warning", !isLoaded);
    rateStatus.textContent = isLoaded
      ? `National averages from FRED${asOf}: ${formatPercent(averages.thirtyYear)} for a 30-year and ${formatPercent(averages.fifteenYear)} for a 15-year. These are not lender quotes, so enter your own rates when you have them.`
      : "Could not load the latest national average rates. Enter both rates manually.";
    return;
  }

  if (rateLookup.warning) {
    rateStatus.textContent = rateLookup.warning;
    rateStatus.classList.add("warning");
    return;
  }

  rateStatus.classList.remove("warning");

  if (rateLookup.rate !== null) {
    rateStatus.textContent = `Default rate loaded from FRED national average data${rateLookup.asOf ? ` dated ${rateLookup.asOf}` : ""}. This is not a personalized lender quote.`;
    return;
  }

  rateStatus.textContent = "Default rate uses a fallback value because static FRED data is unavailable.";
}

function metric(label: string, value: string): string {
  return `
    <div class="metric">
      <span>${label}</span>
      <strong>${value}</strong>
    </div>
  `;
}

function resultRow(label: string, value: string): string {
  return `
    <div class="result-row">
      <span>${label}</span>
      <strong>${value}</strong>
    </div>
  `;
}

function cleanNumber(value: number): string {
  if (!Number.isFinite(value)) {
    return "";
  }

  return String(Math.round(value * 100) / 100);
}

function loadInput(sharedInput?: Partial<MortgageInput>): MortgageInput {
  try {
    if (sharedInput) {
      return normalizeInput(sharedInput);
    }

    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) {
      return getDefaultInput();
    }

    return normalizeInput(JSON.parse(saved) as Partial<MortgageInput>);
  } catch {
    return getDefaultInput();
  }
}

function normalizeInput(input: Partial<MortgageInput>): MortgageInput {
  return { ...getDefaultInput(), ...input };
}

function saveInput(input: MortgageInput): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(input));
}

function loadCompareState(): CompareState {
  if (initialSharedView) {
    return initialSharedView.compareRates
      ? { view: "compare", rates: initialSharedView.compareRates }
      : { view: "single", rates: {} };
  }

  try {
    const saved = JSON.parse(localStorage.getItem(COMPARE_STORAGE_KEY) ?? "{}") as Partial<CompareState>;
    const rates: Partial<CompareRates> = {};

    for (const { key } of compareRateFields) {
      const rate = saved.rates?.[key];
      if (typeof rate === "number" && Number.isFinite(rate)) {
        rates[key] = rate;
      }
    }

    return { view: saved.view === "compare" ? "compare" : "single", rates };
  } catch {
    return { view: "single", rates: {} };
  }
}

function saveCompareState(): void {
  localStorage.setItem(COMPARE_STORAGE_KEY, JSON.stringify(compareState));
}

async function shareCurrentView(): Promise<void> {
  const shareUrl = buildShareUrl({
    input: state,
    chartMode,
    compareRates: compareState.view === "compare" ? getCompareRates() : undefined,
  });
  const copied = await copyText(shareUrl);
  shareStatus.textContent = copied ? "Share link copied." : shareUrl;
}

async function copyText(value: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(value);
    return true;
  } catch {
    const textArea = document.createElement("textarea");
    textArea.value = value;
    textArea.setAttribute("readonly", "true");
    textArea.style.position = "fixed";
    textArea.style.left = "-9999px";
    document.body.append(textArea);
    textArea.select();

    try {
      return document.execCommand("copy");
    } finally {
      textArea.remove();
    }
  }
}

function clearShareParam(): void {
  const url = new URL(window.location.href);

  if (!url.searchParams.has(SHARE_PARAM)) {
    return;
  }

  url.searchParams.delete(SHARE_PARAM);
  window.history.replaceState(null, "", url.toString());
}

function getDefaultInput(): MortgageInput {
  return {
    ...defaultInput,
    manualInterestRate: getDefaultInterestRate(FALLBACK_INTEREST_RATE),
  };
}
