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
