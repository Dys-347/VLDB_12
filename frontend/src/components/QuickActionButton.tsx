import { cn } from "@/lib/utils";

interface QuickActionButtonProps {
  icon: React.ReactNode;
  label?: string;
  variant?: "primary" | "danger" | "secondary" | "ghost";
  size?: "sm" | "md" | "lg";
  onClick?: () => void;
  className?: string;
  disabled?: boolean;
  shortcut?: string;
  active?: boolean;
}

export default function QuickActionButton({
  icon,
  label,
  variant = "primary",
  size = "md",
  onClick,
  className,
  disabled = false,
  shortcut,
  active = false,
}: QuickActionButtonProps) {
  const variantStyles = {
    primary: cn(
      "bg-teal-primary text-text-inverse hover:bg-teal-primary/90",
      active && "bg-green-hud text-text-inverse"
    ),
    danger: "bg-red-danger text-text-primary hover:bg-red-danger/90 animate-pulse-red",
    secondary: cn(
      "bg-bg-surface border border-border-default text-text-primary hover:bg-bg-hover hover:border-border-hover",
      active && "border-teal-primary text-teal-primary bg-teal-primary/10"
    ),
    ghost: "bg-transparent text-text-secondary hover:text-text-primary hover:bg-bg-surface/50",
  };

  const sizeStyles = {
    sm: "w-10 h-10",
    md: "h-10 px-4 gap-2",
    lg: "h-14 px-6 gap-2",
  };

  const isCircular = !label;

  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "relative inline-flex items-center justify-center rounded-lg font-medium",
        "transition-all duration-150",
        "active:scale-95 hover:scale-105 disabled:opacity-50 disabled:pointer-events-none",
        variantStyles[variant],
        isCircular ? "w-10 h-10" : sizeStyles[size],
        isCircular && size === "lg" && "w-14 h-14",
        isCircular && size === "sm" && "w-8 h-8",
        className
      )}
      title={shortcut ? `${label} (${shortcut})` : label}
    >
      {icon}
      {label && (
        <span className="text-xs font-medium tracking-wide">{label}</span>
      )}
      {shortcut && (
        <kbd className="absolute -top-1 -right-1 min-w-4 h-4 px-1 rounded text-[9px] bg-bg-surface border border-border-default text-text-muted leading-none flex items-center justify-center">
          {shortcut}
        </kbd>
      )}
    </button>
  );
}


