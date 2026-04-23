"use client"

import type { ReactNode } from "react"
import type { LucideIcon } from "lucide-react"

import { useI18n } from "@/components/i18n-provider"
import {
  getPermissionFlags,
  type DeviceProcess,
  type PermissionFlags,
  type User,
} from "@/lib/api"
import { cn } from "@/lib/utils"

export type TranslateFn = (message: string, variables?: Record<string, string | number>) => string

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block space-y-2">
      <span className="text-[13px] font-medium text-foreground">{label}</span>
      {children}
    </label>
  )
}

export function Notice({
  tone,
  children,
}: {
  tone: "success" | "error"
  children: ReactNode
}) {
  return (
    <div
      className={cn(
        "rounded-2xl border px-3.5 py-2.5 text-[13px] shadow-sm",
        tone === "success"
          ? "border-emerald-300/60 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200"
          : "border-destructive/30 bg-destructive/10 text-destructive dark:border-destructive/40 dark:bg-destructive/15",
      )}
    >
      {children}
    </div>
  )
}

export function MutedBox({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-2xl border border-border/70 bg-secondary/50 px-3.5 py-2.5 text-[13px] leading-5 text-muted-foreground">
      {children}
    </div>
  )
}

export function MiniStat({
  label,
  value,
  icon: Icon,
}: {
  label: string
  value: number
  icon: LucideIcon
}) {
  return (
    <div className="rounded-2xl border border-border/70 bg-card px-4 py-3">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-sm text-muted-foreground">{label}</span>
        <Icon className="h-4 w-4 text-muted-foreground" />
      </div>
      <p className="text-2xl font-semibold text-foreground">{value}</p>
    </div>
  )
}

export function MiniInfo({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-border/70 bg-secondary/35 px-4 py-3">
      <p className="text-xs uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="mt-1 text-sm font-medium text-foreground">{value}</p>
    </div>
  )
}

export function InfoBlock({ label, value }: { label: string; value: string | null | undefined }) {
  const { t } = useI18n()

  return (
    <div className="rounded-2xl border border-border/70 bg-secondary/35 px-3.5 py-3">
      <p className="text-[13px] font-medium text-foreground">{label}</p>
      <p className="mt-1.5 whitespace-pre-wrap text-[13px] leading-5 text-muted-foreground">
        {value || t("N/A")}
      </p>
    </div>
  )
}

export const permissionOptions: Array<{
  key: keyof PermissionFlags
  label: string
  description: string
}> = [
  {
    key: "can_view_devices",
    label: "View devices",
    description: "See device lists and monitoring metrics.",
  },
  {
    key: "can_edit_devices",
    label: "Edit devices",
    description: "Create and update device records.",
  },
  {
    key: "can_remote_control",
    label: "Remote control",
    description: "Send restart and shutdown requests.",
  },
  {
    key: "can_batch_operation",
    label: "Batch actions",
    description: "Run remote actions on multiple devices.",
  },
  {
    key: "can_view_alerts",
    label: "View alerts",
    description: "Read and resolve monitoring alerts.",
  },
  {
    key: "can_view_logs",
    label: "View logs",
    description: "Inspect backend activity history.",
  },
  {
    key: "can_manage_users",
    label: "Manage users",
    description: "Create and administer accounts.",
  },
]

export const activeBadgeClass =
  "border-transparent bg-emerald-100 text-emerald-800 hover:bg-emerald-100 dark:bg-emerald-500/15 dark:text-emerald-200 dark:hover:bg-emerald-500/15"
export const inactiveBadgeClass =
  "border-transparent bg-slate-200 text-slate-700 hover:bg-slate-200 dark:bg-slate-700 dark:text-slate-100 dark:hover:bg-slate-700"

export function getEnabledLabels(user: User, t: TranslateFn) {
  const permissions = getPermissionFlags(user)
  return permissionOptions
    .filter((option) => permissions[option.key])
    .map((option) => t(option.label))
}

export function statusBadgeClass(status: string) {
  if (status === "online" || status === "resolved") {
    return activeBadgeClass
  }
  if (status === "pending") {
    return "border-transparent bg-amber-100 text-amber-900 hover:bg-amber-100"
  }
  if (status === "running") {
    return "border-transparent bg-sky-100 text-sky-800 hover:bg-sky-100"
  }
  if (status === "failed") {
    return "border-transparent bg-rose-100 text-rose-800 hover:bg-rose-100"
  }
  if (status === "offline") {
    return "border-transparent bg-rose-100 text-rose-800 hover:bg-rose-100"
  }
  if (status === "open") {
    return "border-transparent bg-amber-100 text-amber-900 hover:bg-amber-100"
  }
  return inactiveBadgeClass
}

export function severityBadgeClass(severity: string) {
  if (severity === "critical") {
    return "border-transparent bg-rose-100 text-rose-800 hover:bg-rose-100"
  }
  if (severity === "high") {
    return "border-transparent bg-amber-100 text-amber-900 hover:bg-amber-100"
  }
  return "border-transparent bg-sky-100 text-sky-800 hover:bg-sky-100"
}

export function formatPercent(value: number | null | undefined, t: TranslateFn) {
  if (value === null || value === undefined) {
    return t("N/A")
  }
  return `${Math.round(value)}%`
}

export function formatThroughput(value: number | null | undefined, t: TranslateFn) {
  if (value === null || value === undefined) {
    return t("N/A")
  }
  return `${value.toFixed(1)} KB/s`
}

export function formatProcessMemory(process: DeviceProcess, t: TranslateFn) {
  if (process.memory_mb === null || process.memory_mb === undefined) {
    return t("N/A")
  }
  if (process.memory_mb >= 1024) {
    return `${(process.memory_mb / 1024).toFixed(2)} GB`
  }
  return `${process.memory_mb.toFixed(1)} MB`
}

export function formatUptime(value: number | null | undefined, t: TranslateFn) {
  if (value === null || value === undefined) {
    return t("N/A")
  }

  const days = Math.floor(value / 86400)
  const hours = Math.floor((value % 86400) / 3600)
  const minutes = Math.floor((value % 3600) / 60)
  return `${days}d ${hours}h ${minutes}m`
}

export function formatDateTime(value: string | null, locale: string, t: TranslateFn) {
  if (!value) {
    return t("N/A")
  }
  return new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(
    new Date(value),
  )
}
