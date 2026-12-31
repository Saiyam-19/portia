# Estimate cards

The model reads a schedule once and writes the rules into a card: the details the charges turn on, and a formula for each charge. After that, changing a detail reprices the card in the browser. The model is called again only for something the card doesn't cover.

## From tool call to screen

1. The model calls `show_estimate` (`src/lib/agent/tools.ts`) with input that fits `estimateInputSchema` (`src/lib/chat/contracts.ts`).
2. `compileEstimate` (`src/lib/maritime/estimate.ts`) checks every formula. A mistake goes back to the model as a tool error, so a card that can't be priced is never shown.
3. The card is published as an `estimate` segment of the turn and drawn by `src/components/chat/estimate-card.tsx`, which runs the same `compileEstimate` on every edit.

The formulas are part of the page's data, including the rates of options nobody has chosen. Don't put anything in a card that its user may not see.

## Formulas

`src/lib/maritime/formula.ts` parses and checks them. They are never evaluated as JavaScript. A formula resolves to plain arithmetic, which goes to the same exact decimal calculator as `calculate_charge_batch`.

- `$name` is a field or an earlier line.
- `if(condition, value, …, otherwise)`, comparisons, `and`, `or` and `not` choose between cases. Only the case that applies is worked out, so a detail that doesn't matter there can stay empty.
- `recheck("reason")` marks a case the model hasn't priced.

A charge is priced, waiting for a detail, or "Not covered yet". Only priced charges are in the total, and the card says how many aren't. For "Not covered yet", "Work it out" sends the reasons to the model. Currencies are totalled separately. A card with any charge outside INR must have a field for the exchange rate (`convert`). While that is empty, the total at the top joins the currencies with a plus (USD 74,753.62 + INR 25,39,500.00), because neither is a conversion of the other. Once it is filled in, the card shows each of those charges in INR too, in a column to the left of the billed amount, and one total in INR. Each charge is converted and rounded up by itself, so the lines add up to the total as shown. Rupee amounts, and the numbers in a rupee charge's formula, have Indian commas (8,61,229.60). Other currencies have international ones.

## Exchange rates

`src/lib/maritime/exchange-rate.ts` gets the latest daily market rate from [exchange-api](https://github.com/fawazahmed0/exchange-api), which is free and needs no key, and tries its second host if the first fails. Only currency codes are sent.

`show_estimate` fills in a rate field the model left empty and returns the rate at the start of its result, because the stream carries only about the first 200 characters. The projection copies it into the published card, with its date in `rateDates`. It is saved with the card, so an old estimate keeps its figures. If neither host answers, the field stays empty and the card works as before. A card whose rate is empty, because it is older or the user cleared it, offers "Use latest rate", which asks the same service from the browser.

## Edits

The conversation keeps the current details of its 12 most recent cards (`conversations.estimates`, `convex/lib/estimates.ts`), not the figures, which follow from them. An edit is saved after 600 ms, and before a message is sent. The next turn's `<context>` block then tells the model the edited details and figures. `update_estimate` changes the same record.
