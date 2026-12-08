import { useEffect, useRef, useState } from "react";
import { ArrowUp } from "lucide-react";
import { shouldIgnoreEnterForIme } from "../../lib/composer.ts";
import { stripBidiOverrides } from "../../lib/sanitize.ts";
import { Button } from "../ui/button.tsx";
import { Alert } from "../ui/alert.tsx";
import { IconButton } from "../ui/icon-button.tsx";
import { Input } from "../ui/input.tsx";
import { Surface } from "../ui/surface.tsx";

export interface QuestionOptionItem {
  label: string;
  description?: string | null;
}

export interface QuestionCardItem {
  id: string;
  text: string;
  options: readonly QuestionOptionItem[];
  choices_only?: boolean;
  status: "open" | "answered" | "expired" | string;
  answer?: string | null;
}

export interface QuestionCardProps {
  question: QuestionCardItem;
  onSubmit: (payload: { option?: number; text?: string }) => Promise<void> | void;
}

export function QuestionCard({ question, onSubmit }: QuestionCardProps) {
  const [freeText, setFreeText] = useState("");
  const [busy, setBusy] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submittingRef = useRef(false);
  const composingRef = useRef(false);
  const compositionEndAtRef = useRef(0);
  const activeQuestionIdRef = useRef(question.id);
  const requestSeqRef = useRef(0);
  activeQuestionIdRef.current = question.id;

  // P1-11 & Wave J: Invalidate in-flight submissions and reset draft & latch when question identity changes
  useEffect(() => {
    requestSeqRef.current += 1;
    submittingRef.current = false;
    setSubmitted(false);
    setBusy(false);
    setError(null);
    setFreeText("");
  }, [question.id]);

  // Reset latch & error when question status transitions
  useEffect(() => {
    requestSeqRef.current += 1;
    submittingRef.current = false;
    setSubmitted(false);
    setBusy(false);
    setError(null);
  }, [question.status]);

  const isLocked = busy || submitted;

  const submit = async (payload: { option?: number; text?: string }) => {
    if (submittingRef.current || submitted) return;
    const targetQuestionId = question.id;
    const reqSeq = ++requestSeqRef.current;
    submittingRef.current = true;
    setBusy(true);
    setError(null);
    try {
      await onSubmit(payload);
      // Wave J: Ignore late completion if question switched or reset while request was in flight
      if (activeQuestionIdRef.current !== targetQuestionId || requestSeqRef.current !== reqSeq) {
        return;
      }
      setSubmitted(true);
      if (payload.text) setFreeText("");
    } catch (err) {
      if (activeQuestionIdRef.current !== targetQuestionId || requestSeqRef.current !== reqSeq) {
        return;
      }
      submittingRef.current = false;
      setError(err instanceof Error ? err.message : "Failed to submit answer");
    } finally {
      if (activeQuestionIdRef.current === targetQuestionId && requestSeqRef.current === reqSeq) {
        setBusy(false);
      }
    }
  };

  const safeQuestionText = stripBidiOverrides(question.text);
  const safeAnswer = question.answer ? stripBidiOverrides(question.answer) : "";

  if (question.status !== "open") {
    const statusText =
      question.status === "answered"
        ? `Answered: ${safeAnswer}`
        : question.status === "expired"
          ? "Expired"
          : question.status === "canceled" || question.status === "cancelled"
            ? "Canceled"
            : stripBidiOverrides(String(question.status));
    return (
      <div
        data-slot="question-card"
        className="flex min-w-0 max-w-full flex-wrap items-baseline justify-between gap-2 rounded-[var(--radius-surface)] bg-surface-subtle px-3.5 py-2.5 text-xs text-muted-foreground"
        data-testid="question-card"
      >
        <span className="tb-bidi-plaintext min-w-0 break-words font-medium text-foreground">{safeQuestionText}</span>
        <span className="tb-bidi-plaintext min-w-0 break-words">{statusText}</span>
      </div>
    );
  }

  return (
    <Surface
      tone="card"
      radius="surface"
      padding="md"
      data-slot="question-card"
      className="min-w-0 max-w-full shadow-[var(--shadow-card)]"
      data-testid="question-card"
    >
      <div className="flex flex-col gap-3">
        <strong className="tb-bidi-plaintext min-w-0 break-words text-sm font-medium">{safeQuestionText}</strong>
        {question.options.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            {question.options.map((opt, idx) => {
              const safeLabel = stripBidiOverrides(opt.label);
              const safeDescription = opt.description ? stripBidiOverrides(opt.description) : undefined;
              return (
                <Button
                  key={`${idx}-${safeLabel}`}
                  size="sm"
                  variant="chip"
                  disabled={isLocked}
                  title={safeDescription}
                  onClick={() => void submit({ option: idx })}
                >
                  <span className="tb-bidi-plaintext">{safeLabel}</span>
                </Button>
              );
            })}
          </div>
        ) : null}
        {!question.choices_only ? (
          <Input
            type="text"
            shape="pill"
            inputSize="lg"
            value={freeText}
            onChange={(ev) => setFreeText(ev.target.value)}
            onCompositionStart={() => {
              composingRef.current = true;
            }}
            onCompositionEnd={() => {
              composingRef.current = false;
              compositionEndAtRef.current = Date.now();
            }}
            onKeyDown={(ev) => {
              const imeBlocked = shouldIgnoreEnterForIme({
                isComposing: Boolean(ev.nativeEvent.isComposing),
                composing: composingRef.current,
                keyCode: ev.keyCode,
                now: Date.now(),
                compositionEndAt: compositionEndAtRef.current,
              });
              if (ev.key === "Enter" && !ev.shiftKey && !imeBlocked && freeText.trim() && !isLocked) {
                ev.preventDefault();
                void submit({ text: freeText.trim() });
              }
            }}
            placeholder="Type your answer..."
            aria-label="Answer text"
            className="bg-surface-subtle/70 ps-4 pe-1 focus-within:bg-card"
            trailingAddon={
              <IconButton
                size="md"
                variant="filled"
                disabled={isLocked || !freeText.trim()}
                ariaLabel="Submit answer"
                tooltip="Submit answer"
                onClick={() => void submit({ text: freeText.trim() })}
              >
                <ArrowUp aria-hidden="true" />
              </IconButton>
            }
          />
        ) : null}
        {error ? <Alert tone="destructive">{error}</Alert> : null}
        <p className="m-0 text-micro text-muted-foreground" data-testid="question-expiry-hint">
          Unanswered questions expire after 10 minutes.
        </p>
      </div>
    </Surface>
  );
}
