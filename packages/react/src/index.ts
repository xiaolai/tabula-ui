// Provider & i18n / Portal Scoping
export {
  TabulaProvider,
  TabulaPortalScope,
  ThemePackContext,
  DEFAULT_TABULA_MESSAGES,
  findNearestScopeContainer,
  useTabula,
  useThemePacks,
  useTabulaMessages,
  useTabulaStorageKey,
  useTabulaScopeRef,
  usePortalContainer,
  usePortalAnchor,
  type TabulaMessages,
  type TabulaDensity,
  type TabulaAppearance,
  type TabulaContextValue,
  type TabulaProviderProps,
  type MermaidRendererProps,
} from "./provider/index.ts";

// Core Utilities, Security Hygiene, Theme & CJK Typography
export { cn } from "./lib/utils.ts";
export { SHOWCASE_PATH, isUiComponentsShowcase } from "./lib/showcase.ts";
export {
  DEFAULT_MAX_LINES,
  stripBidiOverrides,
  truncateLines,
  safeJsonPreview,
  isSafeLinkHref,
  isSafeNavigationHref,
  type TruncatedLinesResult,
  type SafeJsonPreviewResult,
} from "./lib/sanitize.ts";
export {
  IME_SAFARI_GRACE_MS,
  COMPOSER_MIN_ROWS,
  COMPOSER_MAX_ROWS,
  SMART_SCROLL_THRESHOLD_PX,
  shouldIgnoreEnterForIme,
  shouldSendOnEnter,
  isCoarsePointerDevice,
  formatPastedImageName,
  extractClipboardImages,
  computeComposerRows,
  isNearBottom,
  type ImeGuardInput,
  type EnterPolicyInput,
  type ClipboardLike,
} from "./lib/composer.ts";
export {
  PAIRED_THEMES,
  THEME_CATALOG,
  LEGACY_THEME_TO_PAIRED,
  QUICK_THEME_STORAGE_KEY,
  resolveCanonicalThemeId,
  registerThemePack,
  getRegisteredPairedThemes,
  getRegisteredThemeCatalog,
  getThemeMeta,
  getPairedThemeId,
  getPairedThemeForMode,
  getActivePairedTheme,
  getTabulaRootAttributes,
  applyThemeToDocument,
  isDocumentDark,
  loadStoredQuickTheme,
  saveStoredQuickTheme,
  subscribeQuickThemeStorage,
  type BuiltInCanonicalThemeId,
  type BuiltInPairedThemeId,
  type CanonicalThemeId,
  type LegacyThemeId,
  type PairedThemeId,
  type PairedThemeMeta,
  type ThemeId,
  type ThemePack,
  type ThemeSelection,
  type ThemeMeta,
  type TabulaRootAttributesInput,
  type TabulaRootAttributes,
  type QuickThemeStorageOptions,
} from "./lib/theme.ts";
export {
  CJK_RANGE,
  CJK_WEIGHT_RANGES,
  LANGUAGE_FACES,
  normalizeCjkLocale,
  getCjkFontFamily,
  isCjkLocale,
  detectProseClass,
  detectScriptLang,
  pageFaces,
  loadCjkFonts,
  getProseMetrics,
  clampEffectiveFontScale,
  isSinglePaneForced,
  type CjkLocale,
  type TypographyLocale,
  type ProseVariant,
  type SystemFaces,
  type PageFace,
  type ProseMetrics,
} from "./lib/fonts.ts";
export {
  TABULA_BASE_FONT_SIZE_PX,
  TABULA_FONT_SIZE_PRESETS,
  TABULA_CJK_TRACKING_VALUES,
  TABULA_FONT_FAMILY_STACKS,
  TABULA_FONT_FAMILY_PRESETS,
  TABULA_CJK_TRACKING_PRESETS,
  TABULA_CJK_LINE_HEIGHT_PRESETS,
  resolveTypographyScale,
  applyTypographyToDocument,
  type TabulaFontFamilyPreset,
  type TabulaCjkTrackingPreset,
  type TabulaCjkLineHeightPreset,
  type TabulaTypographyPrefs,
  type TabulaFontFamilyPresetMeta,
  type TabulaCjkTrackingPresetMeta,
  type TabulaCjkLineHeightPresetMeta,
} from "./lib/typography.ts";

// Application Shells (5)
export {
  AppShell,
  SplitShell,
  AuthShell,
  PageHeader,
  SettingsSection,
  type AppShellProps,
  type SplitShellProps,
  type SplitShellRatio,
  type AuthShellProps,
  type PageHeaderProps,
  type SettingsSectionProps,
} from "./components/shells/index.ts";

// Category 1 — Layout & Surfaces
export {
  Stack,
  type StackProps,
  type StackDirection,
  type StackGap,
  type StackAlign,
  type StackJustify,
  type StackElement,
} from "./components/ui/layout.tsx";
export {
  Surface,
  type SurfaceProps,
  type SurfaceTone,
  type SurfaceRadius,
  type SurfacePadding,
  type SurfaceElement,
} from "./components/ui/surface.tsx";
export { NavRow, type NavRowProps } from "./components/ui/nav-row.tsx";

// Category 2 — Actions & Controls
export {
  Button,
  ShadcnButton,
  buttonVariants,
  type ButtonProps,
  type ButtonVariant,
  type ButtonSize,
  type ShadcnButtonProps,
} from "./components/ui/button.tsx";
export {
  IconButton,
  iconButtonVariants,
  type IconButtonProps,
} from "./components/ui/icon-button.tsx";
export {
  SegmentedControl,
  type SegmentedControlProps,
  type SegmentedOption,
} from "./components/ui/segmented-control.tsx";
export {
  SplitButton,
  type SplitButtonAction,
  type SplitButtonProps,
} from "./components/ui/split-button.tsx";
export {
  FilterChip,
  SuggestionChip,
  InputChip,
  type FilterChipProps,
  type SuggestionChipProps,
  type InputChipProps,
} from "./components/ui/chip.tsx";
export { Badge, badgeVariants, type BadgeProps } from "./components/ui/badge.tsx";
export { StatusDot, type StatusTone, type StatusDotProps } from "./components/ui/status-dot.tsx";

// Category 3 — Forms, Inputs & Universal Pickers
export { Input, type InputProps } from "./components/ui/input.tsx";
export { SearchInput, type SearchInputProps } from "./components/ui/search-input.tsx";
export { SecretInput, type SecretInputProps } from "./components/ui/secret-input.tsx";
export { Textarea, type TextareaProps } from "./components/ui/textarea.tsx";
export { Label } from "./components/ui/label.tsx";
export {
  FormField,
  FormFieldContext,
  useFormField,
  type FormFieldProps,
  type FormFieldContextValue,
} from "./components/ui/form-field.tsx";
export {
  Select,
  SelectGroup,
  SelectValue,
  SelectTrigger,
  SelectContent,
  SelectLabel,
  SelectSeparator,
  SelectItem,
  type SelectContentProps,
} from "./components/ui/select.tsx";
export { Combobox, type ComboboxOption, type ComboboxProps } from "./components/ui/combobox.tsx";
export {
  MultiSelect,
  type MultiSelectOption,
  type MultiSelectProps,
} from "./components/ui/multi-select.tsx";
export {
  DatePicker,
  DateRangePicker,
  type DatePickerProps,
  type DateRangePickerProps,
  type DateRangeValue,
} from "./components/ui/date-picker.tsx";
export { Switch, type SwitchProps } from "./components/ui/switch.tsx";
export { Checkbox, type CheckboxProps } from "./components/ui/checkbox.tsx";
export {
  RadioGroup,
  RadioGroupItem,
  RadioCard,
  type RadioCardProps,
} from "./components/ui/radio-group.tsx";
export { Slider, type SliderProps } from "./components/ui/slider.tsx";
export {
  FileDropzone,
  AttachmentChip,
  FileChip,
  type FileDropzoneProps,
  type AttachmentChipItem,
  type AttachmentChipProps,
  type FileChipItem,
  type FileChipProps,
} from "./components/ui/file-dropzone.tsx";

// Category 4 — Navigation & Chrome
export { TopHeader, type TopHeaderProps } from "./components/ui/top-header.tsx";
export {
  Breadcrumb,
  Breadcrumbs,
  type BreadcrumbItem,
  type BreadcrumbProps,
  type BreadcrumbsProps,
} from "./components/ui/breadcrumbs.tsx";
export {
  Stepper,
  type StepItem,
  type StepStatus,
  type StepperProps,
} from "./components/ui/stepper.tsx";
export {
  Pagination,
  LoadOlderButton,
  type PaginationProps,
} from "./components/ui/pagination.tsx";
export {
  MobileBottomNav,
  type MobileBottomNavItem,
  type MobileBottomNavProps,
} from "./components/ui/mobile-bottom-nav.tsx";
export {
  Accordion,
  AccordionItem,
  AccordionTrigger,
  AccordionContent,
} from "./components/ui/accordion.tsx";
export {
  Tabs,
  TabsList,
  TabsTrigger,
  TabsContent,
  type TabsVariant,
  type TabsProps,
  type TabsListProps,
  type TabsTriggerProps,
} from "./components/ui/tabs.tsx";
export {
  Collapsible,
  CollapsibleTrigger,
  CollapsibleContent,
} from "./components/ui/collapsible.tsx";
export { ScrollArea } from "./components/ui/scroll-area.tsx";
export { Separator } from "./components/ui/separator.tsx";
export {
  SidebarProvider,
  Sidebar,
  SidebarHeader,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuButton,
  SidebarInset,
  SidebarTrigger,
  useSidebar,
  type SidebarMenuButtonProps,
} from "./components/ui/sidebar.tsx";
export { ContactRow, type ContactRowProps } from "./components/ContactRow.tsx";

// Category 5 — Data Display & Feedback
export {
  ShadcnCard,
  cardVariants,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  CardFooter,
  type ShadcnCardProps,
} from "./components/ui/card.tsx";
export { KeyValueList, type KeyValueItem, type KeyValueListProps } from "./components/ui/key-value-list.tsx";
export { StatCard, KpiRow, type StatCardProps } from "./components/ui/stat-card.tsx";
export {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
  TableCaption,
  type TableProps,
} from "./components/ui/table.tsx";
export {
  Avatar,
  AvatarImage,
  AvatarFallback,
  AvatarGroup,
  type AvatarProps,
  type AvatarSize,
  type AvatarGroupItem,
} from "./components/ui/avatar.tsx";
export { ProgressBar, type ProgressBarProps } from "./components/ui/progress.tsx";
export {
  Spinner,
  Loader,
  type SpinnerProps,
  type LoaderProps,
} from "./components/ui/spinner.tsx";
export {
  Skeleton,
  SkeletonText,
  SkeletonAvatarRow,
  SkeletonCard,
  SkeletonTableRow,
} from "./components/ui/skeleton.tsx";
export { EmptyState, type EmptyStateProps } from "./components/ui/empty-state.tsx";
export { Alert, type AlertProps, type AlertTone } from "./components/ui/alert.tsx";
export {
  Toaster,
  toast,
  dismissToast,
  type ToastTone,
  type ToastInput,
  type ToastItem,
  type ToastActionSpec,
} from "./components/ui/toast.tsx";

// Category 6 — Overlays & Menus
export {
  Dialog,
  DialogTrigger,
  DialogPortal,
  DialogClose,
  DialogOverlay,
  DialogContent,
  DialogHeader,
  DialogFooter,
  DialogTitle,
  DialogDescription,
  type DialogContentProps,
} from "./components/ui/dialog.tsx";
export { ConfirmDialog, type ConfirmDialogProps } from "./components/ui/confirm-dialog.tsx";
export {
  Sheet,
  SheetTrigger,
  SheetClose,
  SheetPortal,
  SheetOverlay,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
  type SheetContentProps,
} from "./components/ui/sheet.tsx";
export {
  Popover,
  PopoverTrigger,
  PopoverAnchor,
  PopoverClose,
  PopoverContent,
  type PopoverContentProps,
} from "./components/ui/popover.tsx";
export {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuCheckboxItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuGroup,
  DropdownMenuPortal,
  DropdownMenuSub,
  DropdownMenuSubTrigger,
  DropdownMenuSubContent,
  DropdownMenuShortcut,
  type DropdownMenuContentProps,
  type DropdownMenuItemProps,
  type DropdownMenuSubContentProps,
} from "./components/ui/dropdown-menu.tsx";
export {
  ContextMenu,
  ContextMenuTrigger,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuCheckboxItem,
  ContextMenuLabel,
  ContextMenuSeparator,
  ContextMenuGroup,
  ContextMenuPortal,
  ContextMenuSub,
  ContextMenuSubTrigger,
  ContextMenuSubContent,
  ContextMenuRadioGroup,
  type ContextMenuContentProps,
  type ContextMenuItemProps,
  type ContextMenuSubContentProps,
} from "./components/ui/context-menu.tsx";
export {
  CommandPalette,
  type CommandPaletteItem,
  type CommandPaletteProps,
} from "./components/ui/command-palette.tsx";
export {
  TooltipProvider,
  Tooltip,
  TooltipTrigger,
  TooltipContent,
  type TooltipContentProps,
} from "./components/ui/tooltip.tsx";

// Light Core Composites
export { PairedThemeMenuItems, type PairedThemeMenuItemsProps } from "./components/ThemeMenu.tsx";
export { Card, type CardProps } from "./components/Card.tsx";
export { CopyButton, COPY_CONFIRM_MS, type CopyButtonProps } from "./components/CopyButton.tsx";
export {
  OtpSignInView,
  type OtpSignInViewProps,
  type OtpCodeRequestResult,
} from "./components/OtpSignInView.tsx";
export { Dropdown, type DropdownOption, type DropdownProps } from "./components/Dropdown.tsx";
export {
  DataTable,
  type DataColumn,
  type DataTableProps,
  type SortDirection,
} from "./components/DataTable.tsx";
export { ErrorBoundary, type ErrorBoundaryProps } from "./components/ErrorBoundary.tsx";
