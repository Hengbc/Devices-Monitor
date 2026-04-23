export type ClientSection = "overview" | "devices" | "alerts" | "logs"

export const clientSectionConfig: Record<
  ClientSection,
  { title: string; subtitle: string }
> = {
  overview: {
    title: "Client Overview",
    subtitle: "Quick status, onboarding tools, and the items that need attention.",
  },
  devices: {
    title: "Devices",
    subtitle: "Review device status, open details, and run the actions your account allows.",
  },
  alerts: {
    title: "Alerts",
    subtitle: "Track visible alerts and review current issues without leaving the client workspace.",
  },
  logs: {
    title: "Activity",
    subtitle: "Review recent backend actions and device operations available to your account.",
  },
}
