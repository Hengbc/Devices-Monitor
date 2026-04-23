"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  BellRing,
  ClipboardList,
  Copy,
  HardDrive,
  KeyRound,
  RefreshCw,
  Send,
  Server,
  Users2,
} from "lucide-react";

import { useAuth } from "@/components/auth-provider";
import { useI18n } from "@/components/i18n-provider";
import {
  Field,
  MiniStat,
  MutedBox,
  Notice,
  activeBadgeClass,
  formatDateTime,
  formatPercent,
  getEnabledLabels,
  inactiveBadgeClass,
  permissionOptions,
  severityBadgeClass,
  statusBadgeClass,
  type TranslateFn,
} from "@/components/dashboard/admin-shared";
import { DeviceManagementSection } from "@/components/dashboard/device-management-section";
import { SummaryCard } from "@/components/device-monitor/summary-card";
import { PreferencesControls } from "@/components/preferences-controls";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { adminSectionConfig, type AdminSection } from "@/lib/admin-sections";
import { canRemoveAgentRemotely } from "@/lib/device-agent";
import { toast } from "sonner";
import {
  ApiError,
  clearAgentEnrollmentToken,
  createWorkspaceStream,
  rotateAgentEnrollmentToken,
  type IpmiBatchAction,
  sendIpmiBatchPowerAction,
  getAlertSettings,
  createDevice,
  createUser,
  deleteDevice,
  downloadDeviceExportCsv,
  getDeviceDetail,
  getApiBaseUrl,
  getPermissionFlags,
  getTelegramSettings,
  killDeviceProcess,
  listAlerts,
  listLogs,
  listMonitoredDevices,
  listUsers,
  resolveAlert,
  restartDevice,
  sendTelegramTestReport,
  startDeviceLiveMode,
  rotateDeviceAgentToken,
  stopDeviceLiveMode,
  shutdownDevice,
  uninstallDeviceAgent,
  updateAlertSettings,
  updateDevice,
  updateTelegramSettings,
  updateUser,
  updateUserStatus,
  type AlertSettings,
  type Alert,
  type DeviceDetail,
  type MonitoredDevice,
  type OperationLog,
  type PermissionFlags,
  type TelegramSettings,
  type UpdateDevicePayload,
  type User,
  type WorkspaceStreamMessage,
} from "@/lib/api";
import { cn } from "@/lib/utils";

interface MainContentProps {
  activeSection: AdminSection;
}

type LoadMode = "initial" | "manual" | "background";
const dashboardRefreshIntervalMs = 30000;
const workspaceSocketReconnectDelayMs = 2000;
const agentEnrollmentSyncStorageKey =
  "device-monitor-agent-enrollment-installer-sync";

const emptyPermissions: PermissionFlags = {
  can_view_devices: false,
  can_edit_devices: false,
  can_remote_control: false,
  can_batch_operation: false,
  can_view_alerts: false,
  can_view_logs: false,
  can_manage_users: false,
};

const defaultUserForm = {
  username: "",
  full_name: "",
  password: "",
  role: "user" as "admin" | "user",
  permissions: {
    ...emptyPermissions,
    can_view_devices: true,
    can_view_alerts: true,
  },
};

const defaultSelectedUserForm = {
  username: "",
  full_name: "",
  password: "",
  role: "user" as "admin" | "user",
};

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

const defaultTelegramSettings: TelegramSettings = {
  enabled: false,
  bot_token: "",
  chat_id: "",
  send_resolved_alerts: true,
};

const defaultAlertSettings: AlertSettings = {
  cpu_threshold: 90,
  memory_threshold: 90,
  disk_threshold: 90,
  offline_timeout_seconds: 120,
};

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

function buildEditableUserForm(user: User | null) {
  return {
    username: user?.username ?? "",
    full_name: user?.full_name ?? "",
    password: "",
    role: (user?.role ?? "user") as "admin" | "user",
  };
}

function notifyAgentEnrollmentInstallerChanged() {
  if (typeof window === "undefined") {
    return;
  }

  window.localStorage.setItem(
    agentEnrollmentSyncStorageKey,
    JSON.stringify({ updatedAt: Date.now() }),
  );
}

export function MainContent({ activeSection }: MainContentProps) {
  const router = useRouter();
  const { logout, session, user } = useAuth();
  const { t, locale } = useI18n();

  const [users, setUsers] = useState<User[]>([]);
  const [devices, setDevices] = useState<MonitoredDevice[]>([]);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [logs, setLogs] = useState<OperationLog[]>([]);
  const [selectedUserId, setSelectedUserId] = useState<number | null>(null);
  const [selectedDeviceId, setSelectedDeviceId] = useState<number | null>(null);
  const [selectedDeviceDetail, setSelectedDeviceDetail] =
    useState<DeviceDetail | null>(null);
  const [isCreatingNewDevice, setIsCreatingNewDevice] = useState(false);
  const [permissionDraft, setPermissionDraft] =
    useState<PermissionFlags>(emptyPermissions);
  const [userForm, setUserForm] = useState(defaultUserForm);
  const [selectedUserForm, setSelectedUserForm] = useState(
    defaultSelectedUserForm,
  );
  const [deviceForm, setDeviceForm] = useState(defaultDeviceForm);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isCreatingUser, setIsCreatingUser] = useState(false);
  const [isSavingDevice, setIsSavingDevice] = useState(false);
  const [pendingUserId, setPendingUserId] = useState<number | null>(null);
  const [pendingDeviceId, setPendingDeviceId] = useState<number | null>(null);
  const [pendingBatchAction, setPendingBatchAction] = useState<IpmiBatchAction | null>(null);
  const [pendingAlertId, setPendingAlertId] = useState<number | null>(null);
  const [isGeneratingToken, setIsGeneratingToken] = useState(false);
  const [isDownloadingDeviceExport, setIsDownloadingDeviceExport] =
    useState(false);
  const [latestAgentToken, setLatestAgentToken] = useState<string | null>(null);
  const [alertSettings, setAlertSettings] =
    useState<AlertSettings>(defaultAlertSettings);
  const [isLoadingAlertSettings, setIsLoadingAlertSettings] = useState(false);
  const [isSavingAlertSettings, setIsSavingAlertSettings] = useState(false);
  const [telegramSettings, setTelegramSettings] = useState<TelegramSettings>(
    defaultTelegramSettings,
  );
  const [isLoadingTelegramSettings, setIsLoadingTelegramSettings] =
    useState(false);
  const [isSavingTelegramSettings, setIsSavingTelegramSettings] =
    useState(false);
  const [isSendingTelegramTest, setIsSendingTelegramTest] = useState(false);
  const [isRotatingAgentEnrollmentToken, setIsRotatingAgentEnrollmentToken] =
    useState(false);
  const [isClearingAgentEnrollmentToken, setIsClearingAgentEnrollmentToken] =
    useState(false);
  const [latestEnrollmentToken, setLatestEnrollmentToken] = useState<
    string | null
  >(null);
  const [message, setMessage] = useState<{
    tone: "success" | "error";
    text: string;
  } | null>(null);
  const adminDataRefreshRef = useRef(loadAdminData);

  const config = adminSectionConfig[activeSection];
  const selectedUser =
    users.find((entry) => entry.id === selectedUserId) ?? null;

  useEffect(() => {
    if (!session?.accessToken) {
      return;
    }
    void loadAdminData("initial");
  }, [session?.accessToken]);

  useEffect(() => {
    adminDataRefreshRef.current = loadAdminData;
  }, [loadAdminData]);

  useEffect(() => {
    if (!session?.accessToken || activeSection !== "settings") {
      return;
    }

    void loadAlertSettings();
    void loadTelegramSettings();
  }, [activeSection, session?.accessToken]);

  useEffect(() => {
    if (!session?.accessToken) {
      return;
    }

    void loadAdminData("background");
  }, [activeSection, session?.accessToken]);

  useEffect(() => {
    if (!session?.accessToken) {
      return;
    }

    void loadAlertSettings({ silent: true });
  }, [session?.accessToken]);

  useEffect(() => {
    if (!users.length) {
      setSelectedUserId(null);
      return;
    }

    if (
      !selectedUserId ||
      !users.some((entry) => entry.id === selectedUserId)
    ) {
      const preferredUser =
        users.find((entry) => entry.id !== user?.id) ?? users[0];
      setSelectedUserId(preferredUser.id);
    }
  }, [selectedUserId, user?.id, users]);

  useEffect(() => {
    if (selectedUser) {
      setPermissionDraft(getPermissionFlags(selectedUser));
      setSelectedUserForm(buildEditableUserForm(selectedUser));
      return;
    }

    setSelectedUserForm(defaultSelectedUserForm);
    setPermissionDraft(emptyPermissions);
  }, [selectedUser]);

  useEffect(() => {
    if (!devices.length) {
      setSelectedDeviceId(null);
      setSelectedDeviceDetail(null);
      return;
    }

    if (isCreatingNewDevice) {
      return;
    }

    if (
      !selectedDeviceId ||
      !devices.some((entry) => entry.id === selectedDeviceId)
    ) {
      setSelectedDeviceId(devices[0].id);
    }
  }, [devices, isCreatingNewDevice, selectedDeviceId]);

  useEffect(() => {
    if (!session?.accessToken || !selectedDeviceId) {
      setSelectedDeviceDetail(null);
      return;
    }

    void loadDeviceDetail(selectedDeviceId, { updateForm: true, silent: true });
  }, [selectedDeviceId, session?.accessToken]);

  useEffect(() => {
    if (!session?.accessToken) {
      return;
    }

    const timer = window.setInterval(() => {
      void adminDataRefreshRef.current("background");
    }, dashboardRefreshIntervalMs);

    return () => window.clearInterval(timer);
  }, [session?.accessToken, selectedDeviceId]);

  useEffect(() => {
    if (!session?.accessToken) {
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
          resources.has("users") ||
          resources.has("devices") ||
          resources.has("alerts") ||
          resources.has("logs")
        ) {
          void adminDataRefreshRef.current("background");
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
  }, [session?.accessToken]);

  const overviewStats = useMemo(() => {
    const onlineDevices = devices.filter(
      (device) => device.status === "online",
    ).length;
    const openAlerts = alerts.filter(
      (alert) => alert.status !== "resolved",
    ).length;
    const inactiveUsers = users.filter((entry) => !entry.is_active).length;
    const attentionDevices = devices.filter(
      (device) =>
        device.status !== "online" ||
        (device.metric?.cpu_usage ?? 0) >= alertSettings.cpu_threshold ||
        (device.metric?.memory_usage ?? 0) >= alertSettings.memory_threshold ||
        (device.metric?.disk_usage ?? 0) >= alertSettings.disk_threshold,
    );

    return { onlineDevices, openAlerts, inactiveUsers, attentionDevices };
  }, [alertSettings, alerts, devices, users]);

  const ubuntuEnrollmentCommand = useMemo(() => {
    if (!latestEnrollmentToken) {
      return "";
    }

    return `curl -fsSL ${getApiBaseUrl()}/agent/install/ubuntu.sh | sudo bash -s -- --enroll-token ${latestEnrollmentToken}`;
  }, [latestEnrollmentToken]);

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

  async function loadAlertSettings(options: { silent?: boolean } = {}) {
    if (!session?.accessToken) {
      return null;
    }

    setIsLoadingAlertSettings(true);
    try {
      const settings = await getAlertSettings(session.accessToken);
      setAlertSettings(settings);
      return settings;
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
      setIsLoadingAlertSettings(false);
    }
  }

  async function loadTelegramSettings(options: { silent?: boolean } = {}) {
    if (!session?.accessToken) {
      return null;
    }

    setIsLoadingTelegramSettings(true);
    try {
      const settings = await getTelegramSettings(session.accessToken);
      setTelegramSettings(settings);
      return settings;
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
      setIsLoadingTelegramSettings(false);
    }
  }

  async function loadAdminData(mode: LoadMode) {
    if (!session?.accessToken) {
      return;
    }

    const shouldLoadUsers =
      activeSection === "overview" || activeSection === "users";
    const shouldLoadAlerts =
      activeSection === "overview" || activeSection === "alerts";
    const shouldLoadLogs = activeSection === "logs";

    if (mode !== "background") {
      setMessage(null);
    }
    if (mode === "initial") {
      setIsLoading(true);
    } else if (mode === "manual") {
      setIsRefreshing(true);
    }

    try {
      const [nextUsers, nextDevices] = await Promise.all([
        shouldLoadUsers
          ? listUsers(session.accessToken)
          : Promise.resolve<User[]>([]),
        listMonitoredDevices(session.accessToken),
      ]);

      const canLoadDeviceDrivenData = nextDevices.length > 0;
      const [nextAlerts, nextLogs] = await Promise.all([
        shouldLoadAlerts && canLoadDeviceDrivenData
          ? listAlerts(session.accessToken)
          : Promise.resolve<Alert[]>([]),
        shouldLoadLogs
          ? listLogs(session.accessToken, 25)
          : Promise.resolve<OperationLog[]>([]),
      ]);

      setUsers(nextUsers);
      setDevices(nextDevices);
      setAlerts(nextAlerts);
      setLogs(nextLogs);

      const detailTargetId = isCreatingNewDevice
        ? null
        : selectedDeviceId &&
            nextDevices.some((entry) => entry.id === selectedDeviceId)
          ? selectedDeviceId
          : nextDevices[0]?.id;

      if (detailTargetId) {
        const detail = await getDeviceDetail(
          session.accessToken,
          detailTargetId,
        );
        syncDeviceDetail(detail);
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
      setIsLoading(false);
      if (mode === "manual") {
        setIsRefreshing(false);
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

  async function handleCreateUser(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!session?.accessToken) {
      return;
    }

    setMessage(null);
    setIsCreatingUser(true);

    try {
      const createdUser = await createUser(session.accessToken, {
        username: userForm.username,
        full_name: userForm.full_name || null,
        password: userForm.password,
        role: userForm.role,
        is_active: true,
        permissions:
          userForm.role === "user" ? userForm.permissions : undefined,
      });

      setUsers((current) =>
        [...current, createdUser].sort((left, right) => left.id - right.id),
      );
      setSelectedUserId(createdUser.id);
      setUserForm(defaultUserForm);
      setMessage({
        tone: "success",
        text: t("Created {username}.", { username: createdUser.username }),
      });
    } catch (error) {
      setMessage({ tone: "error", text: readError(error, t) });
    } finally {
      setIsCreatingUser(false);
    }
  }

  async function handleSaveSelectedUser() {
    if (!session?.accessToken || !selectedUser) {
      return;
    }

    setMessage(null);
    setPendingUserId(selectedUser.id);

    try {
      const updatedUser = await updateUser(
        session.accessToken,
        selectedUser.id,
        {
          username: selectedUserForm.username.trim(),
          full_name: selectedUserForm.full_name.trim() || null,
          password: selectedUserForm.password.trim() || undefined,
          role: selectedUserForm.role,
          permissions:
            selectedUserForm.role === "user" ? permissionDraft : undefined,
        },
      );
      setUsers((current) =>
        current.map((entry) =>
          entry.id === updatedUser.id ? updatedUser : entry,
        ),
      );
      setSelectedUserForm(buildEditableUserForm(updatedUser));
      setPermissionDraft(getPermissionFlags(updatedUser));
      setMessage({
        tone: "success",
        text: t("Updated user {username}.", {
          username: updatedUser.username,
        }),
      });
    } catch (error) {
      setMessage({ tone: "error", text: readError(error, t) });
    } finally {
      setPendingUserId(null);
    }
  }

  async function handleToggleUserStatus(targetUser: User) {
    if (!session?.accessToken) {
      return;
    }

    setMessage(null);
    setPendingUserId(targetUser.id);

    try {
      const updatedUser = await updateUserStatus(
        session.accessToken,
        targetUser.id,
        !targetUser.is_active,
      );
      setUsers((current) =>
        current.map((entry) =>
          entry.id === updatedUser.id ? updatedUser : entry,
        ),
      );
      setMessage({
        tone: "success",
        text: t("{username} is now {status}.", {
          username: updatedUser.username,
          status: t(updatedUser.is_active ? "active" : "inactive"),
        }),
      });
    } catch (error) {
      setMessage({ tone: "error", text: readError(error, t) });
    } finally {
      setPendingUserId(null);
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
    if (!session?.accessToken) {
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

      setIsCreatingNewDevice(false);
      setSelectedDeviceId(createdDevice.id);
      setDeviceForm(buildDeviceForm(createdDevice));
      await loadAdminData("background");
      await loadDeviceDetail(createdDevice.id);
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
    if (!session?.accessToken) {
      return;
    }

    setMessage(null);
    setIsSavingDevice(true);

    try {
      const autoDetectedDetail = selectedDeviceId ? selectedDeviceDetail : null;
      let targetDeviceId = selectedDeviceId;
      const nextIpmiPass = deviceForm.ipmi_pass?.trim();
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
      };

      if (nextIpmiPass) {
        payload.ipmi_pass = nextIpmiPass;
      } else if (!selectedDeviceId) {
        payload.ipmi_pass = null;
      }

      if (selectedDeviceId) {
        setIsCreatingNewDevice(false);
        await updateDevice(session.accessToken, selectedDeviceId, payload);
      } else {
        const createdDevice = await createDevice(session.accessToken, payload);
        setIsCreatingNewDevice(false);
        setSelectedDeviceId(createdDevice.id);
        targetDeviceId = createdDevice.id;
      }

      await loadAdminData("background");
      if (targetDeviceId) {
        await loadDeviceDetail(targetDeviceId);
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

  function handleResetDeviceForm() {
    setIsCreatingNewDevice(true);
    setSelectedDeviceId(null);
    setSelectedDeviceDetail(null);
    setLatestAgentToken(null);
    setDeviceForm(defaultDeviceForm);
  }

  async function handleSelectDevice(deviceId: number) {
    setIsCreatingNewDevice(false);
    setSelectedDeviceId(deviceId);
    setLatestAgentToken(null);
  }

  async function handleRefreshDeviceDetail(deviceId: number) {
    await loadDeviceDetail(deviceId, { silent: true });
  }

  async function handleRotateToken() {
    if (!session?.accessToken || !selectedDeviceId) {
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
      await loadDeviceDetail(selectedDeviceId);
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
    if (!session?.accessToken) {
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

  async function handleResolveAlert(alertId: number) {
    if (!session?.accessToken) {
      return;
    }

    setMessage(null);
    setPendingAlertId(alertId);

    try {
      await resolveAlert(session.accessToken, alertId);
      await loadAdminData("background");
      setMessage({
        tone: "success",
        text: t("Resolved alert #{id}.", { id: alertId }),
      });
    } catch (error) {
      setMessage({ tone: "error", text: readError(error, t) });
    } finally {
      setPendingAlertId(null);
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
                    "Remove this device from monitoring and uninstall the agent from the computer?",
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
        successMessage = t(
          "Agent removal was queued. This device will disappear after the uninstall finishes.",
        );
      } else {
        await deleteDevice(session.accessToken, deviceId);
        successMessage = t(
          "Device removed from the dashboard only. The agent was not removed remotely.",
        );
        if (selectedDeviceId === deviceId) {
          handleResetDeviceForm();
          setIsCreatingNewDevice(false);
        }
      }

      await loadAdminData("background");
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

  async function handleBatchDeviceAction(
    deviceIds: number[],
    action: IpmiBatchAction,
  ) {
    if (!session?.accessToken || !deviceIds.length) {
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
      const response = await sendIpmiBatchPowerAction(session.accessToken, deviceIds, action);
      const succeeded = response.results.filter((r) => r.ok).length;
      const failed = response.results.filter((r) => !r.ok).length;
      await loadAdminData("background");
      setMessage({
        tone: failed === 0 ? "success" : "error",
        text: t("{succeeded} succeeded, {failed} failed", { succeeded, failed }),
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
    if (!session?.accessToken) {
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

  async function handleSetDeviceLiveMode(deviceId: number, enabled: boolean) {
    if (!session?.accessToken) {
      return;
    }

    if (enabled) {
      await startDeviceLiveMode(session.accessToken, deviceId);
      return;
    }

    await stopDeviceLiveMode(session.accessToken, deviceId);
  }

  async function handleSaveAlertSettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!session?.accessToken) {
      return;
    }

    setMessage(null);
    setIsSavingAlertSettings(true);

    try {
      const savedSettings = await updateAlertSettings(
        session.accessToken,
        alertSettings,
      );
      setAlertSettings(savedSettings);
      toast.success(t("Alert settings saved."));
    } catch (error) {
      toast.error(readError(error, t));
    } finally {
      setIsSavingAlertSettings(false);
    }
  }

  async function handleSaveTelegramSettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!session?.accessToken) {
      return;
    }

    setMessage(null);
    setIsSavingTelegramSettings(true);

    try {
      const savedSettings = await updateTelegramSettings(
        session.accessToken,
        telegramSettings,
      );
      setTelegramSettings(savedSettings);
      toast.success(t("Telegram settings saved."));
    } catch (error) {
      toast.error(readError(error, t));
    } finally {
      setIsSavingTelegramSettings(false);
    }
  }

  async function handleSendTelegramTest() {
    if (!session?.accessToken) {
      return;
    }

    setMessage(null);
    setIsSendingTelegramTest(true);

    try {
      const savedSettings = await updateTelegramSettings(
        session.accessToken,
        telegramSettings,
      );
      setTelegramSettings(savedSettings);
      const response = await sendTelegramTestReport(session.accessToken);
      toast.success(response.message);
    } catch (error) {
      toast.error(readError(error, t));
    } finally {
      setIsSendingTelegramTest(false);
    }
  }

  async function handleRotateAgentEnrollmentToken() {
    if (!session?.accessToken) {
      return;
    }

    setIsRotatingAgentEnrollmentToken(true);
    try {
      const response = await rotateAgentEnrollmentToken(session.accessToken);
      setLatestEnrollmentToken(response.enrollment_token);
      notifyAgentEnrollmentInstallerChanged();
      toast.success(response.message);
    } catch (error) {
      toast.error(readError(error, t));
    } finally {
      setIsRotatingAgentEnrollmentToken(false);
    }
  }

  async function handleClearAgentEnrollmentToken() {
    if (!session?.accessToken || !latestEnrollmentToken) {
      return;
    }

    setIsClearingAgentEnrollmentToken(true);
    try {
      const response = await clearAgentEnrollmentToken(session.accessToken);
      setLatestEnrollmentToken(null);
      notifyAgentEnrollmentInstallerChanged();
      toast.success(response.message);
    } catch (error) {
      toast.error(readError(error, t));
    } finally {
      setIsClearingAgentEnrollmentToken(false);
    }
  }

  function renderSection() {
    if (isLoading) {
      return (
        <Card className="border-border/70 bg-card/90 shadow-sm">
          <CardContent className="p-8">
            <div className="space-y-3">
              <div className="h-4 w-36 animate-pulse rounded bg-muted" />
              <div className="h-4 w-56 animate-pulse rounded bg-muted" />
              <div className="h-32 animate-pulse rounded-2xl bg-muted" />
            </div>
          </CardContent>
        </Card>
      );
    }

    switch (activeSection) {
      case "overview":
        return renderOverview();
      case "users":
        return renderUsers();
      case "devices":
        return renderDevices();
      case "alerts":
        return renderAlerts();
      case "logs":
        return renderLogs();
      case "settings":
        return renderSettings();
      default:
        return renderOverview();
    }
  }

  function renderOverview() {
    return (
      <div className="space-y-6">
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <SummaryCard
            title={t("Users")}
            value={users.length}
            description={t("{count} inactive accounts", {
              count: overviewStats.inactiveUsers,
            })}
            icon={Users2}
          />
          <SummaryCard
            title={t("Devices")}
            value={devices.length}
            description={t("{count} online right now", {
              count: overviewStats.onlineDevices,
            })}
            icon={HardDrive}
          />
          <SummaryCard
            title={t("Open Alerts")}
            value={overviewStats.openAlerts}
            description={t("Issues currently needing admin review")}
            icon={AlertTriangle}
          />
          <SummaryCard
            title={t("Recent Logs")}
            value={logs.length}
            description={t("Latest backend operations recorded")}
            icon={ClipboardList}
          />
        </div>

        <div className="grid gap-6 xl:grid-cols-[1.05fr_0.95fr]">
          <Card className="border-border/70 bg-card/90 shadow-sm">
            <CardHeader>
              <CardTitle>{t("Devices needing attention")}</CardTitle>
              <CardDescription>
                {t("Offline systems and devices nearing critical utilization.")}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {overviewStats.attentionDevices.length ? (
                overviewStats.attentionDevices.slice(0, 6).map((device) => (
                  <div
                    key={device.id}
                    className="rounded-2xl border border-border/70 bg-secondary/35 p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="font-semibold text-foreground">
                          {device.device_name}
                        </p>
                        <p className="text-sm text-muted-foreground">
                          {device.ip_address || t("No IP")} |{" "}
                          {t("Last heartbeat")}{" "}
                          {formatDateTime(device.last_heartbeat, locale, t)}
                        </p>
                      </div>
                      <Badge className={statusBadgeClass(device.status)}>
                        {t(device.status)}
                      </Badge>
                    </div>
                    <div className="mt-3 grid gap-2 text-sm text-muted-foreground sm:grid-cols-3">
                      <span>
                        {t("CPU")} {formatPercent(device.metric?.cpu_usage, t)}
                      </span>
                      <span>
                        {t("Memory")}{" "}
                        {formatPercent(device.metric?.memory_usage, t)}
                      </span>
                      <span>
                        {t("Disk")}{" "}
                        {formatPercent(device.metric?.disk_usage, t)}
                      </span>
                    </div>
                  </div>
                ))
              ) : (
                <MutedBox>
                  {t("No critical device conditions are visible right now.")}
                </MutedBox>
              )}
            </CardContent>
          </Card>

          <Card className="border-border/70 bg-card/90 shadow-sm">
            <CardHeader>
              <CardTitle>{t("Latest alerts")}</CardTitle>
              <CardDescription>
                {t("Newest items reported by monitoring.")}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {alerts.length ? (
                alerts.slice(0, 6).map((alert) => (
                  <div
                    key={alert.id}
                    className="rounded-2xl border border-border/70 bg-secondary/35 p-4"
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
                ))
              ) : (
                <MutedBox>{t("No alerts are open right now.")}</MutedBox>
              )}
            </CardContent>
          </Card>
        </div>

        <Card className="border-border/70 bg-card/90 shadow-sm">
          <CardHeader>
            <CardTitle>{t("Recent backend activity")}</CardTitle>
            <CardDescription>
              {t("Helpful for tracking logins and admin changes.")}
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
                {logs.slice(0, 10).map((entry) => (
                  <TableRow key={entry.id}>
                    <TableCell>
                      {formatDateTime(entry.created_at, locale, t)}
                    </TableCell>
                    <TableCell>{entry.username || t("System")}</TableCell>
                    <TableCell>{entry.action}</TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          entry.result === "success"
                            ? "secondary"
                            : "destructive"
                        }
                      >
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
                      {t("No logs recorded yet.")}
                    </TableCell>
                  </TableRow>
                ) : null}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>
    );
  }

  function renderUsers() {
    return (
      <div className="grid gap-5 xl:grid-cols-[0.9fr_1.1fr]">
        <Card className="gap-4 border-border/70 bg-card/90 py-4 shadow-sm">
          <CardHeader className="gap-1 px-4">
            <CardTitle className="text-[13px]">{t("Create user")}</CardTitle>
            <CardDescription className="text-[11px] leading-5">
              {t(
                "Add admin or client accounts with the right starting permissions.",
              )}
            </CardDescription>
          </CardHeader>
          <CardContent className="px-4">
            <form onSubmit={handleCreateUser} className="space-y-3">
              <Field label={t("Username")}>
                <Input
                  className="h-8 text-[12px]"
                  value={userForm.username}
                  onChange={(event) =>
                    setUserForm((current) => ({
                      ...current,
                      username: event.target.value,
                    }))
                  }
                  required
                />
              </Field>
              <Field label={t("Full name")}>
                <Input
                  className="h-8 text-[12px]"
                  value={userForm.full_name}
                  onChange={(event) =>
                    setUserForm((current) => ({
                      ...current,
                      full_name: event.target.value,
                    }))
                  }
                />
              </Field>
              <Field label={t("Password")}>
                <Input
                  type="password"
                  className="h-8 text-[12px]"
                  value={userForm.password}
                  onChange={(event) =>
                    setUserForm((current) => ({
                      ...current,
                      password: event.target.value,
                    }))
                  }
                  required
                />
              </Field>
              <Field label={t("Role")}>
                <Select
                  value={userForm.role}
                  onValueChange={(value) =>
                    setUserForm((current) => ({
                      ...current,
                      role: value as "admin" | "user",
                    }))
                  }
                >
                  <SelectTrigger className="h-8 w-full text-[12px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="user">{t("Client user")}</SelectItem>
                    <SelectItem value="admin">{t("Admin")}</SelectItem>
                  </SelectContent>
                </Select>
              </Field>

              {userForm.role === "user" ? (
                <PermissionChecklist
                  value={userForm.permissions}
                  onChange={(name, checked) =>
                    setUserForm((current) => ({
                      ...current,
                      permissions: { ...current.permissions, [name]: checked },
                    }))
                  }
                />
              ) : (
                <MutedBox>
                  {t("Admin accounts automatically receive full access.")}
                </MutedBox>
              )}

              <Button
                type="submit"
                className="h-8 w-full text-xs"
                disabled={isCreatingUser}
              >
                {isCreatingUser ? t("Creating user...") : t("Create user")}
              </Button>
            </form>
          </CardContent>
        </Card>

        <div className="space-y-5">
          <Card className="gap-4 border-border/70 bg-card/90 py-4 shadow-sm">
            <CardHeader className="gap-1 px-4">
              <CardTitle className="text-[13px]">{t("Team members")}</CardTitle>
              <CardDescription className="text-[11px] leading-5">
                {t(
                  "Review account status and select a user for permission editing.",
                )}
              </CardDescription>
            </CardHeader>
            <CardContent className="px-4">
              <Table className="text-[12px]">
                <TableHeader>
                  <TableRow>
                    <TableHead className="h-8 px-2 text-[10px] uppercase tracking-[0.16em] text-muted-foreground">{t("User")}</TableHead>
                    <TableHead className="h-8 px-2 text-[10px] uppercase tracking-[0.16em] text-muted-foreground">{t("Role")}</TableHead>
                    <TableHead className="h-8 px-2 text-[10px] uppercase tracking-[0.16em] text-muted-foreground">{t("Status")}</TableHead>
                    <TableHead className="h-8 px-2 text-[10px] uppercase tracking-[0.16em] text-muted-foreground">{t("Permissions")}</TableHead>
                    <TableHead className="h-8 px-2 text-[10px] uppercase tracking-[0.16em] text-muted-foreground">{t("Actions")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {users.map((entry) => (
                    <TableRow key={entry.id}>
                      <TableCell className="px-2 py-2">
                        <div>
                          <p className="text-[12px] font-medium text-foreground">
                            {entry.full_name || entry.username}
                          </p>
                          <p className="text-[11px] text-muted-foreground">
                            {entry.username}
                          </p>
                        </div>
                      </TableCell>
                      <TableCell className="px-2 py-2">
                        <Badge
                          variant={
                            entry.role === "admin" ? "default" : "secondary"
                          }
                          className="text-[10px]"
                        >
                          {t(entry.role === "admin" ? "Admin" : "Client")}
                        </Badge>
                      </TableCell>
                      <TableCell className="px-2 py-2">
                        <Badge
                          className={
                            cn(
                              entry.is_active
                                ? activeBadgeClass
                                : inactiveBadgeClass,
                              "text-[10px]",
                            )
                          }
                        >
                          {t(entry.is_active ? "active" : "inactive")}
                        </Badge>
                      </TableCell>
                      <TableCell className="max-w-65 px-2 py-2 whitespace-normal text-[11px] text-muted-foreground">
                        {entry.role === "admin"
                          ? t("Full access")
                          : getEnabledLabels(entry, t).join(", ") ||
                            t("No permissions")}
                      </TableCell>
                      <TableCell className="px-2 py-2">
                        <div className="flex flex-wrap gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-7 px-2.5 text-[11px]"
                            onClick={() => setSelectedUserId(entry.id)}
                          >
                            {t("Select")}
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-7 px-2.5 text-[11px]"
                            disabled={
                              pendingUserId === entry.id ||
                              entry.id === user?.id
                            }
                            onClick={() => void handleToggleUserStatus(entry)}
                          >
                            {pendingUserId === entry.id
                              ? t("Saving...")
                              : entry.is_active
                                ? t("Deactivate")
                                : t("Activate")}
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                  {!users.length ? (
                    <TableRow>
                      <TableCell
                        colSpan={5}
                        className="py-6 text-center text-[11px] text-muted-foreground"
                      >
                        {t("No users found.")}
                      </TableCell>
                    </TableRow>
                  ) : null}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          <Card className="gap-4 border-border/70 bg-card/90 py-4 shadow-sm">
            <CardHeader className="gap-1 px-4">
              <CardTitle className="text-[13px]">{t("Edit selected user")}</CardTitle>
              <CardDescription className="text-[11px] leading-5">
                {t(
                  "Update username, name, role, password, and permissions for the selected account.",
                )}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 px-4">
              {selectedUser ? (
                <>
                  <div className="rounded-lg border border-border/70 bg-secondary/40 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="text-[13px] font-semibold text-foreground">
                          {selectedUser.full_name || selectedUser.username}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          {selectedUser.username} -{" "}
                          {t(
                            selectedUser.role === "admin" ? "Admin" : "Client",
                          )}
                        </p>
                      </div>
                      <Badge
                        className={
                          cn(
                            selectedUser.is_active
                              ? activeBadgeClass
                              : inactiveBadgeClass,
                            "text-[10px]",
                          )
                        }
                      >
                        {t(selectedUser.is_active ? "active" : "inactive")}
                      </Badge>
                    </div>
                  </div>

                  <div className="grid gap-3 md:grid-cols-2">
                    <Field label={t("Username")}>
                      <Input
                        className="h-8 text-[12px]"
                        value={selectedUserForm.username}
                        onChange={(event) =>
                          setSelectedUserForm((current) => ({
                            ...current,
                            username: event.target.value,
                          }))
                        }
                        required
                      />
                    </Field>
                    <Field label={t("Full name")}>
                      <Input
                        className="h-8 text-[12px]"
                        value={selectedUserForm.full_name}
                        onChange={(event) =>
                          setSelectedUserForm((current) => ({
                            ...current,
                            full_name: event.target.value,
                          }))
                        }
                      />
                    </Field>
                    <Field label={t("Role")}>
                      <Select
                        value={selectedUserForm.role}
                        onValueChange={(value) => {
                          const nextRole = value as "admin" | "user";
                          setSelectedUserForm((current) => ({
                            ...current,
                            role: nextRole,
                          }));
                          if (nextRole === "admin") {
                            setPermissionDraft({
                              can_view_devices: true,
                              can_edit_devices: true,
                              can_remote_control: true,
                              can_batch_operation: true,
                              can_view_alerts: true,
                              can_view_logs: true,
                              can_manage_users: true,
                            });
                            return;
                          }
                          if (selectedUser.role === "admin") {
                            setPermissionDraft(defaultUserForm.permissions);
                          }
                        }}
                      >
                        <SelectTrigger className="h-8 w-full text-[12px]">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="user">{t("Client user")}</SelectItem>
                          <SelectItem value="admin">{t("Admin")}</SelectItem>
                        </SelectContent>
                      </Select>
                    </Field>
                    <Field label={t("New password")}>
                      <Input
                        type="password"
                        className="h-8 text-[12px]"
                        value={selectedUserForm.password}
                        onChange={(event) =>
                          setSelectedUserForm((current) => ({
                            ...current,
                            password: event.target.value,
                          }))
                        }
                        placeholder={t("Leave blank to keep the current password.")}
                      />
                    </Field>
                  </div>

                  {selectedUserForm.role === "admin" ? (
                    <MutedBox>
                      {t("Admin users automatically keep full permissions.")}
                    </MutedBox>
                  ) : (
                    <div className="space-y-4">
                      <PermissionChecklist
                        value={permissionDraft}
                        onChange={(name, checked) =>
                          setPermissionDraft((current) => ({
                            ...current,
                            [name]: checked,
                          }))
                        }
                      />
                    </div>
                  )}

                  <Button
                    type="button"
                    className="h-8 text-xs"
                    onClick={() => void handleSaveSelectedUser()}
                    disabled={pendingUserId === selectedUser.id}
                  >
                    {pendingUserId === selectedUser.id
                      ? t("Saving user...")
                      : t("Save user changes")}
                  </Button>
                </>
              ) : (
                <MutedBox>
                  {t("Select a user from the table to edit this account.")}
                </MutedBox>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  function renderDevices() {
    return (
        <DeviceManagementSection
          accessToken={session?.accessToken ?? null}
          devices={devices}
          selectedDeviceId={selectedDeviceId}
          selectedDeviceDetail={selectedDeviceDetail}
          onQuickCreateDevice={handleQuickCreateDevice}
          isCreatingNewDevice={isCreatingNewDevice}
          deviceForm={deviceForm}
          isSavingDevice={isSavingDevice}
          pendingDeviceId={pendingDeviceId}
          pendingBatchAction={pendingBatchAction}
          latestAgentToken={latestAgentToken}
          isGeneratingToken={isGeneratingToken}
          quickEnrollmentCommand={ubuntuEnrollmentCommand}
          isGeneratingQuickEnrollmentToken={isRotatingAgentEnrollmentToken}
          onGenerateQuickEnrollmentToken={handleRotateAgentEnrollmentToken}
          isClearingQuickEnrollmentToken={isClearingAgentEnrollmentToken}
          onClearQuickEnrollmentToken={handleClearAgentEnrollmentToken}
          isDownloadingDeviceExport={isDownloadingDeviceExport}
          onDeviceFieldChange={handleDeviceFieldChange}
          onSaveDevice={handleSaveDevice}
          onResetDeviceForm={handleResetDeviceForm}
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
    );
  }

  function renderAlerts() {
    return (
      <Card className="border-border/70 bg-card/90 shadow-sm">
        <CardHeader>
          <CardTitle>{t("Alerts")}</CardTitle>
          <CardDescription>
            {t(
              "Resolve alert records after the underlying issue has been handled.",
            )}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("ID")}</TableHead>
                <TableHead>{t("Type")}</TableHead>
                <TableHead>{t("Severity")}</TableHead>
                <TableHead>{t("Status")}</TableHead>
                <TableHead>{t("Created")}</TableHead>
                <TableHead className="w-full">{t("Message")}</TableHead>
                <TableHead>{t("Action")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {alerts.map((alert) => (
                <TableRow key={alert.id}>
                  <TableCell>#{alert.id}</TableCell>
                  <TableCell>{alert.alert_type}</TableCell>
                  <TableCell>
                    <Badge className={severityBadgeClass(alert.severity)}>
                      {t(alert.severity)}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <Badge className={statusBadgeClass(alert.status)}>
                      {t(alert.status)}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    {formatDateTime(alert.created_at, locale, t)}
                  </TableCell>
                  <TableCell className="whitespace-normal">
                    {alert.message}
                  </TableCell>
                  <TableCell>
                    {alert.status === "resolved" ? (
                      <span className="text-sm text-muted-foreground">
                        {t("Resolved")}
                      </span>
                    ) : (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={pendingAlertId === alert.id}
                        onClick={() => void handleResolveAlert(alert.id)}
                      >
                        {pendingAlertId === alert.id
                          ? t("Resolving...")
                          : t("Resolve")}
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))}
              {!alerts.length ? (
                <TableRow>
                  <TableCell
                    colSpan={7}
                    className="py-8 text-center text-muted-foreground"
                  >
                    {t("No alerts are available right now.")}
                  </TableCell>
                </TableRow>
              ) : null}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    );
  }

  function renderLogs() {
    return (
      <Card className="border-border/70 bg-card/90 shadow-sm">
        <CardHeader>
          <CardTitle>{t("Operation Logs")}</CardTitle>
          <CardDescription>
            {t(
              "Recent login activity and backend operations recorded by the API.",
            )}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("Time")}</TableHead>
                <TableHead>{t("User")}</TableHead>
                <TableHead>{t("Action")}</TableHead>
                <TableHead>{t("Target")}</TableHead>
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
                    {entry.target_name || entry.target_type}
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant={
                        entry.result === "success" ? "secondary" : "destructive"
                      }
                    >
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
                    colSpan={6}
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

  function renderSettings() {
    return (
      <div className="grid gap-6 xl:grid-cols-2">
        <Card className="border-border/70 bg-card/90 shadow-sm">
          <CardHeader>
            <CardTitle>{t("Admin session")}</CardTitle>
            <CardDescription>
              {t("Current authenticated admin details and effective access.")}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="rounded-2xl border border-border/70 bg-secondary/35 p-4">
              <p className="text-sm text-muted-foreground">{t("Full name")}</p>
              <p className="text-base font-semibold text-foreground">
                {user?.full_name || user?.username || t("Administrator")}
              </p>
            </div>
            <div className="rounded-2xl border border-border/70 bg-secondary/35 p-4">
              <p className="text-sm text-muted-foreground">{t("Username")}</p>
              <p className="text-base font-semibold text-foreground">
                {user?.username || "admin"}
              </p>
            </div>
            <div className="rounded-2xl border border-border/70 bg-secondary/35 p-4">
              <p className="text-sm text-muted-foreground">{t("Role")}</p>
              <p className="text-base font-semibold text-foreground">
                {t("Admin")}
              </p>
            </div>
            <MutedBox>
              {t(
                "Admin accounts automatically have full permissions in this system.",
              )}
            </MutedBox>
          </CardContent>
        </Card>

        <Card className="border-border/70 bg-card/90 shadow-sm">
          <CardHeader>
            <CardTitle>{t("Backend reference")}</CardTitle>
            <CardDescription>
              {t("Useful local information for development and testing.")}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="rounded-2xl border border-border/70 bg-secondary/35 p-4">
              <p className="text-sm text-muted-foreground">
                {t("API base URL")}
              </p>
              <p className="font-mono text-sm text-foreground">
                {getApiBaseUrl()}
              </p>
            </div>
            <div className="rounded-2xl border border-border/70 bg-secondary/35 p-4">
              <p className="text-sm text-muted-foreground">
                {t("Available sections")}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Badge variant="secondary">{t("Overview")}</Badge>
                <Badge variant="secondary">{t("Users")}</Badge>
                <Badge variant="secondary">{t("Devices")}</Badge>
                <Badge variant="secondary">{t("Alerts")}</Badge>
                <Badge variant="secondary">{t("Logs")}</Badge>
              </div>
            </div>
            <div className="rounded-2xl border border-border/70 bg-secondary/35 p-4">
              <p className="text-sm text-muted-foreground">
                {t("Current inventory")}
              </p>
              <div className="mt-3 grid gap-3 sm:grid-cols-3">
                <MiniStat
                  label={t("Users")}
                  value={users.length}
                  icon={Users2}
                />
                <MiniStat
                  label={t("Devices")}
                  value={devices.length}
                  icon={Server}
                />
                <MiniStat
                  label={t("Open Alerts")}
                  value={overviewStats.openAlerts}
                  icon={AlertTriangle}
                />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="border-border/70 bg-card/90 shadow-sm xl:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5" />
              <span>{t("Alert thresholds")}</span>
            </CardTitle>
            <CardDescription>
              {t(
                "Control when offline, CPU, memory, and disk alerts are created by the monitoring backend.",
              )}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <MutedBox>
              {t(
                "Offline alerts are raised after the timeout expires. High CPU, memory, and disk alerts open when a heartbeat crosses these percentages.",
              )}
            </MutedBox>

            <form
              onSubmit={handleSaveAlertSettings}
              className="grid gap-4 lg:grid-cols-2"
            >
              <Field label={t("Offline alert timeout (seconds)")}>
                <Input
                  type="number"
                  min={30}
                  max={3600}
                  step={1}
                  value={alertSettings.offline_timeout_seconds}
                  onChange={(event) =>
                    setAlertSettings((current) => ({
                      ...current,
                      offline_timeout_seconds: Number(event.target.value) || 30,
                    }))
                  }
                />
              </Field>

              <Field label={t("High CPU alert (%)")}>
                <Input
                  type="number"
                  min={1}
                  max={100}
                  step={1}
                  value={alertSettings.cpu_threshold}
                  onChange={(event) =>
                    setAlertSettings((current) => ({
                      ...current,
                      cpu_threshold: Number(event.target.value) || 1,
                    }))
                  }
                />
              </Field>

              <Field label={t("High memory alert (%)")}>
                <Input
                  type="number"
                  min={1}
                  max={100}
                  step={1}
                  value={alertSettings.memory_threshold}
                  onChange={(event) =>
                    setAlertSettings((current) => ({
                      ...current,
                      memory_threshold: Number(event.target.value) || 1,
                    }))
                  }
                />
              </Field>

              <Field label={t("High disk usage alert (%)")}>
                <Input
                  type="number"
                  min={1}
                  max={100}
                  step={1}
                  value={alertSettings.disk_threshold}
                  onChange={(event) =>
                    setAlertSettings((current) => ({
                      ...current,
                      disk_threshold: Number(event.target.value) || 1,
                    }))
                  }
                />
              </Field>

              <div className="flex justify-end lg:col-span-2">
                <Button
                  type="submit"
                  disabled={isSavingAlertSettings || isLoadingAlertSettings}
                >
                  {t(
                    isSavingAlertSettings ? "Saving..." : "Save alert settings",
                  )}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        <Card className="border-border/70 bg-card/90 shadow-sm xl:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <BellRing className="h-5 w-5" />
              <span>{t("Telegram reporting")}</span>
            </CardTitle>
            <CardDescription>
              {t(
                "Connect a Telegram bot to receive alert reports and send a test message from this admin page.",
              )}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <MutedBox>
              {t(
                "Create a bot with BotFather, get your bot token, then open a chat with the bot and capture the target chat ID.",
              )}
            </MutedBox>

            <form
              onSubmit={handleSaveTelegramSettings}
              className="grid gap-4 lg:grid-cols-[1fr_1fr]"
            >
              <Field label={t("Bot token")}>
                <Input
                  type="password"
                  value={telegramSettings.bot_token}
                  onChange={(event) =>
                    setTelegramSettings((current) => ({
                      ...current,
                      bot_token: event.target.value,
                    }))
                  }
                  placeholder={t("Example: 123456:ABCDEF")}
                />
              </Field>

              <Field label={t("Chat ID")}>
                <Input
                  value={telegramSettings.chat_id}
                  onChange={(event) =>
                    setTelegramSettings((current) => ({
                      ...current,
                      chat_id: event.target.value,
                    }))
                  }
                  placeholder={t("Example: -1001234567890")}
                />
              </Field>

              <label className="flex items-start gap-3 rounded-2xl border border-border/70 bg-secondary/30 px-4 py-3 lg:col-span-2">
                <input
                  type="checkbox"
                  checked={telegramSettings.enabled}
                  onChange={(event) =>
                    setTelegramSettings((current) => ({
                      ...current,
                      enabled: event.target.checked,
                    }))
                  }
                  className="mt-1 h-4 w-4 rounded border-border text-primary focus:ring-primary"
                />
                <span>
                  <span className="block text-sm font-medium text-foreground">
                    {t("Enable Telegram reporting")}
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    {t(
                      "When enabled, alerts, remote actions, and device changes can be pushed to your Telegram chat.",
                    )}
                  </span>
                </span>
              </label>

              <label className="flex items-start gap-3 rounded-2xl border border-border/70 bg-secondary/30 px-4 py-3 lg:col-span-2">
                <input
                  type="checkbox"
                  checked={telegramSettings.send_resolved_alerts}
                  onChange={(event) =>
                    setTelegramSettings((current) => ({
                      ...current,
                      send_resolved_alerts: event.target.checked,
                    }))
                  }
                  className="mt-1 h-4 w-4 rounded border-border text-primary focus:ring-primary"
                />
                <span>
                  <span className="block text-sm font-medium text-foreground">
                    {t("Send resolved alerts too")}
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    {t(
                      "If enabled, Telegram will also receive a follow-up report when an alert is resolved.",
                    )}
                  </span>
                </span>
              </label>

              <div className="flex flex-wrap justify-end gap-2 lg:col-span-2">
                <Button
                  type="button"
                  variant="outline"
                  className="gap-2"
                  disabled={
                    isSendingTelegramTest ||
                    isSavingTelegramSettings ||
                    isLoadingTelegramSettings
                  }
                  onClick={() => void handleSendTelegramTest()}
                >
                  <Send className="h-4 w-4" />
                  <span>
                    {t(
                      isSendingTelegramTest
                        ? "Sending test..."
                        : "Send test report",
                    )}
                  </span>
                </Button>
                <Button
                  type="submit"
                  disabled={
                    isSavingTelegramSettings || isLoadingTelegramSettings
                  }
                >
                  {t(
                    isSavingTelegramSettings
                      ? "Saving..."
                      : "Save Telegram settings",
                  )}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

      </div>
    );
  }

  return (
    <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
      <header className="flex min-h-14 shrink-0 flex-wrap items-center justify-between gap-2.5 border-b border-border bg-card px-5 py-2.5 xl:px-6">
        <div>
          <h1 className="text-base font-semibold tracking-tight text-foreground">
            {t(config.title)}
          </h1>
          <p className="text-[13px] text-muted-foreground">{t(config.subtitle)}</p>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2">
          <PreferencesControls compact />
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 gap-1.5 bg-transparent px-3 text-xs"
            onClick={() => void loadAdminData("manual")}
            disabled={isRefreshing}
          >
            <RefreshCw
              className={cn("h-4 w-4", isRefreshing && "animate-spin")}
            />
            <span>{isRefreshing ? t("Refreshing...") : t("Refresh")}</span>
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
  );
}

function PermissionChecklist({
  value,
  onChange,
}: {
  value: PermissionFlags;
  onChange: (name: keyof PermissionFlags, checked: boolean) => void;
}) {
  const { t } = useI18n();

  return (
    <div className="grid gap-2 rounded-lg border border-border/70 bg-secondary/30 p-3 md:grid-cols-2">
      {permissionOptions.map((option) => (
        <label
          key={option.key}
          className="flex items-start gap-2.5 rounded-md bg-white/85 px-3 py-2.5 dark:bg-card/80"
        >
          <input
            type="checkbox"
            checked={value[option.key]}
            onChange={(event) => onChange(option.key, event.target.checked)}
            className="mt-0.5 h-3.5 w-3.5 rounded border-border text-primary focus:ring-primary"
          />
          <span>
            <span className="block text-[12px] font-medium text-foreground">
              {t(option.label)}
            </span>
            <span className="block text-[11px] leading-4 text-muted-foreground">
              {t(option.description)}
            </span>
          </span>
        </label>
      ))}
    </div>
  );
}

function readError(error: unknown, t: TranslateFn) {
  return error instanceof Error ? error.message : t("Something went wrong.");
}
