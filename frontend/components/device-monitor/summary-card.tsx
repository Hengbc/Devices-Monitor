import type { LucideIcon } from "lucide-react"

import { Card, CardContent } from "@/components/ui/card"

interface SummaryCardProps {
  title: string
  value: string | number
  description: string
  icon: LucideIcon
  compact?: boolean
}

export function SummaryCard({
  title,
  value,
  description,
  icon: Icon,
  compact = false,
}: SummaryCardProps) {
  return (
    <Card
      className={compact ? "gap-4 border-border/70 bg-card/90 py-4 shadow-sm" : "border-border/70 bg-card/90 shadow-sm"}
    >
      <CardContent className={compact ? "flex items-start justify-between gap-3 px-4" : "flex items-start justify-between gap-4 p-6"}>
        <div>
          <p className={compact ? "text-[12px] font-medium text-muted-foreground" : "text-sm font-medium text-muted-foreground"}>
            {title}
          </p>
          <p className={compact ? "mt-2 text-2xl font-semibold tracking-tight text-foreground" : "mt-3 text-3xl font-semibold tracking-tight text-foreground"}>
            {value}
          </p>
          <p className={compact ? "mt-1.5 text-[12px] leading-5 text-muted-foreground" : "mt-2 text-sm text-muted-foreground"}>
            {description}
          </p>
        </div>
        <div className={compact ? "rounded-xl bg-primary/10 p-2.5 text-primary" : "rounded-2xl bg-primary/10 p-3 text-primary"}>
          <Icon className={compact ? "h-[18px] w-[18px]" : "h-5 w-5"} />
        </div>
      </CardContent>
    </Card>
  )
}
