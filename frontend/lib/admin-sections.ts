export type AdminSection =
  | "overview"
  | "users"
  | "devices"
  | "alerts"
  | "logs"
  | "settings"

export const adminSectionConfig: Record<
  AdminSection,
  { title: string; subtitle: string }
> = {
  overview: {
    title: "Admin Overview",
    subtitle: "Live status across users, devices, alerts, and activity.",
  },
  users: {
    title: "User Management",
    subtitle: "Create accounts, assign roles, and update permissions.",
  },
  devices: {
    title: "Device Management",
    subtitle: "Register hardware and perform quick remote actions.",
  },
  alerts: {
    title: "Alerts",
    subtitle: "Track open issues and resolve them after remediation.",
  },
  logs: {
    title: "Operation Logs",
    subtitle: "Review recent backend events and admin activity.",
  },
  settings: {
    title: "Settings",
    subtitle: "Reference backend details and admin access summary.",
  },
}
