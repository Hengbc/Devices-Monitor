"use client"

import { useMemo } from "react"
import { useRouter } from "next/navigation"
import {
  AlertTriangle,
  ClipboardList,
  LayoutDashboard,
  LogOut,
  Server,
  Settings,
  ShieldCheck,
  Users,
  Zap,
} from "lucide-react"
import type { LucideIcon } from "lucide-react"

import { useAuth } from "@/components/auth-provider"
import { useI18n } from "@/components/i18n-provider"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import type { AdminSection } from "@/lib/admin-sections"
import { cn } from "@/lib/utils"

interface AppSidebarProps {
  activeSection: AdminSection
  onSectionChange: (section: AdminSection) => void
}

interface NavItem {
  id: AdminSection
  label: string
  icon: LucideIcon
}

const mainMenu: NavItem[] = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "users", label: "Users", icon: Users },
  { id: "devices", label: "Devices", icon: Server },
  { id: "alerts", label: "Alerts", icon: AlertTriangle },
  { id: "logs", label: "Logs", icon: ClipboardList },
]

export function AppSidebar({ activeSection, onSectionChange }: AppSidebarProps) {
  const router = useRouter()
  const { logout, user } = useAuth()
  const { t } = useI18n()

  const initials = useMemo(() => {
    const source = user?.full_name || user?.username || "Admin User"
    return source
      .split(" ")
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? "")
      .join("")
  }, [user?.full_name, user?.username])

  return (
    <aside className="flex h-screen w-[252px] shrink-0 flex-col border-r border-border bg-card">
      <div className="flex h-14 items-center gap-2.5 border-b border-border px-4">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-chart-1">
          <Zap className="h-4 w-4 text-primary-foreground" />
        </div>
        <div className="min-w-0">
          <p className="text-sm font-semibold tracking-tight text-foreground">
            {t("Device Monitor")}
          </p>
          <p className="text-[11px] text-muted-foreground">{t("Admin workspace")}</p>
        </div>
      </div>

      <div className="mt-3 flex-1 px-3">
        <p className="mb-2 px-2 text-[10px] font-medium uppercase tracking-[0.18em] text-muted-foreground">
          {t("Operations")}
        </p>
        <nav className="space-y-0.5">
          {mainMenu.map((item) => (
            <NavButton
              key={item.id}
              item={{ ...item, label: t(item.label) }}
              isActive={activeSection === item.id}
              onClick={() => onSectionChange(item.id)}
            />
          ))}
        </nav>
      </div>

      <div className="space-y-2.5 border-t border-border px-3 py-3">
        <NavButton
          item={{ id: "settings", label: t("Settings"), icon: Settings }}
          isActive={activeSection === "settings"}
          onClick={() => onSectionChange("settings")}
        />

        <div className="rounded-xl border border-border/70 bg-muted/40 px-3 py-2.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-chart-1/20">
              <span className="text-xs font-medium text-chart-1">{initials || "AU"}</span>
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-medium text-foreground">
                {user?.full_name || user?.username || t("Administrator")}
              </p>
              <p className="truncate text-[11px] text-muted-foreground">
                {user?.username || "admin"}
              </p>
            </div>
          </div>

          <div className="mt-2.5 flex items-center justify-between gap-2">
            <Badge variant="secondary" className="gap-1 text-[11px]">
              <ShieldCheck className="h-3 w-3" />
              {t("Admin")}
            </Badge>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-7 px-2 text-[11px]"
              onClick={() => {
                logout()
                window.location.replace("/login")
              }}
            >
              <LogOut className="h-4 w-4" />
              {t("Sign out")}
            </Button>
          </div>
        </div>
      </div>
    </aside>
  )
}

interface NavButtonProps {
  item: NavItem
  isActive: boolean
  onClick: () => void
}

function NavButton({ item, isActive, onClick }: NavButtonProps) {
  const Icon = item.icon

  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-[13px] transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
        isActive
          ? "bg-primary font-medium text-primary-foreground shadow-sm"
          : "text-foreground/80 hover:bg-muted/80 hover:text-foreground",
      )}
    >
      <Icon className="h-4 w-4 shrink-0" />
      <span className="flex-1 text-left">{item.label}</span>
    </button>
  )
}
