import { useState } from "react";
import { Copy, RotateCcw, ThumbsDown, ThumbsUp } from "lucide-react";
import { TerminalInk } from "../../components/TerminalInk.tsx";
import { AIImage } from "../../components/ai/ai-image.tsx";
import { Agent } from "../../components/ai/agent.tsx";
import { ApprovalCard, type ApprovalCardItem } from "../../components/ai/approval-card.tsx";
import { Artifact } from "../../components/ai/artifact.tsx";
import { Attachments, type AttachmentItem } from "../../components/ai/attachments.tsx";
import { ChainOfThought } from "../../components/ai/chain-of-thought.tsx";
import { Checkpoint } from "../../components/ai/checkpoint.tsx";
import { CodeBlock } from "../../components/ai/code-block.tsx";
import { Commit } from "../../components/ai/commit.tsx";
import { Context } from "../../components/ai/context.tsx";
import {
  Conversation,
  ConversationContent,
  ConversationScrollButton,
} from "../../components/ai/conversation.tsx";
import { FileTree, type FileTreeNode } from "../../components/ai/file-tree.tsx";
import { FlagshipComposer } from "../../components/ai/flagship-composer.tsx";
import { InlineCitation } from "../../components/ai/inline-citation.tsx";
import { Loader } from "../../components/ui/spinner.tsx";
import { Surface } from "../../components/ui/surface.tsx";
import {
  Message,
  MessageAction,
  MessageActions,
  MessageContent,
} from "../../components/ai/message.tsx";
import { MessageBranch } from "../../components/ai/message-branch.tsx";
import { ModelSelector, type ModelOption } from "../../components/ai/model-selector.tsx";
import { Plan, PlanStep } from "../../components/ai/plan.tsx";
import { QuestionCard, type QuestionCardItem } from "../../components/ai/question-card.tsx";
import { Queue, type QueueItem } from "../../components/ai/queue.tsx";
import { Reasoning, ReasoningContent, ReasoningTrigger } from "../../components/ai/reasoning.tsx";
import { Sandbox } from "../../components/ai/sandbox.tsx";
import { Shimmer } from "../../components/ai/shimmer.tsx";
import { Sources } from "../../components/ai/sources.tsx";
import { StackTrace } from "../../components/ai/stack-trace.tsx";
import { Suggestions } from "../../components/ai/suggestion.tsx";
import { TagChip } from "../../components/ai/tag-chip.tsx";
import { Task } from "../../components/ai/task.tsx";
import { Terminal, type TerminalLine } from "../../components/ai/terminal.tsx";
import { TestResults } from "../../components/ai/test-results.tsx";
import {
  Tool,
  ToolContent,
  ToolHeader,
  ToolInput,
  ToolOutput,
} from "../../components/ai/tool.tsx";
import { WebPreview } from "../../components/ai/web-preview.tsx";
import {
  WorkflowCanvas,
  type WorkflowEdgeItem,
  type WorkflowNodeItem,
} from "../../components/ai/workflow-canvas.tsx";
import { Badge } from "../../components/ui/badge.tsx";
import { toast } from "../../components/ui/toast.tsx";
import { getThemeMeta, type ThemeId } from "../../lib/theme.ts";
import { useThemePacks } from "../../provider/TabulaProvider.tsx";
import { ComponentSpec } from "../Specimen.tsx";

const MODEL_OPTIONS: readonly ModelOption[] = [
  { id: "claude-opus-4", name: "Claude Opus 4.6", provider: "Anthropic", contextWindow: "1M", badge: "Pro" },
  { id: "claude-sonnet-4", name: "Claude Sonnet 4.6", provider: "Anthropic", contextWindow: "200k" },
  { id: "gemini-2.5-pro", name: "Gemini 2.5 Pro", provider: "Google", contextWindow: "2M", badge: "Fast" },
  { id: "gpt-5-codex", name: "GPT-5.4 Codex", provider: "OpenAI", contextWindow: "256k" },
  { id: "qwen3-coder", name: "Qwen3 Coder 32B", provider: "Local (Ollama)", contextWindow: "128k" },
];

const INITIAL_ATTACHMENTS: readonly AttachmentItem[] = [
  { id: "att-1", name: "tokens.css", sizeLabel: "18.4 KB", kind: "code", status: "ready" },
  { id: "att-2", name: "washi-preview.png", sizeLabel: "342 KB", kind: "image", status: "uploading", progress: 68 },
  { id: "att-3", name: "trace-log.json", kind: "file", status: "error", errorText: "Timeout" },
];

const INITIAL_QUEUE: readonly QueueItem[] = [
  { id: "q-1", title: "Audit Washi & Sumi WCAG AA contrast", subtitle: "Running · Sora Sato", status: "active" },
  { id: "q-2", title: "Verify pencil-sketch Mermaid SVG export", subtitle: "Queued · next up", status: "queued" },
  { id: "q-3", title: "Run package unit test suite", subtitle: "Completed · 1.2s", status: "done" },
];

const INITIAL_TERMINAL_LINES: readonly TerminalLine[] = [
  { id: "t-1", text: "$ pnpm -r run typecheck && pnpm -r run test", tone: "cyan" },
  { id: "t-2", text: "packages/ui typecheck: Done in 2.4s", tone: "muted" },
  { id: "t-3", text: "PASS  packages/ui/test/ui.test.tsx (13/13)", tone: "ok" },
  { id: "t-4", text: "WARN  chunk mermaid.core > 500 kB (lazy-loaded)", tone: "warn" },
  { id: "t-5", text: "PASS  build verification complete (0 errors)", tone: "ok" },
];

const WORKSPACE_TREE: readonly FileTreeNode[] = [
  {
    path: "packages/ui",
    name: "packages/ui",
    kind: "folder",
    children: [
      {
        path: "packages/ui/src",
        name: "src",
        kind: "folder",
        children: [
          { path: "packages/ui/src/components/MermaidDiagram.tsx", name: "MermaidDiagram.tsx", kind: "file", gitStatus: "M" },
          { path: "packages/ui/src/components/ai/workflow-canvas.tsx", name: "workflow-canvas.tsx", kind: "file", gitStatus: "A" },
          { path: "packages/ui/src/styles/tokens/primitives.css", name: "primitives.css", kind: "file", gitStatus: "M" },
        ],
      },
      { path: "packages/ui/package.json", name: "package.json", kind: "file", gitStatus: "M" },
    ],
  },
];

const WORKFLOW_NODES: readonly WorkflowNodeItem[] = [
  { id: "n-prompt", label: "Prompt Intake", subtitle: "POST /v1/agent/tasks", status: "done", x: 12, y: 76 },
  { id: "n-plan", label: "Plan Stage", subtitle: "ChainOfThought", status: "done", x: 184, y: 18 },
  { id: "n-tools", label: "Build Stage", subtitle: "Tool + Sandbox", status: "active", x: 356, y: 76 },
  { id: "n-verify", label: "Verify Gate", subtitle: "TestResults + Audit", status: "pending", x: 524, y: 138 },
];

const WORKFLOW_EDGES: readonly WorkflowEdgeItem[] = [
  { id: "e-1", from: "n-prompt", to: "n-plan" },
  { id: "e-2", from: "n-plan", to: "n-tools", animated: true },
  { id: "e-3", from: "n-prompt", to: "n-tools" },
  { id: "e-4", from: "n-tools", to: "n-verify", animated: true },
];

export interface AgenticSectionProps {
  selectedTheme: ThemeId;
  showItem: (name: string, keywords: string) => boolean;
}

export function AgenticSection({ selectedTheme, showItem }: AgenticSectionProps) {
  const themePacks = useThemePacks();
  const [composerText, setComposerText] = useState("");
  const [modelId, setModelId] = useState("claude-opus-4");
  const [selectedTags, setSelectedTags] = useState<string[]>(["release"]);
  const [attachments, setAttachments] = useState<readonly AttachmentItem[]>(INITIAL_ATTACHMENTS);
  const [queueItems, setQueueItems] = useState<readonly QueueItem[]>(INITIAL_QUEUE);
  const [terminalLines, setTerminalLines] = useState<readonly TerminalLine[]>(INITIAL_TERMINAL_LINES);
  const [restoredCheckpoint, setRestoredCheckpoint] = useState(false);
  const [sandboxOutput, setSandboxOutput] = useState("Washi Light: 23/23 verified\nSumi Dark: 23/23 verified");
  const [showArtifact, setShowArtifact] = useState(true);
  const [question, setQuestion] = useState<QuestionCardItem>({
    id: "q-gallery-1",
    text: "Which release channel should receive v0.1.39?",
    options: [
      { label: "Staging First", description: "Deploy to staging cluster and run smoke suite" },
      { label: "Canary 10%", description: "Progressive rollout with automatic rollback" },
      { label: "Hold Release", description: "Keep artifacts staged for manual approval" },
    ],
    status: "open",
  });
  const [approval, setApproval] = useState<ApprovalCardItem>({
    id: "ap-gallery-1",
    actionName: "shell.exec",
    category: "tool",
    status: "pending",
    args: { cmd: "pnpm --filter @tabula-ui/react test", cwd: "packages/react" },
    argsComplete: true,
    expiresAt: new Date(Date.now() + 8 * 60_000).toISOString(),
  });
  const [skillApproval, setSkillApproval] = useState<ApprovalCardItem>({
    id: "ap-gallery-audit-1",
    actionName: "package.install",
    category: "package",
    requiresAudit: true,
    status: "pending",
    args: { source: "https://github.com/example/deploy-helper", commit: "a91c4f82e3b17c04" },
    argsComplete: true,
    expiresAt: new Date(Date.now() + 6 * 60_000).toISOString(),
    audit: {
      name: "deploy-helper",
      description: "Automates release smoke checks and staging deployment summaries.",
      sourceUrl: "https://github.com/example/deploy-helper",
      commit: "a91c4f82e3b17c049d21f08b4e3a",
      riskLevel: "high",
      scanComplete: true,
      findings: [
        { severity: "high", title: "Invokes outbound curl to configured webhook URL", file: "scripts/notify.sh" },
        { severity: "low", title: "Reads git log metadata from working directory", file: "README.md" },
      ],
      omittedCount: 0,
      replacesExisting: true,
      allowedByPolicy: true,
    },
  });

  const showConv = showItem(
    "Flagship Composer, Conversation, Message, MessageBranch, Suggestion, ModelSelector, Context, Attachments, Shimmer, Loader & PromptInput",
    "flagship composer prototype voice tap to talk steer two stage stop tag sticky conversation message branch prompt input attachments suggestion model selector context shimmer loader",
  );
  const showReasoning = showItem(
    "Reasoning, ChainOfThought, Plan, Task, Queue, Agent, Checkpoint, Confirmation & Question",
    "reasoning chain of thought plan task queue agent subagent checkpoint confirmation approval question",
  );
  const showDevops = showItem(
    "Tool, CodeBlock, Terminal, Sandbox, FileTree, Commit, TestResults & StackTrace",
    "tool code block terminal sandbox file tree commit test results stack trace devops",
  );
  const showMedia = showItem(
    "Sources, InlineCitation, Artifact, WebPreview, AIImage & WorkflowCanvas",
    "sources inline citation artifact web preview image workflow canvas node edge knowledge flows",
  );

  if (!showConv && !showReasoning && !showDevops && !showMedia) return null;

  const activeMeta = getThemeMeta(selectedTheme, themePacks);
  const toggleTag = (tag: string) =>
    setSelectedTags((prev) => (prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]));

  return (
    <div id="cat-agentic" className="flex min-w-0 max-w-full flex-col gap-8">
      {/* Composer & Chat */}
      {showConv ? (
        <div id="cat-ai-conversation" className="scroll-mt-16 flex min-w-0 max-w-full flex-col gap-4">
          <div className="flex flex-col gap-1">
            <h2 className="m-0 text-lg font-semibold tracking-[var(--tracking-tight)] text-foreground">
              Composer &amp; Chat
            </h2>
            <p className="m-0 text-xs text-muted-foreground">
              Flagship composer prototype, auto-scrolling Conversation transcripts, branching replies, ModelSelector, and token Context ring.
            </p>
          </div>

          <ComponentSpec
            id="spec-ai-conversation"
            title="Conversation, Message, MessageBranch, TagChip, Shimmer & Loader"
            status="New"
            description="Auto-scrolling transcript container with jump-to-latest pill, circular message actions, interactive version branching (‹ 1 / 3 ›), live shimmer text sweep, and spinner/dot loaders."
            importSnippet='import { Conversation, Message, MessageBranch, Shimmer } from "@tabula-ui/react/ai";'
          >
            <div className="grid gap-4 xl:grid-cols-2">
              <Surface tone="card" className="relative overflow-hidden bg-background">
                <Conversation className="max-h-64">
                  <ConversationContent>
                    <Message from="user">
                      <MessageContent from="user">
                        Summarize the Washi &amp; Sumi theme rollout and highlight remaining checks.
                      </MessageContent>
                    </Message>
                    <Message from="assistant">
                      <MessageContent from="assistant">
                        <div className="flex flex-col gap-2">
                          <p className="m-0">
                            All 23 Washi (Light) and 23 Sumi (Dark) contrast pairs passed WCAG AA.
                          </p>
                          <div className="flex flex-wrap items-center gap-1.5">
                            {["release", "tokens", "a11y"].map((tag) => (
                              <TagChip
                                key={tag}
                                tag={tag}
                                selected={selectedTags.includes(tag)}
                                onClick={() => toggleTag(tag)}
                              />
                            ))}
                          </div>
                        </div>
                      </MessageContent>
                      <MessageActions>
                        <MessageAction
                          aria-label="Copy reply"
                          title="Copy reply"
                          onClick={() => toast({ title: "Reply copied", tone: "success" })}
                        >
                          <Copy className="size-3.5" aria-hidden="true" />
                        </MessageAction>
                        <MessageAction
                          aria-label="Regenerate reply"
                          title="Regenerate reply"
                          onClick={() => toast({ title: "Regenerating reply" })}
                        >
                          <RotateCcw className="size-3.5" aria-hidden="true" />
                        </MessageAction>
                        <MessageAction
                          aria-label="Helpful"
                          title="Helpful"
                          onClick={() => toast({ title: "Feedback recorded", tone: "success" })}
                        >
                          <ThumbsUp className="size-3.5" aria-hidden="true" />
                        </MessageAction>
                        <MessageAction
                          aria-label="Needs improvement"
                          title="Needs improvement"
                          onClick={() => toast({ title: "Feedback recorded" })}
                        >
                          <ThumbsDown className="size-3.5" aria-hidden="true" />
                        </MessageAction>
                      </MessageActions>
                    </Message>
                  </ConversationContent>
                </Conversation>
                <ConversationScrollButton
                  visible
                  onClick={() => toast({ title: "Jumped to latest message" })}
                />
              </Surface>

              <div className="flex min-w-0 flex-col gap-3">
                <MessageBranch
                  branches={[
                    {
                      id: "b1",
                      label: "Concise",
                      content: "Branch 1: Shipped crisp Washi (Light) and deep Sumi (Dark) with zero double focus rings.",
                    },
                    {
                      id: "b2",
                      label: "Detailed",
                      content: "Branch 2: Unified all 106 web source files onto semantic CSS variables with 23/23 AA pass.",
                    },
                    {
                      id: "b3",
                      label: "Executive",
                      content: "Branch 3: Ready for production preview on :4173 and :4174 with 0 console errors.",
                    },
                  ]}
                />
                <Surface tone="subtle" className="flex flex-wrap items-center gap-4 px-3.5 py-2.5">
                  <Shimmer>Synthesizing architectural diff...</Shimmer>
                  <Loader size="sm" label="Thinking" />
                  <Loader variant="dots" label="Streaming" />
                </Surface>
              </div>
            </div>
          </ComponentSpec>

          <ComponentSpec
            id="spec-ai-composer-kit"
            title="PromptInput (FlagshipComposer), Attachments, Suggestion, ModelSelector & Context"
            status="Upgraded"
            description="Provider-grouped searchable ModelSelector, circular token-budget Context popover, upload Attachments with retry, M3 capsule Suggestions, and single-border FlagshipComposer."
            importSnippet='import { FlagshipComposer, ModelSelector, Context, Attachments, Suggestions } from "@tabula-ui/react/ai";'
          >
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <ModelSelector models={MODEL_OPTIONS} value={modelId} onValueChange={setModelId} />
                  <Context
                    usedTokens={68_400}
                    maxTokens={200_000}
                    inputTokens={44_200}
                    outputTokens={11_800}
                    cachedTokens={29_500}
                    reasoningTokens={12_400}
                    costLabel="$0.14"
                  />
                </div>
                <Badge variant="outline" className="font-mono">
                  {activeMeta.label}
                </Badge>
              </div>

              <Attachments
                items={attachments}
                onRetry={(id) => {
                  setAttachments((prev) =>
                    prev.map((a) => (a.id === id ? { ...a, status: "ready", sizeLabel: "14.2 KB" } : a)),
                  );
                  toast({ title: "Attachment retried", tone: "success" });
                }}
                onRemove={(id) => setAttachments((prev) => prev.filter((a) => a.id !== id))}
              />

              <Suggestions
                items={[
                  "Audit dark-mode chart contrast",
                  "Sketch architecture in Pencil mode",
                  "Run verification suite",
                ]}
                onSelect={(s) => setComposerText(s)}
              />

              <FlagshipComposer
                value={composerText}
                onChange={setComposerText}
                onSubmit={() => {
                  toast({ title: "Prompt submitted", description: composerText, tone: "success" });
                  setComposerText("");
                }}
                placeholder="Ask Tabula anything — single flush focus halo..."
              />
            </div>
          </ComponentSpec>
        </div>
      ) : null}

      {/* Reasoning & Agents */}
      {showReasoning ? (
        <div id="cat-ai-reasoning" className="scroll-mt-16 flex min-w-0 max-w-full flex-col gap-4">
          <div className="flex flex-col gap-1">
            <h2 className="m-0 text-lg font-semibold tracking-[var(--tracking-tight)] text-foreground">
              Reasoning &amp; Agents
            </h2>
            <p className="m-0 text-xs text-muted-foreground">
              Collapsible Reasoning disclosures, ChainOfThought timelines, Plans, Tasks, Multi-Agent cards, Checkpoints, Confirmations, and Questions.
            </p>
          </div>

          <ComponentSpec
            id="spec-ai-reasoning-plan"
            title="Reasoning, ChainOfThought, Plan, Task & TerminalInk"
            status="New"
            description="Collapsible reasoning disclosure, vertical multi-step ChainOfThought timeline, numbered execution Plan, expandable Task with clickable file pills, and TerminalInk stream card."
            importSnippet='import { Reasoning, ChainOfThought, Plan, Task, TerminalInk } from "@tabula-ui/react/ai";'
          >
            <div className="grid gap-4 xl:grid-cols-2">
              <div className="flex min-w-0 flex-col gap-3">
                <Reasoning defaultOpen>
                  <ReasoningTrigger title="Thought for 2.4s" />
                  <ReasoningContent>
                    Verified that inline @font-face embedding inside the Mermaid SVG ensures self-hosted Patrick Hand loads cleanly inside isolated data:image/svg+xml images with zero CDN requests.
                  </ReasoningContent>
                </Reasoning>

                <ChainOfThought
                  steps={[
                    {
                      id: "cot-1",
                      label: "Inspect semantic token graph",
                      description: "Scanned 106 files across packages/ui, apps/user, and apps/dashboard",
                      status: "complete",
                      badges: ["0 hardcoded hues", "single flush halo"],
                    },
                    {
                      id: "cot-2",
                      label: "Generate SVG pencil-scratch filter",
                      description: "Applied feTurbulence + feDisplacementMap to geometry paths only",
                      status: "active",
                      badges: ["Patrick Hand", "feTurbulence"],
                    },
                    {
                      id: "cot-3",
                      label: "Capture Playwright Washi & Sumi proof",
                      status: "pending",
                    },
                  ]}
                />
              </div>

              <div className="flex min-w-0 flex-col gap-3">
                <Plan title="Release Verification Plan">
                  <PlanStep step="Run pnpm -r run typecheck & tests" status="completed" />
                  <PlanStep step="Build user-app & dashboard-app bundles" status="in_progress" />
                  <PlanStep step="Run verify-bundle.mjs + Gateway integration tests" status="pending" />
                </Plan>

                <Task
                  title="Auditing color tokens & Mermaid SVG renderer"
                  status="done"
                  items={[
                    { id: "ts-1", text: "Updated pencil tokens in", file: "primitives.css" },
                    { id: "ts-2", text: "Added SVG turbulence filter in", file: "MermaidDiagram.tsx" },
                  ]}
                  onSelectFile={(f) => toast({ title: `Opened ${f}` })}
                />

                <TerminalInk
                  defaultOpen={false}
                  plan={{
                    steps: [
                      { step: "Audit semantic tokens", status: "completed" },
                      { step: "Verify embedded server assets", status: "in_progress" },
                    ],
                  }}
                  activity={{
                    current: null,
                    history: [
                      {
                        id: "act-1",
                        kind: "tool",
                        name: "shell.exec",
                        status: "done",
                        summary: "pnpm -r run test",
                        output: "VERIFIED task-530",
                        error: "",
                        shell: {
                          exit_code: 0,
                          stdout: "VERIFIED task-530",
                          stderr: "",
                          stdout_truncated: false,
                          stderr_truncated: false,
                        },
                        children: [],
                      },
                    ],
                  }}
                />
              </div>
            </div>
          </ComponentSpec>

          <ComponentSpec
            id="spec-ai-multi-agent"
            title="Agent / Subagent, Queue, Checkpoint, Confirmation & Question"
            status="New"
            description="Multi-agent role cards, removable task Queue, timeline Checkpoint restore divider, human-in-the-loop Confirmation (ApprovalCard), and Question (QuestionCard)."
            importSnippet='import { Agent, Queue, Checkpoint, Confirmation, Question } from "@tabula-ui/react/ai";'
          >
            <div className="flex flex-col gap-4">
              <div className="grid gap-4 xl:grid-cols-2">
                <Agent
                  name="Atlas"
                  role="Lead Engineer"
                  model="claude-opus-4.6"
                  status="ready"
                  statusLabel="Active"
                  tools={["edit_file", "run_tests", "tabula-check"]}
                  instructions="Execute implementation briefs in isolated git worktrees, pass static and DOM checks, and verify every deliverable before merge."
                />
                <Queue
                  items={queueItems}
                  onRemove={(id) => setQueueItems((prev) => prev.filter((item) => item.id !== id))}
                />
              </div>

              <Checkpoint
                label="Checkpoint · After Washi & Sumi Contrast Audit"
                timestamp="10:04"
                restored={restoredCheckpoint}
                onRestore={() => {
                  setRestoredCheckpoint(true);
                  toast({ title: "Restored checkpoint state", tone: "success" });
                }}
              />

              <div className="grid gap-4 xl:grid-cols-2">
                <QuestionCard
                  question={question}
                  onSubmit={(payload) => {
                    const label =
                      payload.option !== undefined
                        ? question.options[payload.option]?.label ?? String(payload.option)
                        : payload.text ?? "";
                    setQuestion((prev) => ({ ...prev, status: "answered", answer: label }));
                    toast({ title: "Answer submitted", description: label, tone: "success" });
                  }}
                />
                <ApprovalCard
                  approval={approval}
                  onDecide={(decision) => {
                    setApproval((prev) => ({
                      ...prev,
                      status: decision === "approve" ? "approved" : "denied",
                    }));
                    toast({
                      title: decision === "approve" ? "Tool approved" : "Tool denied",
                      tone: decision === "approve" ? "success" : "destructive",
                    });
                  }}
                />
              </div>
              <ApprovalCard
                approval={skillApproval}
                onDecide={(decision) => {
                  setSkillApproval((prev) => ({
                    ...prev,
                    status: decision === "approve" ? "approved" : "denied",
                  }));
                  toast({
                    title: decision === "approve" ? "Skill install approved" : "Skill install denied",
                    tone: decision === "approve" ? "success" : "destructive",
                  });
                }}
              />
            </div>
          </ComponentSpec>
        </div>
      ) : null}

      {/* Code & DevOps */}
      {showDevops ? (
        <div id="cat-ai-devops" className="scroll-mt-16 flex min-w-0 max-w-full flex-col gap-4">
          <div className="flex flex-col gap-1">
            <h2 className="m-0 text-lg font-semibold tracking-[var(--tracking-tight)] text-foreground">
              Code &amp; DevOps
            </h2>
            <p className="m-0 text-xs text-muted-foreground">
              Four-state AI SDK Tool cards, syntax CodeBlocks, streaming Terminals, Sandboxes, FileTrees, Commits, TestResults, and StackTraces.
            </p>
          </div>

          <ComponentSpec
            id="spec-ai-tool-code"
            title="Tool (4-State AI SDK Lifecycle), CodeBlock, Terminal & Sandbox"
            status="New"
            description="Collapsible 4-state Tool cards (input-streaming, input-available, output-available, output-error), line-numbered CodeBlock with wrap toggle, streaming Terminal, and tabbed Sandbox."
            importSnippet='import { Tool, CodeBlock, Terminal, Sandbox } from "@tabula-ui/react/ai";'
          >
            <div className="grid gap-4 xl:grid-cols-2">
              <div className="flex min-w-0 flex-col gap-2.5">
                <Tool defaultOpen>
                  <ToolHeader name="verify_contrast" status="output-available" summary="23/23 contrast verified" />
                  <ToolContent>
                    <ToolInput input={{ theme: "washi-sumi", minRatio: 4.5 }} />
                    <ToolOutput output="OK: Washi Light (23/23) & Sumi Dark (23/23) verified" />
                  </ToolContent>
                </Tool>
                <Tool>
                  <ToolHeader name="stream_build" status="input-streaming" summary="building @tabula-ui/react..." />
                  <ToolContent>
                    <ToolInput input={{ target: "apps/user" }} />
                  </ToolContent>
                </Tool>
                <Tool>
                  <ToolHeader name="check_focus_rings" status="input-available" summary="queued" />
                  <ToolContent>
                    <ToolInput input={{ rule: "single-layer flush focus halo" }} />
                  </ToolContent>
                </Tool>
                <Tool>
                  <ToolHeader name="deploy_prod" status="output-error" summary="blocked: branch guard" />
                  <ToolContent>
                    <ToolOutput error="Error: direct push to protected main branch denied" />
                  </ToolContent>
                </Tool>
              </div>

              <div className="flex min-w-0 flex-col gap-3">
                <CodeBlock
                  filename="MermaidDiagram.tsx"
                  language="tsx"
                  showLineNumbers
                  code={`<MermaidDiagram\n  source={diagram}\n  look="handDrawn"\n  title="Pencil Sketch"\n/>`}
                />
                <Terminal
                  title="tabula-verify · zsh"
                  lines={terminalLines}
                  streaming
                  onClear={() => setTerminalLines([])}
                />
                <Sandbox
                  title="Contrast Audit Sandbox"
                  language="ts"
                  code={`const ratio = checkThemeContrast("washi-sumi");\nconsole.log("Washi AA:", ratio.light, "Sumi AA:", ratio.dark);`}
                  output={sandboxOutput}
                  status="success"
                  onRun={() => {
                    setSandboxOutput("Washi AA: 17.74:1 (AAA)\nSumi AA: 15.52:1 (AAA)\nExecuted in 14ms");
                    toast({ title: "Sandbox executed", tone: "success" });
                  }}
                />
              </div>
            </div>
          </ComponentSpec>

          <ComponentSpec
            id="spec-ai-git-tests"
            title="FileTree, Commit, TestResults & StackTrace"
            status="New"
            description="Interactive workspace FileTree with git markers, collapsible Commit diff summary, segmented TestResults suite breakdown, and StackTrace with internal-frame toggle."
            importSnippet='import { FileTree, Commit, TestResults, StackTrace } from "@tabula-ui/react/ai";'
          >
            <div className="grid gap-4 xl:grid-cols-2">
              <div className="flex min-w-0 flex-col gap-3">
                <FileTree
                  nodes={WORKSPACE_TREE}
                  defaultExpanded={["packages/ui", "packages/ui/src"]}
                  selectedPath="packages/ui/src/components/MermaidDiagram.tsx"
                  onSelect={(p) => toast({ title: `Selected ${p}` })}
                />
                <Commit
                  sha="37b273a6eda5d7941efc9f9e5350e4f94a76bde3"
                  message="feat(web): make Washi & Sumi default paired theme with full WCAG AA color audit"
                  author="Sora Sato"
                  timestamp="12m ago"
                  defaultOpen
                  files={[
                    { path: "packages/ui/src/styles/tokens/primitives.css", additions: 140, deletions: 285 },
                    { path: "packages/ui/src/components/MermaidDiagram.tsx", additions: 111, deletions: 23 },
                    { path: "packages/ui/src/components/ui/chart.tsx", additions: 1, deletions: 1 },
                  ]}
                />
              </div>

              <div className="flex min-w-0 flex-col gap-3">
                <TestResults
                  suiteName="packages/ui/test/ui.test.tsx"
                  cases={[
                    { id: "tc-1", name: "Washi & Sumi default paired theme tokens", status: "pass", durationMs: 42 },
                    { id: "tc-2", name: "Single-layer flush focus halo across web", status: "pass", durationMs: 18 },
                    { id: "tc-3", name: "Pencil-sketch Mermaid fallback in happy-dom", status: "pass", durationMs: 31 },
                    {
                      id: "tc-4",
                      name: "Legacy remote CDN font blocked by offline CSP",
                      status: "skip",
                      durationMs: 0,
                    },
                  ]}
                />
                <StackTrace
                  errorType="ContrastAuditError"
                  message="Expected >= 4.5:1 contrast ratio on secondary label"
                  frames={[
                    { id: "f-1", fn: "assertWcagAA", file: "packages/ui/src/lib/display-profile.ts", line: 418, column: 11 },
                    { id: "f-2", fn: "validateTheme", file: "packages/ui/test/ui.test.tsx", line: 792, column: 5 },
                    { id: "f-3", fn: "Test.run", file: "node:internal/test_runner/test", line: 1332, internal: true },
                  ]}
                />
              </div>
            </div>
          </ComponentSpec>
        </div>
      ) : null}

      {/* Knowledge & Flows */}
      {showMedia ? (
        <div id="cat-ai-knowledge" className="scroll-mt-16 flex min-w-0 max-w-full flex-col gap-4">
          <div className="flex flex-col gap-1">
            <h2 className="m-0 text-lg font-semibold tracking-[var(--tracking-tight)] text-foreground">
              Knowledge &amp; Flows
            </h2>
            <p className="m-0 text-xs text-muted-foreground">
              Collapsible Sources, InlineCitation popovers, Artifacts, responsive WebPreview frames, generated AIImages, and interactive WorkflowCanvas graphs.
            </p>
          </div>

          <ComponentSpec
            id="spec-ai-citations-artifact"
            title="Sources, InlineCitation & Artifact"
            status="New"
            description="Collapsible source drawer, interactive [1] multi-source InlineCitation popover with quote preview, and Artifact panel with circular Copy, Download, and Close actions."
            importSnippet='import { Sources, InlineCitation, Artifact } from "@tabula-ui/react/ai";'
          >
            <div className="flex flex-col gap-4">
              <p className="m-0 text-sm leading-relaxed text-foreground">
                Tabula Web Next ships zero external font CDN calls{" "}
                <InlineCitation
                  label="[1]"
                  sources={[
                    {
                      id: "cit-1",
                      title: "Self-Hosted Font Bundling Spec",
                      domain: "docs.tabula-ui.dev",
                      url: "https://tabula-ui.dev/docs/fonts",
                      quote: "All UI, mono, and sketch handwriting woff2 assets are bundled locally by Vite.",
                    },
                    {
                      id: "cit-2",
                      title: "Washi & Sumi Contrast Contract",
                      domain: "design.tabula-ui.dev",
                      url: "https://tabula-ui.dev/docs/tokens",
                      quote: "Every semantic text pair enforces >= 4.5:1 WCAG AA contrast in Light and Dark.",
                    },
                  ]}
                />{" "}
                and isolates Mermaid output inside data-URI images{" "}
                <InlineCitation
                  sources={[
                    {
                      id: "cit-3",
                      title: "SVG Sanitization & Data-URI Isolation",
                      domain: "security.tabula-ui.dev",
                      url: "https://tabula-ui.dev/docs/security",
                      quote: "Never inject untrusted raw SVG markup directly into the application DOM.",
                    },
                  ]}
                />
                .
              </p>

              <Sources
                defaultOpen
                sources={[
                  {
                    id: "s-1",
                    title: "Tabula Web Design System Blueprint",
                    domain: "design.tabula-ui.dev",
                    url: "https://tabula-ui.dev/docs/design-system",
                    snippet: "Unified 7-category component gallery with Washi & Sumi default tokens.",
                  },
                  {
                    id: "s-2",
                    title: "WCAG 2.2 AA Contrast Engine",
                    domain: "a11y.tabula-ui.dev",
                    url: "https://tabula-ui.dev/docs/a11y",
                    snippet: "Automated contrast verification across all 5 paired Light + Dark themes.",
                  },
                ]}
              />

              {showArtifact ? (
                <Artifact
                  title="Washi & Sumi Token Manifest"
                  subtitle="tokens/primitives.css · Generated Artifact"
                  copyValue="theme=washi-sumi; contrast=23/23-WCAG-AA; focus=single-flush-halo"
                  onDownload={() => toast({ title: "Downloaded primitives.css", tone: "success" })}
                  onClose={() => setShowArtifact(false)}
                >
                  <div className="grid gap-2 sm:grid-cols-3">
                    <Surface tone="subtle" radius="control" padding="sm">
                      <div className="text-micro text-muted-foreground">Washi Light</div>
                      <div className="font-mono text-xs font-medium text-foreground">23 / 23 verified</div>
                    </Surface>
                    <Surface tone="subtle" radius="control" padding="sm">
                      <div className="text-micro text-muted-foreground">Sumi Dark</div>
                      <div className="font-mono text-xs font-medium text-foreground">23 / 23 verified</div>
                    </Surface>
                    <Surface tone="subtle" radius="control" padding="sm">
                      <div className="text-micro text-muted-foreground">Focus Rings</div>
                      <div className="font-mono text-xs font-medium text-foreground">Single Outermost Border</div>
                    </Surface>
                  </div>
                </Artifact>
              ) : null}
            </div>
          </ComponentSpec>

          <ComponentSpec
            id="spec-ai-media-workflow"
            title="WebPreview, AIImage & WorkflowCanvas"
            status="Upgraded"
            description="Responsive browser WebPreview with console drawer, generated AIImage card, and fluid SVG WorkflowCanvas."
            importSnippet='import { WebPreview, AIImage } from "@tabula-ui/react/ai";'
          >
            <div className="flex flex-col gap-4">
              <div className="grid gap-4 xl:grid-cols-2">
                <WebPreview
                  url="https://app.tabula-ui.dev/__ui-components"
                  logs={[
                    { id: "l-1", level: "info", message: "Booted zero-fetch showcase route in 12ms" },
                    { id: "l-2", level: "info", message: "Theme active: Washi & Sumi (paired)" },
                  ]}
                >
                  <div className="flex flex-col gap-2">
                    <strong className="text-sm text-foreground">Tabula Live Preview Frame</strong>
                    <p className="m-0 text-xs text-muted-foreground">
                      Toggle Desktop, Tablet, or Mobile icons in the chrome bar to inspect responsive breakpoints.
                    </p>
                  </div>
                </WebPreview>

                <AIImage
                  alt="Minimalist architectural Washi paper landscape"
                  prompt="Minimalist Japanese Washi paper relief landscape with cool mist light"
                  onRegenerate={() => toast({ title: "Regenerating artwork..." })}
                  onDownload={() => toast({ title: "Image exported", tone: "success" })}
                />
              </div>

              <WorkflowCanvas nodes={WORKFLOW_NODES} edges={WORKFLOW_EDGES} />
            </div>
          </ComponentSpec>
        </div>
      ) : null}
    </div>
  );
}
