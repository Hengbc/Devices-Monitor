"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ClipboardList,
  MonitorDot,
  RefreshCw,
  Server,
} from "lucide-react";

import { useAuth } from "@/components/auth-provider";
import {
  MutedBox,
  Notice,
  formatDateTime,
  severityBadgeClass,
  statusBadgeClass,
  type TranslateFn,
} from "@/components/dashboard/admin-shared";
import { ClientSidebar } from "@/components/dashboard/client-sidebar";
import { DeviceManagementSection } from "@/components/dashboard/device-management-section";
import { useI18n } from "@/components/i18n-provider";
import { LoadingScreen } from "@/components/device-monitor/loading-screen";
import { SummaryCard } from "@/components/device-monitor/summary-card";
import { PreferencesControls } from "@/components/preferences-controls";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { clientSectionConfig, type ClientSection } from "@/lib/client-sections";
import {
  ApiError,
  createWorkspaceStream,
  getAgentEnrollmentInstaller,
  createDevice,
  deleteDevice,
  downloadDeviceExportCsv,
  getDeviceDetail,
  getPermissionFlags,
  killDeviceProcess,
  listAlerts,
  listLogs,
  listMonitoredDevices,
  restartDevice,
  rotateDeviceAgentToken,
  shutdownDevice,
  startDeviceLiveMode,
  stopDeviceLiveMode,
  uninstallDeviceAgent,
  type IpmiBatchAction,
  sendIpmiBatchPowerAction,
  updateDevice,
  type AgentEnrollmentInstaller,
  type Alert,
  type DeviceDetail,
  type MonitoredDevice,
  type OperationLog,
  type UpdateDevicePayload,
  type WorkspaceStreamMessage,
} from "@/lib/api";
import { canRemoveAgentRemotely } from "@/lib/device-agent";
import { cn } from "@/lib/utils";

type LoadMode = "initial" | "manual" | "background";
const workspaceRefreshIntervalMs = 30000;
const workspaceSocketReconnectDelayMs = 2000;
const agentRemovalPollIntervalMs = 1000;
const agentRemovalTimeoutMs = 20000;
const agentEnrollmentSyncStorageKey =
  "device-monitor-agent-enrollment-installer-sync";

const defaultDeviceForm: UpdateDevicePayload = {
  device_name: "",
  device_type: "",
  model: "",
  cpu_info: "",
  memory_info: "",
  disk_info: "",
  ip_address: "",
  mac_address: "",
  operating_system: "",
  server_room: "",
  rack_number: "",
  rack_position: "",
  remarks: "",
  tags: [],
  ipmi_host: "",
  ipmi_port: "",
  ipmi_user: "",
  ipmi_pass: "",
};

function parseOptionalPortInput(value: UpdateDevicePayload["ipmi_port"]) {
  if (value === null || value === undefined || value === "") {
    return null;
  }

  const normalizedValue =
    typeof value === "number" ? String(value) : value.trim();

  if (!/^\d+$/.test(normalizedValue)) {
    throw new Error("IPMI port must be a whole number between 1 and 65535.");
  }

  const port = Number.parseInt(normalizedValue, 10);
  if (port < 1 || port > 65535) {
    throw new Error("IPMI port must be a whole number between 1 and 65535.");
  }

  return port;
}

function buildDeviceForm(device: Partial<UpdateDevicePayload>) {
  return {
    device_name: device.device_name ?? "",
    device_type: device.device_type ?? "",
    model: device.model ?? "",
    cpu_info: device.cpu_info ?? "",
    memory_info: device.memory_info ?? "",
    disk_info: device.disk_info ?? "",
    ip_address: device.ip_address ?? "",
    mac_address: device.mac_address ?? "",
    operating_system: device.operating_system ?? "",
    server_room: device.server_room ?? "",
    rack_number: device.rack_number ?? "",
    rack_position: device.rack_position ?? "",
    remarks: device.remarks ?? "",
    tags: device.tags ?? [],
    ipmi_host: device.ipmi_host ?? "",
    ipmi_port:
      device.ipmi_port !== undefined && device.ipmi_port !== null
        ? String(device.ipmi_port)
        : "",
    ipmi_user: device.ipmi_user ?? "",
    ipmi_pass: "",
  } satisfies UpdateDevicePayload;
}

function clearSelectedDeviceState(
  setSelectedDeviceId: (value: number | null) => void,
  setSelectedDeviceDetail: (value: DeviceDetail | null) => void,
  setLatestAgentToken: (value: string | null) => void,
  setDeviceForm: (value: UpdateDevicePayload) => void,
) {
  setSelectedDeviceId(null);
  setSelectedDeviceDetail(null);
  setLatestAgentToken(null);
  setDeviceForm(defaultDeviceForm);
}

type AttentionDeviceEntry = {
  device: MonitoredDevice;
  label: string;
  tone: "critical" | "warning";
  priority: number;
};

export default function ClientPage() {
  const router = useRouter();
  const { logout, session, status, user } = useAuth();
  const { t, locale } = useI18n();

  const permissions = getPermissionFlags(user);

  const [devices, setDevices] = useState<MonitoredDevice[]>([]);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [logs, setLogs] = useState<OperationLog[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<number | null>(null);
  const [selectedDeviceDetail, setSelectedDeviceDetail] =
    useState<DeviceDetail | null>(null);
  const [deviceForm, setDeviceForm] =
    useState<UpdateDevicePayload>(defaultDeviceForm);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [isSavingDevice, setIsSavingDevice] = useState(false);
  const [pendingDeviceId, setPendingDeviceId] = useState<number | null>(null);
  const [pendingBatchAction, setPendingBatchAction] =
    useState<IpmiBatchAction | null>(null);
  const [latestAgentToken, setLatestAgentToken] = useState<string | null>(null);
  const [isGeneratingToken, setIsGeneratingToken] = useState(false);
  const [isDownloadingDeviceExport, setIsDownloadingDeviceExport] =
    useState(false);
  const [agentEnrollmentInstaller, setAgentEnrollmentInstaller] =
    useState<AgentEnrollmentInstaller | null>(null);
  const [isLoadingAgentEnrollmentInstaller, setIsLoadingAgentEnrollmentInstaller] =
    useState(false);
  const [activeSection, setActiveSection] = useState<ClientSection>("overview");
  const [message, setMessage] = useState<{
    tone: "success" | "error";
    text: string;
  } | null>(null);
  const workspaceRefreshRef = useRef(loadWorkspace);
  const agentEnrollmentInstallerRefreshRef = useRef(
    loadAgentEnrollmentInstaller,
  );

  const availableSections = useMemo(() => {
    const sections: ClientSection[] = ["overview"];

    if (permissions.can_view_devices) {
      sections.push("devices");
    }
    if (permissions.can_view_alerts) {
      sections.push("alerts");
    }
    if (permissions.can_view_logs) {
      sections.push("logs");
    }

    return sections;
  }, [
    permissions.can_view_alerts,
    permissions.can_view_devices,
    permissions.can_view_logs,
  ]);

  const overviewStats = useMemo(
    () => ({
      visibleDevices: devices.length,
      onlineDevices: devices.filter((device) => device.status === "online")
        .length,
      openAlerts: alerts.filter((alert) => alert.status !== "resolved").length,
      recentLogs: logs.length,
    }),
    [alerts, devices, logs],
  );

  const activeConfig = clientSectionConfig[activeSection];
  const overviewAttention = useMemo(() => {
    const attentionDevices: AttentionDeviceEntry[] = [];
    let offlineCount = 0;
    let hotspotCount = 0;

    for (const device of devices) {
      const metric = device.metric;

      if (device.status !== "online") {
        offlineCount += 1;
        attentionDevices.push({
          device,
          label: "Offline",
          tone: "critical",
          priority: 4,
        });
        continue;
      }

      if ((metric?.disk_usage ?? 0) >= 90) {
        hotspotCount += 1;
        attentionDevices.push({
          device,
          label: `Disk ${Math.round(metric?.disk_usage ?? 0)}%`,
          tone: "warning",
          priority: 3,
        });
        continue;
      }

      if ((metric?.memory_usage ?? 0) >= 90) {
        hotspotCount += 1;
        attentionDevices.push({
          device,
          label: `Memory ${Math.round(metric?.memory_usage ?? 0)}%`,
          tone: "warning",
          priority: 2,
        });
        continue;
      }

      if ((metric?.cpu_usage ?? 0) >= 85) {
        hotspotCount += 1;
        attentionDevices.push({
          device,
          label: `CPU ${Math.round(metric?.cpu_usage ?? 0)}%`,
          tone: "warning",
          priority: 1,
        });
      }
    }

    attentionDevices.sort(
      (left, right) =>
        right.priority - left.priority ||
        left.device.device_name.localeCompare(right.device.device_name),
    );

    return {
      attentionCount: attentionDevices.length,
      attentionDevices: attentionDevices.slice(0, 4),
      offlineCount,
      hotspotCount,
      healthyCount: Math.max(devices.length - attentionDevices.length, 0),
    };
  }, [devices]);

  const clientEnrollmentPlaceholder = isLoadingAgentEnrollmentInstaller
    ? "Loading Ubuntu installer..."
    : agentEnrollmentInstaller?.enabled &&
        agentEnrollmentInstaller.install_command
      ? "Ubuntu install command is ready."
      : agentEnrollmentInstaller?.enabled
        ? "Ask your admin to generate a shared Ubuntu token."
        : "Ask your admin to enable Ubuntu enrollment.";

  const clientEnrollmentHelperText =
    agentEnrollmentInstaller?.enabled && agentEnrollmentInstaller.install_command
      ? "Copy one command, run it on Ubuntu, and the device will appear here."
      : "Ubuntu self-enrollment must be ready before clients can add a device.";

  useEffect(() => {
    if (status === "unauthenticated") {
      router.replace("/login");
      return;
    }
    if (status === "authenticated" && user?.role === "admin") {
      router.replace("/admin");
    }
  }, [router, status, user]);

  useEffect(() => {
    if (
      status === "authenticated" &&
      user?.role !== "admin" &&
      session?.accessToken
    ) {
      void loadWorkspace("initial");
      void loadAgentEnrollmentInstaller({ silent: true });
    }
  }, [session?.accessToken, status, user?.role]);

  useEffect(() => {
    workspaceRefreshRef.current = loadWorkspace;
    agentEnrollmentInstallerRefreshRef.current = loadAgentEnrollmentInstaller;
  }, [loadAgentEnrollmentInstaller, loadWorkspace]);

  useEffect(() => {
    if (!availableSections.includes(activeSection)) {
      setActiveSection(availableSections[0] ?? "overview");
    }
  }, [activeSection, availableSections]);

  useEffect(() => {
    if (
      status === "authenticated" &&
      user?.role !== "admin" &&
      session?.accessToken
    ) {
      void loadWorkspace("background");
    }
  }, [activeSection, session?.accessToken, status, user?.role]);

  useEffect(() => {
    if (!devices.length) {
      setSelectedDeviceId(null);
      setSelectedDeviceDetail(null);
      return;
    }

    if (
      !selectedDeviceId ||
      !devices.some((device) => device.id === selectedDeviceId)
    ) {
      setSelectedDeviceId(devices[0].id);
    }
  }, [devices, selectedDeviceId]);

  useEffect(() => {
    if (
      status !== "authenticated" ||
      user?.role === "admin" ||
      !session?.accessToken ||
      !permissions.can_view_devices ||
      !selectedDeviceId
    ) {
      return;
    }

    void loadDeviceDetail(selectedDeviceId, {
      updateForm: permissions.can_edit_devices,
      silent: true,
    });
  }, [
    permissions.can_edit_devices,
    permissions.can_view_devices,
    selectedDeviceId,
    session?.accessToken,
    status,
    user?.role,
  ]);

  useEffect(() => {
    if (
      status !== "authenticated" ||
      user?.role === "admin" ||
      !session?.accessToken
    ) {
      return;
    }

    const timer = window.setInterval(() => {
      void workspaceRefreshRef.current("background");
      void agentEnrollmentInstallerRefreshRef.current({
        silent: true,
        background: true,
      });
    }, workspaceRefreshIntervalMs);

    return () => window.clearInterval(timer);
  }, [session?.accessToken, selectedDeviceId, status, user?.role]);

  useEffect(() => {
    if (
      status !== "authenticated" ||
      user?.role === "admin" ||
      !session?.accessToken
    ) {
      return;
    }

    function handleAgentEnrollmentSync(event: StorageEvent) {
      if (event.key !== agentEnrollmentSyncStorageKey) {
        return;
      }

      void loadAgentEnrollmentInstaller({ silent: true, background: true });
    }

    window.addEventListener("storage", handleAgentEnrollmentSync);
    return () =>
      window.removeEventListener("storage", handleAgentEnrollmentSync);
  }, [session?.accessToken, status, user?.role]);

  useEffect(() => {
    if (
      status !== "authenticated" ||
      user?.role === "admin" ||
      !session?.accessToken
    ) {
      return;
    }

    let socket: WebSocket | null = null;
    let reconnectTimer: number | null = null;
    let closedByEffect = false;

    const connect = () => {
      socket = createWorkspaceStream(session.accessToken);

      socket.onmessage = (event) => {
        let message: WorkspaceStreamMessage;

        try {
          message = JSON.parse(event.data) as WorkspaceStreamMessage;
        } catch {
          return;
        }

        if (message.type !== "workspace_refresh") {
          return;
        }

        const resources = new Set(message.resources ?? []);
        if (
          resources.has("devices") ||
          resources.has("alerts") ||
          resources.has("logs")
        ) {
          void workspaceRefreshRef.current("background");
        }

        if (resources.has("agent_enrollment")) {
          void agentEnrollmentInstallerRefreshRef.current({
            silent: true,
            background: true,
          });
        }
      };

      socket.onclose = () => {
        if (closedByEffect) {
          return;
        }

        reconnectTimer = window.setTimeout(
          connect,
          workspaceSocketReconnectDelayMs,
        );
      };

      socket.onerror = () => {
        socket?.close();
      };
    };

    connect();

    return () => {
      closedByEffect = true;
      if (reconnectTimer !== null) {
        window.clearTimeout(reconnectTimer);
      }
      if (
        socket &&
        (socket.readyState === WebSocket.CONNECTING ||
          socket.readyState === WebSocket.OPEN)
      ) {
        socket.close();
      }
    };
  }, [session?.accessToken, status, user?.role]);

  function syncDeviceDetail(
    detail: DeviceDetail,
    options: { updateForm?: boolean } = {},
  ) {
    setSelectedDeviceDetail(detail);
    setDevices((current) =>
      current.map((entry) =>
        entry.id === detail.id
          ? {
              ...entry,
              device_name: detail.device_name,
              ip_address: detail.ip_address,
              operating_system: detail.operating_system,
              status: detail.status,
              tags: detail.tags,
              last_heartbeat: detail.last_heartbeat,
              metric: detail.metric,
            }
          : entry,
      ),
    );

    if (options.updateForm) {
      setDeviceForm(buildDeviceForm(detail));
    }
  }

  async function loadWorkspace(mode: LoadMode) {
    if (!session?.accessToken || !user) {
      return;
    }

    const currentPermissions = getPermissionFlags(user);
    const canShowOverviewMetrics = activeSection === "overview";
    const shouldLoadAlerts =
      currentPermissions.can_view_alerts &&
      (canShowOverviewMetrics || activeSection === "alerts");
    const shouldLoadLogs =
      currentPermissions.can_view_logs &&
      (activeSection === "logs" || canShowOverviewMetrics);

    if (mode !== "background") {
      setMessage(null);
    }
    if (mode === "initial") {
      setLoading(true);
    } else if (mode === "manual") {
      setRefreshing(true);
    }

    try {
      const nextDevices = currentPermissions.can_view_devices
        ? await listMonitoredDevices(session.accessToken)
        : [];

      const canLoadDeviceDrivenData = nextDevices.length > 0;
      const [nextAlerts, nextLogs] = await Promise.all([
        shouldLoadAlerts && canLoadDeviceDrivenData
          ? listAlerts(session.accessToken, "open")
          : Promise.resolve<Alert[]>([]),
        shouldLoadLogs && canLoadDeviceDrivenData
          ? listLogs(session.accessToken, 15)
          : Promise.resolve<OperationLog[]>([]),
      ]);

      setDevices(nextDevices);
      setAlerts(nextAlerts);
      setLogs(nextLogs);

      const detailTargetId =
        currentPermissions.can_view_devices && nextDevices.length
          ? selectedDeviceId &&
            nextDevices.some((device) => device.id === selectedDeviceId)
            ? selectedDeviceId
            : nextDevices[0].id
          : null;

      if (detailTargetId) {
        const detail = await getDeviceDetail(
          session.accessToken,
          detailTargetId,
        );
        syncDeviceDetail(detail, {
          updateForm: currentPermissions.can_edit_devices,
        });
      } else {
        setSelectedDeviceDetail(null);
      }
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        logout();
        router.replace("/login");
        return;
      }
      setMessage({ tone: "error", text: readError(error, t) });
    } finally {
      setLoading(false);
      if (mode === "manual") {
        setRefreshing(false);
      }
    }
  }

  async function loadAgentEnrollmentInstaller(
    options: { silent?: boolean; background?: boolean } = {},
  ) {
    if (!session?.accessToken) {
      return null;
    }

    if (!options.background) {
      setIsLoadingAgentEnrollmentInstaller(true);
    }
    try {
      const installer = await getAgentEnrollmentInstaller(session.accessToken);
      setAgentEnrollmentInstaller(installer);
      return installer;
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        logout();
        router.replace("/login");
        return null;
      }
      if (!options.silent) {
        setMessage({ tone: "error", text: readError(error, t) });
      }
      return null;
    } finally {
      if (!options.background) {
        setIsLoadingAgentEnrollmentInstaller(false);
      }
    }
  }

  async function loadDeviceDetail(
    deviceId: number,
    options: { updateForm?: boolean; silent?: boolean } = {},
  ) {
    if (!session?.accessToken) {
      return null;
    }

    try {
      const detail = await getDeviceDetail(session.accessToken, deviceId);
      syncDeviceDetail(detail, { updateForm: options.updateForm });
      return detail;
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        logout();
        router.replace("/login");
        return null;
      }
      if (!options.silent) {
        setMessage({ tone: "error", text: readError(error, t) });
      }
      return null;
    }
  }

  function handleDeviceFieldChange(
    key: keyof UpdateDevicePayload,
    value: UpdateDevicePayload[keyof UpdateDevicePayload],
  ) {
    setDeviceForm((current) => ({ ...current, [key]: value }));
  }

  async function handleQuickCreateDevice(payload: {
    device_name: string;
    remarks?: string;
  }) {
    if (!session?.accessToken || !permissions.can_edit_devices) {
      return null;
    }

    setMessage(null);
    setIsSavingDevice(true);

    try {
      const createdDevice = await createDevice(session.accessToken, {
        device_name: payload.device_name.trim(),
        remarks: payload.remarks?.trim() || null,
      });
      let agentToken: string | null = null;

      try {
        const tokenResponse = await rotateDeviceAgentToken(
          session.accessToken,
          createdDevice.id,
        );
        agentToken = tokenResponse.agent_token;
        setLatestAgentToken(tokenResponse.agent_token);
      } catch {
        setLatestAgentToken(null);
      }

      setSelectedDeviceId(createdDevice.id);
      setDeviceForm(buildDeviceForm(createdDevice));
      await loadWorkspace("background");
      await loadDeviceDetail(createdDevice.id, { updateForm: true });
      setMessage({
        tone: agentToken ? "success" : "error",
        text: t(
          agentToken
            ? "Device added and install script is ready."
            : "Device added, but the install script could not be generated.",
        ),
      });
      return {
        deviceId: createdDevice.id,
        deviceName: createdDevice.device_name,
        agentToken,
      };
    } catch (error) {
      setMessage({ tone: "error", text: readError(error, t) });
      return null;
    } finally {
      setIsSavingDevice(false);
    }
  }

  async function handleSaveDevice(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!session?.accessToken || !permissions.can_edit_devices) {
      return;
    }

    setMessage(null);
    setIsSavingDevice(true);

    try {
      const autoDetectedDetail = selectedDeviceId ? selectedDeviceDetail : null;
      let targetDeviceId = selectedDeviceId;
      const nextIpmiPort = parseOptionalPortInput(deviceForm.ipmi_port);
      const payload: UpdateDevicePayload = {
        device_name: deviceForm.device_name.trim(),
        device_type: autoDetectedDetail?.device_type ?? null,
        model: autoDetectedDetail?.model ?? null,
        cpu_info: autoDetectedDetail?.cpu_info ?? null,
        memory_info: autoDetectedDetail?.memory_info ?? null,
        disk_info: autoDetectedDetail?.disk_info ?? null,
        storage_info: autoDetectedDetail?.storage_info ?? null,
        ip_address: autoDetectedDetail?.ip_address ?? null,
        mac_address: autoDetectedDetail?.mac_address ?? null,
        operating_system: autoDetectedDetail?.operating_system ?? null,
        server_room: deviceForm.server_room?.trim() || null,
        rack_number: deviceForm.rack_number?.trim() || null,
        rack_position: deviceForm.rack_position?.trim() || null,
        remarks: deviceForm.remarks?.trim() || null,
        tags: deviceForm.tags ?? [],
        ipmi_host: deviceForm.ipmi_host?.trim() || null,
        ipmi_port: nextIpmiPort,
        ipmi_user: deviceForm.ipmi_user?.trim() || null,
        ipmi_pass: deviceForm.ipmi_pass?.trim() || null,
      };

      if (selectedDeviceId) {
        await updateDevice(session.accessToken, selectedDeviceId, payload);
      } else {
        const createdDevice = await createDevice(session.accessToken, payload);
        setSelectedDeviceId(createdDevice.id);
        targetDeviceId = createdDevice.id;
      }

      await loadWorkspace("background");
      if (targetDeviceId) {
        await loadDeviceDetail(targetDeviceId, { updateForm: true });
      }
      setMessage({
        tone: "success",
        text: t(
          selectedDeviceId
            ? "Device updated successfully."
            : "Device added successfully.",
        ),
      });
    } catch (error) {
      setMessage({ tone: "error", text: readError(error, t) });
    } finally {
      setIsSavingDevice(false);
    }
  }

  async function handleSelectDevice(deviceId: number) {
    setSelectedDeviceId(deviceId);
    setLatestAgentToken(null);
  }

  async function handleRefreshDeviceDetail(deviceId: number) {
    await loadDeviceDetail(deviceId, { silent: true });
  }

  async function handleRotateToken() {
    if (
      !session?.accessToken ||
      !selectedDeviceId ||
      !permissions.can_edit_devices
    ) {
      return;
    }

    setMessage(null);
    setIsGeneratingToken(true);

    try {
      const response = await rotateDeviceAgentToken(
        session.accessToken,
        selectedDeviceId,
      );
      setLatestAgentToken(response.agent_token);
      await navigator.clipboard
        .writeText(response.agent_token)
        .catch(() => undefined);
      await loadDeviceDetail(selectedDeviceId, { updateForm: true });
      setMessage({
        tone: "success",
        text: t("Device token generated and copied."),
      });
    } catch (error) {
      setMessage({ tone: "error", text: readError(error, t) });
    } finally {
      setIsGeneratingToken(false);
    }
  }

  async function handleDownloadDeviceExport() {
    if (!session?.accessToken || !permissions.can_view_devices) {
      return;
    }

    setMessage(null);
    setIsDownloadingDeviceExport(true);

    try {
      const { blob, filename } = await downloadDeviceExportCsv(
        session.accessToken,
      );
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      document.body.append(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (error) {
      setMessage({ tone: "error", text: readError(error, t) });
    } finally {
      setIsDownloadingDeviceExport(false);
    }
  }

  async function handleDeviceAction(
    deviceId: number,
    action: "restart" | "shutdown" | "delete",
  ) {
    if (!session?.accessToken) {
      return;
    }

    const device = devices.find((entry) => entry.id === deviceId) ?? null;
    const shouldRemoveAgentRemotely =
      action === "delete" && canRemoveAgentRemotely(device);

    const shouldContinue =
      action === "restart"
        ? true
        : window.confirm(
            action === "shutdown"
              ? t("Send a shutdown request for this device?")
              : shouldRemoveAgentRemotely
                ? t(
                    "Remove this device from monitoring, stop the agent service, and uninstall the agent from the computer?",
                  )
                : t(
                    "Delete this device from the dashboard only? The agent will not be removed remotely.",
                  ),
          );

    if (!shouldContinue) {
      return;
    }

    setMessage(null);
    setPendingDeviceId(deviceId);

    try {
      let successMessage = "";
      if (action === "restart") {
        const response = await restartDevice(session.accessToken, deviceId);
        successMessage = response.message;
      } else if (action === "shutdown") {
        const response = await shutdownDevice(session.accessToken, deviceId);
        successMessage = response.message;
      } else if (shouldRemoveAgentRemotely) {
        await uninstallDeviceAgent(session.accessToken, deviceId);
        const removed = await waitForDeviceRemoval(deviceId);
        successMessage = removed
          ? t("Agent removed and the device was deleted from the dashboard.")
          : t(
              "Agent removal was queued. The device is still finishing cleanup and should disappear shortly.",
            );
      } else {
        await deleteDevice(session.accessToken, deviceId);
        successMessage = t(
          "Device removed from the dashboard only. The agent was not removed remotely.",
        );
        if (selectedDeviceId === deviceId) {
          clearSelectedDeviceState(
            setSelectedDeviceId,
            setSelectedDeviceDetail,
            setLatestAgentToken,
            setDeviceForm,
          );
        }
      }

      await loadWorkspace("background");
      setMessage({
        tone: "success",
        text: successMessage || t("Device action completed."),
      });
    } catch (error) {
      setMessage({ tone: "error", text: readError(error, t) });
    } finally {
      setPendingDeviceId(null);
    }
  }

  async function waitForDeviceRemoval(deviceId: number) {
    if (!session?.accessToken) {
      return false;
    }

    const deadline = Date.now() + agentRemovalTimeoutMs;
    while (Date.now() < deadline) {
      await new Promise((resolve) =>
        window.setTimeout(resolve, agentRemovalPollIntervalMs),
      );

      try {
        const nextDevices = await listMonitoredDevices(session.accessToken);
        setDevices(nextDevices);

        const stillExists = nextDevices.some((device) => device.id === deviceId);
        if (!stillExists) {
          if (selectedDeviceId === deviceId) {
            clearSelectedDeviceState(
              setSelectedDeviceId,
              setSelectedDeviceDetail,
              setLatestAgentToken,
              setDeviceForm,
            );
          }
          return true;
        }
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) {
          logout();
          router.replace("/login");
          return false;
        }
      }
    }

    return false;
  }

  async function handleBatchDeviceAction(
    deviceIds: number[],
    action: IpmiBatchAction,
  ) {
    if (
      !session?.accessToken ||
      !deviceIds.length ||
      !permissions.can_remote_control ||
      !permissions.can_batch_operation
    ) {
      return;
    }

    const label = t("{count} devices", { count: deviceIds.length });
    const shouldContinue = window.confirm(
      t("Send IPMI {action} to {label}?", { action, label }),
    );

    if (!shouldContinue) {
      return;
    }

    setMessage(null);
    setPendingBatchAction(action);

    try {
      const response = await sendIpmiBatchPowerAction(
        session.accessToken,
        deviceIds,
        action,
      );
      const succeeded = response.results.filter((result) => result.ok).length;
      const failed = response.results.filter((result) => !result.ok).length;
      await loadWorkspace("background");
      setMessage({
        tone: failed === 0 ? "success" : "error",
        text: t("{succeeded} succeeded, {failed} failed", {
          succeeded,
          failed,
        }),
      });
    } catch (error) {
      setMessage({ tone: "error", text: readError(error, t) });
    } finally {
      setPendingBatchAction(null);
    }
  }

  async function handleKillProcess(
    deviceId: number,
    pid: number,
    processName: string,
  ) {
    if (!session?.accessToken || !permissions.can_remote_control) {
      return;
    }

    const shouldContinue = window.confirm(
      t("End task for {name} (PID {pid})?", {
        name: processName,
        pid,
      }),
    );

    if (!shouldContinue) {
      return;
    }

    setMessage(null);

    try {
      const response = await killDeviceProcess(
        session.accessToken,
        deviceId,
        pid,
        processName,
      );
      await loadDeviceDetail(deviceId, { silent: true });
      setMessage({ tone: "success", text: response.message });
    } catch (error) {
      setMessage({ tone: "error", text: readError(error, t) });
    }
  }

  async function handleSetDeviceLiveMode(
    deviceId: number,
    enabled: boolean,
    heartbeatInterval: number,
  ) {
    if (!session?.accessToken || !permissions.can_remote_control) {
      return;
    }

    if (enabled) {
      await startDeviceLiveMode(
        session.accessToken,
        deviceId,
        heartbeatInterval,
      );
      return;
    }

    await stopDeviceLiveMode(session.accessToken, deviceId);
  }

  function renderOverview() {
    const enabledAccess = [
      permissions.can_view_devices ? t("Devices") : null,
      permissions.can_view_alerts ? t("Alerts") : null,
      permissions.can_view_logs ? t("Logs") : null,
      permissions.can_remote_control ? t("Remote control") : null,
      permissions.can_batch_operation ? t("Batch actions") : null,
    ].filter(Boolean) as string[];

    return (
      <div className="space-y-4">
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          <SummaryCard
            title={t("Visible devices")}
            value={
              permissions.can_view_devices
                ? overviewStats.visibleDevices
                : t("Hidden")
            }
            description={
              permissions.can_view_devices
                ? t("{count} devices are in your workspace.", {
                    count: overviewStats.visibleDevices,
                  })
                : t("Your account cannot open the device list.")
            }
            icon={Server}
            compact
          />
          <SummaryCard
            title={t("Online now")}
            value={
              permissions.can_view_devices
                ? overviewStats.onlineDevices
                : t("N/A")
            }
            description={
              permissions.can_view_devices
                ? t("{count} devices are reporting right now.", {
                    count: overviewStats.onlineDevices,
                  })
                : t("Live device status is hidden for this account.")
            }
            icon={MonitorDot}
            compact
          />
          <SummaryCard
            title={t("Open alerts")}
            value={
              permissions.can_view_alerts ? overviewStats.openAlerts : t("N/A")
            }
            description={
              permissions.can_view_alerts
                ? t("{count} visible alerts need review.", {
                    count: overviewStats.openAlerts,
                  })
                : t("Alert visibility is not enabled for this account.")
            }
            icon={AlertTriangle}
            compact
          />
          <SummaryCard
            title={t("Recent logs")}
            value={permissions.can_view_logs ? overviewStats.recentLogs : t("N/A")}
            description={
              permissions.can_view_logs
                ? t("{count} recent log entries are visible.", {
                    count: overviewStats.recentLogs,
                  })
                : t("Log access is not enabled for this account.")
            }
            icon={ClipboardList}
            compact
          />
        </div>

        <div className="grid gap-4 xl:grid-cols-[1.1fr_0.9fr]">
          <Card className="gap-4 border-border/70 bg-card/90 py-4 shadow-sm">
            <CardHeader className="gap-1 px-4">
              <div className="flex items-center justify-between gap-3">
                <CardTitle className="text-[16px]">{t("Needs attention")}</CardTitle>
                <Badge variant="secondary" className="text-[11px]">
                  {t("{count} items", {
                    count: overviewAttention.attentionCount,
                  })}
                </Badge>
              </div>
              <CardDescription className="text-[12px] leading-5">
                {t("Quick issues to review before moving into the device list.")}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 px-4">
              {permissions.can_view_devices ? (
                <>
                  <div className="grid gap-2 sm:grid-cols-3">
                    <div className="rounded-xl border border-border/70 bg-secondary/35 p-3">
                      <p className="text-[11px] text-muted-foreground">{t("Offline")}</p>
                      <p className="mt-1 text-[20px] font-semibold text-foreground">
                        {overviewAttention.offlineCount}
                      </p>
                    </div>
                    <div className="rounded-xl border border-border/70 bg-secondary/35 p-3">
                      <p className="text-[11px] text-muted-foreground">{t("Hotspots")}</p>
                      <p className="mt-1 text-[20px] font-semibold text-foreground">
                        {overviewAttention.hotspotCount}
                      </p>
                    </div>
                    <div className="rounded-xl border border-border/70 bg-secondary/35 p-3">
                      <p className="text-[11px] text-muted-foreground">{t("Healthy")}</p>
                      <p className="mt-1 text-[20px] font-semibold text-foreground">
                        {overviewAttention.healthyCount}
                      </p>
                    </div>
                  </div>

                  {!devices.length ? (
                    <MutedBox>
                      {t("No devices are connected yet. Open Devices to add your first Ubuntu machine.")}
                    </MutedBox>
                  ) : overviewAttention.attentionDevices.length ? (
                    <div className="space-y-2">
                      {overviewAttention.attentionDevices.map((entry) => (
                        <div
                          key={entry.device.id}
                          className="flex items-center justify-between gap-3 rounded-xl border border-border/70 bg-secondary/35 px-3 py-2.5"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-[13px] font-semibold text-foreground">
                              {entry.device.device_name}
                            </p>
                            <p className="truncate text-[11px] text-muted-foreground">
                              {entry.device.ip_address ||
                                entry.device.operating_system ||
                                t("No network details yet.")}
                            </p>
                          </div>
                          <Badge
                            className={
                              entry.tone === "critical"
                                ? cn(statusBadgeClass("offline"), "text-[10px]")
                                : "border border-amber-500/20 bg-amber-500/10 text-[10px] text-amber-100"
                            }
                          >
                            {t(entry.label)}
                          </Badge>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <MutedBox>{t("Everything visible looks healthy right now.")}</MutedBox>
                  )}

                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-8 px-3 text-[12px]"
                      onClick={() => setActiveSection("devices")}
                    >
                      {t("Open devices")}
                    </Button>
                    {permissions.can_view_alerts ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-8 px-3 text-[12px]"
                        onClick={() => setActiveSection("alerts")}
                      >
                        {t("View alerts")}
                      </Button>
                    ) : null}
                  </div>
                </>
              ) : (
                <MutedBox>
                  {t("Your account cannot view device health from this overview.")}
                </MutedBox>
              )}
            </CardContent>
          </Card>

          <Card className="gap-4 border-border/70 bg-card/90 py-4 shadow-sm">
            <CardHeader className="gap-1 px-4">
              <CardTitle className="text-[16px]">{t("Workspace access")}</CardTitle>
              <CardDescription className="text-[12px] leading-5">
                {t(
                  "This view only shows the areas and actions your account is allowed to use.",
                )}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 px-4">
              <div className="rounded-xl border border-border/70 bg-secondary/35 p-3">
                <p className="text-[12px] text-muted-foreground">{t("Signed in as")}</p>
                <p className="mt-1 text-[15px] font-semibold text-foreground">
                  {user?.full_name || user?.username || t("Client user")}
                </p>
                <p className="text-[12px] text-muted-foreground">
                  {user?.username || t("Unavailable")}
                </p>
              </div>

              <div className="rounded-xl border border-border/70 bg-secondary/35 p-3">
                <p className="text-[12px] text-muted-foreground">{t("Available sections")}</p>
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {availableSections.map((section) => (
                    <Badge key={section} variant="secondary" className="text-[11px]">
                      {t(
                        section === "overview"
                          ? "Overview"
                          : section === "devices"
                            ? "Devices"
                            : section === "alerts"
                              ? "Alerts"
                              : "Activity",
                      )}
                    </Badge>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-border/70 bg-secondary/35 p-3">
                <p className="text-[12px] text-muted-foreground">{t("Allowed actions")}</p>
                {enabledAccess.length ? (
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {enabledAccess.map((label) => (
                      <Badge key={label} variant="outline" className="text-[11px]">
                        {label}
                      </Badge>
                    ))}
                  </div>
                ) : (
                  <p className="mt-2 text-[12px] text-muted-foreground">
                    {t("No extra actions are enabled for this account.")}
                  </p>
                )}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  function renderDevicesSection() {
    if (!permissions.can_view_devices) {
      return (
        <MutedBox>
          {t("Your account cannot view device data right now.")}
        </MutedBox>
      );
    }

    return (
      <div className="space-y-5">
        <DeviceManagementSection
          accessToken={session?.accessToken ?? null}
          devices={devices}
          selectedDeviceId={selectedDeviceId}
          selectedDeviceDetail={selectedDeviceDetail}
          onQuickCreateDevice={handleQuickCreateDevice}
          isCreatingNewDevice={false}
          deviceForm={deviceForm}
          isSavingDevice={isSavingDevice}
          pendingDeviceId={pendingDeviceId}
          pendingBatchAction={pendingBatchAction}
          latestAgentToken={latestAgentToken}
          isGeneratingToken={isGeneratingToken}
          quickEnrollmentMode
          quickEnrollmentTitle="Add Ubuntu device"
          quickEnrollmentCommand={
            agentEnrollmentInstaller?.install_command ?? null
          }
          quickEnrollmentPlaceholder={clientEnrollmentPlaceholder}
          quickEnrollmentHelperText={clientEnrollmentHelperText}
          isDownloadingDeviceExport={isDownloadingDeviceExport}
          onDeviceFieldChange={handleDeviceFieldChange}
          onSaveDevice={handleSaveDevice}
          onResetDeviceForm={() => setDeviceForm(defaultDeviceForm)}
          onSelectDevice={handleSelectDevice}
          onRefreshDeviceDetail={handleRefreshDeviceDetail}
          onDeviceDetailLiveUpdate={(detail) => syncDeviceDetail(detail)}
          onSetDeviceLiveMode={handleSetDeviceLiveMode}
          onRotateToken={handleRotateToken}
          onDeviceAction={handleDeviceAction}
          onBatchDeviceAction={handleBatchDeviceAction}
          onKillProcess={handleKillProcess}
          onDownloadDeviceExport={handleDownloadDeviceExport}
        />
      </div>
    );
  }

  function renderAlertsSection() {
    if (!permissions.can_view_alerts) {
      return (
        <MutedBox>
          {t("Your account cannot view alerts right now.")}
        </MutedBox>
      );
    }

    return (
      <Card className="border-border/70 bg-card/90 shadow-sm">
        <CardHeader>
          <CardTitle>{t("Alerts")}</CardTitle>
          <CardDescription>
            {t("Only shown when your permissions allow alert visibility.")}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {alerts.length ? (
            <div className="space-y-3">
              {alerts.map((alert) => (
                <div
                  key={alert.id}
                  className="rounded-3xl border border-border/70 bg-secondary/35 p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
                        {alert.alert_type}
                      </p>
                      <p className="mt-1 text-sm text-foreground">
                        {alert.message}
                      </p>
                    </div>
                    <Badge className={severityBadgeClass(alert.severity)}>
                      {t(alert.severity)}
                    </Badge>
                  </div>
                  <p className="mt-2 text-xs text-muted-foreground">
                    {formatDateTime(alert.created_at, locale, t)}
                  </p>
                </div>
              ))}
            </div>
          ) : (
            <MutedBox>
              {t("No open alerts are visible for this account.")}
            </MutedBox>
          )}
        </CardContent>
      </Card>
    );
  }

  function renderLogsSection() {
    if (!permissions.can_view_logs) {
      return (
        <MutedBox>
          {t("Your account cannot view logs right now.")}
        </MutedBox>
      );
    }

    return (
      <Card className="border-border/70 bg-card/90 shadow-sm">
        <CardHeader>
          <CardTitle>{t("Recent logs")}</CardTitle>
          <CardDescription>
            {t("Visible because this account includes log access.")}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("Time")}</TableHead>
                <TableHead>{t("User")}</TableHead>
                <TableHead>{t("Action")}</TableHead>
                <TableHead>{t("Result")}</TableHead>
                <TableHead className="w-full">{t("Message")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {logs.map((entry) => (
                <TableRow key={entry.id}>
                  <TableCell>
                    {formatDateTime(entry.created_at, locale, t)}
                  </TableCell>
                  <TableCell>{entry.username || t("System")}</TableCell>
                  <TableCell>{entry.action}</TableCell>
                  <TableCell>
                    <Badge className={statusBadgeClass(entry.result)}>
                      {t(entry.result)}
                    </Badge>
                  </TableCell>
                  <TableCell className="whitespace-normal">
                    {entry.message}
                  </TableCell>
                </TableRow>
              ))}
              {!logs.length ? (
                <TableRow>
                  <TableCell
                    colSpan={5}
                    className="py-8 text-center text-muted-foreground"
                  >
                    {t("No log entries recorded yet.")}
                  </TableCell>
                </TableRow>
              ) : null}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    );
  }

  function renderSection() {
    if (activeSection === "devices") {
      return renderDevicesSection();
    }

    if (activeSection === "alerts") {
      return renderAlertsSection();
    }

    if (activeSection === "logs") {
      return renderLogsSection();
    }

    return renderOverview();
  }

  if (status !== "authenticated" || !user || user.role === "admin" || loading) {
    return (
      <LoadingScreen
        title={t("Opening client workspace")}
        subtitle={t(
          "Loading device visibility and your permission-based tools.",
        )}
      />
    );
  }

  return (
    <div className="admin-compact-radius flex h-screen overflow-hidden bg-background">
      <ClientSidebar
        activeSection={activeSection}
        availableSections={availableSections}
        onSectionChange={setActiveSection}
      />

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <header className="flex min-h-14 shrink-0 flex-wrap items-center justify-between gap-2.5 border-b border-border bg-card px-5 py-2.5 xl:px-6">
          <div>
            <h1 className="text-base font-semibold tracking-tight text-foreground">
              {t(activeConfig.title)}
            </h1>
            <p className="text-[13px] text-muted-foreground">
              {t(activeConfig.subtitle)}
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2">
            <PreferencesControls compact />
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 gap-1.5 bg-transparent px-3 text-xs"
              onClick={() => void loadWorkspace("manual")}
              disabled={refreshing}
            >
              <RefreshCw
                className={cn("h-4 w-4", refreshing && "animate-spin")}
              />
              <span>{refreshing ? t("Refreshing...") : t("Refresh")}</span>
            </Button>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto p-5 xl:p-6">
          <div key={activeSection} className="animate-fade-in space-y-5">
            {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}
            {renderSection()}
          </div>
        </main>
      </div>
    </div>
  );
}

function readError(error: unknown, t: TranslateFn) {
  return error instanceof Error ? error.message : t("Something went wrong.");
}
