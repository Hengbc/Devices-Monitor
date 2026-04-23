"use client"

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react"

import { useI18n } from "@/components/i18n-provider"
import {
  Field,
  InfoBlock,
  MutedBox,
  type TranslateFn,
  formatDateTime,
  formatPercent,
  formatProcessMemory,
  formatThroughput,
  formatUptime,
  statusBadgeClass,
} from "@/components/dashboard/admin-shared"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Progress } from "@/components/ui/progress"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  AlertTriangle,
  CheckCircle2,
  Clock3,
  Copy,
  Cpu,
  Download,
  Eye,
  HardDrive,
  KeyRound,
  LoaderCircle,
  MemoryStick,
  Monitor,
  PauseCircle,
  PlayCircle,
  Plus,
  Power,
  RotateCcw,
  Search,
  Server,
  Terminal,
  Trash2,
  XCircle,
  type LucideIcon,
} from "lucide-react"

import {
  ApiError,
  type DeviceCommand,
  type DeviceDetail,
  type IpmiPowerAction,
  type MonitoredDevice,
  type UpdateDevicePayload,
  getApiBaseUrl,
  getIpmiStatus,
  sendIpmiPowerAction,
} from "@/lib/api"
import { canRemoveAgentRemotely } from "@/lib/device-agent"
import { cn } from "@/lib/utils"
import { Textarea } from "@/components/ui/textarea"

type DeviceAction = "restart" | "shutdown" | "delete"
type BatchDeviceAction = "on" | "off" | "cycle" | "reset"
type DeviceFormValue = UpdateDevicePayload[keyof UpdateDevicePayload]
type QuickCreateDeviceResult = {
  deviceId: number
  deviceName: string
  agentToken: string | null
}

function readIpmiErrorMessage(error: unknown, fallbackMessage: string) {
  if (error instanceof ApiError && error.message.trim()) {
    return error.message
  }

  return fallbackMessage
}

interface DeviceManagementSectionProps {
  accessToken: string | null
  devices: MonitoredDevice[]
  selectedDeviceId: number | null
  selectedDeviceDetail: DeviceDetail | null
  onQuickCreateDevice: (
    payload: { device_name: string; remarks?: string },
  ) => QuickCreateDeviceResult | null | Promise<QuickCreateDeviceResult | null>
  isCreatingNewDevice: boolean
  deviceForm: UpdateDevicePayload
  isSavingDevice: boolean
  pendingDeviceId: number | null
  pendingBatchAction: BatchDeviceAction | null
  latestAgentToken: string | null
  isGeneratingToken: boolean
  quickEnrollmentCommand?: string | null
  quickEnrollmentMode?: boolean
  quickEnrollmentTitle?: string | null
  quickEnrollmentPlaceholder?: string | null
  quickEnrollmentHelperText?: string | null
  isGeneratingQuickEnrollmentToken?: boolean
  onGenerateQuickEnrollmentToken?: (() => void | Promise<void>) | null
  isClearingQuickEnrollmentToken?: boolean
  onClearQuickEnrollmentToken?: (() => void | Promise<void>) | null
  isDownloadingDeviceExport: boolean
  onDeviceFieldChange: (key: keyof UpdateDevicePayload, value: DeviceFormValue) => void
  onSaveDevice: (event: FormEvent<HTMLFormElement>) => void | Promise<void>
  onResetDeviceForm: () => void
  onSelectDevice: (deviceId: number) => void | Promise<void>
  onRefreshDeviceDetail: (deviceId: number) => void | Promise<void>
  onDeviceDetailLiveUpdate: (detail: DeviceDetail) => void
  onSetDeviceLiveMode: (
    deviceId: number,
    enabled: boolean,
    heartbeatInterval: number,
  ) => void | Promise<void>
  onRotateToken: () => void | Promise<void>
  onDeviceAction: (deviceId: number, action: DeviceAction) => void | Promise<void>
  onBatchDeviceAction: (deviceIds: number[], action: BatchDeviceAction) => void | Promise<void>
  onKillProcess: (deviceId: number, pid: number, processName: string) => void | Promise<void>
  onDownloadDeviceExport: () => void | Promise<void>
}

const deviceCardShadow =
  "rgba(14, 63, 126, 0.04) 0px 0px 0px 1px, rgba(42, 51, 69, 0.04) 0px 1px 1px -0.5px, rgba(42, 51, 70, 0.04) 0px 3px 3px -1.5px, rgba(42, 51, 70, 0.04) 0px 6px 6px -3px, rgba(14, 63, 126, 0.04) 0px 12px 12px -6px, rgba(14, 63, 126, 0.04) 0px 24px 24px -12px"
const deviceDetailRefreshIntervalMs = 3000
const defaultLiveHeartbeatIntervalSeconds = 3
const liveHeartbeatIntervalOptions = [1, 2, 3, 5, 10]
const quickInstallProcessSnapshotLimit = 15

export function DeviceManagementSection({
  accessToken,
  devices,
  selectedDeviceId,
  selectedDeviceDetail,
  onQuickCreateDevice,
  deviceForm,
  isSavingDevice,
  pendingDeviceId,
  pendingBatchAction,
  latestAgentToken,
  isGeneratingToken,
  quickEnrollmentCommand,
  quickEnrollmentMode = false,
  quickEnrollmentTitle,
  quickEnrollmentPlaceholder,
  quickEnrollmentHelperText,
  isGeneratingQuickEnrollmentToken = false,
  onGenerateQuickEnrollmentToken,
  isClearingQuickEnrollmentToken = false,
  onClearQuickEnrollmentToken,
  isDownloadingDeviceExport,
  onDeviceDetailLiveUpdate,
  onSetDeviceLiveMode,
  onDeviceFieldChange,
  onSaveDevice,
  onSelectDevice,
  onRefreshDeviceDetail,
  onRotateToken,
  onDeviceAction,
  onBatchDeviceAction,
  onKillProcess,
  onDownloadDeviceExport,
}: DeviceManagementSectionProps) {
  const { t, locale } = useI18n()
  const [searchTerm, setSearchTerm] = useState("")
  const [quickDeviceName, setQuickDeviceName] = useState("")
  const [quickRemarks, setQuickRemarks] = useState("")
  const [selectedDeviceIds, setSelectedDeviceIds] = useState<number[]>([])
  const [openDeviceId, setOpenDeviceId] = useState<number | null>(null)
  const [quickCreatedInstall, setQuickCreatedInstall] = useState<QuickCreateDeviceResult | null>(null)
  const [quickInstallCopied, setQuickInstallCopied] = useState(false)
  const [isLiveModeEnabled, setIsLiveModeEnabled] = useState(false)
  const [liveHeartbeatInterval, setLiveHeartbeatInterval] = useState(
    defaultLiveHeartbeatIntervalSeconds,
  )
  const [liveConnectionState, setLiveConnectionState] = useState<
    "idle" | "connecting" | "connected" | "error"
  >("idle")
  const refreshDeviceDetailRef = useRef(onRefreshDeviceDetail)
  const liveUpdateRef = useRef(onDeviceDetailLiveUpdate)
  const lastLiveToggleAtRef = useRef<number>(0)

  useEffect(() => {
    refreshDeviceDetailRef.current = onRefreshDeviceDetail
  }, [onRefreshDeviceDetail])

  useEffect(() => {
    liveUpdateRef.current = onDeviceDetailLiveUpdate
  }, [onDeviceDetailLiveUpdate])

  const filteredDevices = useMemo(() => {
    const query = searchTerm.trim().toLowerCase()
    return devices.filter((device) =>
      !query ||
      [
        device.device_name,
        device.ip_address,
        device.operating_system,
        device.status,
        ...(device.tags ?? []),
      ].some((value) => value?.toLowerCase().includes(query)),
    )
  }, [devices, searchTerm])

  const filteredDeviceIds = useMemo(
    () => filteredDevices.map((device) => device.id),
    [filteredDevices],
  )

  const selectedFilteredDeviceIds = useMemo(
    () => selectedDeviceIds.filter((deviceId) => filteredDeviceIds.includes(deviceId)),
    [filteredDeviceIds, selectedDeviceIds],
  )

  const areAllFilteredDevicesSelected =
    filteredDeviceIds.length > 0 && selectedFilteredDeviceIds.length === filteredDeviceIds.length

  const onlineCount = useMemo(
    () => devices.filter((device) => device.status === "online").length,
    [devices],
  )
  const canGenerateQuickEnrollmentToken =
    typeof onGenerateQuickEnrollmentToken === "function"
  const canClearQuickEnrollmentToken =
    typeof onClearQuickEnrollmentToken === "function"
  const isQuickEnrollmentMode =
    quickEnrollmentMode || canGenerateQuickEnrollmentToken
  const quickEnrollmentHeading = quickEnrollmentTitle
    ? t(quickEnrollmentTitle)
    : t("Ubuntu enrollment")
  const quickEnrollmentPlaceholderText = quickEnrollmentPlaceholder
    ? t(quickEnrollmentPlaceholder)
    : canGenerateQuickEnrollmentToken
      ? t("Generate a token to show the command.")
      : t("Ubuntu enrollment command is not ready yet.")
  const quickEnrollmentHelper = quickEnrollmentHelperText
    ? t(quickEnrollmentHelperText)
    : t("Paste on Ubuntu. IPMI auto-detect runs when available.")

  useEffect(() => {
    const availableIds = new Set(devices.map((device) => device.id))
    setSelectedDeviceIds((current) => current.filter((deviceId) => availableIds.has(deviceId)))
  }, [devices])

  useEffect(() => {
    if (!openDeviceId || isLiveModeEnabled) {
      return
    }

    void refreshDeviceDetailRef.current(openDeviceId)

    const timer = window.setInterval(() => {
      void refreshDeviceDetailRef.current(openDeviceId)
    }, deviceDetailRefreshIntervalMs)

    return () => window.clearInterval(timer)
  }, [isLiveModeEnabled, openDeviceId])

  useEffect(() => {
    if (!openDeviceId || !isLiveModeEnabled) {
      return
    }

    void refreshDeviceDetailRef.current(openDeviceId)

    const timer = window.setInterval(() => {
      void refreshDeviceDetailRef.current(openDeviceId)
    }, Math.max(1000, liveHeartbeatInterval * 1000))

    return () => window.clearInterval(timer)
  }, [isLiveModeEnabled, liveHeartbeatInterval, openDeviceId])

  useEffect(() => {
    if (!selectedDeviceDetail || selectedDeviceDetail.id !== openDeviceId) {
      return
    }

    const latestCommand = selectedDeviceDetail.recent_commands[0]
    if (!latestCommand || latestCommand.command_type !== "set_live_mode") {
      return
    }

    const completedAt = latestCommand.completed_at
      ? Date.parse(latestCommand.completed_at)
      : latestCommand.created_at
        ? Date.parse(latestCommand.created_at)
        : 0

    if (!completedAt || completedAt < lastLiveToggleAtRef.current) {
      return
    }

    if (latestCommand.status === "failed") {
      setLiveConnectionState("error")
      setIsLiveModeEnabled(false)
      return
    }

    if (latestCommand.status === "success" || latestCommand.status === "running") {
      setLiveConnectionState(isLiveModeEnabled ? "connected" : "idle")
    }
  }, [isLiveModeEnabled, openDeviceId, selectedDeviceDetail])

  async function handleQuickAdd(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!quickDeviceName.trim()) {
      return
    }

    setQuickInstallCopied(false)
    setQuickCreatedInstall(null)

    const result = await onQuickCreateDevice({
      device_name: quickDeviceName,
      remarks: quickRemarks,
    })

    if (!result) {
      return
    }

    setQuickDeviceName("")
    setQuickRemarks("")
    setQuickCreatedInstall(result)
  }

  const quickInstallUrl = quickCreatedInstall?.agentToken
    ? buildDeviceUbuntuInstallUrl({
        apiBaseUrl: getApiBaseUrl(),
        deviceId: quickCreatedInstall.deviceId,
        deviceName: quickCreatedInstall.deviceName,
        processSnapshotLimit: quickInstallProcessSnapshotLimit,
        token: quickCreatedInstall.agentToken,
      })
    : ""
  const quickInstallCommand = quickInstallUrl
    ? buildDeviceUbuntuInstallCommand(quickInstallUrl)
    : ""

  async function handleCopyQuickInstallScript() {
    if (!quickInstallCommand) {
      return
    }

    await navigator.clipboard.writeText(quickInstallCommand).catch(() => undefined)
    setQuickInstallCopied(true)
    window.setTimeout(() => setQuickInstallCopied(false), 2000)
  }

  async function handleGenerateQuickEnrollmentToken() {
    if (!onGenerateQuickEnrollmentToken) {
      return
    }

    setQuickInstallCopied(false)
    await onGenerateQuickEnrollmentToken()
  }

  async function handleClearQuickEnrollmentToken() {
    if (!onClearQuickEnrollmentToken || !quickEnrollmentCommand) {
      return
    }

    setQuickInstallCopied(false)
    await onClearQuickEnrollmentToken()
  }

  async function handleCopyQuickEnrollmentCommand() {
    if (!quickEnrollmentCommand) {
      return
    }

    await navigator.clipboard.writeText(quickEnrollmentCommand).catch(() => undefined)
    setQuickInstallCopied(true)
    window.setTimeout(() => setQuickInstallCopied(false), 2000)
  }

  function handleDialogToggle(deviceId: number, open: boolean) {
    if (open) {
      setOpenDeviceId(deviceId)
      setIsLiveModeEnabled(false)
      setLiveHeartbeatInterval(defaultLiveHeartbeatIntervalSeconds)
      setLiveConnectionState("idle")
      void onSelectDevice(deviceId)
      return
    }

    if (openDeviceId === deviceId) {
      setOpenDeviceId(null)
      setIsLiveModeEnabled(false)
      setLiveHeartbeatInterval(defaultLiveHeartbeatIntervalSeconds)
      setLiveConnectionState("idle")
    }
  }

  async function handleToggleLiveMode() {
    if (!openDeviceId) {
      return
    }

    if (!accessToken) {
      setLiveConnectionState("error")
      setIsLiveModeEnabled(false)
      return
    }

    const nextEnabled = !isLiveModeEnabled
    setLiveConnectionState("connecting")
    lastLiveToggleAtRef.current = Date.now()

    try {
      await onSetDeviceLiveMode(openDeviceId, nextEnabled, liveHeartbeatInterval)
      setIsLiveModeEnabled(nextEnabled)
      setLiveConnectionState(nextEnabled ? "connected" : "idle")
      if (!nextEnabled) {
        void refreshDeviceDetailRef.current(openDeviceId)
      }
    } catch {
      setLiveConnectionState("error")
      setIsLiveModeEnabled(false)
    }
  }

  function handleDeviceSelectionChange(deviceId: number, checked: boolean) {
    setSelectedDeviceIds((current) => {
      if (checked) {
        return current.includes(deviceId) ? current : [...current, deviceId]
      }
      return current.filter((entry) => entry !== deviceId)
    })
  }

  function handleToggleSelectAllFiltered(checked: boolean) {
    setSelectedDeviceIds((current) => {
      if (!checked) {
        return current.filter((deviceId) => !filteredDeviceIds.includes(deviceId))
      }

      const nextIds = new Set(current)
      for (const deviceId of filteredDeviceIds) {
        nextIds.add(deviceId)
      }
      return Array.from(nextIds)
    })
  }

  async function handleBatchAction(action: BatchDeviceAction) {
    if (!selectedFilteredDeviceIds.length) {
      return
    }

    await onBatchDeviceAction(selectedFilteredDeviceIds, action)
    setSelectedDeviceIds((current) =>
      current.filter((deviceId) => !selectedFilteredDeviceIds.includes(deviceId)),
    )
  }

  return (
    <div className="space-y-3">
      <div className="grid gap-2 xl:grid-cols-[minmax(0,1.4fr)_minmax(18rem,0.6fr)]">
        <div
          className="h-full rounded-[1.2rem] border border-border bg-card p-3"
          style={{ boxShadow: deviceCardShadow }}
        >
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-[12px] font-semibold text-foreground">
              {isQuickEnrollmentMode ? quickEnrollmentHeading : t("Add device")}
            </h2>
            <Badge variant="secondary" className="text-[10px]">
              {t("{count} total", { count: devices.length })}
            </Badge>
          </div>

          {isQuickEnrollmentMode ? (
            <div className="space-y-2">
              <Textarea
                readOnly
                rows={2}
                value={quickEnrollmentCommand ?? ""}
                placeholder={quickEnrollmentPlaceholderText}
                className="min-h-[64px] resize-none font-mono text-[10.5px]"
              />

              <div className="flex flex-wrap gap-2">
                {canGenerateQuickEnrollmentToken ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 gap-1.5 px-2.5 text-[11px]"
                    disabled={isGeneratingQuickEnrollmentToken}
                    onClick={() => void handleGenerateQuickEnrollmentToken()}
                  >
                    {isGeneratingQuickEnrollmentToken ? (
                      <LoaderCircle className="h-4 w-4 animate-spin" />
                    ) : (
                      <KeyRound className="h-4 w-4" />
                    )}
                    <span>
                      {t(
                        isGeneratingQuickEnrollmentToken
                          ? "Generating token..."
                          : "Generate token",
                      )}
                    </span>
                  </Button>
                ) : null}

                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 gap-1.5 px-2.5 text-[11px]"
                  disabled={!quickEnrollmentCommand}
                  onClick={() => void handleCopyQuickEnrollmentCommand()}
                >
                  <Copy className="h-4 w-4" />
                  <span>{t(quickInstallCopied ? "Copied" : "Copy command")}</span>
                </Button>

                {canClearQuickEnrollmentToken ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 gap-1.5 px-2.5 text-[11px]"
                    disabled={!quickEnrollmentCommand || isClearingQuickEnrollmentToken}
                    onClick={() => void handleClearQuickEnrollmentToken()}
                  >
                    {isClearingQuickEnrollmentToken ? (
                      <LoaderCircle className="h-4 w-4 animate-spin" />
                    ) : (
                      <Trash2 className="h-4 w-4" />
                    )}
                    <span>{t("Clear")}</span>
                  </Button>
                ) : null}
              </div>

              {quickEnrollmentHelper ? (
                <p className="text-[10.5px] leading-[18px] text-muted-foreground">
                  {quickEnrollmentHelper}
                </p>
              ) : null}
            </div>
          ) : (
            <>
              <form onSubmit={handleQuickAdd} className="grid gap-2.5 lg:grid-cols-[1fr_1fr_auto]">
                <Field label={t("Device name")}>
                  <Input
                    value={quickDeviceName}
                    onChange={(event) => setQuickDeviceName(event.target.value)}
                    className="h-8 text-[12px]"
                    placeholder={t("Example: PCONE")}
                    required
                  />
                </Field>
                <Field label={t("Remarks")}>
                  <Input
                    value={quickRemarks}
                    onChange={(event) => setQuickRemarks(event.target.value)}
                    className="h-8 text-[12px]"
                    placeholder={t("Optional note")}
                  />
                </Field>
                <div className="flex items-end">
                  <Button type="submit" size="sm" className="h-8 w-full gap-1.5 text-xs" disabled={isSavingDevice}>
                    {isSavingDevice ? (
                      <LoaderCircle className="h-4 w-4 animate-spin" />
                    ) : (
                      <Plus className="h-4 w-4" />
                    )}
                    <span>{t(isSavingDevice ? "Adding..." : "Add")}</span>
                  </Button>
                </div>
              </form>

              {quickCreatedInstall?.agentToken ? (
                <div className="mt-3 space-y-3 border-t border-border pt-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <SectionTitle
                      title={t("Connect this device")}
                      subtitle={t("Run this on the Ubuntu PC.")}
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-8 gap-1.5 px-3 text-xs"
                      onClick={() => void handleCopyQuickInstallScript()}
                    >
                      <Copy className="h-4 w-4" />
                      <span>{t(quickInstallCopied ? "Copied" : "Copy command")}</span>
                    </Button>
                  </div>

                  <div className="grid gap-2.5 md:grid-cols-2">
                    <DetailTile label={t("Device ID")} value={String(quickCreatedInstall.deviceId)} />
                    <DetailTile label={t("Device name")} value={quickCreatedInstall.deviceName} />
                  </div>

                  <div className="rounded-xl border border-border/70 bg-muted/35 p-2.5">
                    <p className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
                      {t("Installer URL")}
                    </p>
                    <p className="mt-1 break-all font-mono text-[12px] text-foreground">
                      {quickInstallUrl}
                    </p>
                  </div>

                  <Textarea
                    readOnly
                    rows={3}
                    className="font-mono text-xs"
                    value={quickInstallCommand}
                  />

                  <p className="text-[11px] leading-5 text-muted-foreground">
                    {t("Replace localhost with your server IP if needed.")}
                  </p>
                </div>
              ) : null}
            </>
          )}
        </div>

        <div
          className="h-full rounded-[1.2rem] border border-border bg-card p-3"
          style={{ boxShadow: deviceCardShadow }}
        >
          <div className="mb-2 flex items-center justify-between gap-2">
            <h2 className="text-[12px] font-semibold text-foreground">{t("Search")}</h2>
            <Badge className={cn(statusBadgeClass("online"), "text-[10px]")}>
              {t("{count} online", { count: onlineCount })}
            </Badge>
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              className="h-7 w-full pl-8 text-[11px]"
              placeholder={t("Search name, IP, status, or tag")}
            />
          </div>
        </div>
      </div>

      <div
        className="rounded-[1.2rem] border border-border bg-card p-3"
        style={{ boxShadow: deviceCardShadow }}
      >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-[12px] font-semibold text-foreground">{t("Batch power")}</h2>
            <Badge variant="secondary" className="text-[10px]">
              {t("{count} selected", { count: selectedFilteredDeviceIds.length })}
            </Badge>
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <label className="inline-flex items-center gap-1.5 text-[11px] text-foreground">
              <input
                type="checkbox"
                checked={areAllFilteredDevicesSelected}
                onChange={(event) => handleToggleSelectAllFiltered(event.target.checked)}
                className="h-4 w-4 rounded border-border text-primary focus:ring-primary"
              />
              <span>{t("Select visible")}</span>
            </label>

            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 gap-1.5 px-2.5 text-[11px]"
              disabled={!selectedFilteredDeviceIds.length || pendingBatchAction !== null}
              onClick={() => void handleBatchAction("off")}
            >
              {pendingBatchAction === "off" ? (
                <LoaderCircle className="h-4 w-4 animate-spin" />
              ) : (
                <PauseCircle className="h-4 w-4" />
              )}
              <span>{t(pendingBatchAction === "off" ? "Running..." : "IPMI Off")}</span>
            </Button>

            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 gap-1.5 px-2.5 text-[11px]"
              disabled={!selectedFilteredDeviceIds.length || pendingBatchAction !== null}
              onClick={() => void handleBatchAction("cycle")}
            >
              {pendingBatchAction === "cycle" ? (
                <LoaderCircle className="h-4 w-4 animate-spin" />
              ) : (
                <RotateCcw className="h-4 w-4" />
              )}
              <span>{t(pendingBatchAction === "cycle" ? "Running..." : "IPMI Cycle")}</span>
            </Button>

            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 gap-1.5 px-2.5 text-[11px]"
              disabled={!selectedFilteredDeviceIds.length || pendingBatchAction !== null}
              onClick={() => void handleBatchAction("reset")}
            >
              {pendingBatchAction === "reset" ? (
                <LoaderCircle className="h-4 w-4 animate-spin" />
              ) : (
                <Power className="h-4 w-4" />
              )}
              <span>{t(pendingBatchAction === "reset" ? "Running..." : "IPMI Reset")}</span>
            </Button>

            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 gap-1.5 px-2.5 text-[11px]"
              disabled={!selectedFilteredDeviceIds.length || pendingBatchAction !== null}
              onClick={() => void handleBatchAction("on")}
            >
              {pendingBatchAction === "on" ? (
                <LoaderCircle className="h-4 w-4 animate-spin" />
              ) : (
                <PlayCircle className="h-4 w-4" />
              )}
              <span>{t(pendingBatchAction === "on" ? "Running..." : "IPMI On")}</span>
            </Button>

            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 gap-1.5 px-2.5 text-[11px]"
              disabled={isDownloadingDeviceExport}
              onClick={() => void onDownloadDeviceExport()}
            >
              {isDownloadingDeviceExport ? (
                <LoaderCircle className="h-4 w-4 animate-spin" />
              ) : (
                <Download className="h-4 w-4" />
              )}
              <span>{t(isDownloadingDeviceExport ? "Downloading..." : "Export CSV")}</span>
            </Button>

            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-7 px-2 text-[11px]"
              disabled={!selectedDeviceIds.length}
              onClick={() => setSelectedDeviceIds([])}
            >
              {t("Clear selection")}
            </Button>
          </div>
      </div>

      {filteredDevices.length ? (
        <div className="grid gap-3 xl:grid-cols-2">
          {filteredDevices.map((device) => {
            const status = getStatusMeta(device.status)
            const StatusIcon = status.icon
            const operatingSystemMeta = getOperatingSystemMeta(device.operating_system)
            const detail =
              selectedDeviceId === device.id ? selectedDeviceDetail : null
            const isLoadingDetail = openDeviceId === device.id && !detail

            return (
              <div
                key={device.id}
                className={cn(
                  "rounded-[1.5rem] border border-border bg-card p-4 transition-colors",
                  (selectedDeviceId === device.id || selectedDeviceIds.includes(device.id)) &&
                    "border-primary/40",
                )}
                style={{ boxShadow: deviceCardShadow }}
              >
                <div className="mb-3 flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-start gap-2.5">
                    <div
                      className={cn(
                        "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl",
                        status.iconContainerClass,
                      )}
                    >
                      <StatusIcon className={cn("h-4 w-4", status.iconClass)} />
                    </div>
                    <div className="min-w-0">
                      <h3 className="truncate text-[13px] font-semibold text-foreground">
                        {device.device_name}
                      </h3>
                      <p className="truncate text-[13px] text-muted-foreground">
                        {device.ip_address || t("Waiting for first heartbeat")}
                      </p>
                      <div className="mt-1.5">
                        <OperatingSystemBadge
                          operatingSystem={device.operating_system}
                          meta={operatingSystemMeta}
                          title={device.operating_system || t("Unknown OS")}
                        />
                      </div>
                      <div className="mt-2">
                        <TagList tags={device.tags} emptyLabel={t("No tags")} compact />
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <label className="inline-flex items-center gap-1.5 rounded-full border border-border/70 bg-muted/30 px-2 py-0.5 text-[11px] text-foreground">
                      <input
                        type="checkbox"
                        checked={selectedDeviceIds.includes(device.id)}
                        onChange={(event) =>
                          handleDeviceSelectionChange(device.id, event.target.checked)
                        }
                        className="h-4 w-4 rounded border-border text-primary focus:ring-primary"
                      />
                      <span>{t("Select")}</span>
                    </label>
                    <Badge className={cn(statusBadgeClass(device.status), "text-[11px]")}>
                      {t(device.status)}
                    </Badge>
                  </div>
                </div>

                <div className="mb-3 grid grid-cols-2 gap-2.5 md:grid-cols-4">
                  <MetricTile
                    label={t("CPU")}
                    value={formatPercent(device.metric?.cpu_usage, t)}
                    progressValue={device.metric?.cpu_usage}
                    icon={Cpu}
                  />
                  <MetricTile
                    label={t("Memory")}
                    value={formatPercent(device.metric?.memory_usage, t)}
                    progressValue={device.metric?.memory_usage}
                    icon={MemoryStick}
                  />
                  <MetricTile
                    label={t("Disk")}
                    value={formatPercent(device.metric?.disk_usage, t)}
                    progressValue={device.metric?.disk_usage}
                    icon={HardDrive}
                  />
                  <MetricTile
                    label={t("Uptime")}
                    value={formatUptime(device.metric?.uptime, t)}
                    icon={Clock3}
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
                  <div className="space-y-1 text-xs text-muted-foreground">
                    <p>
                      {t("Device ID")}: #{device.id}
                    </p>
                    <p>
                      {t("Last heartbeat")}: {formatDateTime(device.last_heartbeat, locale, t)}
                    </p>
                  </div>

                  <Dialog
                    open={openDeviceId === device.id}
                    onOpenChange={(open) => handleDialogToggle(device.id, open)}
                  >
                    <DialogTrigger asChild>
                      <Button type="button" size="sm" className="h-8 gap-1.5 px-3 text-xs">
                        <Eye className="h-4 w-4" />
                        <span>{t("View")}</span>
                      </Button>
                    </DialogTrigger>
                    <DialogContent
                      className="device-detail-compact-radius h-[92vh] w-[calc(100vw-1.25rem)] max-w-[calc(100vw-1.25rem)] overflow-hidden rounded-[5px] border-border p-0 sm:max-w-[min(96vw,68rem)] xl:max-w-[min(92vw,82rem)]"
                      showCloseButton
                    >
                      <div className="h-full overflow-y-auto p-4 sm:p-5 lg:p-6">
                        {isLoadingDetail ? (
                          <div className="flex items-center gap-2.5 text-[13px] text-muted-foreground">
                            <LoaderCircle className="h-4 w-4 animate-spin" />
                            <span>{t("Loading device details...")}</span>
                          </div>
                        ) : detail ? (
                          <DevicePopoverContent
                            detail={detail}
                            deviceForm={deviceForm}
                            isLiveModeEnabled={openDeviceId === device.id && isLiveModeEnabled}
                            liveConnectionState={
                              openDeviceId === device.id ? liveConnectionState : "idle"
                            }
                            isGeneratingToken={isGeneratingToken}
                            isSavingDevice={isSavingDevice}
                            pendingDeviceId={pendingDeviceId}
                            locale={locale}
                            liveHeartbeatInterval={liveHeartbeatInterval}
                            onLiveHeartbeatIntervalChange={setLiveHeartbeatInterval}
                            onToggleLiveMode={handleToggleLiveMode}
                            onDeviceFieldChange={onDeviceFieldChange}
                            onSaveDevice={onSaveDevice}
                            onRotateToken={onRotateToken}
                            accessToken={accessToken}
                            onDeviceAction={onDeviceAction}
                            onKillProcess={onKillProcess}
                          />
                        ) : (
                          <MutedBox>{t("Open this device to load its monitoring details.")}</MutedBox>
                        )}
                      </div>
                    </DialogContent>
                  </Dialog>
                </div>
              </div>
            )
          })}
        </div>
      ) : (
        <MutedBox>{t("No devices match your search right now.")}</MutedBox>
      )}
    </div>
  )
}

function MetricTile({
  label,
  value,
  progressValue,
  icon: Icon,
}: {
  label: string
  value: string
  progressValue?: number | null
  icon: LucideIcon
}) {
  return (
    <div className="rounded-xl bg-muted/50 p-2.5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground">{label}</p>
        <Icon className="h-3.5 w-3.5 text-muted-foreground" />
      </div>
      <p className="mt-1 text-[13px] font-semibold text-foreground">{value}</p>
      {progressValue !== null && progressValue !== undefined ? (
        <Progress
          value={progressValue}
          className="mt-2 h-1.5 bg-slate-200/80 dark:bg-slate-800"
        />
      ) : null}
    </div>
  )
}

function DetailTile({
  label,
  value,
  progressValue,
}: {
  label: string
  value: string
  progressValue?: number | null
}) {
  return (
    <div className="rounded-xl border border-border/70 bg-muted/35 p-2.5">
      <p className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground">{label}</p>
      <p className="mt-1 text-[13px] font-medium text-foreground">{value}</p>
      {progressValue !== null && progressValue !== undefined ? (
        <Progress
          value={progressValue}
          className="mt-2 h-1.5 bg-slate-200/80 dark:bg-slate-800"
        />
      ) : null}
    </div>
  )
}

type ParsedStorageDrive = {
  label: string
  name: string
  devicePath: string | null
  details: string[]
}

type ParsedStorageLayout = {
  drives: ParsedStorageDrive[]
  mounts: string[]
  extras: string[]
}

function StorageLayoutBlock({
  label,
  value,
}: {
  label: string
  value: string | null | undefined
}) {
  const formattedValue = useMemo(() => formatStorageLayoutText(value), [value])

  return <InfoBlock label={label} value={formattedValue ?? value} />
}

function SectionTitle({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div className="space-y-0.5">
      <h4 className="text-[13px] font-semibold text-foreground">{title}</h4>
      <p className="text-[11px] leading-5 text-muted-foreground">{subtitle}</p>
    </div>
  )
}

function DevicePopoverContent({
  detail,
  deviceForm,
  isLiveModeEnabled,
  liveConnectionState,
  isGeneratingToken,
  isSavingDevice,
  pendingDeviceId,
  locale,
  accessToken,
  liveHeartbeatInterval,
  onLiveHeartbeatIntervalChange,
  onToggleLiveMode,
  onDeviceFieldChange,
  onSaveDevice,
  onRotateToken,
  onDeviceAction,
  onKillProcess,
}: {
  detail: DeviceDetail
  deviceForm: UpdateDevicePayload
  isLiveModeEnabled: boolean
  liveConnectionState: "idle" | "connecting" | "connected" | "error"
  isGeneratingToken: boolean
  isSavingDevice: boolean
  pendingDeviceId: number | null
  locale: string
  accessToken: string | null
  liveHeartbeatInterval: number
  onLiveHeartbeatIntervalChange: (value: number) => void
  onToggleLiveMode: () => void
  onDeviceFieldChange: (key: keyof UpdateDevicePayload, value: DeviceFormValue) => void
  onSaveDevice: (event: FormEvent<HTMLFormElement>) => void | Promise<void>
  onRotateToken: () => void | Promise<void>
  onDeviceAction: (deviceId: number, action: DeviceAction) => void | Promise<void>
  onKillProcess: (deviceId: number, pid: number, processName: string) => void | Promise<void>
}) {
  const { t } = useI18n()
  const canRemoveRemotely = canRemoveAgentRemotely(detail)
  const uninstallCommandInProgress = detail.recent_commands.some(
    (command) =>
      command.command_type === "uninstall_agent" &&
      (command.status === "pending" || command.status === "running"),
  )
  const status = getStatusMeta(detail.status)
  const operatingSystemMeta = getOperatingSystemMeta(detail.operating_system)
  const StatusIcon = status.icon
  const [isEditingDeviceInfo, setIsEditingDeviceInfo] = useState(false)
  const [pendingKillProcessId, setPendingKillProcessId] = useState<number | null>(null)
  const [ipmiOutput, setIpmiOutput] = useState<string | null>(null)
  const [ipmiActionLoading, setIpmiActionLoading] = useState<IpmiPowerAction | "status" | null>(null)

  useEffect(() => {
    setIsEditingDeviceInfo(false)
    setPendingKillProcessId(null)
    setIpmiOutput(null)
    setIpmiActionLoading(null)
  }, [detail.id])

  async function handleIpmiStatus() {
    if (!accessToken) return
    setIpmiActionLoading("status")
    setIpmiOutput(null)
    try {
      const result = await getIpmiStatus(accessToken, detail.id)
      setIpmiOutput(result.output)
    } catch (error) {
      setIpmiOutput(readIpmiErrorMessage(error, t("Failed to get IPMI status.")))
    } finally {
      setIpmiActionLoading(null)
    }
  }

  async function handleIpmiAction(action: IpmiPowerAction) {
    if (!accessToken) return
    setIpmiActionLoading(action)
    setIpmiOutput(null)
    try {
      const result = await sendIpmiPowerAction(accessToken, detail.id, action)
      setIpmiOutput(result.output)
    } catch (error) {
      setIpmiOutput(readIpmiErrorMessage(error, t("IPMI action failed.")))
    } finally {
      setIpmiActionLoading(null)
    }
  }

  function handleCancelDeviceInfoEdit() {
    onDeviceFieldChange("server_room", detail.server_room || "")
    onDeviceFieldChange("rack_number", detail.rack_number || "")
    onDeviceFieldChange("remarks", detail.remarks || "")
    onDeviceFieldChange("tags", detail.tags)
    onDeviceFieldChange("ipmi_host", detail.ipmi_host || "")
    onDeviceFieldChange(
      "ipmi_port",
      detail.ipmi_port !== null && detail.ipmi_port !== undefined ? String(detail.ipmi_port) : "",
    )
    onDeviceFieldChange("ipmi_user", detail.ipmi_user || "")
    onDeviceFieldChange("ipmi_pass", "")
    setIsEditingDeviceInfo(false)
  }

  async function handleKillProcessClick(pid: number, processName: string) {
    setPendingKillProcessId(pid)
    try {
      await onKillProcess(detail.id, pid, processName)
    } finally {
      setPendingKillProcessId((current) => (current === pid ? null : current))
    }
  }

  const liveStatusLabel =
    liveConnectionState === "connected"
      ? t("Live")
      : liveConnectionState === "connecting"
        ? t("Connecting")
        : liveConnectionState === "error"
          ? t("Error")
        : t("HTTP")

  return (
    <div className="space-y-5 lg:space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <div
            className={cn(
              "flex h-10 w-10 items-center justify-center rounded-xl",
              status.iconContainerClass,
            )}
          >
            <StatusIcon className={cn("h-4 w-4", status.iconClass)} />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-[13px] font-semibold text-foreground">{detail.device_name}</h3>
              <OperatingSystemBadge
                operatingSystem={detail.operating_system}
                meta={operatingSystemMeta}
                title={detail.operating_system || t("Unknown OS")}
              />
            </div>
            <p className="text-[13px] text-muted-foreground">
              #{detail.id} - {detail.operating_system || t("Waiting for device agent data")}
            </p>
            <div className="mt-2">
              <TagList tags={detail.tags} emptyLabel={t("No tags")} />
            </div>
          </div>
        </div>

        <Badge className={cn(statusBadgeClass(detail.status), "text-[11px]")}>{t(detail.status)}</Badge>
      </div>

      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border/70 bg-muted/20 px-2.5 py-1.5 text-[11px] leading-5 text-muted-foreground">
        <span
          className={cn(
            "h-2 w-2 rounded-full",
            liveConnectionState === "connected"
              ? "bg-emerald-500"
              : liveConnectionState === "connecting"
                ? "bg-amber-500"
                : liveConnectionState === "error"
                  ? "bg-rose-500"
                  : "bg-slate-400",
          )}
        />
        <span>
          {liveConnectionState === "connected"
            ? t("Live mode is active. Device detail and Task Manager refresh every {seconds}s.", {
                seconds: liveHeartbeatInterval,
              })
            : liveConnectionState === "connecting"
              ? t("Switching live mode...")
              : liveConnectionState === "error"
                ? t("Live mode could not start on this agent. HTTP refresh is active again.")
                : t("HTTP refresh is running every 3 seconds. Click start live for faster real-time updates.")}
        </span>
        <div className="ml-auto flex items-center gap-2">
          <Select
            value={String(liveHeartbeatInterval)}
            onValueChange={(value) => onLiveHeartbeatIntervalChange(Number(value))}
          >
            <SelectTrigger className="h-8 w-[8.5rem] rounded-full border-border/70 bg-background px-3 text-xs">
              <SelectValue placeholder={t("Live interval")} />
            </SelectTrigger>
            <SelectContent>
              {liveHeartbeatIntervalOptions.map((seconds) => (
                <SelectItem key={seconds} value={String(seconds)} className="text-xs">
                  {t("{seconds}s interval", { seconds })}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Badge variant="secondary" className="gap-1 text-[11px]">
            {liveConnectionState === "connecting" ? (
              <LoaderCircle className="h-3 w-3 animate-spin" />
            ) : (
              <Monitor className="h-3 w-3" />
            )}
            <span>{liveStatusLabel}</span>
          </Badge>
          <Button
            type="button"
            size="sm"
            variant={isLiveModeEnabled ? "secondary" : "outline"}
            className="h-8 gap-2 rounded-full px-3 text-xs"
            onClick={onToggleLiveMode}
          >
            {isLiveModeEnabled ? (
              <PauseCircle className="h-3.5 w-3.5" />
            ) : (
              <PlayCircle className="h-3.5 w-3.5" />
            )}
            <span>{t(isLiveModeEnabled ? "Stop live" : "Start live")}</span>
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5">
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="h-8 gap-1.5 px-3 text-xs"
          disabled={isGeneratingToken}
          onClick={() => void onRotateToken()}
        >
          {isGeneratingToken ? (
            <LoaderCircle className="h-4 w-4 animate-spin" />
          ) : (
            <KeyRound className="h-4 w-4" />
          )}
          <span>{t(detail.has_agent_token ? "Rotate token" : "Generate token")}</span>
        </Button>
        <div className="h-5 w-px self-center bg-border/60" />
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="h-8 gap-1.5 px-3 text-xs"
          disabled={ipmiActionLoading !== null || !detail.ipmi_host}
          title={!detail.ipmi_host ? t("Set IPMI Host in device info to enable") : undefined}
          onClick={() => void handleIpmiStatus()}
        >
          {ipmiActionLoading === "status" ? (
            <LoaderCircle className="h-4 w-4 animate-spin" />
          ) : (
            <Monitor className="h-4 w-4" />
          )}
          <span>{t("IPMI Status")}</span>
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="h-8 gap-1.5 px-3 text-xs"
          disabled={ipmiActionLoading !== null || !detail.ipmi_host}
          title={!detail.ipmi_host ? t("Set IPMI Host in device info to enable") : undefined}
          onClick={() => void handleIpmiAction("on")}
        >
          {ipmiActionLoading === "on" ? (
            <LoaderCircle className="h-4 w-4 animate-spin" />
          ) : (
            <PlayCircle className="h-4 w-4" />
          )}
          <span>{t("IPMI On")}</span>
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="h-8 gap-1.5 px-3 text-xs"
          disabled={ipmiActionLoading !== null || !detail.ipmi_host}
          title={!detail.ipmi_host ? t("Set IPMI Host in device info to enable") : undefined}
          onClick={() => void handleIpmiAction("off")}
        >
          {ipmiActionLoading === "off" ? (
            <LoaderCircle className="h-4 w-4 animate-spin" />
          ) : (
            <PauseCircle className="h-4 w-4" />
          )}
          <span>{t("IPMI Off")}</span>
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="h-8 gap-1.5 px-3 text-xs"
          disabled={ipmiActionLoading !== null || !detail.ipmi_host}
          title={!detail.ipmi_host ? t("Set IPMI Host in device info to enable") : undefined}
          onClick={() => void handleIpmiAction("cycle")}
        >
          {ipmiActionLoading === "cycle" ? (
            <LoaderCircle className="h-4 w-4 animate-spin" />
          ) : (
            <RotateCcw className="h-4 w-4" />
          )}
          <span>{t("IPMI Cycle")}</span>
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="h-8 gap-1.5 px-3 text-xs"
          disabled={ipmiActionLoading !== null || !detail.ipmi_host}
          title={!detail.ipmi_host ? t("Set IPMI Host in device info to enable") : undefined}
          onClick={() => void handleIpmiAction("reset")}
        >
          {ipmiActionLoading === "reset" ? (
            <LoaderCircle className="h-4 w-4 animate-spin" />
          ) : (
            <Power className="h-4 w-4" />
          )}
          <span>{t("IPMI Reset")}</span>
        </Button>
        <div className="h-5 w-px self-center bg-border/60" />
        <Button
          type="button"
          size="sm"
          variant="destructive"
          className="h-8 gap-1.5 px-3 text-xs"
          disabled={pendingDeviceId === detail.id || uninstallCommandInProgress}
          onClick={() => void onDeviceAction(detail.id, "delete")}
        >
          <Trash2 className="h-4 w-4" />
          <span>
            {t(
              canRemoveRemotely
                ? uninstallCommandInProgress || pendingDeviceId === detail.id
                  ? "Removing agent..."
                  : "Remove agent"
                : pendingDeviceId === detail.id
                  ? "Deleting..."
                  : "Delete from dashboard",
            )}
          </span>
        </Button>
      </div>
      {canRemoveRemotely && uninstallCommandInProgress ? (
        <MutedBox>
          {t(
            "Agent removal is already in progress for this device. It will disappear from the dashboard as soon as cleanup finishes.",
          )}
        </MutedBox>
      ) : null}
      {ipmiOutput ? (
        <pre className="whitespace-pre-wrap break-all rounded-xl bg-muted/60 px-3 py-2.5 text-xs text-foreground">
          {ipmiOutput}
        </pre>
      ) : null}

      <div className="rounded-[1.375rem] border border-border/70 bg-muted/20 p-3.5 sm:p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <SectionTitle
            title={t("Device info")}
            subtitle={t("Update the placement and note fields shown with this device.")}
          />
          <Button
            type="button"
            size="sm"
            variant={isEditingDeviceInfo ? "secondary" : "outline"}
            className="h-8 px-3 text-xs"
            onClick={() => setIsEditingDeviceInfo((current) => !current)}
          >
            {t(isEditingDeviceInfo ? "Hide edit" : "Edit info")}
          </Button>
        </div>

        {isEditingDeviceInfo ? (
          <form onSubmit={(event) => void onSaveDevice(event)} className="mt-3 space-y-3">
            <div className="grid gap-3 md:grid-cols-2">
              <Field label={t("Server room")}>
                <Input
                  value={deviceForm.server_room ?? ""}
                  onChange={(event) => onDeviceFieldChange("server_room", event.target.value)}
                  className="h-8 text-[12px]"
                  placeholder={t("Example: Room A")}
                />
              </Field>
              <Field label={t("Rack")}>
                <Input
                  value={deviceForm.rack_number ?? ""}
                  onChange={(event) => onDeviceFieldChange("rack_number", event.target.value)}
                  className="h-8 text-[12px]"
                  placeholder={t("Example: Rack 12")}
                />
              </Field>
            </div>

            <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_12rem]">
              <Field label={t("IPMI Host")}>
                <Input
                  value={deviceForm.ipmi_host ?? ""}
                  onChange={(event) => onDeviceFieldChange("ipmi_host", event.target.value)}
                  className="h-8 text-[12px]"
                  placeholder={t("Example: 192.168.1.10")}
                />
              </Field>
              <Field label={t("IPMI Port")}>
                <Input
                  type="number"
                  min={1}
                  max={65535}
                  inputMode="numeric"
                  value={deviceForm.ipmi_port ?? ""}
                  onChange={(event) => onDeviceFieldChange("ipmi_port", event.target.value)}
                  className="h-8 text-[12px]"
                  placeholder={t("Default: 623")}
                />
              </Field>
            </div>
            <Field label={t("IPMI Username")}>
              <Input
                value={deviceForm.ipmi_user ?? ""}
                onChange={(event) => onDeviceFieldChange("ipmi_user", event.target.value)}
                className="h-8 text-[12px]"
                placeholder={t("Leave blank to use global default")}
              />
            </Field>
            <Field label={t("IPMI Password")}>
              <div className="space-y-1.5">
                <Input
                  type="password"
                  value={deviceForm.ipmi_pass ?? ""}
                  onChange={(event) => onDeviceFieldChange("ipmi_pass", event.target.value)}
                  className="h-8 text-[12px]"
                  placeholder={t("Leave blank to use global default")}
                />
                <p className="text-[11px] leading-5 text-muted-foreground">
                  {t(
                    "Leave this blank to keep the current saved device password. Enter a new password only when this device should override the backend's global IPMI password.",
                  )}
                </p>
              </div>
            </Field>

            <Field label={t("Tags")}>
              <div className="space-y-1.5">
                <Input
                  value={formatDeviceTagsInput(deviceForm.tags)}
                  onChange={(event) => onDeviceFieldChange("tags", parseDeviceTagsInput(event.target.value))}
                  className="h-8 text-[12px]"
                  placeholder={t("Example: production, rack-a1")}
                />
                <p className="text-[11px] leading-5 text-muted-foreground">
                  {t("Use commas to separate tags. Tags help you filter and batch-manage similar devices.")}
                </p>
              </div>
            </Field>

            <Field label={t("Remarks")}>
              <Textarea
                rows={4}
                className="text-[12px]"
                value={deviceForm.remarks ?? ""}
                onChange={(event) => onDeviceFieldChange("remarks", event.target.value)}
                placeholder={t("Optional note")}
              />
            </Field>

            <div className="flex flex-wrap justify-end gap-2">
              <Button type="button" variant="outline" className="h-8 px-3 text-xs" onClick={handleCancelDeviceInfoEdit}>
                {t("Cancel")}
              </Button>
              <Button type="submit" className="h-8 px-3 text-xs" disabled={isSavingDevice}>
                {isSavingDevice ? t("Saving...") : t("Save info")}
              </Button>
            </div>
          </form>
        ) : null}
      </div>

      <div className="grid gap-2.5 md:grid-cols-2 xl:grid-cols-4">
        <DetailTile label={t("IP address")} value={detail.ip_address || t("N/A")} />
        <DetailTile label={t("MAC address")} value={detail.mac_address || t("N/A")} />
        <DetailTile label={t("Server room")} value={detail.server_room || t("N/A")} />
        <DetailTile label={t("Rack")} value={detail.rack_number || t("N/A")} />
        <DetailTile
          label={t("Last heartbeat")}
          value={formatDateTime(detail.last_heartbeat, locale, t)}
        />
        <DetailTile
          label={t("CPU")}
          value={formatPercent(detail.metric?.cpu_usage, t)}
          progressValue={detail.metric?.cpu_usage}
        />
        <DetailTile
          label={t("Memory")}
          value={formatPercent(detail.metric?.memory_usage, t)}
          progressValue={detail.metric?.memory_usage}
        />
        <DetailTile
          label={t("Disk")}
          value={formatPercent(detail.metric?.disk_usage, t)}
          progressValue={detail.metric?.disk_usage}
        />
        <DetailTile label={t("Uptime")} value={formatUptime(detail.metric?.uptime, t)} />
        <DetailTile
          label={t("Network up")}
          value={formatThroughput(detail.metric?.network_up, t)}
        />
        <DetailTile
          label={t("Network down")}
          value={formatThroughput(detail.metric?.network_down, t)}
        />
        <DetailTile
          label={t("Processes")}
          value={String(detail.latest_processes.length || 0)}
        />
      </div>

      <div className="grid gap-2.5 lg:grid-cols-2 xl:grid-cols-4">
        <InfoBlock label={t("CPU info")} value={detail.cpu_info} />
        <InfoBlock label={t("Memory info")} value={detail.memory_info} />
        <InfoBlock label={t("Disk info")} value={detail.disk_info} />
        <StorageLayoutBlock label={t("Storage layout")} value={detail.storage_info} />
      </div>

      <InfoBlock label={t("Remarks")} value={detail.remarks} />
      <InfoBlock
        label={t("Tags")}
        value={detail.tags.length ? detail.tags.join(", ") : t("N/A")}
      />

      <div className="space-y-3">
        <SectionTitle
          title={t("Recent commands")}
          subtitle={t("Latest restart and shutdown requests for this device.")}
        />
        {detail.recent_commands.length ? (
          <div className="space-y-2">
            {detail.recent_commands.slice(0, 4).map((command) => (
              <div
                key={command.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/70 bg-muted/35 p-2.5"
              >
                <div>
                  <p className="text-[13px] font-medium text-foreground">
                    {formatCommandLabel(command, t)}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    {command.requested_by_username || t("System")} -{" "}
                    {formatDateTime(command.created_at, locale, t)}
                  </p>
                </div>
                <Badge className={cn(statusBadgeClass(command.status), "text-[11px]")}>{t(command.status)}</Badge>
              </div>
            ))}
          </div>
        ) : (
          <MutedBox>{t("No command history for this device yet.")}</MutedBox>
        )}
      </div>

      <div className="space-y-3">
        <SectionTitle
          title={t("Machine activity")}
          subtitle={t("Recent login, SSH, sudo, command, and file events reported by the agent.")}
        />
        {detail.recent_activity.length ? (
          <div className="space-y-2">
            {detail.recent_activity.slice(0, 8).map((activity) => (
              <div
                key={activity.id}
                className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-border/70 bg-muted/35 p-2.5"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-[13px] font-medium text-foreground">
                      {formatDeviceActivityLabel(activity.activity_type, t)}
                    </p>
                    <Badge className={deviceActivityBadgeClass(activity.activity_type)}>
                      {t(activity.activity_type)}
                    </Badge>
                  </div>
                  <p className="text-[11px] leading-5 text-muted-foreground">
                    {activity.message}
                  </p>
                  <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
                    <span>{formatDateTime(activity.created_at, locale, t)}</span>
                    {activity.username ? <span>{t("User")}: {activity.username}</span> : null}
                    {activity.source_ip ? <span>{t("IP")}: {activity.source_ip}</span> : null}
                    {activity.terminal ? <span>{t("TTY")}: {activity.terminal}</span> : null}
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <MutedBox>{t("No machine activity has been reported by this device yet.")}</MutedBox>
        )}
      </div>

      <div className="space-y-3">
        <SectionTitle
          title={t("Task Manager")}
          subtitle={t("Top running processes captured from the latest heartbeat.")}
        />
        {detail.latest_processes.length ? (
          <TaskManagerProcessTable
            detail={detail}
            locale={locale}
            t={t}
            isDeviceOnline={detail.status === "online"}
            pendingKillProcessId={pendingKillProcessId}
            onKillProcess={handleKillProcessClick}
          />
        ) : (
          <MutedBox>{t("No Task Manager snapshot has been received yet.")}</MutedBox>
        )}
      </div>

      <div className="space-y-3">
        <SectionTitle
          title={t("Recent heartbeat history")}
          subtitle={t("Latest monitoring samples received from this device agent.")}
        />
        {detail.recent_heartbeats.length ? (
          <div className="space-y-3">
            {detail.recent_heartbeats.slice(0, 4).map((heartbeat) => (
              <div
                key={heartbeat.id}
                className="grid gap-2.5 rounded-xl border border-border/70 bg-muted/35 p-3 lg:grid-cols-[minmax(0,1.4fr)_repeat(5,minmax(0,0.9fr))]"
              >
                <DetailLine
                  label={t("Time")}
                  value={formatDateTime(heartbeat.created_at, locale, t)}
                />
                <DetailLine label={t("CPU")} value={formatPercent(heartbeat.cpu_usage, t)} />
                <DetailLine
                  label={t("Memory")}
                  value={formatPercent(heartbeat.memory_usage, t)}
                />
                <DetailLine label={t("Disk")} value={formatPercent(heartbeat.disk_usage, t)} />
                <DetailLine
                  label={t("Up")}
                  value={formatThroughput(heartbeat.network_up, t)}
                />
                <DetailLine
                  label={t("Down")}
                  value={formatThroughput(heartbeat.network_down, t)}
                />
              </div>
            ))}
          </div>
        ) : (
          <MutedBox>{t("No heartbeat history has been received for this device yet.")}</MutedBox>
        )}
      </div>

    </div>
  )
}

function DetailLine({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground">{label}</p>
      <p className="mt-1 text-[13px] font-medium text-foreground">{value}</p>
    </div>
  )
}

function OperatingSystemBadge({
  operatingSystem,
  meta,
  title,
}: {
  operatingSystem: string | null | undefined
  meta?: ReturnType<typeof getOperatingSystemMeta>
  title?: string
}) {
  const resolvedMeta = meta ?? getOperatingSystemMeta(operatingSystem)
  const Icon = resolvedMeta.icon

  return (
    <span
      title={title}
      className={cn(
        "inline-flex max-w-full items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium",
        resolvedMeta.badgeClass,
      )}
    >
      <Icon className="h-3 w-3 shrink-0" />
      <span className="truncate">{resolvedMeta.label}</span>
    </span>
  )
}

function parseDeviceTagsInput(value: string) {
  const normalizedTags: string[] = []
  const seen = new Set<string>()

  for (const rawTag of value.split(/[,\n]/)) {
    const tag = rawTag.trim()
    if (!tag) {
      continue
    }

    const loweredTag = tag.toLowerCase()
    if (seen.has(loweredTag)) {
      continue
    }

    seen.add(loweredTag)
    normalizedTags.push(tag)
  }

  return normalizedTags.sort((left, right) => left.localeCompare(right))
}

function formatDeviceTagsInput(tags: string[] | null | undefined) {
  return (tags ?? []).join(", ")
}

function TagList({
  tags,
  emptyLabel,
  compact = false,
}: {
  tags: string[] | null | undefined
  emptyLabel: string
  compact?: boolean
}) {
  if (!tags?.length) {
    return (
      <p className="text-[11px] leading-5 text-muted-foreground">
        {emptyLabel}
      </p>
    )
  }

  return (
    <div className="flex flex-wrap gap-1.5">
      {tags.map((tag) => (
        <Badge
          key={tag}
          variant="secondary"
          className={cn(
            "border border-amber-200/70 bg-amber-50 text-amber-700",
            compact ? "px-2 py-0 text-[10px]" : "px-2.5 py-0.5 text-[11px]",
          )}
        >
          {tag}
        </Badge>
      ))}
    </div>
  )
}

function TaskManagerProcessTable({
  detail,
  locale,
  t,
  isDeviceOnline,
  pendingKillProcessId,
  onKillProcess,
}: {
  detail: DeviceDetail
  locale: string
  t: TranslateFn
  isDeviceOnline: boolean
  pendingKillProcessId: number | null
  onKillProcess: (pid: number, processName: string) => void | Promise<void>
}) {
  return (
    <div className="overflow-hidden rounded-xl border border-border/70 bg-muted/20">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border/70 bg-background/80 px-3.5 py-2.5">
        <div className="space-y-1">
          <p className="text-[13px] font-medium text-foreground">
            {t("{count} running processes", { count: detail.latest_processes.length })}
          </p>
          <p className="text-[11px] text-muted-foreground">
            {detail.latest_process_captured_at
              ? t("Captured {time}", {
                  time: formatDateTime(detail.latest_process_captured_at, locale, t),
                })
              : t("Captured time unavailable")}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <TaskManagerSummaryPill
            label={t("CPU")}
            value={formatPercent(detail.metric?.cpu_usage, t)}
            icon={Cpu}
          />
          <TaskManagerSummaryPill
            label={t("Memory")}
            value={formatPercent(detail.metric?.memory_usage, t)}
            icon={MemoryStick}
          />
          <TaskManagerSummaryPill
            label={t("Disk")}
            value={formatPercent(detail.metric?.disk_usage, t)}
            icon={HardDrive}
          />
        </div>
      </div>

      <Table className="min-w-[62rem] border-separate border-spacing-0">
        <TableHeader>
          <TableRow className="border-border/70 bg-muted/20 hover:bg-muted/20">
            <TableHead className="h-10 w-[22rem] px-3 text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
              {t("Name")}
            </TableHead>
            <TableHead className="h-10 w-[8rem] px-3 text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
              {t("Status")}
            </TableHead>
            <TableHead className="h-10 w-[13rem] px-3 text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
              {t("User")}
            </TableHead>
            <TableHead
              className={cn(
                "h-10 w-[6.5rem] px-3 text-[10px] uppercase tracking-[0.16em] text-muted-foreground",
                taskManagerMetricColumnClass,
              )}
            >
              {t("CPU")}
            </TableHead>
            <TableHead
              className={cn(
                "h-10 w-[7rem] px-3 text-[10px] uppercase tracking-[0.16em] text-muted-foreground",
                taskManagerMetricColumnClass,
              )}
            >
              {t("Memory")}
            </TableHead>
            <TableHead
              className={cn(
                "h-10 w-[7rem] px-3 text-[10px] uppercase tracking-[0.16em] text-muted-foreground",
                taskManagerMetricColumnClass,
              )}
            >
              {t("RAM")}
            </TableHead>
            <TableHead className="h-10 w-[8rem] px-3 text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
              {t("Action")}
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {detail.latest_processes.map((process) => (
            <TableRow key={`${process.pid}-${process.process_name}`} className="border-border/60 bg-background/80">
              <TableCell className="px-3 py-2.5 align-top whitespace-normal">
                <div className="flex min-w-0 items-start gap-2.5">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-muted text-xs font-semibold text-muted-foreground">
                    {getProcessInitial(process.process_name)}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-medium text-foreground">{process.process_name}</p>
                    <p className="mt-1 text-[11px] text-muted-foreground">PID {process.pid}</p>
                  </div>
                </div>
              </TableCell>
              <TableCell className="px-3 py-2.5 align-top">
                <Badge className={cn(statusBadgeClass(process.status || "unknown"), "text-[11px]")}>
                  {t(process.status || "N/A")}
                </Badge>
              </TableCell>
              <TableCell className="max-w-[13rem] px-3 py-2.5 align-top whitespace-normal break-all text-[13px] text-foreground">
                {process.username || t("N/A")}
              </TableCell>
              <TableCell className={cn("px-3 py-2.5 text-[13px] font-medium", taskManagerMetricColumnClass)}>
                {formatPercent(process.cpu_usage, t)}
              </TableCell>
              <TableCell className={cn("px-3 py-2.5 text-[13px] font-medium", taskManagerMetricColumnClass)}>
                {formatPercent(process.memory_usage, t)}
              </TableCell>
              <TableCell className={cn("px-3 py-2.5 text-[13px] font-medium", taskManagerMetricColumnClass)}>
                {formatProcessMemory(process, t)}
              </TableCell>
              <TableCell className="px-3 py-2.5">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-8 gap-1.5 px-2.5 text-xs"
                  disabled={!isDeviceOnline || pendingKillProcessId === process.pid}
                  onClick={() => void onKillProcess(process.pid, process.process_name)}
                >
                  {pendingKillProcessId === process.pid ? (
                    <LoaderCircle className="h-4 w-4 animate-spin" />
                  ) : (
                    <XCircle className="h-4 w-4" />
                  )}
                  <span>{t(pendingKillProcessId === process.pid ? "Ending..." : "End task")}</span>
                </Button>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}

function TaskManagerSummaryPill({
  label,
  value,
  icon: Icon,
}: {
  label: string
  value: string
  icon: LucideIcon
}) {
  return (
    <div className="min-w-[5.1rem] rounded-lg border border-border/70 bg-muted/35 px-2.5 py-1.5 text-right">
      <div className="flex items-center justify-end gap-1.5">
        <Icon className="h-3 w-3 text-muted-foreground" />
      <p className="text-[10px] uppercase tracking-[0.14em] text-muted-foreground">{label}</p>
      </div>
      <p className="mt-1 text-[13px] font-semibold text-foreground">{value}</p>
    </div>
  )
}

function formatCommandLabel(command: DeviceCommand, t: TranslateFn) {
  if (command.command_type === "kill_process") {
    const processName =
      typeof command.command_payload?.process_name === "string" && command.command_payload.process_name
        ? command.command_payload.process_name
        : null
    const pid =
      typeof command.command_payload?.pid === "number"
        ? command.command_payload.pid
        : typeof command.command_payload?.pid === "string"
          ? command.command_payload.pid
          : null

    if (processName && pid) {
      return t("End task: {name} (PID {pid})", { name: processName, pid })
    }
    if (processName) {
      return t("End task: {name}", { name: processName })
    }
    if (pid) {
      return t("End task: PID {pid}", { pid })
    }
    return t("End task")
  }

  if (command.command_type === "restart") {
    return t("Restart")
  }

  if (command.command_type === "shutdown") {
    return t("Shutdown")
  }

  if (command.command_type === "uninstall_agent") {
    return t("Remove agent")
  }

  return t(command.command_type)
}

function formatDeviceActivityLabel(activityType: string, t: TranslateFn) {
  if (activityType === "command_exec") {
    return t("Command")
  }

  if (activityType === "file_write") {
    return t("File update")
  }

  if (activityType === "file_delete") {
    return t("File delete")
  }

  if (activityType === "file_rename") {
    return t("File rename")
  }

  if (activityType === "login") {
    return t("Login")
  }

  if (activityType === "logout") {
    return t("Logout")
  }

  if (activityType === "sudo") {
    return t("Sudo")
  }

  if (activityType === "auth_failure") {
    return t("Auth failure")
  }

  if (activityType === "session_open") {
    return t("Session opened")
  }

  if (activityType === "session_close") {
    return t("Session closed")
  }

  if (activityType === "user_switch") {
    return t("User switch")
  }

  return t("Activity")
}

function deviceActivityBadgeClass(activityType: string) {
  if (activityType === "auth_failure") {
    return "border border-rose-500/20 bg-rose-500/10 text-[10px] text-rose-100"
  }

  if (
    activityType === "sudo" ||
    activityType === "user_switch" ||
    activityType === "command_exec"
  ) {
    return "border border-amber-500/20 bg-amber-500/10 text-[10px] text-amber-100"
  }

  if (activityType.startsWith("file_")) {
    return "border border-sky-500/20 bg-sky-500/10 text-[10px] text-sky-100"
  }

  return "border border-emerald-500/20 bg-emerald-500/10 text-[10px] text-emerald-100"
}

function getStatusMeta(status: string): {
  icon: LucideIcon
  iconClass: string
  iconContainerClass: string
} {
  if (status === "online") {
    return {
      icon: CheckCircle2,
      iconClass: "text-emerald-600",
      iconContainerClass: "bg-emerald-500/10",
    }
  }

  if (status === "pending") {
    return {
      icon: Clock3,
      iconClass: "text-amber-600",
      iconContainerClass: "bg-amber-500/10",
    }
  }

  if (status === "offline") {
    return {
      icon: XCircle,
      iconClass: "text-rose-600",
      iconContainerClass: "bg-rose-500/10",
    }
  }

  return {
    icon: AlertTriangle,
    iconClass: "text-slate-600",
    iconContainerClass: "bg-slate-500/10",
  }
}

const taskManagerMetricColumnClass = "bg-amber-50/80 dark:bg-amber-500/10"

function getOperatingSystemMeta(operatingSystem: string | null | undefined) {
  const normalizedValue = operatingSystem?.trim() ?? ""
  const lowercaseValue = normalizedValue.toLowerCase()

  if (lowercaseValue.includes("windows")) {
    return {
      icon: Monitor,
      label: normalizedValue || "Windows",
      badgeClass: "border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-200",
    }
  }

  if (
    [
      "linux",
      "ubuntu",
      "debian",
      "centos",
      "fedora",
      "red hat",
      "rhel",
      "rocky",
      "alma",
      "suse",
    ].some((token) => lowercaseValue.includes(token))
  ) {
    return {
      icon: Terminal,
      label: normalizedValue || "Linux",
      badgeClass: "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200",
    }
  }

  return {
    icon: Server,
    label: normalizedValue || "Unknown OS",
    badgeClass: "border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-500/30 dark:bg-slate-500/10 dark:text-slate-200",
  }
}

function getProcessInitial(processName: string) {
  const firstCharacter = processName.trim().charAt(0)
  return firstCharacter ? firstCharacter.toUpperCase() : "?"
}

function parseStorageLayout(value: string | null | undefined): ParsedStorageLayout | null {
  if (!value?.trim()) {
    return null
  }

  const lines = value
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)

  if (!lines.length) {
    return null
  }

  const drives: ParsedStorageDrive[] = []
  const mounts: string[] = []
  const extras: string[] = []

  for (const line of lines) {
    const driveMatch = line.match(/^(Drive\s+\d+):\s*(.+)$/i)
    if (driveMatch) {
      const label = driveMatch[1].trim()
      const segments = driveMatch[2]
        .split("|")
        .map((segment) => segment.trim())
        .filter(Boolean)

      if (!segments.length) {
        extras.push(line)
        continue
      }

      const modelSegment = segments[0]
      const modelMatch = modelSegment.match(/^(.*?)(?:\s*\(([^)]+)\))?$/)
      const name = modelMatch?.[1]?.trim() || modelSegment
      const devicePath = modelMatch?.[2]?.trim() || null

      drives.push({
        label,
        name,
        devicePath,
        details: segments.slice(1),
      })
      continue
    }

    const mountsMatch = line.match(/^mounts?:\s*(.+)$/i)
    if (mountsMatch) {
      mounts.push(
        ...mountsMatch[1]
          .split(",")
          .map((mount) => mount.trim())
          .filter(Boolean),
      )
      continue
    }

    extras.push(line)
  }

  if (!drives.length && !mounts.length) {
    return null
  }

  return {
    drives,
    mounts: Array.from(new Set(mounts)),
    extras,
  }
}

function formatStorageLayoutText(value: string | null | undefined) {
  const parsedLayout = parseStorageLayout(value)

  if (!parsedLayout) {
    return value
  }

  const driveLines = parsedLayout.drives.map((drive) => {
    const driveType = drive.details[0] ?? null
    const driveSize = drive.details[1] ?? null
    const driveSummary = [drive.name, driveType, driveSize].filter(Boolean).join(" | ")
    return `${drive.label}: ${driveSummary}`
  })

  const extraLines = parsedLayout.extras.filter(
    (line) => !/^mounts?:/i.test(line) && !/^\/dev\//i.test(line),
  )

  const cleanedLines = [...driveLines, ...extraLines].filter(Boolean)
  return cleanedLines.length ? cleanedLines.join("\n") : null
}

function clampProcessSnapshotLimit(value: number) {
  if (Number.isNaN(value)) {
    return 15
  }

  return Math.min(25, Math.max(0, value))
}

function buildDeviceUbuntuInstallUrl({
  apiBaseUrl,
  deviceId,
  deviceName,
  processSnapshotLimit,
  token,
}: {
  apiBaseUrl: string
  deviceId: number
  deviceName: string
  processSnapshotLimit: number
  token: string
}) {
  const params = new URLSearchParams({
    device_id: String(deviceId),
    device_name: deviceName,
    device_token: token,
    device_type: "ubuntu-server",
    process_snapshot_limit: String(clampProcessSnapshotLimit(processSnapshotLimit)),
  })

  return `${apiBaseUrl}/agent/install/device-ubuntu.sh?${params.toString()}`
}

function buildDeviceUbuntuInstallCommand(installerUrl: string) {
  return `curl -fsSL "${installerUrl}" | sudo bash`
}
