import { useEffect, useId, useMemo, useRef, useState } from "react";
import { ChevronDown, ChevronRight, Clock, ShieldAlert } from "lucide-react";
import { safeJsonPreview, stripBidiOverrides } from "../../lib/sanitize.ts";
import { cn } from "../../lib/utils.ts";
import { useTabulaMessages } from "../../provider/TabulaProvider.tsx";
import { CopyButton } from "../CopyButton.tsx";
import { Alert } from "../ui/alert.tsx";
import { Badge } from "../ui/badge.tsx";
import { Button } from "../ui/button.tsx";
import { Surface } from "../ui/surface.tsx";

export type ApprovalRiskLevel = "none" | "low" | "medium" | "high" | "critical" | "unknown";
export type ApprovalFindingSeverity = "critical" | "high" | "medium" | "low" | "info";

export interface ApprovalFindingItem {
  severity?: ApprovalFindingSeverity | string | null;
  title: string;
  file?: string | null;
}

export interface ApprovalAuditItem {
  name: string;
  description?: string | null;
  sourceUrl?: string | null;
  commit?: string | null;
  riskLevel?: ApprovalRiskLevel | string | null;
  scanComplete?: boolean;
  findings?: readonly ApprovalFindingItem[];
  omittedCount?: number;
  replacesExisting?: boolean;
  allowedByPolicy: boolean;
}

export interface ApprovalCardItem {
  id: string;
  actionName: string;
  category?: "tool" | "package" | string;
  title?: string;
  status: "pending" | "approved" | "denied" | "expired" | string;
  args: unknown;
  argsOmitted?: Record<string, number> | undefined;
  argsComplete?: boolean | undefined;
  audit?: ApprovalAuditItem | null | undefined;
  requiresAudit?: boolean | undefined;
  expiresAt?: string | null | undefined;
}

export interface ApprovalCardProps {
  id?: string | undefined;
  approval: ApprovalCardItem;
  onDecide: (decision: "approve" | "deny") => Promise<void> | void;
  nowProvider?: (() => number) | undefined;
  approveLabel?: string;
  denyLabel?: string;
  detailsLabel?: string;
  className?: string;
}

const SEVERITY_RANK = new Map<string, number>([
  ["critical", 0],
  ["high", 1],
  ["medium", 2],
  ["low", 3],
  ["info", 4],
]);

const TOP_FINDINGS_COUNT = 5;
export const MAX_APPROVAL_FINDINGS = 40;
const MAX_SORTABLE_FINDINGS = 5000;

/** Formats remaining milliseconds until `expiresAt` into compact text (`"4m"`, `"<1m"`, `"Expired"`).
 * Fails closed (`expired: true`) when `expiresAt` is present (including empty/whitespace-only) and cannot be parsed. */
export function formatApprovalTimeRemaining(
  expiresAt: string | null | undefined,
  nowMs: number = Date.now(),
  expiredLabel = "Expired",
): { label: string; expired: boolean } | null {
  if (expiresAt === null || expiresAt === undefined) return null;
  const trimmed = String(expiresAt).trim();
  if (!trimmed) {
    return { label: expiredLabel, expired: true };
  }
  const targetMs = Date.parse(trimmed);
  if (!Number.isFinite(targetMs) || !Number.isFinite(nowMs)) {
    return { label: expiredLabel, expired: true };
  }
  const diffMs = targetMs - nowMs;
  if (diffMs <= 0) {
    return { label: expiredLabel, expired: true };
  }
  const mins = Math.ceil(diffMs / 60_000);
  if (diffMs < 60_000) {
    return { label: "<1m", expired: false };
  }
  if (mins < 60) {
    return { label: `${mins}m`, expired: false };
  }
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  return { label: rem > 0 ? `${hrs}h ${rem}m` : `${hrs}h`, expired: false };
}

function extractSourceHost(sourceUrl: string | null | undefined): string {
  const clean = typeof sourceUrl === "string" ? stripBidiOverrides(sourceUrl).trim() : "";
  if (!clean) return "Unknown source";
  try {
    const parsed = new URL(clean);
    if ((parsed.protocol === "http:" || parsed.protocol === "https:") && parsed.host) {
      return stripBidiOverrides(parsed.host);
    }
    return "Unverified source";
  } catch {
    return "Unverified source";
  }
}

function sanitizeSourceTooltip(sourceUrl: string | null | undefined): string | undefined {
  const clean = typeof sourceUrl === "string" ? stripBidiOverrides(sourceUrl).trim() : "";
  if (!clean) return undefined;
  try {
    const parsed = new URL(clean);
    if ((parsed.protocol === "http:" || parsed.protocol === "https:") && parsed.host) {
      parsed.username = "";
      parsed.password = "";
      parsed.search = "";
      parsed.hash = "";
      return stripBidiOverrides(`${parsed.origin}${parsed.pathname}`);
    }
    return undefined;
  } catch {
    return undefined;
  }
}

function normalizeSeverity(raw: unknown): string {
  const clean = stripBidiOverrides(String(raw ?? "")).trim().toLowerCase();
  return clean || "info";
}

function RiskSeal({ level }: { level: string | null | undefined }) {
  const stripped = typeof level === "string" ? stripBidiOverrides(level).trim() : "";
  const normalized = stripped ? stripped.toLowerCase() : "unknown";
  const label = `Risk: ${normalized}`;

  if (normalized === "critical") {
    return (
      <Badge variant="destructive" className="tb-bidi-plaintext" data-testid="approval-risk-seal" data-risk-level="critical">
        {label}
      </Badge>
    );
  }
  if (normalized === "high") {
    return (
      <Badge variant="warn" className="tb-bidi-plaintext" data-testid="approval-risk-seal" data-risk-level="high">
        {label}
      </Badge>
    );
  }
  if (normalized === "medium") {
    return (
      <Badge variant="warn" className="tb-bidi-plaintext" data-testid="approval-risk-seal" data-risk-level="medium">
        {label}
      </Badge>
    );
  }
  // P1-05: Distinct styling for `unknown` vs `low` / `none` so an unverified scan never reads as safe.
  if (normalized === "unknown") {
    return (
      <Badge
        variant="warn"
        className="tb-bidi-plaintext border border-dashed border-warn"
        data-testid="approval-risk-seal"
        data-risk-level="unknown"
      >
        {label}
      </Badge>
    );
  }
  if (normalized === "none" || normalized === "low") {
    return (
      <Badge variant="ok" className="tb-bidi-plaintext" data-testid="approval-risk-seal" data-risk-level={normalized}>
        {label}
      </Badge>
    );
  }
  return (
    <Badge variant="outline" className="tb-bidi-plaintext" data-testid="approval-risk-seal" data-risk-level={normalized}>
      {label}
    </Badge>
  );
}

/**
 * Generic fail-closed approval card (P1-05):
 * - Neutral camelCase view-model (zero domain/wire-schema coupling)
 * - Caps findings at 40 BEFORE sorting and updates omittedCount accurately
 * - Coerces missing/null severities safely
 * - Synchronous submittingRef double-submit guard + inline error Alert
 * - Bounded try/catch JSON preview with bidi stripping + unicode-bidi: plaintext
 * - role="group" + aria-labelledby + aria-live status announcements
 */
export function ApprovalCard({
  id,
  approval,
  onDecide,
  nowProvider,
  approveLabel,
  denyLabel,
  detailsLabel,
  className,
}: ApprovalCardProps) {
  const messages = useTabulaMessages();
  const headingId = useId();
  const [busy, setBusy] = useState(false);
  const submittingRef = useRef(false);
  const activeApprovalIdRef = useRef(approval.id);
  const requestSeqRef = useRef(0);
  const [submittedDecision, setSubmittedDecision] = useState<"approve" | "deny" | null>(null);
  const [decisionError, setDecisionError] = useState<string | null>(null);
  const [showAllFindings, setShowAllFindings] = useState(false);
  const [techDetailsOpen, setTechDetailsOpen] = useState(false);
  // Wave G: Avoid calling Date.now() during initial render/SSR to prevent hydration mismatch across minute/expiry boundaries.
  const [nowMs, setNowMs] = useState<number | null>(() => (nowProvider ? nowProvider() : null));

  // P1-11 & Wave D: Reset latched local decision and invalidate any in-flight request when approval.id or status changes
  useEffect(() => {
    activeApprovalIdRef.current = approval.id;
    requestSeqRef.current += 1;
    submittingRef.current = false;
    setSubmittedDecision(null);
    setBusy(false);
    setDecisionError(null);
  }, [approval.id, approval.status]);

  useEffect(() => {
    if (approval.status !== "pending" || approval.expiresAt === null || approval.expiresAt === undefined) return;
    const tick = () => setNowMs(nowProvider ? nowProvider() : Date.now());
    tick();
    const timer = setInterval(tick, 15_000);
    return () => clearInterval(timer);
  }, [approval.status, approval.expiresAt, nowProvider]);

  const hasExpiry = approval.status === "pending" && approval.expiresAt !== null && approval.expiresAt !== undefined;
  const countdown = useMemo(() => {
    if (!hasExpiry) return null;
    if (nowMs === null) {
      // Deterministic fail-closed check for empty/malformed expiresAt without touching wall clock during SSR
      const trimmed = String(approval.expiresAt).trim();
      if (!trimmed || !Number.isFinite(Date.parse(trimmed))) {
        return { label: messages.expired, expired: true };
      }
      return null;
    }
    return formatApprovalTimeRemaining(approval.expiresAt, nowMs, messages.expired);
  }, [hasExpiry, approval.expiresAt, nowMs, messages.expired]);
  const awaitingClockHydration = hasExpiry && nowMs === null;
  const locallyExpired = Boolean(countdown?.expired);

  const audit = approval.audit ?? null;
  const requiresAudit = Boolean(approval.requiresAudit || approval.category === "package" || audit);

  // P1-05, Stage 4 A2 & Wave M: Sort findings by severity BEFORE capping at MAX_APPROVAL_FINDINGS
  // (bounding absurdly huge arrays at MAX_SORTABLE_FINDINGS) and fail closed if findings exceed MAX_SORTABLE_FINDINGS.
  const { sortedFindings, totalOmittedFindings, findingsSortCapped } = useMemo(() => {
    const raw = Array.isArray(audit?.findings) ? audit.findings : [];
    const sortCapped = raw.length > MAX_SORTABLE_FINDINGS;
    const scanPool = sortCapped ? raw.slice(0, MAX_SORTABLE_FINDINGS) : raw;
    const sortedAll = [...scanPool].sort((a, b) => {
      const rankA = SEVERITY_RANK.get(normalizeSeverity(a.severity)) ?? 99;
      const rankB = SEVERITY_RANK.get(normalizeSeverity(b.severity)) ?? 99;
      return rankA - rankB;
    });
    const bounded = sortedAll.slice(0, MAX_APPROVAL_FINDINGS);
    const clientDropped = Math.max(0, raw.length - bounded.length);
    const serverOmitted =
      typeof audit?.omittedCount === "number" && audit.omittedCount > 0 ? audit.omittedCount : 0;
    return {
      sortedFindings: bounded,
      totalOmittedFindings: serverOmitted + clientDropped,
      findingsSortCapped: sortCapped,
    };
  }, [audit]);

  const visibleFindings = showAllFindings
    ? sortedFindings
    : sortedFindings.slice(0, TOP_FINDINGS_COUNT);
  const hiddenFindingsCount = Math.max(0, sortedFindings.length - TOP_FINDINGS_COUNT);

  const omittedEntries = useMemo(
    () =>
      Object.entries(approval.argsOmitted ?? {}).filter(
        ([, count]) => typeof count === "number" && count > 0,
      ),
    [approval.argsOmitted],
  );

  // Wave L, M & O P0-1: Compute bounded, cycle-safe, bidi-checked technical details preview directly on render
  // (avoiding stale ref-only memoization if `approval.args` is mutated in place) so truncation, depth/cycle omission,
  // extra Date/Array properties, serialization errors, or hidden bidi controls fail closed.
  const argsPreview = approval.args !== undefined ? safeJsonPreview(approval.args) : null;
  const renderedArgsSnapshot = argsPreview ? argsPreview.text : null;

  // Fail-closed policy (Wave I, J, K, L & M):
  // - When an audit is required, Allow is disabled unless audit exists, allowedByPolicy === true, scanComplete === true, and findings were not dropped past MAX_SORTABLE_FINDINGS.
  // - When arguments are truncated/incomplete/cyclic/max-depth/errored/bidi-stripped, Allow fails closed so operators never blindly approve hidden payloads.
  const allowBlockedByIncompleteScan = requiresAudit && Boolean(audit) && audit?.scanComplete !== true;
  const allowBlockedByLocalPreview = Boolean(
    argsPreview && (argsPreview.truncated || argsPreview.error || argsPreview.bidiStripped),
  );
  const allowBlockedByIncompleteArgs =
    approval.argsComplete === false || omittedEntries.length > 0 || allowBlockedByLocalPreview;
  const allowBlockedByPolicy =
    requiresAudit &&
    (!audit || audit.allowedByPolicy !== true || allowBlockedByIncompleteScan || findingsSortCapped);
  const isLatched = submittedDecision !== null;
  const canAllow =
    !busy &&
    !isLatched &&
    !awaitingClockHydration &&
    !locallyExpired &&
    !allowBlockedByPolicy &&
    !allowBlockedByIncompleteArgs;
  const canDeny = !busy && !isLatched;

  const decide = async (decision: "approve" | "deny") => {
    if (submittingRef.current || submittedDecision !== null) return;
    if (decision === "approve") {
      if (!canAllow) return;
      // Final closeout P0-1: Re-validate live status, args snapshot equality, omission flags,
      // and security audit invariants synchronously at click time so any in-place mutation between
      // the last render and clicking Allow fails closed before `onDecide("approve")`.
      if (approval.status !== "pending") {
        setDecisionError("Approval blocked: approval status is no longer pending.");
        return;
      }
      const liveHasOmittedArgs = Object.entries(approval.argsOmitted ?? {}).some(
        ([, count]) => typeof count === "number" && count > 0,
      );
      if (approval.argsComplete === false || liveHasOmittedArgs) {
        setDecisionError("Approval blocked: arguments are incomplete.");
        return;
      }
      if (approval.args !== undefined) {
        const livePreview = safeJsonPreview(approval.args);
        if (
          livePreview.truncated ||
          livePreview.error ||
          livePreview.bidiStripped ||
          livePreview.text !== renderedArgsSnapshot
        ) {
          setDecisionError("Approval blocked: arguments changed or cannot be safely previewed.");
          return;
        }
      } else if (renderedArgsSnapshot !== null) {
        setDecisionError("Approval blocked: arguments changed since last render.");
        return;
      }
      const liveAudit = approval.audit ?? null;
      const liveRequiresAudit = Boolean(
        approval.requiresAudit || approval.category === "package" || liveAudit,
      );
      if (liveRequiresAudit) {
        const liveFindingsCount = Array.isArray(liveAudit?.findings) ? liveAudit.findings.length : 0;
        if (
          !liveAudit ||
          liveAudit.allowedByPolicy !== true ||
          liveAudit.scanComplete !== true ||
          liveFindingsCount > MAX_SORTABLE_FINDINGS
        ) {
          setDecisionError("Approval blocked: security audit policy or scan state changed.");
          return;
        }
      }
      // Re-check expiry synchronously at submission time so approvals never fire after deadline between 15s ticks
      if (approval.expiresAt !== null && approval.expiresAt !== undefined) {
        const liveNow = nowProvider ? nowProvider() : Date.now();
        const liveCountdown = formatApprovalTimeRemaining(approval.expiresAt, liveNow, messages.expired);
        if (liveCountdown?.expired) {
          setNowMs(liveNow);
          setDecisionError(messages.expired);
          return;
        }
      }
    }
    if (decision === "deny" && !canDeny) return;
    const targetApprovalId = approval.id;
    const reqSeq = ++requestSeqRef.current;
    submittingRef.current = true;
    setBusy(true);
    setDecisionError(null);
    try {
      await onDecide(decision);
      // Wave D: Ignore stale completion if mounted card switched to another approval while request was in flight
      if (activeApprovalIdRef.current !== targetApprovalId || requestSeqRef.current !== reqSeq) {
        return;
      }
      // P1-11: Keep latched until parent transitions approval.status or approval.id to prevent double-submit window
      setSubmittedDecision(decision);
    } catch (err) {
      if (activeApprovalIdRef.current !== targetApprovalId || requestSeqRef.current !== reqSeq) {
        return;
      }
      submittingRef.current = false;
      setDecisionError(err instanceof Error ? err.message : String(err));
    } finally {
      if (activeApprovalIdRef.current === targetApprovalId && requestSeqRef.current === reqSeq) {
        setBusy(false);
      }
    }
  };

  const resolvedTitle = stripBidiOverrides(
    approval.title ?? (requiresAudit ? "Security Audit Approval" : "Action Approval"),
  );
  const safeStatus = stripBidiOverrides(approval.status);
  const safeSourceTooltip = sanitizeSourceTooltip(audit?.sourceUrl);
  const resolvedApproveLabel = approveLabel ?? messages.approve;
  const resolvedDenyLabel = denyLabel ?? messages.deny;

  return (
    <Surface
      id={id}
      tone="card"
      radius="surface"
      padding="md"
      role="group"
      aria-labelledby={headingId}
      tabIndex={id ? -1 : undefined}
      className={cn("min-w-0 max-w-full shadow-[var(--shadow-card)]", className)}
      data-slot="approval-card"
      data-testid="approval-card"
      data-approval-action={approval.actionName}
    >
      <div className="flex min-w-0 flex-col gap-3">
        {/* Header Row */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <span id={headingId} className="tb-bidi-plaintext text-sm font-semibold text-foreground">
              {resolvedTitle}
            </span>
            <Badge variant="secondary" className="tb-bidi-plaintext max-w-full break-all font-mono text-micro">
              {stripBidiOverrides(approval.actionName)}
            </Badge>
            {requiresAudit && audit ? <RiskSeal level={audit.riskLevel} /> : null}
          </div>

          <div className="flex flex-wrap items-center gap-2" aria-live="polite" aria-atomic="true">
            {countdown ? (
              <span
                data-testid="approval-expires-countdown"
                className={cn(
                  "inline-flex items-center gap-1 font-mono text-micro tabular-nums",
                  countdown.expired ? "font-medium text-destructive" : "text-muted-foreground",
                )}
              >
                <Clock className="size-3 shrink-0" aria-hidden="true" />
                <span>{countdown.expired ? messages.expired : `Expires in ${countdown.label}`}</span>
              </span>
            ) : null}

            {approval.status !== "pending" ? (
              <Badge
                className="tb-bidi-plaintext"
                variant={
                  approval.status === "approved"
                    ? "ok"
                    : approval.status === "denied"
                      ? "destructive"
                      : "secondary"
                }
              >
                {safeStatus}
              </Badge>
            ) : null}
          </div>
        </div>

        {/* Security Audit Surface */}
        {requiresAudit ? (
          audit ? (
            <Surface
              tone="subtle"
              radius="control"
              padding="sm"
              className="flex min-w-0 flex-col gap-3"
              data-testid="approval-audit-panel"
            >
              <div className="flex flex-col gap-1">
                <div className="flex flex-wrap items-center gap-2">
                  <strong className="tb-bidi-plaintext text-sm font-semibold text-foreground" data-testid="audit-name">
                    {stripBidiOverrides(audit.name)}
                  </strong>
                  {audit.replacesExisting ? (
                    <Badge variant="outline" data-testid="audit-replaces-badge">
                      Replaces existing
                    </Badge>
                  ) : null}
                </div>
                {audit.description ? (
                  <p className="tb-bidi-plaintext m-0 line-clamp-2 text-xs text-muted-foreground">
                    {stripBidiOverrides(audit.description)}
                  </p>
                ) : null}
              </div>

              {audit.sourceUrl || audit.commit ? (
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-border/70 pt-2 text-xs text-muted-foreground">
                  {audit.sourceUrl ? (
                    <span className="inline-flex min-w-0 items-center gap-1.5">
                      <span className="text-micro uppercase tracking-[var(--tracking-caps)]">Source</span>
                      <span
                        className="tb-bidi-plaintext truncate font-mono text-foreground"
                        title={safeSourceTooltip}
                        data-testid="audit-source-host"
                      >
                        {extractSourceHost(audit.sourceUrl)}
                      </span>
                    </span>
                  ) : null}
                  {audit.commit ? (() => {
                    const safeCommit = stripBidiOverrides(audit.commit).trim();
                    const isValidCommitHash = /^[0-9a-f]{7,64}$/i.test(safeCommit);
                    return (
                      <span className="inline-flex items-center gap-1">
                        <span className="text-micro uppercase tracking-[var(--tracking-caps)]">Commit</span>
                        <code className="tb-bidi-plaintext font-mono text-foreground" data-testid="audit-commit-short">
                          {safeCommit.slice(0, 10)}
                        </code>
                        <CopyButton
                          value={safeCommit}
                          disabled={!isValidCommitHash}
                          iconOnly
                          ariaLabel={`${messages.copy} commit hash`}
                        />
                      </span>
                    );
                  })() : null}
                </div>
              ) : null}

              {audit.scanComplete !== true && (requiresAudit || audit.scanComplete === false) ? (
                <div data-testid="audit-scan-incomplete">
                  <Alert tone="warning">
                    Scan incomplete — not every file could be inspected. Approval is disabled until a complete scan finishes.
                  </Alert>
                </div>
              ) : null}

              {sortedFindings.length > 0 ? (
                <div
                  className="flex flex-col gap-2 border-t border-border/70 pt-2"
                  data-testid="audit-findings-list"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-foreground">
                      <ShieldAlert className="size-3.5 text-muted-foreground" aria-hidden="true" />
                      <span>
                        Security findings ({sortedFindings.length}
                        {totalOmittedFindings > 0 ? `+${totalOmittedFindings}` : ""})
                      </span>
                    </span>
                    {hiddenFindingsCount > 0 ? (
                      <Button
                        size="sm"
                        variant="ghost"
                        data-testid="audit-findings-toggle"
                        onClick={() => setShowAllFindings((v) => !v)}
                      >
                        {showAllFindings ? "Show top 5" : `Show all ${sortedFindings.length}`}
                      </Button>
                    ) : null}
                  </div>
                  <ul className="m-0 flex list-none flex-col divide-y divide-border/70 p-0">
                    {visibleFindings.map((finding, idx) => {
                      const sev = normalizeSeverity(finding.severity);
                      return (
                        <li
                          key={`${finding.file ?? ""}-${finding.title}-${idx}`}
                          className="flex flex-wrap items-baseline justify-between gap-2 py-1.5 text-xs first:pt-0 last:pb-0"
                          data-testid="audit-finding-row"
                        >
                          <div className="flex min-w-0 flex-1 items-baseline gap-2">
                            <span
                              className={cn(
                                "tb-bidi-plaintext shrink-0 rounded px-1.5 py-0.5 font-mono text-micro uppercase",
                                sev === "critical"
                                  ? "bg-badge-danger-bg font-semibold text-badge-danger-fg"
                                  : sev === "high"
                                    ? "bg-badge-warn-bg font-semibold text-badge-warn-fg"
                                    : "bg-muted text-muted-foreground",
                              )}
                            >
                              {sev}
                            </span>
                            <span className="tb-bidi-plaintext min-w-0 break-words text-foreground">
                              {stripBidiOverrides(finding.title)}
                            </span>
                          </div>
                          {finding.file ? (
                            <code className="tb-bidi-plaintext shrink-0 font-mono text-micro text-muted-foreground">
                              {stripBidiOverrides(finding.file)}
                            </code>
                          ) : null}
                        </li>
                      );
                    })}
                  </ul>
                  {totalOmittedFindings > 0 ? (
                    <p
                      className="m-0 text-micro text-muted-foreground"
                      data-testid="audit-findings-omitted"
                    >
                      {messages.omittedFindings(totalOmittedFindings)}
                    </p>
                  ) : null}
                </div>
              ) : totalOmittedFindings > 0 ? (
                <div className="border-t border-border/70 pt-2" data-testid="audit-findings-omitted">
                  <Alert tone="warning">
                    {messages.omittedFindings(totalOmittedFindings)} — review full audit report before
                    approving.
                  </Alert>
                </div>
              ) : (
                <p className="m-0 border-t border-border/70 pt-2 text-xs text-muted-foreground">
                  No security findings reported.
                </p>
              )}

              {audit.allowedByPolicy === false ? (
                <div data-testid="audit-blocked-notice">
                  <Alert tone="warning">
                    Blocked by security policy — approval is disabled.
                  </Alert>
                </div>
              ) : null}
            </Surface>
          ) : (
            <div data-testid="audit-missing-notice">
              <Alert tone="warning">
                Audit preview is unavailable — approval is disabled until a valid audit is present.
              </Alert>
            </div>
          )
        ) : null}

        {/* Truncated / Uninspectable / Bidi-Modified Arguments Warning */}
        {allowBlockedByIncompleteArgs ? (
          <div data-testid="args-incomplete-warning">
            <Alert tone="warning">
              {argsPreview?.error
                ? "Arguments could not be safely serialized for inspection. Approval is disabled until valid arguments are available."
                : argsPreview?.bidiStripped
                  ? "Arguments contain hidden bidirectional control characters that were stripped from preview. Approval is disabled."
                  : (
                    <>
                      Some arguments were truncated or omitted for display
                      {omittedEntries.length > 0
                        ? ` (${omittedEntries.map(([k, n]) => `${k}: ${n.toLocaleString("en-US")} chars omitted`).join(", ")})`
                        : ""}
                      . Approval is disabled until complete arguments are available.
                    </>
                  )}
            </Alert>
          </div>
        ) : null}

        {/* Technical Details Disclosure */}
        <div className="flex flex-col gap-2">
          <Button
            variant="ghost"
            size="sm"
            aria-expanded={techDetailsOpen}
            data-testid="approval-technical-details-toggle"
            onClick={() => setTechDetailsOpen((v) => !v)}
            className="w-fit rounded-[var(--radius-control)] px-2 text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            {techDetailsOpen ? (
              <ChevronDown className="size-3.5 shrink-0" aria-hidden="true" />
            ) : (
              <ChevronRight className="size-3.5 shrink-0 rtl:rotate-180" aria-hidden="true" />
            )}
            <span>{detailsLabel ?? (techDetailsOpen ? messages.hideDetails : messages.showDetails)}</span>
          </Button>
          {techDetailsOpen && argsPreview ? (
            <pre
              data-testid="approval-technical-details-body"
              className="tb-bidi-plaintext m-0 max-w-full overflow-x-auto whitespace-pre-wrap break-words rounded-[var(--radius-control)] bg-surface-code p-3 font-mono text-xs text-foreground"
            >
              {argsPreview.text}
            </pre>
          ) : null}
        </div>

        {/* Inline Decision Error */}
        {decisionError ? (
          <Alert tone="danger" role="alert" data-testid="approval-decision-error">
            {decisionError}
          </Alert>
        ) : null}

        {/* Decision Actions */}
        {approval.status === "pending" ? (
          <div className="flex flex-wrap items-center gap-2">
            {requiresAudit ? (
              <>
                <Button
                  size="sm"
                  variant="primary"
                  disabled={!canDeny}
                  loading={busy}
                  onClick={() => void decide("deny")}
                >
                  {resolvedDenyLabel}
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={!canAllow}
                  onClick={() => void decide("approve")}
                >
                  {resolvedApproveLabel}
                </Button>
              </>
            ) : (
              <>
                <Button
                  size="sm"
                  variant="primary"
                  disabled={!canAllow}
                  loading={busy}
                  onClick={() => void decide("approve")}
                >
                  {resolvedApproveLabel}
                </Button>
                <Button
                  size="sm"
                  variant="danger"
                  disabled={!canDeny}
                  onClick={() => void decide("deny")}
                >
                  {resolvedDenyLabel}
                </Button>
              </>
            )}
          </div>
        ) : null}
      </div>
    </Surface>
  );
}
