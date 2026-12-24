# https://codymorterud.com/mortgage-calculator/
# Mortgage Calculator

A static Vite + vanilla TypeScript mortgage calculator for estimating monthly housing cost, payoff time, and interest savings from recurring extra principal payments.

## Compare 15 vs 30

The "Compare 15 vs 30" view shows a 15-year loan, a 30-year loan, and a 30-year loan paid at the 15-year's monthly cost, using the same home price, down payment, taxes, insurance, PMI, and HOA. Each term has its own rate, which starts at the national average. Share links open the same view with the same rates.

## Run locally

```sh
npm install
npm run dev
```

## Build

```sh
npm run build
```

## Preview

```sh
npm run preview
```

## Test

```sh
npm test
```

## Deploy to GitHub Pages

This project includes a GitHub Actions workflow that builds the app and deploys `dist` to GitHub Pages.

1. Push the project to GitHub.
2. In the repository settings, enable Pages and choose GitHub Actions as the source.
3. If the repository is a project site, set `base` in `vite.config.ts` to the repo path, such as `/mortgage-calculator/`.
4. Push to `main`.

You can also build locally with `npm run build` and deploy the generated `dist` folder using any static host.

## Mortgage Rate Data

Mortgage rate data is refreshed by GitHub Actions instead of being fetched directly by the browser. The `Update mortgage rates` workflow runs once per day and can also be started manually from the GitHub Actions tab with `Run workflow`.

The workflow fetches the FRED `MORTGAGE30US` and `MORTGAGE15US` CSV data, parses the latest valid national average rate from each, and writes them to `mortgage30us.json` and `mortgage15us.json` in both `public/rates` and `src/data`. If either request fails, no files change. The app bundles the `src/data` copies at build time, so the page itself does not fetch FRED, Freddie Mac, or rate JSON at runtime.

If a rate file is invalid, the app falls back to a manual default rate.

## Assumptions

- Only 15-year and 30-year fixed conventional mortgages are modeled.
- The default mortgage rate is a rough FRED national average and not a lender quote.
- Property taxes are estimates.
- Home insurance is an estimate and should be replaced with a real quote when evaluating a property.
- PMI is simplified.
- HOA is included for budgeting and may not be escrowed.
- Extra principal payments are modeled as recurring monthly payments.
