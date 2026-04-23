import { LoaderCircle } from "lucide-react"

interface LoadingScreenProps {
  title: string
  subtitle?: string
}

export function LoadingScreen({ title, subtitle }: LoadingScreenProps) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-6">
      <div className="w-full max-w-md rounded-3xl border border-border bg-card/90 p-10 text-center shadow-sm backdrop-blur">
        <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-primary text-primary-foreground">
          <LoaderCircle className="h-6 w-6 animate-spin" />
        </div>
        <h1 className="text-2xl font-semibold text-foreground">{title}</h1>
        {subtitle ? <p className="mt-2 text-sm text-muted-foreground">{subtitle}</p> : null}
      </div>
    </div>
  )
}
