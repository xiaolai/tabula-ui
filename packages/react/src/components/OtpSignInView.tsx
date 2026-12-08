import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Alert } from "./ui/alert.tsx";
import { Button } from "./ui/button.tsx";
import { CardContent, CardDescription, CardHeader, CardTitle, ShadcnCard } from "./ui/card.tsx";
import { Input } from "./ui/input.tsx";
import { Label } from "./ui/label.tsx";

export interface OtpCodeRequestResult {
  resend_after?: number;
  expires_in?: number;
}

export interface OtpSignInViewProps {
  brand: string;
  brandIcon?: ReactNode;
  cardTitle: string;
  footerLabel: string;
  footerExtra?: ReactNode;
  emailLabel?: string;
  emailPlaceholder?: string;
  requestSubmitLabel?: string;
  verifySubmitLabel?: string;
  codeSentHint?: (email: string) => string;
  notice?: string | null;
  onRequestCode: (email: string) => Promise<void | OtpCodeRequestResult>;
  onVerifyCode: (email: string, code: string) => Promise<void>;
}

function extractRetryAfterSeconds(err: unknown): number | null {
  if (!err || typeof err !== "object") return null;
  const candidate = (err as { retryAfter?: unknown }).retryAfter;
  if (typeof candidate === "number" && Number.isFinite(candidate) && candidate > 0) {
    return Math.ceil(candidate);
  }
  return null;
}

function isRateLimitedError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const e = err as { status?: unknown; code?: unknown };
  return e.status === 429 || e.code === "rate_limited";
}

/**
 * Shared Email OTP sign-in view with brand-neutral icon/footer slots.
 */
export function OtpSignInView({
  brand,
  brandIcon,
  cardTitle,
  footerLabel,
  footerExtra,
  emailLabel = "Email address",
  emailPlaceholder = "you@example.com",
  requestSubmitLabel = "Continue with email",
  verifySubmitLabel = "Verify & Sign in",
  codeSentHint = (email) => `We sent a sign-in code to ${email}.`,
  notice,
  onRequestCode,
  onVerifyCode,
}: OtpSignInViewProps) {
  const fieldIdPrefix = useId();
  const emailInputId = `${fieldIdPrefix}-email`;
  const codeInputId = `${fieldIdPrefix}-code`;
  const emailInputRef = useRef<HTMLInputElement>(null);
  const codeInputRef = useRef<HTMLInputElement>(null);
  const [step, setStep] = useState<"email" | "code">("email");
  const prevStepRef = useRef<"email" | "code">("email");
  const [email, setEmail] = useState("");
  const [requestedEmail, setRequestedEmail] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [resending, setResending] = useState(false);
  const [resendAfterSec, setResendAfterSec] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  const requestSeqRef = useRef(0);
  const resendSeqRef = useRef(0);

  // Wave H: Move keyboard focus cleanly to the active step's input when transitioning between email and code steps
  useEffect(() => {
    if (prevStepRef.current === step) return;
    prevStepRef.current = step;
    if (step === "code") {
      codeInputRef.current?.focus();
    } else {
      emailInputRef.current?.focus();
    }
  }, [step]);

  useEffect(() => {
    if (resendAfterSec <= 0) return;
    const timer = setInterval(() => {
      setResendAfterSec((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1_000);
    return () => clearInterval(timer);
  }, [resendAfterSec > 0]);

  const formatRequestError = (err: unknown, fallback: string): string => {
    const retrySec = extractRetryAfterSeconds(err);
    if (isRateLimitedError(err) || retrySec !== null) {
      if (retrySec !== null) {
        setResendAfterSec(retrySec);
        return `Too many requests. Please wait ${retrySec}s before trying again.`;
      }
      return "Too many requests. Please wait a moment before trying again.";
    }
    return err instanceof Error ? err.message : fallback;
  };

  const handleRequestCode = async (ev: FormEvent) => {
    ev.preventDefault();
    const clean = email.trim();
    if (!clean || busy) return;
    const reqSeq = ++requestSeqRef.current;
    setBusy(true);
    setError(null);
    try {
      const accepted = await onRequestCode(clean);
      if (requestSeqRef.current !== reqSeq) return;
      const nextCooldown =
        accepted && typeof accepted.resend_after === "number" && accepted.resend_after > 0
          ? Math.ceil(accepted.resend_after)
          : 0;
      setRequestedEmail(clean);
      setResendAfterSec(nextCooldown);
      setHint(codeSentHint(clean));
      setStep("code");
    } catch (err) {
      if (requestSeqRef.current !== reqSeq) return;
      setError(formatRequestError(err, "Could not send code."));
    } finally {
      if (requestSeqRef.current === reqSeq) {
        setBusy(false);
      }
    }
  };

  const handleResendCode = async () => {
    const clean = (requestedEmail || email).trim();
    if (!clean || resendAfterSec > 0 || resending || busy) return;
    const resendSeq = ++resendSeqRef.current;
    setResending(true);
    setError(null);
    try {
      const accepted = await onRequestCode(clean);
      if (resendSeqRef.current !== resendSeq) return;
      const nextCooldown =
        accepted && typeof accepted.resend_after === "number" && accepted.resend_after > 0
          ? Math.ceil(accepted.resend_after)
          : 60;
      setResendAfterSec(nextCooldown);
      setHint(codeSentHint(clean));
    } catch (err) {
      if (resendSeqRef.current !== resendSeq) return;
      setError(formatRequestError(err, "Could not resend code."));
    } finally {
      if (resendSeqRef.current === resendSeq) {
        setResending(false);
      }
    }
  };

  const handleVerify = async (ev: FormEvent) => {
    ev.preventDefault();
    const cleanEmail = (requestedEmail || email).trim();
    const cleanCode = code.trim();
    if (!cleanEmail || !cleanCode || busy || resending) return;
    const reqSeq = ++requestSeqRef.current;
    setBusy(true);
    setError(null);
    try {
      await onVerifyCode(cleanEmail, cleanCode);
    } catch (err) {
      if (requestSeqRef.current !== reqSeq) return;
      setError(formatRequestError(err, "Invalid verification code."));
    } finally {
      if (requestSeqRef.current === reqSeq) {
        setBusy(false);
      }
    }
  };

  return (
    <div
      data-slot="otp-sign-in"
      className="flex min-h-dvh flex-col items-center justify-center bg-background px-4 py-10 text-foreground"
    >
      <main className="flex w-full max-w-sm flex-col gap-6">
        <div className="flex flex-col items-center gap-2 text-center">
          {brandIcon ? (
            <div className="flex size-11 items-center justify-center rounded-full border border-border bg-surface-subtle text-primary">
              {brandIcon}
            </div>
          ) : null}
          <span className="text-sm font-semibold tracking-tight text-foreground">{brand}</span>
        </div>

        <ShadcnCard>
          <CardHeader>
            <CardTitle className="text-xl">{cardTitle}</CardTitle>
            <CardDescription>
              {step === "email"
                ? "Enter your email address to receive a one-time sign-in code."
                : "Enter the verification code sent to your inbox."}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {notice ? <Alert tone="info">{notice}</Alert> : null}
            {hint ? <Alert tone="info">{hint}</Alert> : null}
            {error ? (
              <div data-testid="otp-error-alert">
                <Alert tone="destructive">{error}</Alert>
              </div>
            ) : null}

            {step === "email" ? (
              <form className="flex flex-col gap-4" onSubmit={(ev) => void handleRequestCode(ev)}>
                <div className="flex flex-col gap-2">
                  <Label htmlFor={emailInputId}>{emailLabel}</Label>
                  <Input
                    ref={emailInputRef}
                    id={emailInputId}
                    type="email"
                    value={email}
                    disabled={busy}
                    onChange={(ev) => {
                      requestSeqRef.current += 1;
                      resendSeqRef.current += 1;
                      setEmail(ev.target.value);
                    }}
                    autoComplete="email"
                    inputMode="email"
                    spellCheck={false}
                    required
                    placeholder={emailPlaceholder}
                  />
                </div>
                <Button
                  type="submit"
                  variant="primary"
                  className="w-full"
                  disabled={busy || resendAfterSec > 0}
                  aria-busy={busy}
                  data-testid="otp-request-submit"
                >
                  {busy
                    ? "Sending code..."
                    : resendAfterSec > 0
                      ? `Try again in ${resendAfterSec}s`
                      : requestSubmitLabel}
                </Button>
              </form>
            ) : (
              <form className="flex flex-col gap-4" onSubmit={(ev) => void handleVerify(ev)}>
                <div className="flex flex-col gap-2">
                  <Label htmlFor={codeInputId}>One-time verification code</Label>
                  <Input
                    ref={codeInputRef}
                    id={codeInputId}
                    type="text"
                    className="font-mono"
                    value={code}
                    onChange={(ev) => setCode(ev.target.value)}
                    autoComplete="one-time-code"
                    inputMode="numeric"
                    spellCheck={false}
                    required
                    placeholder="123456"
                  />
                </div>
                <div className="flex flex-col gap-2">
                  <Button
                    type="submit"
                    variant="primary"
                    className="w-full"
                    disabled={busy || resending}
                    aria-busy={busy}
                  >
                    {busy ? "Verifying..." : verifySubmitLabel}
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    className="w-full"
                    disabled={resending || busy || resendAfterSec > 0}
                    aria-busy={resending}
                    data-testid="otp-resend-button"
                    onClick={() => void handleResendCode()}
                  >
                    {resending
                      ? "Resending..."
                      : resendAfterSec > 0
                        ? `Resend code in ${resendAfterSec}s`
                        : "Resend code"}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    className="w-full"
                    onClick={() => {
                      requestSeqRef.current += 1;
                      resendSeqRef.current += 1;
                      setBusy(false);
                      setResending(false);
                      setRequestedEmail("");
                      setStep("email");
                      setCode("");
                      setError(null);
                      setHint(null);
                    }}
                  >
                    Change email
                  </Button>
                </div>
              </form>
            )}
          </CardContent>
        </ShadcnCard>

        <footer className="flex flex-col items-center gap-1.5 text-center text-xs text-muted-foreground">
          <span>{footerLabel}</span>
          {footerExtra}
        </footer>
      </main>
    </div>
  );
}
