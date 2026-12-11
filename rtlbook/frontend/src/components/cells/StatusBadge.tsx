import type { ExecutionStatus } from "../../types/notebook";

const STYLES: Record<ExecutionStatus, { label: string; className: string }> = {
  idle: { label: "Idle", className: "bg-gray-100 text-gray-500 dark:bg-gray-700 dark:text-gray-400" },
  running: {
    label: "Running…",
    className: "bg-blue-100 text-blue-700 animate-pulse dark:bg-blue-950 dark:text-blue-300",
  },
  success: { label: "Success", className: "bg-green-100 text-green-700 dark:bg-green-950 dark:text-green-300" },
  error: { label: "Error", className: "bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300" },
};

interface StatusBadgeProps {
  status: ExecutionStatus;
  /** Overrides the default label for this status (e.g. "Rendered" for
   * markdown, "Compiled" for an RTL+testbench pair) - the default is a
   * reasonable generic fallback, not meant to fit every cell type. */
  label?: string;
}

export function StatusBadge({ status, label }: StatusBadgeProps) {
  const style = STYLES[status];
  return (
    <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${style.className}`}>
      {label ?? style.label}
    </span>
  );
}
