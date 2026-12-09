import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { Loader2 } from "lucide-react";
import { cn } from "../../lib/utils.ts";

export const buttonVariants = cva(
  "tb-btn tb-motion-interactive tb-press inline-flex cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-full text-compact font-medium tracking-control disabled:pointer-events-none disabled:opacity-40 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default:
          "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-fg)] hover:bg-[var(--btn-primary-hover)] hover:text-[var(--btn-primary-fg)]",
        tonal:
          "bg-[var(--btn-tonal-bg)] text-[var(--btn-tonal-fg)] hover:bg-[var(--btn-tonal-hover)] hover:text-[var(--btn-tonal-fg)]",
        secondary:
          "bg-[var(--btn-secondary-bg)] text-[var(--btn-secondary-fg)] hover:bg-[var(--btn-secondary-hover)] hover:text-[var(--btn-secondary-fg)]",
        chip:
          "border border-[var(--btn-chip-border)] bg-[var(--btn-chip-bg)] text-foreground hover:border-[var(--btn-chip-hover-border)] hover:bg-[var(--btn-chip-hover-bg)] hover:text-[var(--btn-chip-hover-fg)]",
        outline:
          "border border-border-field bg-card text-foreground hover:border-border-field-hover hover:bg-[var(--btn-secondary-bg)]",
        ghost:
          "bg-transparent text-foreground hover:bg-[var(--btn-ghost-hover)] hover:text-foreground",
        destructive:
          "bg-[var(--btn-danger-bg)] text-[var(--btn-danger-fg)] hover:bg-[var(--btn-danger-hover)] hover:text-[var(--btn-danger-fg)]",
        destructiveSolid:
          "bg-destructive-fill text-destructive-foreground hover:brightness-95",
        link: "bg-transparent text-link-fg underline-offset-4 hover:text-link-hover-fg hover:underline active:scale-100",
      },
      size: {
        default: "h-9 px-4",
        sm: "h-8 px-3.5 text-compact",
        lg: "h-10 px-5 text-sm",
        icon: "h-8 w-8 p-0 tb-press-sm",
      },
    },
    defaultVariants: {
      variant: "secondary",
      size: "default",
    },
  },
);

export type ButtonVariant =
  | "default"
  | "primary"
  | "filled"
  | "tonal"
  | "secondary"
  | "chip"
  | "outline"
  | "outlined"
  | "ghost"
  | "danger"
  | "destructive"
  | "danger-solid"
  | "destructive-solid"
  | "destructiveSolid"
  | "link";

export type ButtonSize = "default" | "md" | "sm" | "lg" | "icon";

export interface ButtonProps
  extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "color"> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  active?: boolean;
  asChild?: boolean;
  loading?: boolean;
  leadingIcon?: React.ReactNode;
  trailingIcon?: React.ReactNode;
}

export type ShadcnButtonProps = ButtonProps;

function resolveVariant(
  variant: ButtonVariant | undefined,
  active: boolean,
): NonNullable<VariantProps<typeof buttonVariants>["variant"]> {
  if (active || variant === "primary" || variant === "filled") return "default";
  if (variant === "tonal") return "tonal";
  if (variant === "danger" || variant === "destructive") return "destructive";
  if (
    variant === "danger-solid" ||
    variant === "destructive-solid" ||
    variant === "destructiveSolid"
  ) {
    return "destructiveSolid";
  }
  if (variant === "ghost") return "ghost";
  if (variant === "chip") return "chip";
  if (variant === "outline" || variant === "outlined") return "outline";
  if (variant === "link") return "link";
  if (variant === "secondary" || variant === "default" || variant === undefined) return "secondary";
  return "secondary";
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant,
      size = "md",
      active = false,
      asChild = false,
      loading = false,
      leadingIcon,
      trailingIcon,
      disabled,
      type = "button",
      onClick,
      onKeyDown,
      children,
      ...props
    },
    ref,
  ) => {
    const Comp = asChild ? Slot : "button";
    const resolvedVariant = resolveVariant(variant, active);
    const resolvedSize = size === "md" ? "default" : size;
    const isInactive = Boolean(disabled || loading);
    const isDanger =
      variant === "danger" ||
      variant === "destructive" ||
      variant === "danger-solid" ||
      variant === "destructive-solid" ||
      variant === "destructiveSolid";

    // P1-08: Block click & Enter/Space activation when disabled/loading on asChild slotted controls.
    const handleClick: React.MouseEventHandler<HTMLButtonElement> = (event) => {
      if (isInactive) {
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      onClick?.(event);
    };

    const handleKeyDown: React.KeyboardEventHandler<HTMLButtonElement> = (event) => {
      if (isInactive && (event.key === "Enter" || event.key === " ")) {
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      onKeyDown?.(event);
    };

    const mergedClassName = cn(
      (variant === "primary" || variant === "filled") && "tb-btn--primary",
      isDanger && "tb-btn--danger",
      variant === "ghost" && "tb-btn--ghost",
      active && "tb-btn--active",
      isInactive && asChild && "pointer-events-none opacity-40",
      buttonVariants({ variant: resolvedVariant, size: resolvedSize }),
      className,
    );

    // P1-17: Always keep a single stable `<Slot>` tree for `asChild` (no Slot <-> cloneElement swap)
    // so toggling disabled/loading never remounts the child element or overwrites its ref.
    let slottedChild = children;
    let isSlottedNativeButton = false;
    let resolvedSlottedButtonType: React.ButtonHTMLAttributes<HTMLButtonElement>["type"] = undefined;
    let resolvedDataSlot =
      typeof (props as Record<string, unknown>)["data-slot"] === "string"
        ? ((props as Record<string, unknown>)["data-slot"] as string)
        : "button";

    if (asChild && React.isValidElement<Record<string, unknown>>(children)) {
      const childProps = children.props ?? {};
      if (typeof childProps["data-slot"] === "string") {
        resolvedDataSlot = childProps["data-slot"];
      }
      if (children.type === "button") {
        isSlottedNativeButton = true;
        resolvedSlottedButtonType =
          typeof childProps.type === "string"
            ? (childProps.type as React.ButtonHTMLAttributes<HTMLButtonElement>["type"])
            : type;
      }
      if (isInactive) {
        const nativeDisableable =
          typeof children.type === "string" &&
          (children.type === "button" ||
            children.type === "input" ||
            children.type === "select" ||
            children.type === "textarea" ||
            children.type === "fieldset");
        // Strip child href & interactive handlers ONLY while inactive; enforce tabIndex=-1 & aria-disabled=true
        // directly on the cloned child so explicit child props cannot override Radix Slot's inactive semantics (Wave J).
        slottedChild = React.cloneElement(children, {
          ...(nativeDisableable ? { disabled: true } : {}),
          ...(typeof childProps.href === "string" ? { href: undefined } : {}),
          tabIndex: -1,
          "aria-disabled": true,
          onClick: undefined,
          onKeyDown: undefined,
        });
      }
    }

    return (
      <Comp
        data-slot={resolvedDataSlot}
        {...props}
        ref={ref}
        data-variant={resolvedVariant}
        data-disabled={isInactive ? "true" : undefined}
        type={asChild ? (isSlottedNativeButton ? resolvedSlottedButtonType : undefined) : type}
        disabled={asChild ? undefined : isInactive}
        aria-disabled={isInactive ? true : props["aria-disabled"]}
        aria-busy={loading ? true : props["aria-busy"]}
        tabIndex={asChild && isInactive ? -1 : props.tabIndex}
        onClick={handleClick}
        onKeyDown={handleKeyDown}
        className={mergedClassName}
      >
        {asChild ? (
          slottedChild
        ) : (
          <>
            {loading ? <Loader2 className="size-3.5 animate-spin" aria-hidden="true" /> : leadingIcon}
            {children}
            {!loading ? trailingIcon : null}
          </>
        )}
      </Comp>
    );
  },
);
Button.displayName = "Button";

/** @deprecated Use canonical `Button` from `@tabula-ui/react`. */
export const ShadcnButton = Button;
