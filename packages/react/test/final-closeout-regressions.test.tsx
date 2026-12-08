import * as React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import {
  CopyButton,
  FileDropzone,
  StatCard,
  TabulaProvider,
} from "../src/index.ts";
import {
  ApprovalCard,
  InlineCitation,
  InlineCodeCopy,
  Queue,
  Sources,
} from "../src/ai.ts";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("v1.0 Final Surgical Closeout Regressions", () => {
  it("P0-1: ApprovalCard blocks Allow synchronously on click when args snapshot, status, or audit state mutate in place after render", async () => {
    const onDecide = vi.fn();

    // Case 1: Clean args mutated in place to DIFFERENT clean JSON between render and click
    const mutableArgs: Record<string, unknown> = { target: "staging" };
    const approval1 = {
      id: "closeout-p0-1",
      actionName: "deploy",
      status: "pending",
      args: mutableArgs,
    };
    const { rerender } = render(
      <ApprovalCard approval={approval1} onDecide={onDecide} />,
    );
    const allowBtn = screen.getByRole("button", { name: "Allow" });
    expect(allowBtn).not.toBeDisabled();

    mutableArgs.target = "production";
    fireEvent.click(allowBtn);
    await waitFor(() => {
      expect(screen.getByText(/Approval blocked/i)).toBeInTheDocument();
    });
    expect(onDecide).not.toHaveBeenCalled();

    // Case 2: Audit findings mutated past 5,000 cap or allowedByPolicy/scanComplete flipped in place
    const mutableAudit = {
      name: "pkg-a",
      riskLevel: "low",
      allowedByPolicy: true,
      scanComplete: true,
      findings: [] as Array<{ severity: string; title: string }>,
    };
    const approval2 = {
      id: "closeout-p0-2",
      actionName: "install_pkg",
      status: "pending",
      args: { pkg: "pkg-a" },
      audit: mutableAudit,
    };
    rerender(<ApprovalCard approval={approval2} onDecide={onDecide} />);
    const allowBtn2 = screen.getByRole("button", { name: "Allow" });
    expect(allowBtn2).not.toBeDisabled();

    mutableAudit.allowedByPolicy = false;
    fireEvent.click(allowBtn2);
    await waitFor(() => {
      expect(screen.getByText(/security audit policy or scan state changed/i)).toBeInTheDocument();
    });
    expect(onDecide).not.toHaveBeenCalled();

    // Case 3: approval.status mutated out of "pending" in place before click
    const approval3 = {
      id: "closeout-p0-3",
      actionName: "run_job",
      status: "pending",
      args: { job: "backup" },
    };
    rerender(<ApprovalCard approval={approval3} onDecide={onDecide} />);
    const allowBtn3 = screen.getByRole("button", { name: "Allow" });
    approval3.status = "expired";
    fireEvent.click(allowBtn3);
    await waitFor(() => {
      expect(screen.getByText("expired")).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Allow" })).toBeNull();
    });
    expect(onDecide).not.toHaveBeenCalled();
  });

  it("P1-1: CopyButton and InlineCodeCopy reset copied=false when a 2nd clipboard write fails", async () => {
    const writeText = vi
      .fn<(text: string) => Promise<void>>()
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error("Permission denied"));
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });

    render(<CopyButton value="hello" iconOnly={false} />);
    const btn = screen.getByRole("button", { name: "Copy" });
    fireEvent.click(btn);
    await waitFor(() => expect(btn).toHaveAttribute("data-copied", "true"));

    // 2nd click rejects -> MUST reset copied to false
    fireEvent.click(btn);
    await waitFor(() => expect(btn).toHaveAttribute("data-copied", "false"));

    // Same check for InlineCodeCopy
    const writeInline = vi
      .fn<(text: string) => Promise<void>>()
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error("Clipboard denied"));
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: writeInline },
    });

    render(<InlineCodeCopy code="npm test" />);
    const inlineBtn = screen.getByRole("button", { name: "Copy npm test" });
    fireEvent.click(inlineBtn);
    await waitFor(() => expect(inlineBtn).toHaveAttribute("data-copied", "true"));

    fireEvent.click(inlineBtn);
    await waitFor(() => expect(inlineBtn).toHaveAttribute("data-copied", "false"));
  });

  it("P1-5: FileDropzone disables and guards AttachmentChip retry/remove buttons when disabled=true", () => {
    const onFilesSelected = vi.fn();
    const onRetryFile = vi.fn();
    const onRemoveFile = vi.fn();

    render(
      <FileDropzone
        disabled
        onFilesSelected={onFilesSelected}
        onRetryFile={onRetryFile}
        onRemoveFile={onRemoveFile}
        files={[
          { id: "f1", name: "report.pdf", status: "failed", error: "Upload failed" },
        ]}
      />,
    );

    const retryBtn = screen.getByRole("button", { name: "Retry report.pdf" });
    const removeBtn = screen.getByRole("button", { name: /Remove report\.pdf/i });
    expect(retryBtn).toBeDisabled();
    expect(removeBtn).toBeDisabled();

    fireEvent.click(retryBtn);
    fireEvent.click(removeBtn);
    expect(onRetryFile).not.toHaveBeenCalled();
    expect(onRemoveFile).not.toHaveBeenCalled();
  });

  it("P1-7: StatCard formats numbers deterministically with en-US default and supports explicit locale override", () => {
    const { rerender } = render(<StatCard label="Requests" value={1234567} />);
    expect(screen.getByText("1,234,567")).toBeInTheDocument();

    rerender(<StatCard label="Requests" value={1234567} locale="de-DE" />);
    expect(screen.getByText("1.234.567")).toBeInTheDocument();
  });

  it("P1-10: Queue renders explicit accessible status text for active, queued, and done items (not color/motion alone)", () => {
    render(
      <Queue
        items={[
          { id: "q1", title: "Build package", status: "active" },
          { id: "q2", title: "Run tests", status: "queued" },
          { id: "q3", title: "Lint files", status: "done" },
        ]}
      />,
    );

    const listItems = screen.getAllByRole("listitem");
    expect(listItems[0]).toHaveTextContent("Build package");
    expect(listItems[0]).toHaveTextContent("Active");
    expect(listItems[1]).toHaveTextContent("Run tests");
    expect(listItems[1]).toHaveTextContent("Queued");
    expect(listItems[2]).toHaveTextContent("Lint files");
    expect(listItems[2]).toHaveTextContent("Done");
  });

  it("P1-11: InlineCitation and Sources derive displayed hostname from validated HTTP(S) url so spoofed domain cannot mislead", () => {
    render(
      <TabulaProvider>
        <InlineCitation
          sources={[
            {
              id: "c1",
              title: "Official Advisory",
              domain: "trusted.gov",
              url: "https://phishing.example.org/advisory",
              quote: "Inspect host carefully.",
            },
          ]}
        />
        <Sources
          defaultOpen
          sources={[
            {
              id: "s1",
              title: "Security Bulletin",
              domain: "bank.example.com",
              url: "https://attacker.example.net/bulletin",
            },
            {
              id: "s2",
              title: "Unlinked Note",
              domain: "fallback.\u202Eexample.com",
              url: "javascript:alert(1)",
            },
          ]}
        />
      </TabulaProvider>,
    );

    const citationTrigger = screen.getByTestId("ai-inline-citation");
    expect(citationTrigger.textContent).toBe("phishing.example.org");
    expect(citationTrigger.textContent).not.toContain("trusted.gov");

    fireEvent.click(citationTrigger);
    expect(screen.getAllByText("phishing.example.org").length).toBeGreaterThanOrEqual(2);
    expect(screen.queryByText("trusted.gov")).toBeNull();

    expect(screen.getByText("attacker.example.net")).toBeInTheDocument();
    expect(screen.queryByText("bank.example.com")).toBeNull();
    // Fallback domain still used (and bidi-stripped) when URL is not a valid HTTP(S) link
    expect(screen.getByText("fallback.example.com")).toBeInTheDocument();
  });
});
