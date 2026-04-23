"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"

import { useAuth } from "@/components/auth-provider"
import { useI18n } from "@/components/i18n-provider"
import { LoadingScreen } from "@/components/device-monitor/loading-screen"
import { AppSidebar } from "@/components/dashboard/app-sidebar"
import { MainContent } from "@/components/dashboard/main-content"
import type { AdminSection } from "@/lib/admin-sections"

export default function AdminPage() {
  const router = useRouter()
  const { status, user } = useAuth()
  const { t } = useI18n()
  const [activeSection, setActiveSection] = useState<AdminSection>("overview")

  useEffect(() => {
    if (status === "loading") {
      return
    }

    if (status === "unauthenticated" || !user) {
      router.replace("/login")
      return
    }

    if (user.role !== "admin") {
      router.replace("/client")
    }
  }, [router, status, user])

  if (status !== "authenticated" || !user || user.role !== "admin") {
    return (
      <LoadingScreen
        title={t("Opening admin workspace")}
        subtitle={t("Checking your session and loading the admin dashboard.")}
      />
    )
  }

  return (
    <div className="admin-compact-radius flex h-screen overflow-hidden bg-background">
      <AppSidebar activeSection={activeSection} onSectionChange={setActiveSection} />
      <MainContent activeSection={activeSection} />
    </div>
  )
}
