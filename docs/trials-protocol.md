# Trials: the protocol

What the layout trial asks, how it is run and how it is read, written down before anyone took part. The code is in [`packages/trials`](../packages/trials). A change to anything here, or to a question, a layout or a rewrite, is another experiment and needs another id. A test fails when one changes and the id does not.

**Stage: pilot.** No one has taken part. The pilot finds out whether the questions work. It cannot name a better layout, its report refuses to, and its answers are never added to those of the study that follows.

## The claim

> For short questions about small, tidy data, people give right answers more often, or less often, when the figures are shown as a table than when they are shown as a chart.

Each kind of question has its own answer. They are not added into one score, because a table may help with one kind and hurt with another.

## Who and what

| | |
|---|---|
| People | Anyone who opens the page, with at least 720 pixels of room. With less, bars lose their names, and the trial would be of that. They are not a sample of any population, and no result may be said to hold for one |
| Questions | Four kinds, below, over made-up figures of 5 to 12 rows |
| Fixed layout | The chart: bars, or a line for months |
| Other layout | A table of the same figures, made by the rewrite `chart-to-table` |
| Measure | Right answers |
| Unit | The person. For each: the share right with the table, less the share right with the chart |
| Smallest gain worth finding | 10 more right in every hundred |
| Also recorded, and never used to name a winner | Time in view, time in all, how sure they were, whether they opened the data under a chart, and how wide the page was |

Time is second because it is easy to misread: a quick wrong answer is not a good one, and someone who looks away may be thinking.

## The questions

The answer is worked out from the rows before any layout is made. A question whose answer is too close to call is thrown away and made again. That is decided from the rows alone, before anyone is assigned a layout. So the result holds for questions with a clear answer, and not for close ones.

| Kind | Question | Right answer | Thrown away when |
|---|---|---|---|
| Find | Which shop had the second most sales? | The row with the second largest figure, of 8 | Two share the first place, the first leads by less than 4% or more than 15%, or the second leads the third by less than 4% of the first |
| Compare | In which shop did sales change the most, up or down, from spring to autumn? | The row with the largest difference, whatever its sign, of 7 | Two share it, or it leads the next by less than 20% of itself |
| Trend | In which month did sales fall the most from the month before? | The later month of the two, of the 12 in one year. January has no month before it, and is not offered | There is no fall, two share it, or it leads the next by less than 20% of itself |
| Share | About what share of all sales came from Oak? | The nearest of 10, 20, 30, 40 and 50%. The whole is the sum of the 5 rows | The true share is more than 2 points from the nearest |

No figure is missing, zero or below zero. Each question has one right answer. "I can't tell" is always offered.

## How it is run

1. Eight questions a round: each kind once as a chart and once as a table. The order is drawn at random, from a seed made of the experiment's id, the person's random name and the round. Who sees what is settled before the first question.
2. No one is asked the same question twice.
3. The question is read first. The figures appear when the person asks for them, and the clock starts when they are on the screen. It stops while the page is out of view.
4. Two minutes for each, with a word when 30 seconds are left. Running out, giving up and leaving all count as not right, for either layout. A layout that fails to draw is left out, and counted as left out.
5. A question that was opened is never shown again, in another tab or after a reload. The first answer stands.
6. Right and wrong are shown only at the end of a round.

## How it is read

- Four comparisons share one chance in twenty of finding a difference where there is none.
- The ranges are confidence sequences, which hold however often someone looks. They rest on the number of people being large, and nothing is read before it is.
- The number of people comes from the smallest gain worth finding, 70% right with the chart, 80% power, and the assumption that how a person does with one layout says nothing about how they do with the other. If it does, fewer would do. `node packages/trials/scripts/plan.mjs` works it out, and then tests the ranges on made-up people. Its output is below.
- A pair counts when a person was shown both of its questions in one round. Pairs left half done are counted and shown. When they are more than one in twenty, no result is given: whoever left may have left because of a layout, and nobody can say what they would have done.
- First rounds are reported alone as well. People get better, and those who come back are unlike those who do not.

<!-- plan -->
Made with `node packages/trials/scripts/plan.mjs 10000`. The ± is how far chance may have moved each share.

| | |
|---|---|
| Comparisons, and the chance of a false find each may have | 4, 1.25% |
| Right answers assumed, and the smallest gain worth finding | 70.00%, 10 points |
| **People needed** for 80% power | **699** |

False finds in any of the four comparisons, where no layout is better. 10,000 runs of four times the people, looked at after every 25:

| People | Holds for every look | A common 95% interval, four comparisons, the same looks |
|---|---|---|
| Everyone right 70% of the time | 1.40% ± 0.23% | 61.17% ± 0.96% |
| Half of them strong and half weak, the same in all four kinds | 1.14% ± 0.21% | 61.40% ± 0.95% |
| Nearly everyone right, so few differences | 1.24% ± 0.22% | 60.76% ± 0.96% |
| Each with a level of their own | 1.38% ± 0.23% | 61.64% ± 0.95% |

A gain of 10 points is found by 699 people in 79.86% ± 0.79% of runs.

Made-up questions thrown away because the answer was too close to call, before one was kept: find 66.35%, compare 44.00%, trend 54.30%, share 60.25%.
<!-- /plan -->

## When it stops

- **After the pilot**, with 20 to 30 people. Look at how many could not tell, ran out of time or left, and how far answers differ within a person. Fix the questions, work out the number of people again, and begin the study under a new id.
- **The study** ends for a comparison when its range leaves out zero, or when four times the number of people have taken part. Then the answer is that no difference worth having was shown.

If no kind of question shows a difference, one fixed layout is right and choosing between them is not worth its cost. That would be a result, and it would be published like any other.

## To be decided by whoever runs it

None of this is settled, and the pilot should not begin with strangers until it is: where people come from, whether they are paid, the youngest age, the words they agree to, who looks after the files they send, and whether an ethics review is needed where you are.

## What it cannot show

- That a layout is better for real data, long tables, charts with many lines, or experts in a subject.
- That someone with a screen reader would be helped. They are not left out, and they are not told apart.
- That a file is honest. Answers stay in the browser until someone exports them. The report works out again whether each is right and refuses what the plan could not have produced, but anyone can make up a person.
