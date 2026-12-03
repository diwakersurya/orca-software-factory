import * as stylex from "@stylexjs/stylex";
import type { LucideIcon } from "lucide-react";

export * from "./iconMap.ts";

const badgeStyles = stylex.create({
  root: {
    width: 32,
    height: 32,
    borderRadius: 8,
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
    backgroundColor: "var(--factory-accent-soft)",
    color: "var(--factory-accent)",
  },
  sm: {
    width: 26,
    height: 26,
    borderRadius: 7,
  },
  success: {
    backgroundColor: "rgba(5, 150, 105, 0.12)",
    color: "var(--factory-emerald)",
  },
  warning: {
    backgroundColor: "rgba(217, 119, 6, 0.12)",
    color: "var(--factory-amber)",
  },
  error: {
    backgroundColor: "rgba(220, 38, 38, 0.12)",
    color: "var(--factory-crimson)",
  },
  neutral: {
    backgroundColor: "var(--factory-surface-raised)",
    color: "var(--factory-muted)",
  },
});

export type IconBadgeTone = "accent" | "success" | "warning" | "error" | "neutral";

export function IconBadge({
  icon: IconComponent,
  size = "md",
  tone = "accent",
}: {
  icon: LucideIcon;
  size?: "sm" | "md";
  tone?: IconBadgeTone;
}) {
  return (
    <span
      aria-hidden="true"
      {...stylex.props(
        badgeStyles.root,
        size === "sm" && badgeStyles.sm,
        tone === "success" && badgeStyles.success,
        tone === "warning" && badgeStyles.warning,
        tone === "error" && badgeStyles.error,
        tone === "neutral" && badgeStyles.neutral,
      )}
    >
      <IconComponent size={size === "sm" ? 14 : 17} />
    </span>
  );
}
