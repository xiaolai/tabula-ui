import { useState } from "react";
import { Command, Copy, Info, MoreHorizontal, Sliders, Trash2 } from "lucide-react";
import { Button } from "../../components/ui/button.tsx";
import { ConfirmDialog } from "../../components/ui/confirm-dialog.tsx";
import {
  ContextMenu,
  ContextMenuCheckboxItem,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuLabel,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from "../../components/ui/context-menu.tsx";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "../../components/ui/dialog.tsx";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "../../components/ui/dropdown-menu.tsx";
import { IconButton } from "../../components/ui/icon-button.tsx";
import { Input } from "../../components/ui/input.tsx";
import { Surface } from "../../components/ui/surface.tsx";
import { Popover, PopoverContent, PopoverTrigger } from "../../components/ui/popover.tsx";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "../../components/ui/sheet.tsx";
import { toast } from "../../components/ui/toast.tsx";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "../../components/ui/tooltip.tsx";
import { ComponentSpec } from "../Specimen.tsx";

export interface OverlaysSectionProps {
  onOpenCommandPalette: () => void;
  showItem: (name: string, keywords: string) => boolean;
}

export function OverlaysSection({ onOpenCommandPalette, showItem }: OverlaysSectionProps) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [sheetSide, setSheetSide] = useState<"left" | "right" | "bottom" | "top" | null>(null);
  const [autoScroll, setAutoScroll] = useState(true);
  const [pinItem, setPinItem] = useState(false);

  const showDialogs = showItem("Dialog, ConfirmDialog & Sheet Drawers", "dialog modal confirm alert dialog delete sheet drawer bottom left right");
  const showMenus = showItem("Popover, DropdownMenu, ContextMenu, CommandPalette & Tooltip", "popover dropdown menu context menu right click command palette spotlight tooltip");

  if (!showDialogs && !showMenus) return null;

  return (
    <div id="cat-overlays" className="scroll-mt-16 flex min-w-0 max-w-full flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 className="m-0 text-lg font-semibold tracking-[var(--tracking-tight)] text-foreground">
          Overlays &amp; Menus
        </h2>
        <p className="m-0 text-xs text-muted-foreground">
          100% live interactive modals, destructive confirmation dialogs, directional sheets, popovers, dropdown/context menus, ⌘K spotlight palette, and neutral inverted tooltips.
        </p>
      </div>

      {showDialogs ? (
        <ComponentSpec
          id="spec-dialogs-sheets"
          title="Dialog, ConfirmDialog & Sheet Drawers"
          status="Upgraded"
          description="Elevated modals with circular Close buttons, typed phrase destructive ConfirmDialog, and 4-direction Sheets with mobile drag handle."
          importSnippet='import { Dialog, ConfirmDialog, Sheet } from "@tabula-ui/react";'
        >
          <div className="flex flex-wrap items-center gap-2.5">
            <Dialog>
              <DialogTrigger asChild>
                <Button size="sm" variant="primary" data-testid="open-demo-dialog">
                  Open Dialog
                </Button>
              </DialogTrigger>
              <DialogContent size="md">
                <DialogHeader>
                  <DialogTitle>Edit Agent Identity</DialogTitle>
                  <DialogDescription>
                    Changes apply immediately across paired workstations and mobile sessions.
                  </DialogDescription>
                </DialogHeader>
                <div className="flex flex-col gap-3">
                  <label className="flex flex-col gap-1.5 text-xs font-medium text-foreground">
                    <span>Display Name</span>
                    <Input defaultValue="Maya Lin" />
                  </label>
                  <label className="flex flex-col gap-1.5 text-xs font-medium text-foreground">
                    <span>Role Summary</span>
                    <Input defaultValue="Planner & Release Ops" />
                  </label>
                </div>
                <DialogFooter>
                  <DialogClose asChild>
                    <Button variant="secondary">Cancel</Button>
                  </DialogClose>
                  <DialogClose asChild>
                    <Button
                      variant="primary"
                      onClick={() => toast({ title: "Saved agent identity", tone: "success" })}
                    >
                      Save Changes
                    </Button>
                  </DialogClose>
                </DialogFooter>
              </DialogContent>
            </Dialog>

            <Button size="sm" variant="danger" onClick={() => setConfirmOpen(true)}>
              Open ConfirmDialog (DELETE Guard)
            </Button>

            <ConfirmDialog
              open={confirmOpen}
              onOpenChange={setConfirmOpen}
              title="Delete runtime instance?"
              description="This permanently removes local container snapshots and cannot be undone."
              confirmLabel="Delete Forever"
              confirmPhrase="DELETE"
              busy={confirmBusy}
              onConfirm={() => {
                setConfirmBusy(true);
                setTimeout(() => {
                  setConfirmBusy(false);
                  setConfirmOpen(false);
                  toast({ title: "Instance deleted", tone: "destructive" });
                }, 600);
              }}
            />

            {(["left", "right", "bottom", "top"] as const).map((side) => (
              <Button key={side} size="sm" variant="secondary" onClick={() => setSheetSide(side)}>
                Sheet ({side})
              </Button>
            ))}

            <Sheet open={sheetSide !== null} onOpenChange={(open) => !open && setSheetSide(null)}>
              <SheetContent side={sheetSide ?? "right"}>
                <SheetHeader>
                  <SheetTitle className="capitalize">{sheetSide} Sheet Drawer</SheetTitle>
                </SheetHeader>
                <p className="m-0 text-sm text-muted-foreground">
                  Responsive Sheet drawer using pure-white light / cool-graphite dark elevation tokens and a circular icon-only Close control.
                </p>
                <div className="mt-auto pt-4">
                  <Button variant="primary" onClick={() => setSheetSide(null)}>
                    Done
                  </Button>
                </div>
              </SheetContent>
            </Sheet>
          </div>
        </ComponentSpec>
      ) : null}

      {showMenus ? (
        <ComponentSpec
          id="spec-menus-palette"
          title="Popover, DropdownMenu, ContextMenu, CommandPalette (⌘K) & Tooltip"
          status="New"
          description="Live overlay menus, 0ms ⌘K CommandPalette jumper, right-click ContextMenu, and neutral inverted Tooltips."
          importSnippet='import { Popover, DropdownMenu, ContextMenu, CommandPalette, Tooltip } from "@tabula-ui/react";'
        >
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center gap-2.5">
              <Button
                size="sm"
                variant="tonal"
                leadingIcon={<Command className="size-3.5" />}
                data-testid="open-command-palette"
                onClick={onOpenCommandPalette}
              >
                Open CommandPalette (⌘K)
              </Button>

              <Popover>
                <PopoverTrigger asChild>
                  <Button size="sm" variant="secondary" leadingIcon={<Sliders className="size-3.5" />}>
                    Open Popover
                  </Button>
                </PopoverTrigger>
                <PopoverContent align="start">
                  <div className="flex flex-col gap-2">
                    <strong className="text-sm font-semibold text-foreground">Quick Filter</strong>
                    <p className="m-0 text-xs text-muted-foreground">
                      Popovers sit at --z-popover with whisper-thin hairlines and --shadow-popover.
                    </p>
                    <Input inputSize="sm" placeholder="Filter by tag..." />
                  </div>
                </PopoverContent>
              </Popover>

              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button size="sm" variant="outline" trailingIcon={<MoreHorizontal className="size-3.5" />}>
                    DropdownMenu
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start">
                  <DropdownMenuLabel>Thread Actions</DropdownMenuLabel>
                  <DropdownMenuItem onSelect={() => toast({ title: "Copied permalink" })}>
                    <Copy className="size-3.5" aria-hidden="true" />
                    <span>Copy Link</span>
                    <DropdownMenuShortcut>⌘C</DropdownMenuShortcut>
                  </DropdownMenuItem>
                  <DropdownMenuCheckboxItem checked={autoScroll} onCheckedChange={(v) => setAutoScroll(v === true)}>
                    Auto-scroll transcript
                  </DropdownMenuCheckboxItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem destructive onSelect={() => toast({ title: "Archived thread", tone: "destructive" })}>
                    <Trash2 className="size-3.5" aria-hidden="true" />
                    <span>Archive Thread</span>
                    <DropdownMenuShortcut>⌫</DropdownMenuShortcut>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>

              <TooltipProvider delayDuration={120}>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <IconButton ariaLabel="Neutral tooltip info" variant="outlined">
                      <Info aria-hidden="true" />
                    </IconButton>
                  </TooltipTrigger>
                  <TooltipContent>Inverted neutral tooltip (never blue)</TooltipContent>
                </Tooltip>
              </TooltipProvider>
            </div>

            <ContextMenu>
              <ContextMenuTrigger asChild>
                <Surface
                  tone="subtle"
                  className="flex cursor-context-menu items-center justify-center border border-dashed border-border-hover px-4 py-6 text-center text-xs text-muted-foreground"
                >
                  Right-click (or Control-click) anywhere inside this zone to open the ContextMenu
                </Surface>
              </ContextMenuTrigger>
              <ContextMenuContent>
                <ContextMenuLabel>Specimen Context</ContextMenuLabel>
                <ContextMenuItem onSelect={() => toast({ title: "Copied specimen path" })}>
                  <Copy className="size-3.5" aria-hidden="true" />
                  <span>Copy Path</span>
                </ContextMenuItem>
                <ContextMenuCheckboxItem checked={pinItem} onCheckedChange={(v) => setPinItem(v === true)}>
                  Pin to top
                </ContextMenuCheckboxItem>
                <ContextMenuSeparator />
                <ContextMenuItem destructive onSelect={() => toast({ title: "Reset demo", tone: "warning" })}>
                  <Trash2 className="size-3.5" aria-hidden="true" />
                  <span>Reset State</span>
                </ContextMenuItem>
              </ContextMenuContent>
            </ContextMenu>
          </div>
        </ComponentSpec>
      ) : null}
    </div>
  );
}
