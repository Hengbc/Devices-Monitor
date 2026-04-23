const DEFAULT_API_PORT = "8000";
const DEFAULT_API_BASE_URL = `http://127.0.0.1:${DEFAULT_API_PORT}`;
const CONFIGURED_API_BASE_URL = normalizeApiBaseUrl(
  process.env.NEXT_PUBLIC_API_BASE_URL ?? DEFAULT_API_BASE_URL,
);

function normalizeApiBaseUrl(value: string) {
  return value.replace(/\/$/, "");
}

function isLoopbackHostname(hostname: string) {
  return (
    hostname === "localhost" ||
    hostname === "127.0.0.1" ||
    hostname === "0.0.0.0" ||
    hostname === "::1" ||
    hostname === "[::1]"
  );
}

function buildBrowserApiBaseUrl() {
  if (typeof window === "undefined") {
    return CONFIGURED_API_BASE_URL;
  }

  const currentUrl = new URL(window.location.href);

  if (!process.env.NEXT_PUBLIC_API_BASE_URL) {
    currentUrl.port = DEFAULT_API_PORT;
    currentUrl.pathname = "";
    currentUrl.search = "";
    currentUrl.hash = "";
    return normalizeApiBaseUrl(currentUrl.toString());
  }

  try {
    const configuredUrl = new URL(CONFIGURED_API_BASE_URL);

    // If the app is opened from another machine, a localhost API URL points at the wrong device.
    if (
      isLoopbackHostname(configuredUrl.hostname) &&
      !isLoopbackHostname(currentUrl.hostname)
    ) {
      configuredUrl.protocol = currentUrl.protocol;
      configuredUrl.hostname = currentUrl.hostname;
    }

    return normalizeApiBaseUrl(configuredUrl.toString());
  } catch {
    return CONFIGURED_API_BASE_URL;
  }
}

export interface PermissionFlags {
  can_view_devices: boolean;
  can_edit_devices: boolean;
  can_remote_control: boolean;
  can_batch_operation: boolean;
  can_view_alerts: boolean;
  can_view_logs: boolean;
  can_manage_users: boolean;
}

export interface PermissionRead extends PermissionFlags {
  id: number;
  user_id: number;
}

export interface User {
  id: number;
  username: string;
  full_name: string | null;
  role: "admin" | "user";
  is_active: boolean;
  created_at: string;
  updated_at: string;
  permissions: PermissionRead | null;
}

export interface LoginResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
  user: User;
}

export interface Device {
  id: number;
  device_name: string;
  device_type: string | null;
  model: string | null;
  cpu_info: string | null;
  memory_info: string | null;
  disk_info: string | null;
  storage_info: string | null;
  ip_address: string | null;
  mac_address: string | null;
  operating_system: string | null;
  server_room: string | null;
  rack_number: string | null;
  rack_position: string | null;
  status: string;
  remarks: string | null;
  tags: string[];
  ipmi_host: string | null;
  ipmi_port: number | null;
  ipmi_user: string | null;
  last_heartbeat: string | null;
  created_at: string;
  updated_at: string;
}

export interface DeviceMetric {
  id: number;
  device_id: number;
  cpu_usage: number | null;
  memory_usage: number | null;
  disk_usage: number | null;
  network_up: number | null;
  network_down: number | null;
  uptime: number | null;
  last_heartbeat: string;
  is_online: boolean;
  updated_at: string;
}

export interface MonitoredDevice {
  id: number;
  device_name: string;
  ip_address: string | null;
  operating_system: string | null;
  status: string;
  tags: string[];
  last_heartbeat: string | null;
  metric: DeviceMetric | null;
}

export interface DeviceCommand {
  id: number;
  device_id: number;
  command_type: string;
  status: string;
  command_payload: Record<string, unknown> | null;
  requested_by_user_id: number | null;
  requested_by_username: string | null;
  result_message: string | null;
  error_message: string | null;
  created_at: string;
  started_at: string | null;
  completed_at: string | null;
}

export interface HeartbeatLog {
  id: number;
  device_id: number;
  ip_address: string | null;
  cpu_usage: number | null;
  memory_usage: number | null;
  disk_usage: number | null;
  network_up: number | null;
  network_down: number | null;
  uptime: number | null;
  created_at: string;
}

export interface DeviceProcess {
  pid: number;
  process_name: string;
  cpu_usage: number | null;
  memory_usage: number | null;
  memory_mb: number | null;
  status: string | null;
  username: string | null;
}

export interface DeviceActivity {
  id: number;
  device_id: number;
  activity_type: string;
  message: string;
  username: string | null;
  source_ip: string | null;
  terminal: string | null;
  created_at: string;
}

export interface DeviceDetail extends Device {
  metric: DeviceMetric | null;
  has_agent_token: boolean;
  recent_commands: DeviceCommand[];
  recent_heartbeats: HeartbeatLog[];
  latest_process_captured_at: string | null;
  latest_processes: DeviceProcess[];
  recent_activity: DeviceActivity[];
}

export interface DeviceDetailStreamMessage {
  type: "device_detail" | "error";
  detail?: DeviceDetail;
  message?: string;
}

export type WorkspaceResource =
  | "agent_enrollment"
  | "alerts"
  | "devices"
  | "logs"
  | "users";

export interface WorkspaceStreamMessage {
  type: "ping" | "workspace_connected" | "workspace_refresh";
  resources?: WorkspaceResource[];
  sent_at?: string;
}

export interface Alert {
  id: number;
  device_id: number;
  alert_type: string;
  message: string;
  severity: string;
  status: string;
  created_at: string;
  resolved_at: string | null;
}

export interface OperationLog {
  id: number;
  user_id: number | null;
  username: string | null;
  action: string;
  target_type: string;
  target_id: number | null;
  target_name: string | null;
  result: string;
  message: string;
  created_at: string;
}

export interface CreateUserPayload {
  username: string;
  full_name?: string | null;
  password: string;
  role: "admin" | "user";
  is_active?: boolean;
  permissions?: PermissionFlags;
}

export interface UpdateUserPayload {
  username?: string;
  full_name?: string | null;
  password?: string;
  role?: "admin" | "user";
  permissions?: PermissionFlags;
}

export interface CreateDevicePayload {
  device_name: string;
  device_type?: string | null;
  model?: string | null;
  cpu_info?: string | null;
  memory_info?: string | null;
  disk_info?: string | null;
  storage_info?: string | null;
  ip_address?: string | null;
  mac_address?: string | null;
  operating_system?: string | null;
  server_room?: string | null;
  rack_number?: string | null;
  rack_position?: string | null;
  remarks?: string | null;
  tags?: string[];
  ipmi_host?: string | null;
  ipmi_port?: number | string | null;
  ipmi_user?: string | null;
  ipmi_pass?: string | null;
}

export interface UpdateDevicePayload {
  device_name: string;
  device_type?: string | null;
  model?: string | null;
  cpu_info?: string | null;
  memory_info?: string | null;
  disk_info?: string | null;
  storage_info?: string | null;
  ip_address?: string | null;
  mac_address?: string | null;
  operating_system?: string | null;
  server_room?: string | null;
  rack_number?: string | null;
  rack_position?: string | null;
  status?: string | null;
  remarks?: string | null;
  tags?: string[];
  ipmi_host?: string | null;
  ipmi_port?: number | string | null;
  ipmi_user?: string | null;
  ipmi_pass?: string | null;
}

export type BatchDeviceTagsUpdateMode = "replace" | "add" | "remove";

export interface BatchDeviceTagsResponse {
  message: string;
  updated_count: number;
  mode: BatchDeviceTagsUpdateMode;
  device_ids: number[];
  tags: string[];
}

export interface DeviceAgentTokenResponse {
  message: string;
  device_id: number;
  device_name: string;
  agent_token: string;
}

export interface ImportedDeviceCredential {
  device_id: number;
  device_name: string;
  agent_token: string;
}

export interface DeviceImportRowError {
  row_number: number;
  device_name: string | null;
  message: string;
}

export interface DeviceImportResponse {
  message: string;
  created_count: number;
  updated_count: number;
  skipped_count: number;
  error_count: number;
  credentials: ImportedDeviceCredential[];
  errors: DeviceImportRowError[];
}

export interface TelegramSettings {
  enabled: boolean;
  bot_token: string;
  chat_id: string;
  send_resolved_alerts: boolean;
}

export interface AgentEnrollmentSettings {
  enabled: boolean;
  has_token: boolean;
  updated_at: string | null;
}

export interface AgentEnrollmentTokenResponse {
  message: string;
  settings: AgentEnrollmentSettings;
  enrollment_token: string;
}

export interface AgentEnrollmentInstaller {
  enabled: boolean;
  available: boolean;
  installer_url: string;
  install_command: string | null;
  updated_at: string | null;
}

export interface AlertSettings {
  cpu_threshold: number;
  memory_threshold: number;
  disk_threshold: number;
  offline_timeout_seconds: number;
}

export interface RemoteActionResponse {
  success: boolean;
  action: string;
  message: string;
  device_ids: number[];
  command_ids: number[];
}

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

interface ApiRequestOptions extends Omit<RequestInit, "body"> {
  body?: BodyInit | unknown;
  token?: string;
}

function buildQuery(params: Record<string, string | number | undefined>) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== "") {
      query.set(key, String(value));
    }
  }
  const queryString = query.toString();
  return queryString ? `?${queryString}` : "";
}

function buildWebSocketUrl(
  path: string,
  params: Record<string, string | number | undefined> = {},
) {
  const apiBaseUrl = buildBrowserApiBaseUrl();
  const url = new URL(`${apiBaseUrl}${path}`);
  url.protocol = url.protocol === "https:" ? "wss:" : "ws:";

  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== "") {
      url.searchParams.set(key, String(value));
    }
  }

  return url.toString();
}

async function apiRequest<T>(
  path: string,
  options: ApiRequestOptions = {},
): Promise<T> {
  const { body, token, headers, ...init } = options;
  const requestHeaders = new Headers(headers);
  const isFormData =
    typeof FormData !== "undefined" && body instanceof FormData;
  const apiBaseUrl = buildBrowserApiBaseUrl();

  if (body !== undefined && !isFormData) {
    requestHeaders.set("Content-Type", "application/json");
  }
  if (token) {
    requestHeaders.set("Authorization", `Bearer ${token}`);
  }

  let response: Response;

  try {
    response = await fetch(`${apiBaseUrl}${path}`, {
      ...init,
      headers: requestHeaders,
      body:
        body === undefined
          ? undefined
          : isFormData
            ? (body as FormData)
            : JSON.stringify(body),
      cache: "no-store",
    });
  } catch {
    throw new ApiError(
      `Unable to reach the backend at ${apiBaseUrl}. Check that the API is running and that this page is using the correct host.`,
      0,
    );
  }

  const contentType = response.headers.get("content-type") ?? "";
  const data = contentType.includes("application/json")
    ? await response.json()
    : null;

  if (!response.ok) {
    const detail =
      typeof data?.detail === "string"
        ? data.detail
        : typeof data?.message === "string"
          ? data.message
          : "Request failed.";
    throw new ApiError(detail, response.status);
  }

  return data as T;
}

function readFilenameFromContentDisposition(headerValue: string | null) {
  if (!headerValue) {
    return null;
  }

  const utf8Match = headerValue.match(/filename\*=UTF-8''([^;]+)/i);
  if (utf8Match?.[1]) {
    return decodeURIComponent(utf8Match[1]);
  }

  const plainMatch = headerValue.match(/filename=\"?([^\";]+)\"?/i);
  return plainMatch?.[1] ?? null;
}

export function getApiBaseUrl() {
  return buildBrowserApiBaseUrl();
}

export function createDeviceDetailStream(deviceId: number, token: string) {
  return new WebSocket(
    buildWebSocketUrl(`/realtime/devices/${deviceId}`, { token }),
  );
}

export function createWorkspaceStream(token: string) {
  return new WebSocket(buildWebSocketUrl("/realtime/workspace", { token }));
}

export function getPermissionFlags(user: User | null): PermissionFlags {
  if (user?.role === "admin") {
    return {
      can_view_devices: true,
      can_edit_devices: true,
      can_remote_control: true,
      can_batch_operation: true,
      can_view_alerts: true,
      can_view_logs: true,
      can_manage_users: true,
    };
  }

  return (
    user?.permissions ?? {
      can_view_devices: false,
      can_edit_devices: false,
      can_remote_control: false,
      can_batch_operation: false,
      can_view_alerts: false,
      can_view_logs: false,
      can_manage_users: false,
    }
  );
}

export async function login(username: string, password: string) {
  return apiRequest<LoginResponse>("/auth/login", {
    method: "POST",
    body: { username, password },
  });
}

export async function getCurrentUser(token: string) {
  return apiRequest<User>("/auth/me", { token });
}

export async function listUsers(token: string) {
  return apiRequest<User[]>("/users", { token });
}

export async function createUser(token: string, payload: CreateUserPayload) {
  return apiRequest<User>("/users", {
    method: "POST",
    token,
    body: payload,
  });
}

export async function updateUserPermissions(
  token: string,
  userId: number,
  permissions: PermissionFlags,
) {
  return apiRequest<User>(`/users/${userId}/permissions`, {
    method: "PUT",
    token,
    body: permissions,
  });
}

export async function updateUser(
  token: string,
  userId: number,
  payload: UpdateUserPayload,
) {
  return apiRequest<User>(`/users/${userId}`, {
    method: "PUT",
    token,
    body: payload,
  });
}

export async function updateUserStatus(
  token: string,
  userId: number,
  isActive: boolean,
) {
  return apiRequest<User>(`/users/${userId}/status`, {
    method: "PATCH",
    token,
    body: { is_active: isActive },
  });
}

export async function listMonitoredDevices(token: string) {
  return apiRequest<MonitoredDevice[]>("/monitoring/devices", { token });
}

export async function createDevice(
  token: string,
  payload: CreateDevicePayload,
) {
  return apiRequest<Device>("/devices", {
    method: "POST",
    token,
    body: payload,
  });
}

export async function getDeviceDetail(token: string, deviceId: number) {
  return apiRequest<DeviceDetail>(`/devices/${deviceId}`, { token });
}

export async function updateDevice(
  token: string,
  deviceId: number,
  payload: UpdateDevicePayload,
) {
  return apiRequest<Device>(`/devices/${deviceId}`, {
    method: "PUT",
    token,
    body: payload,
  });
}

export async function updateBatchDeviceTags(
  token: string,
  deviceIds: number[],
  mode: BatchDeviceTagsUpdateMode,
  tags: string[],
) {
  return apiRequest<BatchDeviceTagsResponse>("/devices/batch/tags", {
    method: "PUT",
    token,
    body: { device_ids: deviceIds, mode, tags },
  });
}

export async function deleteDevice(token: string, deviceId: number) {
  return apiRequest<{ message: string }>(`/devices/${deviceId}`, {
    method: "DELETE",
    token,
  });
}

export async function rotateDeviceAgentToken(token: string, deviceId: number) {
  return apiRequest<DeviceAgentTokenResponse>(
    `/devices/${deviceId}/agent-token`,
    {
      method: "POST",
      token,
    },
  );
}

export async function importDevices(
  token: string,
  file: File,
  options: { updateExisting: boolean; generateAgentTokens: boolean },
) {
  const formData = new FormData();
  formData.set("file", file);
  formData.set("update_existing", String(options.updateExisting));
  formData.set("generate_agent_tokens", String(options.generateAgentTokens));

  return apiRequest<DeviceImportResponse>("/devices/import", {
    method: "POST",
    token,
    body: formData,
  });
}

export async function downloadDeviceExportCsv(token: string) {
  const apiBaseUrl = buildBrowserApiBaseUrl();
  const response = await fetch(`${apiBaseUrl}/devices/export`, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${token}`,
    },
    cache: "no-store",
  });

  if (!response.ok) {
    let detail = "Request failed.";
    try {
      const data = await response.json();
      detail =
        typeof data?.detail === "string"
          ? data.detail
          : typeof data?.message === "string"
            ? data.message
            : detail;
    } catch {
      // Ignore JSON parse errors for file responses.
    }
    throw new ApiError(detail, response.status);
  }

  return {
    blob: await response.blob(),
    filename:
      readFilenameFromContentDisposition(
        response.headers.get("content-disposition"),
      ) ?? "devices-export.csv",
  };
}

export async function getTelegramSettings(token: string) {
  return apiRequest<TelegramSettings>("/settings/telegram", { token });
}

export async function getAlertSettings(token: string) {
  return apiRequest<AlertSettings>("/settings/alerts", { token });
}

export async function getAgentEnrollmentSettings(token: string) {
  return apiRequest<AgentEnrollmentSettings>("/settings/agent-enrollment", {
    token,
  });
}

export async function getAgentEnrollmentInstaller(token: string) {
  return apiRequest<AgentEnrollmentInstaller>(
    "/settings/agent-enrollment/installer",
    {
      token,
    },
  );
}

export async function updateTelegramSettings(
  token: string,
  payload: TelegramSettings,
) {
  return apiRequest<TelegramSettings>("/settings/telegram", {
    method: "PUT",
    token,
    body: payload,
  });
}

export async function updateAlertSettings(
  token: string,
  payload: AlertSettings,
) {
  return apiRequest<AlertSettings>("/settings/alerts", {
    method: "PUT",
    token,
    body: payload,
  });
}

export async function updateAgentEnrollmentSettings(
  token: string,
  payload: { enabled: boolean },
) {
  return apiRequest<AgentEnrollmentSettings>("/settings/agent-enrollment", {
    method: "PUT",
    token,
    body: payload,
  });
}

export async function sendTelegramTestReport(token: string) {
  return apiRequest<{ message: string }>("/settings/telegram/test", {
    method: "POST",
    token,
  });
}

export async function rotateAgentEnrollmentToken(token: string) {
  return apiRequest<AgentEnrollmentTokenResponse>(
    "/settings/agent-enrollment/rotate",
    {
      method: "POST",
      token,
    },
  );
}

export async function clearAgentEnrollmentToken(token: string) {
  return apiRequest<{ message: string }>("/settings/agent-enrollment/token", {
    method: "DELETE",
    token,
  });
}

export async function listAlerts(token: string, status?: string) {
  return apiRequest<Alert[]>(`/alerts${buildQuery({ status })}`, { token });
}

export async function resolveAlert(token: string, alertId: number) {
  return apiRequest<Alert>(`/alerts/${alertId}/resolve`, {
    method: "PATCH",
    token,
  });
}

export async function listLogs(token: string, limit = 25) {
  return apiRequest<OperationLog[]>(`/logs${buildQuery({ limit })}`, { token });
}

export async function restartDevice(token: string, deviceId: number) {
  return apiRequest<RemoteActionResponse>(
    `/remote/devices/${deviceId}/restart`,
    {
      method: "POST",
      token,
    },
  );
}

export async function shutdownDevice(token: string, deviceId: number) {
  return apiRequest<RemoteActionResponse>(
    `/remote/devices/${deviceId}/shutdown`,
    {
      method: "POST",
      token,
    },
  );
}

export async function uninstallDeviceAgent(token: string, deviceId: number) {
  return apiRequest<RemoteActionResponse>(
    `/remote/devices/${deviceId}/uninstall`,
    {
      method: "POST",
      token,
    },
  );
}

export async function killDeviceProcess(
  token: string,
  deviceId: number,
  pid: number,
  processName?: string,
) {
  return apiRequest<RemoteActionResponse>(
    `/remote/devices/${deviceId}/processes/${pid}/kill`,
    {
      method: "POST",
      token,
      body: { process_name: processName || null },
    },
  );
}

export async function startDeviceLiveMode(
  token: string,
  deviceId: number,
  heartbeatInterval = 3,
) {
  return apiRequest<RemoteActionResponse>(
    `/remote/devices/${deviceId}/live/start`,
    {
      method: "POST",
      token,
      body: { heartbeat_interval: heartbeatInterval },
    },
  );
}

export async function stopDeviceLiveMode(token: string, deviceId: number) {
  return apiRequest<RemoteActionResponse>(
    `/remote/devices/${deviceId}/live/stop`,
    {
      method: "POST",
      token,
    },
  );
}

export async function batchRestartDevices(token: string, deviceIds: number[]) {
  return apiRequest<RemoteActionResponse>("/remote/devices/batch/restart", {
    method: "POST",
    token,
    body: { device_ids: deviceIds },
  });
}

export async function batchShutdownDevices(token: string, deviceIds: number[]) {
  return apiRequest<RemoteActionResponse>("/remote/devices/batch/shutdown", {
    method: "POST",
    token,
    body: { device_ids: deviceIds },
  });
}

export interface IpmiResponse {
  ok: boolean;
  action: string;
  output: string;
}

export type IpmiPowerAction = "status" | "on" | "off" | "cycle" | "reset";

export async function getIpmiStatus(token: string, deviceId: number) {
  return apiRequest<IpmiResponse>(`/ipmi/devices/${deviceId}/status`, { token });
}

export async function sendIpmiPowerAction(token: string, deviceId: number, action: IpmiPowerAction) {
  return apiRequest<IpmiResponse>(`/ipmi/devices/${deviceId}/power`, {
    method: "POST",
    token,
    body: { action },
  });
}

export type IpmiBatchAction = "on" | "off" | "cycle" | "reset";

export interface IpmiBatchResult {
  device_id: number;
  device_name: string;
  ok: boolean;
  output: string;
}

export interface IpmiBatchResponse {
  action: string;
  results: IpmiBatchResult[];
}

export async function sendIpmiBatchPowerAction(token: string, deviceIds: number[], action: IpmiBatchAction) {
  return apiRequest<IpmiBatchResponse>(`/ipmi/batch-power`, {
    method: "POST",
    token,
    body: { device_ids: deviceIds, action },
  });
}
