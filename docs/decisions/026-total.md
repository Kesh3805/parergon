# 26. A total that comes apart, outside the default catalog

Accepted, 16 December 2026

**Context.** Every chat product shows a total. None lets the reader ask what is in it without another question.

**Decision.** `Total` opens into the rows it adds up. Pulling one away, or pressing it, shows what the rest add up to. `Statement` is a sentence whose figures are pointers, because the showcase contradicted itself: its sentence said $1.48M while the card, switched to the first quarter, said $1,265,000. Both are in `@parergon/react/extras`, so the built-in catalog is unchanged and the first load does not grow.

**Rules.** Shapes may travel; digits may not. Each figure shown is a sum of host rows, while a part is in the hand too. A row without a value is counted out loud. More than twelve parts are held together as "29 smaller", with their sum. A withheld row has no part and no trace. What a reader took away is theirs alone: it is not sent, and not kept.

**Engine.** `requiresBindings` was added for props that are objects of pointers. `requiresBinding` would have accepted `{ "total": 99 }`.

**Cost.** Nothing in the first load. Parts follow the pointer and settle on a spring that starts with the hand's speed; it stops with reduced motion, and everything works from the keyboard.
