"use client"

import { useEffect, useState, type ReactNode } from "react"
import { Languages, MoonStar, SunMedium } from "lucide-react"
import { useTheme } from "next-themes"

import { languageOptions, useI18n } from "@/components/i18n-provider"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

export function PreferencesControls({
  className,
  compact = false,
}: {
  className?: string
  compact?: boolean
}) {
  const { theme, setTheme } = useTheme()
  const { language, setLanguage, t } = useI18n()
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    setMounted(true)
  }, [])

  if (!mounted) {
    return null
  }

  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-3",
        compact && "inline-flex shrink-0 items-center gap-1.5",
        className,
      )}
    >
      <ControlGroup icon={SunMedium} label={t("Theme")} compact={compact}>
        <ToggleButton active={theme === "light"} onClick={() => setTheme("light")} compact={compact}>
          <SunMedium className="h-3.5 w-3.5" />
          <span>{t("Light")}</span>
        </ToggleButton>
        <ToggleButton active={theme === "dark"} onClick={() => setTheme("dark")} compact={compact}>
          <MoonStar className="h-3.5 w-3.5" />
          <span>{t("Dark")}</span>
        </ToggleButton>
      </ControlGroup>

      <ControlGroup icon={Languages} label={t("Language")} compact={compact}>
        {languageOptions.map((option) => (
          <ToggleButton
            key={option.value}
            active={language === option.value}
            onClick={() => setLanguage(option.value)}
            compact={compact}
          >
            {option.code}
          </ToggleButton>
        ))}
      </ControlGroup>
    </div>
  )
}

function ControlGroup({
  icon: Icon,
  label,
  compact,
  children,
}: {
  icon: typeof SunMedium
  label: string
  compact: boolean
  children: ReactNode
}) {
  return (
    <div
      className={cn(
        "flex w-fit items-center gap-2 rounded-full border border-border/70 bg-card/90 px-2 py-1 shadow-sm backdrop-blur",
        compact && "gap-1.5 px-1.5 py-0.5 bg-background/95",
      )}
    >
      <div className={cn("flex items-center gap-1.5 text-muted-foreground", compact && "sr-only")}>
        <Icon className="h-3.5 w-3.5" />
        <span className="text-xs font-medium">{label}</span>
      </div>
      <div className="flex items-center gap-1">{children}</div>
    </div>
  )
}

function ToggleButton({
  active,
  onClick,
  compact,
  children,
}: {
  active: boolean
  onClick: () => void
  compact: boolean
  children: ReactNode
}) {
  return (
    <Button
      type="button"
      size={compact ? "sm" : "default"}
      variant={active ? "default" : "ghost"}
      onClick={onClick}
      className={cn(
        "rounded-full",
        compact ? "h-8 px-3 text-[11px] shadow-none" : "h-9 px-3.5 text-xs",
      )}
    >
      {children}
    </Button>
  )
}
