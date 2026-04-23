"use client"

import { useEffect } from "react"
import { useRouter } from "next/navigation"

import { useAuth } from "@/components/auth-provider"
import { useI18n } from "@/components/i18n-provider"
import { LoadingScreen } from "@/components/device-monitor/loading-screen"

export default function HomePage() {
  const router = useRouter()
  const { status, user } = useAuth()
  const { t } = useI18n()

  useEffect(() => {
    if (status === "loading") {
      return
    }

    if (status === "unauthenticated" || !user) {
      router.replace("/login")
      return
    }

    router.replace(user.role === "admin" ? "/admin" : "/client")
  }, [router, status, user])

  return (
    <LoadingScreen
      title={t("Opening your workspace")}
      subtitle={t("Checking your session and sending you to the right dashboard.")}
    />
  )
}
