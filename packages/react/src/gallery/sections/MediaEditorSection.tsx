import { useState } from "react";
import { AudioPlayer } from "../../components/ai/audio-player.tsx";
import { VideoPlayer } from "../../components/ai/video-player.tsx";
import { MarkdownEditor } from "../../components/ui/markdown-editor.tsx";
import { ComponentSpec } from "../Specimen.tsx";

const SAMPLE_MARKDOWN = `# Release Brief — Tabula Web Next

Single-border **MarkdownEditor** with live \`MarkdownView\` preview, formatting toolbar (\`⌘B\` / \`⌘I\`), and Mermaid diagrams.

> Built 100% on semantic CSS tokens with zero external CDN requests.

- [x] Tokenize all colors, radii, motion & layout geometry
- [x] Dedicated Media & Editor section with AudioPlayer, VideoPlayer & MarkdownEditor

\`\`\`mermaid
flowchart LR
  Write[Write Pane] --> Preview[MarkdownView]
  Preview --> Ship[Verified Release]
\`\`\`
`;

export interface MediaEditorSectionProps {
  showItem: (name: string, keywords: string) => boolean;
}

export function MediaEditorSection({ showItem }: MediaEditorSectionProps) {
  const [markdownDoc, setMarkdownDoc] = useState(SAMPLE_MARKDOWN);

  const showAudio = showItem(
    "Audio Player",
    "audio player waveform scrubber sound podcast voice synth speed volume mute",
  );
  const showVideo = showItem(
    "Video Player",
    "video player media canvas captions cc subtitles pip fullscreen playback speed scrub",
  );
  const showEditor = showItem(
    "Markdown Editor",
    "markdown editor gfm write split preview toolbar mermaid bold italic code",
  );

  if (!showAudio && !showVideo && !showEditor) return null;

  return (
    <div id="cat-media-editor" className="scroll-mt-16 flex min-w-0 max-w-full flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 className="m-0 text-lg font-semibold tracking-[var(--tracking-tight)] text-foreground">
          Media &amp; Editor
        </h2>
        <p className="m-0 text-xs text-muted-foreground">
          First-class offline-ready Audio Player, 16:9 Video Player with live captions and keyboard shortcuts, and split-pane Markdown Editor with live Mermaid preview.
        </p>
      </div>

      {showAudio ? (
        <ComponentSpec
          id="spec-audio-player"
          title="Audio Player"
          status="Upgraded"
          description="Interactive waveform scrubber with pointer drag, offline WebAudio synth fallback, ±15s skip controls, mute & volume slider, and 0.75x–2x playback speed."
          importSnippet='import { AudioPlayer } from "@tabula-ui/react/media";'
        >
          <AudioPlayer
            title="Daily Team Standup Briefing"
            subtitle="Tabula Voice Brief · Washi & Sumi Release"
            durationSec={54}
          />
        </ComponentSpec>
      ) : null}

      {showVideo ? (
        <ComponentSpec
          id="spec-video-player"
          title="Video Player"
          status="New"
          description="16:9 responsive player with token-synced animated canvas fallback, hover scrub timestamp pill, ±10s skip, CC captions, PiP, fullscreen, and keyboard shortcuts (Space, ←/→, M, C, F)."
          importSnippet='import { VideoPlayer } from "@tabula-ui/react/media";'
        >
          <div className="mx-auto w-full max-w-3xl">
            <VideoPlayer
              title="Tabula Runtime Pipeline Walkthrough"
              durationSec={42}
            />
          </div>
        </ComponentSpec>
      ) : null}

      {showEditor ? (
        <ComponentSpec
          id="spec-markdown-editor"
          title="Markdown Editor"
          status="New"
          description="Full-featured Markdown editor with circular formatting toolbar (Bold, Italic, Heading, Quote, Code, Code Block, Lists, Link, Table, Mermaid), responsive Write | Split | Preview switcher (collapsing to Write | Preview below 768px), single-outermost-border focus shell, and live MarkdownView preview."
          importSnippet='import { MarkdownEditor } from "@tabula-ui/react/ai";'
        >
          <MarkdownEditor
            value={markdownDoc}
            onChange={setMarkdownDoc}
            defaultMode="split"
            ariaLabel="Release brief markdown editor"
          />
        </ComponentSpec>
      ) : null}
    </div>
  );
}
