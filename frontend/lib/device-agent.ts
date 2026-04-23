const REMOTE_AGENT_REMOVAL_OS_TOKENS = [
  "linux",
  "ubuntu",
  "debian",
  "centos",
  "fedora",
  "rhel",
  "rocky",
  "alma",
  "suse",
] as const

type DeviceAgentRemovalTarget =
  | {
      status?: string | null
      operating_system?: string | null
    }
  | null
  | undefined

export function canRemoveAgentRemotely(device: DeviceAgentRemovalTarget) {
  if ((device?.status || "").toLowerCase() !== "online") {
    return false
  }

  const operatingSystem = (device?.operating_system || "").trim().toLowerCase()
  return (
    operatingSystem.length > 0 &&
    REMOTE_AGENT_REMOVAL_OS_TOKENS.some((token) => operatingSystem.includes(token))
  )
}
