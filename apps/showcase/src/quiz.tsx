/**
 * A host-registered component (PRD §7 lists Quiz as P1). It shows how a product extends the
 * catalog with the public API: a schema the engine validates, a renderer that only sees resolved
 * props and surface-local state, and a plain-text fallback.
 */
import { s, type CatalogEntry, type ComponentRenderProps } from "@parergon/react";

interface QuizProps {
  readonly question: string;
  readonly options: readonly string[];
  readonly answer: number;
  readonly explanation: string;
}

function Quiz({ props, state, idPrefix, node }: ComponentRenderProps<QuizProps>) {
  const key = `quiz:${node.id}`;
  const picked = state.get(key);
  const chosen = typeof picked === "number" ? picked : undefined;
  const correct = chosen === props.answer;
  return (
    <fieldset className="quiz" data-answered={chosen !== undefined || undefined}>
      <legend className="quiz-q">{props.question}</legend>
      <div className="quiz-options">
        {props.options.map((option, i) => (
          <label key={i} className="quiz-option" data-state={chosen === undefined ? undefined : i === props.answer ? "right" : i === chosen ? "wrong" : undefined}>
            <input type="radio" name={`${idPrefix}-quiz`} checked={chosen === i} onChange={() => state.set(key, i)} />
            <span>{option}</span>
          </label>
        ))}
      </div>
      <p className="quiz-feedback" role="status" data-correct={chosen === undefined ? undefined : correct}>
        {chosen === undefined ? "" : (
          <>
            <strong>{correct ? "Correct." : "Not quite."}</strong> {props.explanation}
          </>
        )}
      </p>
    </fieldset>
  );
}

export const quizEntry: CatalogEntry<QuizProps> = {
  definition: {
    type: "Quiz",
    role: "interactive",
    props: s.object({ question: s.string(), options: s.array(s.string()), answer: s.number(), explanation: s.string() }),
    a11y: { nameProp: "question" },
  },
  component: Quiz,
  fallbackText: (p) => `${p.question} ${p.options.map((o, i) => `${i + 1}. ${o}`).join(" ")}`,
};
