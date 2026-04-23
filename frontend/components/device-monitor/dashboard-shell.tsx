"use client"

import Link from "next/link"
import type { ReactNode } from "react"
import { MonitorDot, Shield, UserCircle2 } from "lucide-react"

import { useI18n } from "@/components/i18n-provider"
import { PreferencesControls } from "@/components/preferences-controls"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import type { User } from "@/lib/api"

interface DashboardShellProps {
  activePage: "admin" | "client"
  title: string
  subtitle: string
  user: User
  onLogout: () => void
  onRefresh?: () => void
  refreshing?: boolean
  children: ReactNode
}

const pageStyles = {
  admin: {
    icon: Shield,
    label: "Admin Console",
    accent:
      "from-amber-200 via-white to-orange-100 dark:from-slate-950 dark:via-slate-900 dark:to-amber-950/40",
  },
  client: {
    icon: MonitorDot,
    label: "Client Workspace",
    accent:
      "from-cyan-100 via-white to-emerald-100 dark:from-slate-950 dark:via-slate-900 dark:to-emerald-950/35",
  },
} as const

export function DashboardShell({
  activePage,
  title,
  subtitle,
  user,
  onLogout,
  onRefresh,
  refreshing = false,
  children,
}: DashboardShellProps) {
  const { t } = useI18n()
  const pageConfig = pageStyles[activePage]
  const PageIcon = pageConfig.icon

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top,rgba(255,255,255,0.95),rgba(232,239,244,0.92),rgba(226,235,240,0.86))] dark:bg-[radial-gradient(circle_at_top,rgba(27,36,49,0.98),rgba(18,24,36,0.97),rgba(10,14,24,0.96))]">
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        <div
          className={cn(
            "overflow-hidden rounded-[2rem] border border-border/70 bg-gradient-to-br shadow-sm",
            pageConfig.accent,
          )}
        >
          <header className="border-b border-border/70 bg-white/75 px-6 py-5 backdrop-blur dark:bg-slate-950/70 md:px-8">
            <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-sm">
                    <PageIcon className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-sm font-medium uppercase tracking-[0.18em] text-muted-foreground">
                      {t("Device Monitor")}
                    </p>
                    <h1 className="text-3xl font-semibold tracking-tight text-foreground">{title}</h1>
                  </div>
                </div>
                <p className="max-w-3xl text-sm text-muted-foreground md:text-base">{subtitle}</p>
                <div className="flex flex-wrap gap-2">
                  <NavPill href="/admin" active={activePage === "admin"}>
                    {t("Admin")}
                  </NavPill>
                  <NavPill href="/client" active={activePage === "client"}>
                    {t("Client")}
                  </NavPill>
                </div>
              </div>

              <div className="flex flex-col gap-4 rounded-3xl border border-border/70 bg-white/90 p-4 shadow-sm dark:bg-slate-950/80 sm:min-w-[320px]">
                <div className="flex flex-wrap items-center justify-end gap-2">
                  <PreferencesControls compact />
                  <Button
                    type="button"
                    variant="outline"
                    onClick={onRefresh}
                    disabled={!onRefresh || refreshing}
                    className="bg-transparent"
                  >
                    {refreshing ? t("Refreshing...") : t("Refresh data")}
                  </Button>
                  <Button type="button" variant="ghost" onClick={onLogout}>
                    {t("Sign out")}
                  </Button>
                </div>

                <div className="flex items-center gap-3">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                    <UserCircle2 className="h-6 w-6" />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-base font-semibold text-foreground">
                      {user.full_name || user.username}
                    </p>
                    <p className="truncate text-sm text-muted-foreground">{user.username}</p>
                  </div>
                  <Badge variant={user.role === "admin" ? "default" : "secondary"}>
                    {t(pageConfig.label)}
                  </Badge>
                </div>
              </div>
            </div>
          </header>

          <main className="px-6 py-6 md:px-8">{children}</main>
        </div>
      </div>
    </div>
  )
}

function NavPill({
  href,
  active,
  children,
}: {
  href: string
  active: boolean
  children: ReactNode
}) {
  return (
    <Link
      href={href}
      className={cn(
        "rounded-full border px-4 py-2 text-sm font-medium transition-colors",
        active
          ? "border-primary bg-primary text-primary-foreground"
          : "border-border bg-white/85 text-foreground hover:bg-white dark:bg-slate-900/80 dark:hover:bg-slate-900",
      )}
    >
      {children}
    </Link>
  )
}
