# 47. Gated actions: a plan is prepared, read, and only then carried out

Accepted, 22 December 2026

**Context.** `confirm` asks a question written in the browser. The record may have changed since it was read, and a lost reply tempts someone to send twice. So an action needs two steps, with plan ids, expiry and a key that makes a repeat safe.

**Decision.** The host's `prepare` returns a plan: id, what changes, a fingerprint, and how long it stands. The reader sees it. `execute` carries that id, its fingerprint and one key, and nothing that describes the change. `@parergon/core/gate` is a pure state machine with invariants G1 to G9; `@parergon/react/gate` draws it. Both are separate entries, and the first load is unchanged.

**Rules.** A plan can be approved only after it was reported shown and stayed for 600 ms. A plan that expired or whose fingerprint changed never comes back; a new one is read, and says what is different. A throw or silence is "not known", never "failed", and only the same key may be sent again. A plan with a part the card cannot show is refused. The model names a registered action and points at its input; it writes nothing on the card.

**What this does not promise.** It decides no permission, and a browser can be made to send anything. The server must check, in this order: the key (a known one gets its first answer), permission and whose plan it is, time, and the fingerprint in the same transaction. If time is checked before the key, a repeat of something done is told "expired", and may be done twice.

**Considered.** Checking the fingerprint in the browser just before sending: it leaves a gap, so the server's reply decides, and the page's own fingerprint only drops a plan sooner. Preparing as soon as the card appears: a model could then cause any number of calls. Extending `HostAction`: it would add to the first load.

**Evidence.** A property test walks the machine and a model server through lost, late, repeated and replayed messages, stale presses, edits and reloads. Twelve rules broken on purpose each fail a test.

**Known limits.** Without `storage` a reload forgets an approval that was sent. "Shown" means on the page, not scrolled into view. No Angular card, and no sample in the Studio's gallery yet. No person has tried it, with or without a screen reader.
