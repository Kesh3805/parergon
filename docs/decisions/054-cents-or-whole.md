# 54. No currency sign on an amount that may be cents

Accepted, 24 December 2026

**Context.** A plain chat app returned `{ currency: "USD", amount: 124050 }` in cents, and automatic layout drew $124,050 with no warning. Whole dollars look the same, so no rule about size or round numbers can tell them apart. A figure that is wrong with confidence costs more trust than one with no sign.

**Decision.** A whole number beside a currency code gets no sign. The code is shown as a fact of its own, and `onProblem` says `cents-or-whole` with the path and the currency. A fix with the unit `"USD"` or `"USD/100"` settles it. The app writes that once, in its code; nothing is remembered in the browser.

**What settles it without asking.** One amount with a part of a unit, for every amount that currency covers in the result. A price is no such proof beside amounts that are all whole, because usage is billed at parts of a cent. A name that says it, such as `total_usd` or `amount_cents`. A currency with no smaller unit, such as yen.

**What it costs.** A service that sends whole dollars has to say so once. Several figures whose unit is not known no longer share an axis, so some charts become tables until then.

**Not covered.** A descriptor written by hand is taken at its word. A result that mixes cents and dollars, with a part of a unit in one of them, is still read as whole units.
