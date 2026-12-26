# ModelShock

**How far can an assumption move before a financial model misses its target?**

Open an Excel workbook in your browser. Pick a result, test an assumption and trace the formulas between them. Open a second version to see whether the same change reaches both results.

[Try ModelShock](https://modelshock.vercel.app/) · [Watch the workbook X-ray](https://modelshock.vercel.app/?example=xray&play=1) · [See the two versions](https://modelshock.vercel.app/?example=compare)

[![ModelShock showing first-year solar project cash, the price sensitivity curve and debt payments](docs/preview.png)](https://modelshock.vercel.app/)

## Try the two-file test

Sunridge Solar is a fictional 50 MW solar farm. Both workbooks show the same cash after debt at a power price of $65/MWh. In the second file, someone replaced the formula in `Operations!B5` with the value `65`.

| First-year cash after debt | [Linked workbook](https://modelshock.vercel.app/solar.xlsx) | [Fixed-price workbook](https://modelshock.vercel.app/solar-frozen.xlsx) |
| --- | ---: | ---: |
| Original price of $65.00/MWh | $293,753 | $293,753 |
| 10% cut to $58.50/MWh | −$69,239 | $293,753 |

Check it yourself by changing `Inputs!B5` to `58.50` in each file. See `Cash Flow!B10` for the result. The gap before rounding is $362,992.50. This deliberately constructed example illustrates a review question. A fixed price can also be intentional.

The [interactive X-ray](https://modelshock.vercel.app/?example=xray) illustrates the path through three worksheets in this example. Select either balance to switch files. Restoring the single changed formula recalculates an in-memory copy. The animation is specific to Sunridge Solar. Use the main workspace for your own workbooks.

[![A fixed price breaks the formula path between the Inputs and Operations sheets.](docs/xray.jpg)](https://modelshock.vercel.app/?example=xray&step=2)

## Review a workbook

1. Select **Open workbook** and choose a read-only copy of an `.xlsx` file. Find a calculated output by label, sheet or address.
2. Select an assumption or use **Rank drivers**. Each linked input gets its own test at −10% and +10%. Select a row to explore the larger effect. Check that these changes make sense for the units in your model.
3. Drag the chart or slider. Select **Break-even** or **Set target** to look for a specific output. The chart connects 41 samples over ±20%. The app refines crossings, checks the result and reports the nearest one it can verify. Narrow changes between samples may be missed.
4. Select **Trace formulas** to follow one path through the workbook. A missing link and a formula that stays flat across the samples are shown separately.
5. Select **Compare** and open the second version. Both files receive the same absolute test input. ModelShock compares stored values and formula text at matching worksheet names and cell addresses. If recalculation fails, you can still review the cell differences.
6. Use **Copy results** to save the evidence you need. Review the text before sharing it. It can contain workbook names, values and formulas.

## Scope and privacy

The app reads workbooks in memory in the browser. It has no account, workbook upload endpoint or analytics. It never edits the original file. Reloading the page clears the session. The live example and the two downloadable workbooks come from the same [model definition](src/solar.ts).

This is an experimental calculation engine. Check important results in Excel.

- The engine handles common A1 references, ranges, arithmetic, conditional logic, aggregates and selected financial functions including `PMT`, `PV`, `FV`, `NPV`, `IRR`, `XNPV` and `XIRR`. [Supported operations and restrictions](src/engine.ts) are narrower than Excel’s.
- Each selected output is recalculated against its saved numeric result when present. A mismatch blocks that scenario. A missing saved result is flagged as unverified. A match only checks that one base result.
- Macros, external refreshes, circular calculations, many named or dynamic references and advanced spreadsheet features are outside the supported scope. Moving rows or renaming sheets can create many apparent differences. The comparison does not establish who made an edit or why.
- Import limits include 20 MiB per file, 64 MiB expanded, 16 MiB per archive entry and 200,000 cells. The driver scan stops after 80 candidates or 350 ms. Large files may pause the tab.

## Development

Use Node.js 24 and npm.

```sh
npm ci
npm run dev
```

The development and build scripts generate both sample workbooks. Deploy the static `dist/` directory after running `npm run build`.

```sh
npm run build
npm test
npx playwright install chromium
npm run test:browser
node tests/import.mjs
```

Browser checks include generating and reopening the sample files, replaying their scenarios, testing the guided walkthrough, checking chart geometry and rejecting unexpected network requests.

## License

ModelShock is available under the [MIT License](LICENSE). The build bundles [third-party notices](https://modelshock.vercel.app/third-party.txt) for the browser code and fonts.
