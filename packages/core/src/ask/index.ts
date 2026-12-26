/**
 * From a question to an answer. Your model says what is wanted, in a small ask with no figure in it. The figures, the
 * sentence and the interface are worked out from the data here, the same way every time.
 */
export type { Ask, Calc, Condition, End, Figure, Having, How, Stop, Want } from "./ask.js";
export { checkAsk, sayProblem, sayStop, type AskProblem, type Checked, type CheckOptions } from "./check.js";
export { answerIn, ASK_SCHEMA, cameToNothing, createDesk, keepAsk, keyOf, openAnswer, resultOf, type Desk, type DeskAnswer, type DeskOptions, type LoadAnswer, type OpenAnswer, type OpenTurn } from "./desk.js";
export { drawAnswer, type Drawn } from "./draw.js";
export { mentions, type Mention, type MentionOptions } from "./read.js";
export { ASK_RULES, askPrompt, type Earlier } from "./rules.js";
export { run, type Found, type Item, type Result } from "./run.js";
export { sayAnswer } from "./say.js";
export { sheetsOf, type Adds, type Column, type Fact, type Measures, type Role, type Sheet, type Sheets } from "./sheet.js";
export type { Choice } from "./choices.js";
export { firstSteps, nextSteps, partsOfAsk, type Part, type Step } from "./steps.js";
export { type Term, type Terms } from "./terms.js";
export { createTalk, type Talk, type TalkOptions, type Turn, type TurnMessage } from "./talk.js";
