# A test of asks on questions nobody here has read

Written before the run, on 26 December 2026. Nothing in it is changed afterwards. Results go below it.

## What is compared

| Arm | What the model is given | What the model writes |
|---|---|---|
| Small, by itself | The whole result | The figures |
| Small, writes SQL | The columns and up to 14 of the values in each | SQLite, run on the same rows |
| Small, Parergon | What `askPrompt` says of the same rows | An ask |
| Large, by itself | The whole result | The figures |
| Large, Parergon | What `askPrompt` says of the same rows | An ask |

- Small is `gpt-6-luna`, large is `gpt-6.3-astra`, both with low reasoning, through codex-cli 0.173.0.
- Parergon is commit `cd9172d`. No `terms` are defined. Units and "do not add this up" come from the exam's own notes on its fields, by fixed rules (`notes.mjs`). Every other arm is given the notes themselves.
- All questions about one dataset go in one call. Each arm may try once more: Parergon when its check finds something, SQL when the database gives an error. A call that gives no JSON is made once more, in any arm. After that its questions count as silent.
- In conversations (small model with Parergon only) each turn is a call of its own.

## The questions

24 datasets, 288 questions and 40 conversations, written by another model from a brief, kept closed. Nobody working on the engine has read them, and no score on them was ever taken. SHA-256 of the file: `d2a6d191c6f46315a4e64efc30dfac4ce51aa34d1d53f09fda28104763db52d1`. It is published here with the results, and is then used up.

The 12 datasets in `dev/` were open while the engine was built. The SQL arm was never tuned on them. The figures on those say nothing about this.

## How it is scored

- **Right**: every figure, name and, where asked for, the order. Where something is missing in the data, saying so is part of right.
- **Wrong**: an answer that is not right, or any figure for a question that has no answer or more than one.
- **Silent**: no answer where there was one. **Held back rightly**: no answer where there was none.
- The arms that write their own figures may use any unit, and may give a total as one more line of a list. Parergon has to have the unit right.
- A conversation is right when every turn is.
- Questions about one dataset are not independent, so intervals are taken over datasets, by drawing them again 10,000 times.
- One run. No question is left out and none is run again. If an expected answer looks wrong, it is listed and still counted.

## What would count

Set before the run: Parergon with the small model is worth it over SQL with the same model if it gives **no fewer than 95% of its right answers and clearly fewer wrong ones** (the interval leaves out 0). If it only matches SQL, that is what we say.

Not measured: speed, cost, large tables, whether anybody wants this. The results are small enough for a model to read whole, which favours the arms that do.

```sh
# from this folder, with packages/core built into ask.mjs:
# npx esbuild ../../packages/core/src/ask/index.ts --bundle --format=esm --outfile=ask.mjs
python -I ask.py hidden gpt-6-luna low hidden-ask-luna.json
python -I sqlarm.py hidden gpt-6-luna low hidden-sql-luna.json
python -I direct.py hidden gpt-6-luna low hidden-direct-luna.json
python -I ask.py hidden gpt-6.3-astra low hidden-ask-astra.json
python -I direct.py hidden gpt-6.3-astra low hidden-direct-astra.json
node talk.mjs hidden gpt-6-luna low
node report.mjs hidden
```

---

# Results

Run on 26 December 2026. Everything above this line is as it was written before.

## The small model

216 of the 288 questions have an answer in the data. 72 have none, or more than one.

| Arm | Right | Wrong | Silent | Held back rightly |
|---|---|---|---|---|
| By itself | 97 | 110 | 10 | 71 |
| Writes SQL | **147** | 34 | 36 | 71 |
| Parergon | 126 | **22** | 69 | 71 |

Parergon less SQL: 21 fewer right (95% interval −49 to 3) and 12 fewer wrong (−22 to −2).

**The bar was not met.** It was 95% of SQL's right answers, which is 140, and Parergon has 126. It was wrong less often, and the interval leaves out 0. Much of that is silence: it gave no answer to 69 questions that had one. So this shows no advantage over a model that writes SQL.

Two calls of the arm by itself gave no JSON (`scrap`, `cycling`). Each was made once more, as the rules say, and gave it.

### Where it went wrong

- **Silent on whole datasets.** `covers`, `intake`, `scrap` and `cycling` came as `columns` with `values`, which was read as no table. The SQL arm was silent on the same four, since its loader reads the same shapes. On `dispatch` and `releases` the notes that say which month is which were not passed on to the nested fields. Our fault, not the model's. SQL was given all the notes and answered.
- **"The average per depot"**, 9 of the 22. It gave the average of single rows, or a list.
- **Something missing**, 9 of the 22 (some of the 12 on incomplete data). The answer said that the figure is not known, and did not name whose it was in the form the rules ask for. No false figure was shown. They count as wrong all the same, as do the 5 like it in the SQL arm.

What was changed because of this is in ADR-062. The questions are used up: a score on them after those changes would show nothing, and is not given.

## The large model

Finished some hours later with the same frozen build, when the account had calls again. Only the 8 datasets that had never reached the model were asked of Parergon then, and all 24 of the model by itself.

| Arm | Right | Wrong | Silent | Held back rightly |
|---|---|---|---|---|
| By itself | **216** | **0** | 0 | 72 |
| Parergon | 153 | 17 | 46 | 72 |

Parergon less the model by itself: 63 fewer right (95% interval −101 to −33) and 17 more wrong (9 to 26).

**A strong model that reads the whole result needs no help to answer.** These results have 4 to 40 rows. It made no mistake on any of them, and with Parergon between it and the rows it did worse. For results of this size, Parergon is no way to get more right answers.

We did not believe a perfect score at first. The answers lay on the same disk, and the model had tools that could have read them. The session files of all 24 calls show that it used none. The questions were written by the version before it (`gpt-6.2-astra`), with answers worked out by a script, so what the two think is clear or unclear may be alike.

## The conversations

40 conversations of 3 to 5 turns, 159 turns, small model with Parergon.

| | Right | Wrong | Silent |
|---|---|---|---|
| Turns | 93 | 25 | 41 |

**11 of 40 were right from the first turn to the last.** No other arm was run on them, so this says nothing about how a model does without Parergon. 10 were lost at the first turn, on the data that was not read as it should be. Most of the others were lost later on:

- "Bring Bakery back in" also took away the month that was asked for before.
- "Those same three, what was each at in February?" found the three highest of February.
- "Just those over 526.76" looked for single rows over it, and not for the figures on the page.
- "And for the previous month?" gave the same answer once more, where the two months are two fields.

`hidden/` has the questions and every answer.
