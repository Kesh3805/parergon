/**
 * Reads `$x$` and `$$` blocks. Ported from the syntax half of micromark-extension-math 3.1.0 (MIT, see NOTICE), whose
 * other half, an HTML writer not used here, brings a KaTeX with a known vulnerability (GHSA-238p-pmpm-9mq7) into every app.
 */
import { mathFromMarkdown } from "mdast-util-math";
import { factorySpace } from "micromark-factory-space";
import { markdownLineEnding } from "micromark-util-character";
import type { Code, Construct, Effects, Event, Extension, State, Token, TokenizeContext } from "micromark-util-types";
import type { Processor } from "unified";

declare module "micromark-util-types" {
  interface TokenTypeMap {
    mathFlow: "mathFlow";
    mathFlowFence: "mathFlowFence";
    mathFlowFenceMeta: "mathFlowFenceMeta";
    mathFlowFenceSequence: "mathFlowFenceSequence";
    mathFlowValue: "mathFlowValue";
    mathText: "mathText";
    mathTextData: "mathTextData";
    mathTextPadding: "mathTextPadding";
    mathTextSequence: "mathTextSequence";
  }
}

const DOLLAR = 36;
const SPACE = 32;

/** One line ending, as a token of its own. */
function lineEnding(effects: Effects, code: Code): void {
  effects.enter("lineEnding");
  effects.consume(code);
  effects.exit("lineEnding");
}

/** `$x$`, closed by as many dollars as opened it. */
const mathText: Construct = {
  name: "mathText",
  // After a dollar only when that one is escaped: any other has been read already.
  previous(code) {
    return code !== DOLLAR || this.events[this.events.length - 1]![1].type === "characterEscape";
  },
  resolve: resolveMathText,
  tokenize(effects, ok, nok) {
    let sizeOpen = 0;
    let size = 0;
    let token: Token;

    const start: State = (code) => {
      effects.enter("mathText");
      effects.enter("mathTextSequence");
      return sequenceOpen(code);
    };
    const sequenceOpen: State = (code) => {
      if (code === DOLLAR) {
        effects.consume(code);
        sizeOpen++;
        return sequenceOpen;
      }
      effects.exit("mathTextSequence");
      return between(code);
    };
    const between: State = (code) => {
      if (code === null) return nok(code);
      if (code === DOLLAR) {
        token = effects.enter("mathTextSequence");
        size = 0;
        return sequenceClose(code);
      }
      if (code === SPACE) {
        effects.enter("space");
        effects.consume(code);
        effects.exit("space");
        return between;
      }
      if (markdownLineEnding(code)) {
        lineEnding(effects, code);
        return between;
      }
      effects.enter("mathTextData");
      return data(code);
    };
    const data: State = (code) => {
      if (code === null || code === SPACE || code === DOLLAR || markdownLineEnding(code)) {
        effects.exit("mathTextData");
        return between(code);
      }
      effects.consume(code);
      return data;
    };
    const sequenceClose: State = (code) => {
      if (code === DOLLAR) {
        effects.consume(code);
        size++;
        return sequenceClose;
      }
      if (size === sizeOpen) {
        effects.exit("mathTextSequence");
        effects.exit("mathText");
        return ok(code);
      }
      // Too many or too few to close it: part of the formula.
      token.type = "mathTextData";
      return data(code);
    };
    return start;
  },
};

/** Takes one space of padding off each side, and joins what is left into one piece for each line. */
function resolveMathText(events: Event[]): Event[] {
  const type = (i: number) => events[i]![1].type;
  const blank = (i: number) => type(i) === "lineEnding" || type(i) === "space";
  let last = events.length - 4;
  let first = 3;
  if (blank(first) && blank(last)) {
    for (let i = first + 1; i < last; i++) {
      if (type(i) !== "mathTextData") continue;
      events[last]![1].type = "mathTextPadding";
      events[first]![1].type = "mathTextPadding";
      first += 2;
      last -= 2;
      break;
    }
  }
  let enter: number | undefined;
  last++;
  for (let i = first; i <= last; i++) {
    if (enter === undefined) {
      if (i !== last && type(i) !== "lineEnding") enter = i;
    } else if (i === last || type(i) === "lineEnding") {
      events[enter]![1].type = "mathTextData";
      if (i !== enter + 2) {
        events[enter]![1].end = events[i - 1]![1].end;
        events.splice(enter + 2, i - enter - 2);
        last -= i - enter - 2;
        i = enter + 2;
      }
      enter = undefined;
    }
  }
  return events;
}

/** On to the next line, unless that line only continues a paragraph round the block. */
const nextLine: Construct = {
  partial: true,
  tokenize(effects, ok, nok) {
    const lineStart: State = (code) => (this.parser.lazy[this.now().line] ? nok(code) : ok(code));
    return (code) => {
      if (code === null) return ok(code);
      lineEnding(effects, code);
      return lineStart;
    };
  },
};

/** A block between two lines of `$$` or more. */
const mathFlow: Construct = {
  name: "mathFlow",
  concrete: true,
  tokenize(this: TokenizeContext, effects, ok, nok) {
    const { parser } = this;
    const tail = this.events[this.events.length - 1];
    const indent = tail && tail[1].type === "linePrefix" ? tail[2].sliceSerialize(tail[1], true).length : 0;
    let sizeOpen = 0;

    const start: State = (code) => {
      effects.enter("mathFlow");
      effects.enter("mathFlowFence");
      effects.enter("mathFlowFenceSequence");
      return sequenceOpen(code);
    };
    const sequenceOpen: State = (code) => {
      if (code === DOLLAR) {
        effects.consume(code);
        sizeOpen++;
        return sequenceOpen;
      }
      if (sizeOpen < 2) return nok(code);
      effects.exit("mathFlowFenceSequence");
      return factorySpace(effects, metaBefore, "whitespace")(code);
    };
    const metaBefore: State = (code) => {
      if (code === null || markdownLineEnding(code)) return metaAfter(code);
      effects.enter("mathFlowFenceMeta");
      effects.enter("chunkString", { contentType: "string" });
      return meta(code);
    };
    const meta: State = (code) => {
      if (code === null || markdownLineEnding(code)) {
        effects.exit("chunkString");
        effects.exit("mathFlowFenceMeta");
        return metaAfter(code);
      }
      if (code === DOLLAR) return nok(code);
      effects.consume(code);
      return meta;
    };
    const metaAfter: State = (code) => {
      effects.exit("mathFlowFence");
      return this.interrupt ? ok(code) : effects.attempt(nextLine, lineStart, after)(code);
    };
    const lineStart: State = (code) => effects.attempt(closingFence, after, contentStart)(code);
    const contentStart: State = (code) => (indent ? factorySpace(effects, contentBefore, "linePrefix", indent + 1) : contentBefore)(code);
    const contentBefore: State = (code) => {
      if (code === null) return after(code);
      if (markdownLineEnding(code)) return effects.attempt(nextLine, lineStart, after)(code);
      effects.enter("mathFlowValue");
      return content(code);
    };
    const content: State = (code) => {
      if (code === null || markdownLineEnding(code)) {
        effects.exit("mathFlowValue");
        return contentBefore(code);
      }
      effects.consume(code);
      return content;
    };
    const after: State = (code) => {
      effects.exit("mathFlow");
      return ok(code);
    };

    const closingFence: Construct = {
      partial: true,
      tokenize(effects, ok, nok) {
        let size = 0;
        const before: State = (code) => {
          effects.enter("mathFlowFence");
          effects.enter("mathFlowFenceSequence");
          return sequence(code);
        };
        const sequence: State = (code) => {
          if (code === DOLLAR) {
            size++;
            effects.consume(code);
            return sequence;
          }
          if (size < sizeOpen) return nok(code);
          effects.exit("mathFlowFenceSequence");
          return factorySpace(effects, end, "whitespace")(code);
        };
        const end: State = (code) => {
          if (code !== null && !markdownLineEnding(code)) return nok(code);
          effects.exit("mathFlowFence");
          return ok(code);
        };
        return factorySpace(effects, before, "linePrefix", parser.constructs.disable.null?.includes("codeIndented") ? undefined : 4);
      },
    };
    return start;
  },
};

const syntax: Extension = { flow: { [DOLLAR]: mathFlow }, text: { [DOLLAR]: mathText } };

/** A unified plugin, for after remark-parse. */
export function readMath(this: Processor): void {
  const data = this.data() as { micromarkExtensions?: unknown[]; fromMarkdownExtensions?: unknown[] };
  (data.micromarkExtensions ??= []).push(syntax);
  (data.fromMarkdownExtensions ??= []).push(mathFromMarkdown());
}
