"use client"

import { useEffect, useState, type FormEvent, type ReactNode } from "react"
import { useRouter } from "next/navigation"
import { ArrowRight, ShieldCheck, UserRound } from "lucide-react"

import { useAuth } from "@/components/auth-provider"
import { useI18n } from "@/components/i18n-provider"
import { LoadingScreen } from "@/components/device-monitor/loading-screen"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

export default function LoginPage() {
  const router = useRouter()
  const { login, status, user } = useAuth()
  const { t } = useI18n()

  const [username, setUsername] = useState("")
  const [password, setPassword] = useState("")
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  useEffect(() => {
    if (status === "authenticated" && user) {
      router.replace(user.role === "admin" ? "/admin" : "/client")
    }
  }, [router, status, user])

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setErrorMessage(null)
    setIsSubmitting(true)

    try {
      const nextUser = await login(username, password)
      router.replace(nextUser.role === "admin" ? "/admin" : "/client")
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : t("Unable to sign in."))
    } finally {
      setIsSubmitting(false)
    }
  }

  if (status === "loading") {
    return (
      <LoadingScreen
        title={t("Preparing sign in")}
        subtitle={t("Restoring your session and loading the authentication screen.")}
      />
    )
  }

  return (
    <div className="min-h-screen bg-[linear-gradient(180deg,rgba(255,255,255,0.95),rgba(235,243,245,0.96),rgba(225,236,239,0.92))] px-6 py-10 dark:bg-[radial-gradient(circle_at_top,rgba(27,36,49,0.98),rgba(18,24,36,0.97),rgba(10,14,24,0.96))] lg:px-10">
      <div className="mx-auto max-w-7xl">
        <div className="flex min-h-[calc(100vh-8rem)] items-center">
          <div className="grid w-full overflow-hidden rounded-4xl border border-border/70 bg-white/75 shadow-sm backdrop-blur dark:bg-slate-950/75 lg:grid-cols-[1.1fr_0.9fr]">
            <section className="flex flex-col justify-between p-8 lg:p-10">
              <div>
                <p className="text-sm font-medium uppercase tracking-[0.22em] text-muted-foreground">
                  {t("Device Monitor")}
                </p>

                <h1 className="mt-5 max-w-xl text-4xl font-semibold leading-tight tracking-tight text-foreground lg:text-5xl">
                  {t("One project, one login, separate admin and client workspaces.")}
                </h1>

                <p className="mt-5 max-w-2xl text-base leading-7 text-muted-foreground">
                  {t(
                    "This frontend now talks directly to your FastAPI backend for authentication, device monitoring, user access control, alerts, and activity logs.",
                  )}
                </p>
              </div>

              <div className="mt-10 grid gap-4 md:grid-cols-2">
                <FeatureCard
                  icon={<ShieldCheck className="h-5 w-5" />}
                  title={t("Admin ready")}
                  description={t(
                    "Create users, assign permissions, add devices, resolve alerts, and review logs.",
                  )}
                />
                <FeatureCard
                  icon={<UserRound className="h-5 w-5" />}
                  title={t("Client ready")}
                  description={t(
                    "Give regular users a focused monitoring page with only the permissions they need.",
                  )}
                />
              </div>
            </section>

            <section className="flex items-center justify-center border-t border-border/50 p-6 dark:border-border/70 lg:border-l lg:border-t-0 lg:p-8">
              <div className="w-full max-w-md space-y-6">
                <div className="space-y-2 text-center lg:text-left">
                  <h1 className="text-3xl font-semibold tracking-tight">{t("Sign in")}</h1>
                  <p className="text-sm text-muted-foreground">
                    {t("Enter your username and password to continue.")}
                  </p>
                </div>

                <form onSubmit={handleSubmit} className="space-y-4">
                  <FieldLabel label={t("Username")}>
                    <Input
                      value={username}
                      onChange={(event) => setUsername(event.target.value)}
                      placeholder="admin"
                      autoComplete="username"
                      required
                      className="h-11"
                    />
                  </FieldLabel>

                  <FieldLabel label={t("Password")}>
                    <Input
                      type="password"
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      placeholder="password"
                      autoComplete="current-password"
                      required
                      className="h-11"
                    />
                  </FieldLabel>

                  {errorMessage ? (
                    <div className="rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive dark:border-destructive/40 dark:bg-destructive/15">
                      {errorMessage}
                    </div>
                  ) : null}

                  <Button
                    type="submit"
                    className="h-11 w-full text-base font-medium"
                    disabled={isSubmitting}
                  >
                    {isSubmitting ? t("Signing in...") : t("Continue to dashboard")}
                    <ArrowRight className="ml-2 h-4 w-4" />
                  </Button>
                </form>
              </div>
            </section>
          </div>
        </div>
      </div>
    </div>
  )
}

function FeatureCard({
  icon,
  title,
  description,
}: {
  icon: ReactNode
  title: string
  description: string
}) {
  return (
    <div className="rounded-3xl border border-border/70 bg-card/80 p-5 shadow-sm dark:bg-card/70">
      <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-2xl bg-primary/10 text-primary">
        {icon}
      </div>
      <h2 className="text-lg font-semibold text-foreground">{title}</h2>
      <p className="mt-2 text-sm leading-6 text-muted-foreground">{description}</p>
    </div>
  )
}

function FieldLabel({
  label,
  children,
}: {
  label: string
  children: ReactNode
}) {
  return (
    <label className="block space-y-2">
      <span className="text-sm font-medium text-foreground">{label}</span>
      {children}
    </label>
  )
}
