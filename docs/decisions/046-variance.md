# 46. Variance: where a change is, by a method that adds up

Accepted, 22 December 2026

**Context.** A variance waterfall needs an attribution method that adds up. The existing `Waterfall` draws changes the host has already worked out, and cannot say where they came from.

**Decision.** `@parergon/core/decide` attributes a change to rows: value after less value before. The parts are the whole change by construction, and are checked against it to one part in 10⁹ of the sizes added up. `Variance`, in a new `decisionSet` in the extras, draws the start, the steps by size, the rest held together with its count, and the end.

**Price and volume.** With both at both ends, a row's change is Δp·v₀ + p₀·Δv + Δp·Δv. The last part belongs to neither, and who gets it is a convention. `joint` names it: half each (the default, as the answer is then the same whichever is counted first), all to price, or on its own. The card says which. A row whose value is over half a percent from price times volume is counted and not split.

**Not known is not 0.** One missing or withheld value removes the start, the end and the total, and leaves the known steps. A row is new or gone only when the data says so. A name in two rows, two currencies, or sums past what a number holds are refused in words. A piped list with something withheld is not worked out, as the pipe may have dropped the row.

**Up is not good.** Direction is told by sign and place. Better and worse are coloured only with `goodWhen`.

**The scale.** Where the steps would be slivers the bars are cut, fade in at the cut, and a note says where they start.

**Limits.** It says where a change is, not what caused it, and the card says so. Mix between products is not separated. Component data is one list; hosts with one per period use `attributeBetween`. Not drawn in Angular.
