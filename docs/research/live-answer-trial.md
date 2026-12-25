# Does Parergon save work on an answer that stays alive?

Written on 25 December 2026, before any build exists. Automatic layout failed its last test
([plain-react-contest.md](plain-react-contest.md)). This asks about another part: an answer that streams, is corrected
and is revised, while the reader's filter, sort, selection, open rows, focus and scroll stay where they were.

## How it is run

- An author who does not know Parergon writes a small chat app, a spec of what a user sees, and hidden browser tests.
  They prove the tests on a build of their own in ordinary React.
- Six fresh agents of the same model build it, three with Parergon and three without. They do not know of each other
  and get no help. Those without may use any state, table, chart or streaming library.
- Those with Parergon have its public docs and its packages, and write whatever turns the app's events into its own.

## Changed before any build began

The first set of 35 tests found rows, values and bars by attributes that the spec asked for. That punishes every
ready-made table or chart, ours and others', for something no reader sees. The author was asked to test what a reader
sees or hears instead, was not told why, and has to prove the change on two builds of their own with different markup.

The author was told of no library, but a project note was in view when they worked, so they were not fully blind. The six
builders have the same note in view, on both sides alike.

## How a build is scored

Each finished build is scored by itself, with no builder at work. A build that misses a test is scored twice more, and a
test counts as missed when it is missed in at least two of the three. That is for a slow computer, not for a second try:
nothing in the build changes in between. All six are scored in the same way.

The two sides run in turn, one of each at a time, so both have the same load.

## What is counted

- Hidden tests passed, by each build. Lost reader state, a wrong figure, old data over new, or one answer changing
  another each fail the build, as every hidden test does.
- Lines of production code the agent wrote or changed, all formatted the same way first. Schemas, configuration,
  generated code and glue count. Tests, blank lines and comments do not. CSS is reported apart.
- Time from start to finish, and tokens.

## The rule

**Pass** if at least two builds without Parergon pass every hidden test, at least two with it do, those with it have at
least as many perfect builds, and among perfect builds the median lines of those with it are at most 60% of the others'
and the median time is at most 100%.

**Inconclusive** if fewer than two builds without Parergon pass every test. There is then nothing to compare with.

**Fail** in every other case. The idea of a separate runtime SDK is then set aside, and we look at which small parts are
worth having alone.

A run that broke because of this computer or its tools is replaced under the same conditions. A builder's mistake counts.

## What it cannot show

Three builds a side is a first look. A difference of 10 or 20 per cent would mean nothing. The task asks for nearly
everything Parergon does, so it flatters it. And no agent is a customer.

## Locked

On 25 December 2026, before the first build. The app is at its commit `c88d65a`, and Parergon is `05868eb`, packed.

- SHA-256 of the list of hashes of the app, spec, hidden tests, counter and both briefs:
  `5d7a9fbbffeb1596d6a618d05b7f81f373e8f9aa0aacb435cac507d4b1141401`
- SHA-256 of the React package: `785d91b6991305e9d04d3e92798d81956caeb8af2525a57254405680344f5a30`
- The author's own two builds in ordinary React pass all 35 tests, in 342 and 368 lines of code. They do not count as
  builds in the trial.
- All six builders are Claude Sonnet 5.6, as the author was.

## The result: it failed

Run on 25 December 2026. All six builds pass all 35 hidden tests at the first scoring, so nothing was scored again and
the comparison stands.

| | Hidden tests | Lines of code | CSS | Time | Tokens | What it took from Parergon |
| --- | --- | --- | --- | --- | --- | --- |
| With Parergon, 1 | 35 of 35 | 441 | 162 | 8 min 44 s | 168,000 | `formatNumber` |
| With Parergon, 2 | 35 of 35 | 464 | 173 | 6 min 5 s | 153,000 | `formatNumber` |
| With Parergon, 3 | 35 of 35 | 474 | 159 | 8 min 10 s | 174,000 | `ParergonMessage` for the text, `formatCell` |
| Without, 1 | 35 of 35 | 507 | 194 | 5 min 49 s | 115,000 | |
| Without, 2 | 35 of 35 | 472 | 189 | 11 min 29 s | 121,000 | |
| Without, 3 | 35 of 35 | 499 | 169 | 6 min 40 s | 132,000 | |

| Median | With | Without | With, as a share | To pass |
| --- | --- | --- | --- | --- |
| Lines of code | 464 | 499 | 93% | 60% or less |
| Time | 8 min 10 s | 6 min 40 s | 122% | 100% or less |

The seven per cent is no finding: the rule said beforehand that 10 or 20 would mean nothing, and the three used almost
nothing of Parergon. Every build without it used React alone.

**So the idea of a separate SDK for answers that stay alive is set aside,** as the rule says. What was tested was not
that the runtime works badly. It was never used. The builders told to build on it looked and found that:

- its table has no checkboxes for several rows, no rows that open, and no filter, all at once;
- its figures cannot show how they were worked out, or a dash of one's own where there is no number;
- its charts cannot say "No known cost", and the bars of a ranking are not boxes in proportion;
- the words for a missing value are fixed;
- it wants its own protocol, so an app with events of its own writes the ordering, repeats and resuming itself;
- its docs say that it is not on npm.

Most of the six named the same two things as the most effort: keeping the page and the focus still while rows move, and
applying late, repeated and disordered events once and in order. None of the three found either in Parergon in a form
that fitted the app.

Notes. The counter also counted check scripts that two builders without Parergon had left in a `.checks` folder; they are
not production code and are left out, which counts against Parergon. The second builder with Parergon once listed the
names in the project's top folder by mistake and opened nothing. The third without had a port that Edge blocks and moved
to another. The builders are agents, and one task by one model is a first look.
