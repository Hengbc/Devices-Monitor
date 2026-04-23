export type AppLanguage = "en" | "cn" | "vn";

export const LANGUAGE_STORAGE_KEY = "device-monitor-language";

export const languageOptions: Array<{
  value: AppLanguage;
  code: "EN" | "CN" | "VN";
  htmlLang: string;
}> = [
  { value: "en", code: "EN", htmlLang: "en" },
  { value: "cn", code: "CN", htmlLang: "zh-CN" },
  { value: "vn", code: "VN", htmlLang: "vi-VN" },
];

export const localeByLanguage: Record<AppLanguage, string> = {
  en: "en-US",
  cn: "zh-CN",
  vn: "vi-VN",
};

const CN: Record<string, string> = {
  Theme: "\u4e3b\u9898",
  Language: "\u8bed\u8a00",
  Light: "\u4eae\u8272",
  Dark: "\u6697\u8272",
  "Device Monitor": "\u8bbe\u5907\u76d1\u63a7",
  Operations: "\u64cd\u4f5c",
  Overview: "\u603b\u89c8",
  Users: "\u7528\u6237",
  Devices: "\u8bbe\u5907",
  Alerts: "\u544a\u8b66",
  Logs: "\u65e5\u5fd7",
  Settings: "\u8bbe\u7f6e",
  Refresh: "\u5237\u65b0",
  "Refreshing...": "\u6b63\u5728\u5237\u65b0...",
  "Refresh data": "\u5237\u65b0\u6570\u636e",
  "Sign out": "\u9000\u51fa\u767b\u5f55",
  Admin: "\u7ba1\u7406\u5458",
  Client: "\u5ba2\u6237\u7aef",
  "Admin workspace": "\u7ba1\u7406\u5458\u5de5\u4f5c\u533a",
  "Client workspace": "\u5ba2\u6237\u7aef\u5de5\u4f5c\u533a",
  Administrator: "\u7ba1\u7406\u5458",
  "Admin Overview": "\u7ba1\u7406\u603b\u89c8",
  "Live status across users, devices, alerts, and activity.":
    "\u7528\u6237\u3001\u8bbe\u5907\u3001\u544a\u8b66\u548c\u6d3b\u52a8\u7684\u5b9e\u65f6\u72b6\u6001\u3002",
  "User Management": "\u7528\u6237\u7ba1\u7406",
  "Create accounts, assign roles, and update permissions.":
    "\u521b\u5efa\u8d26\u53f7\u3001\u5206\u914d\u89d2\u8272\u5e76\u66f4\u65b0\u6743\u9650\u3002",
  "Device Management": "\u8bbe\u5907\u7ba1\u7406",
  "Register hardware and perform quick remote actions.":
    "\u6ce8\u518c\u786c\u4ef6\u5e76\u6267\u884c\u5feb\u901f\u8fdc\u7a0b\u64cd\u4f5c\u3002",
  "Track open issues and resolve them after remediation.":
    "\u8ddf\u8e2a\u672a\u5904\u7406\u95ee\u9898\uff0c\u5e76\u5728\u5904\u7406\u540e\u5c06\u5176\u89e3\u51b3\u3002",
  "Operation Logs": "\u64cd\u4f5c\u65e5\u5fd7",
  "Review recent backend events and admin activity.":
    "\u67e5\u770b\u6700\u8fd1\u7684\u540e\u7aef\u4e8b\u4ef6\u548c\u7ba1\u7406\u6d3b\u52a8\u3002",
  "Reference backend details and admin access summary.":
    "\u53c2\u8003\u540e\u7aef\u8be6\u60c5\u548c\u7ba1\u7406\u8bbf\u95ee\u6458\u8981\u3002",
  "Opening your workspace":
    "\u6b63\u5728\u6253\u5f00\u4f60\u7684\u5de5\u4f5c\u533a",
  "Checking your session and sending you to the right dashboard.":
    "\u6b63\u5728\u68c0\u67e5\u4f1a\u8bdd\u5e76\u8df3\u8f6c\u5230\u6b63\u786e\u7684\u4eea\u8868\u677f\u3002",
  "Preparing sign in": "\u6b63\u5728\u51c6\u5907\u767b\u5f55",
  "Restoring your session and loading the authentication screen.":
    "\u6b63\u5728\u6062\u590d\u4f1a\u8bdd\u5e76\u52a0\u8f7d\u8eab\u4efd\u9a8c\u8bc1\u754c\u9762\u3002",
  "Opening admin workspace":
    "\u6b63\u5728\u6253\u5f00\u7ba1\u7406\u5458\u5de5\u4f5c\u533a",
  "Checking your session and loading the admin dashboard.":
    "\u6b63\u5728\u68c0\u67e5\u4f1a\u8bdd\u5e76\u52a0\u8f7d\u7ba1\u7406\u5458\u4eea\u8868\u677f\u3002",
  "Opening client workspace":
    "\u6b63\u5728\u6253\u5f00\u5ba2\u6237\u7aef\u5de5\u4f5c\u533a",
  "Loading device visibility and your permission-based tools.":
    "\u6b63\u5728\u52a0\u8f7d\u8bbe\u5907\u53ef\u89c1\u6027\u548c\u57fa\u4e8e\u6743\u9650\u7684\u5de5\u5177\u3002",
  "One project, one login, separate admin and client workspaces.":
    "\u4e00\u4e2a\u9879\u76ee\uff0c\u4e00\u6b21\u767b\u5f55\uff0c\u5206\u79bb\u7684\u7ba1\u7406\u7aef\u4e0e\u5ba2\u6237\u7aef\u5de5\u4f5c\u533a\u3002",
  "This frontend now talks directly to your FastAPI backend for authentication, device monitoring, user access control, alerts, and activity logs.":
    "\u8be5\u524d\u7aef\u73b0\u5728\u53ef\u76f4\u63a5\u8fde\u63a5\u4f60\u7684 FastAPI \u540e\u7aef\uff0c\u7528\u4e8e\u8ba4\u8bc1\u3001\u8bbe\u5907\u76d1\u63a7\u3001\u7528\u6237\u8bbf\u95ee\u63a7\u5236\u3001\u544a\u8b66\u548c\u6d3b\u52a8\u65e5\u5fd7\u3002",
  "Admin ready": "\u7ba1\u7406\u7aef\u5df2\u5c31\u7eea",
  "Create users, assign permissions, add devices, resolve alerts, and review logs.":
    "\u521b\u5efa\u7528\u6237\u3001\u5206\u914d\u6743\u9650\u3001\u6dfb\u52a0\u8bbe\u5907\u3001\u5904\u7406\u544a\u8b66\u5e76\u67e5\u770b\u65e5\u5fd7\u3002",
  "Client ready": "\u5ba2\u6237\u7aef\u5df2\u5c31\u7eea",
  "Give regular users a focused monitoring page with only the permissions they need.":
    "\u4e3a\u666e\u901a\u7528\u6237\u63d0\u4f9b\u4ec5\u542b\u6240\u9700\u6743\u9650\u7684\u4e13\u6ce8\u76d1\u63a7\u9875\u9762\u3002",
  "Sign in": "\u767b\u5f55",
  "Enter your username and password to continue.":
    "\u8f93\u5165\u7528\u6237\u540d\u548c\u5bc6\u7801\u4ee5\u7ee7\u7eed\u3002",
  Username: "\u7528\u6237\u540d",
  Password: "\u5bc6\u7801",
  "Signing in...": "\u6b63\u5728\u767b\u5f55...",
  "Continue to dashboard": "\u8fdb\u5165\u4eea\u8868\u677f",
  "Unable to sign in.": "\u65e0\u6cd5\u767b\u5f55\u3002",
  "Admin Console": "\u7ba1\u7406\u63a7\u5236\u53f0",
  "Client Workspace": "\u5ba2\u6237\u7aef\u5de5\u4f5c\u533a",
  "Review devices, follow alerts, and use only the actions your account is allowed to access.":
    "\u67e5\u770b\u8bbe\u5907\u3001\u8ddf\u8e2a\u544a\u8b66\uff0c\u5e76\u4ec5\u4f7f\u7528\u4f60\u8d26\u53f7\u88ab\u5141\u8bb8\u7684\u64cd\u4f5c\u3002",
  "Visible Devices": "\u53ef\u89c1\u8bbe\u5907",
  "Devices you can monitor": "\u4f60\u53ef\u4ee5\u76d1\u63a7\u7684\u8bbe\u5907",
  "Online Now": "\u5f53\u524d\u5728\u7ebf",
  "Currently reporting healthy heartbeats":
    "\u5f53\u524d\u6b63\u5728\u4e0a\u62a5\u6b63\u5e38\u5fc3\u8df3",
  "Open Alerts": "\u672a\u89e3\u51b3\u544a\u8b66",
  "Unresolved issues in your view":
    "\u4f60\u5f53\u524d\u89c6\u56fe\u4e2d\u7684\u672a\u89e3\u51b3\u95ee\u9898",
  "Log Access": "\u65e5\u5fd7\u8bbf\u95ee",
  "Recent backend events if permitted":
    "\u5982\u679c\u5141\u8bb8\uff0c\u5219\u663e\u793a\u6700\u8fd1\u7684\u540e\u7aef\u4e8b\u4ef6",
  Off: "\u5173\u95ed",
  "Your permissions": "\u4f60\u7684\u6743\u9650",
  "These controls come directly from your backend role and permission flags.":
    "\u8fd9\u4e9b\u63a7\u5236\u9879\u76f4\u63a5\u6765\u81ea\u4f60\u540e\u7aef\u7684\u89d2\u8272\u548c\u6743\u9650\u6807\u8bb0\u3002",
  "No permissions were assigned to this account yet.":
    "\u8be5\u8d26\u53f7\u5c1a\u672a\u5206\u914d\u4efb\u4f55\u6743\u9650\u3002",
  "Live status, recent heartbeat data, and optional remote controls.":
    "\u5b9e\u65f6\u72b6\u6001\u3001\u6700\u8fd1\u7684\u5fc3\u8df3\u6570\u636e\u548c\u53ef\u9009\u7684\u8fdc\u7a0b\u63a7\u5236\u3002",
  "Your account cannot view device data right now.":
    "\u4f60\u7684\u8d26\u53f7\u5f53\u524d\u65e0\u6cd5\u67e5\u770b\u8bbe\u5907\u6570\u636e\u3002",
  "No devices are available in your current view.":
    "\u4f60\u5f53\u524d\u89c6\u56fe\u4e2d\u6ca1\u6709\u53ef\u7528\u8bbe\u5907\u3002",
  "CPU usage": "CPU \u4f7f\u7528\u7387",
  "Memory usage": "\u5185\u5b58\u4f7f\u7528\u7387",
  "Disk usage": "\u78c1\u76d8\u4f7f\u7528\u7387",
  "Last heartbeat: {time}": "\u6700\u540e\u5fc3\u8df3\uff1a{time}",
  Restart: "\u91cd\u542f",
  Shutdown: "\u5173\u673a",
  Remove: "\u79fb\u9664",
  "Remove agent": "\u79fb\u9664\u4ee3\u7406",
  "Only shown when your permissions allow alert visibility.":
    "\u4ec5\u5728\u4f60\u7684\u6743\u9650\u5141\u8bb8\u67e5\u770b\u544a\u8b66\u65f6\u663e\u793a\u3002",
  "Your account cannot view alerts.":
    "\u4f60\u7684\u8d26\u53f7\u65e0\u6cd5\u67e5\u770b\u544a\u8b66\u3002",
  "No open alerts are visible for this account.":
    "\u8be5\u8d26\u53f7\u5f53\u524d\u6ca1\u6709\u53ef\u89c1\u7684\u672a\u89e3\u51b3\u544a\u8b66\u3002",
  "Recent logs": "\u6700\u8fd1\u65e5\u5fd7",
  "Visible because this account includes log access.":
    "\u7531\u4e8e\u8be5\u8d26\u53f7\u5177\u5907\u65e5\u5fd7\u8bbf\u95ee\u6743\u9650\uff0c\u6240\u4ee5\u53ef\u89c1\u3002",
  Time: "\u65f6\u95f4",
  User: "\u7528\u6237",
  Action: "\u64cd\u4f5c",
  Result: "\u7ed3\u679c",
  Message: "\u6d88\u606f",
  System: "\u7cfb\u7edf",
  "View devices": "\u67e5\u770b\u8bbe\u5907",
  "Edit devices": "\u7f16\u8f91\u8bbe\u5907",
  "Remote control": "\u8fdc\u7a0b\u63a7\u5236",
  "Batch actions": "\u6279\u91cf\u64cd\u4f5c",
  "View alerts": "\u67e5\u770b\u544a\u8b66",
  "View logs": "\u67e5\u770b\u65e5\u5fd7",
  "Manage users": "\u7ba1\u7406\u7528\u6237",
  "{count} inactive accounts": "{count} \u4e2a\u672a\u542f\u7528\u8d26\u53f7",
  "{count} online right now": "\u5f53\u524d\u5728\u7ebf {count} \u53f0",
  "Issues currently needing admin review":
    "\u5f53\u524d\u9700\u8981\u7ba1\u7406\u5458\u5904\u7406\u7684\u95ee\u9898",
  "Recent Logs": "\u6700\u8fd1\u65e5\u5fd7",
  "Latest backend operations recorded":
    "\u6700\u8fd1\u8bb0\u5f55\u7684\u540e\u7aef\u64cd\u4f5c",
  "Devices needing attention": "\u9700\u8981\u5173\u6ce8\u7684\u8bbe\u5907",
  "Offline systems and devices nearing critical utilization.":
    "\u79bb\u7ebf\u7cfb\u7edf\u4ee5\u53ca\u63a5\u8fd1\u4e34\u754c\u4f7f\u7528\u7387\u7684\u8bbe\u5907\u3002",
  "No IP": "\u65e0 IP",
  "Last heartbeat": "\u6700\u540e\u5fc3\u8df3",
  CPU: "CPU",
  Memory: "\u5185\u5b58",
  Disk: "\u78c1\u76d8",
  "No critical device conditions are visible right now.":
    "\u5f53\u524d\u6ca1\u6709\u4e25\u91cd\u7684\u8bbe\u5907\u72b6\u6001\u3002",
  "Latest alerts": "\u6700\u65b0\u544a\u8b66",
  "Newest items reported by monitoring.":
    "\u76d1\u63a7\u7cfb\u7edf\u4e0a\u62a5\u7684\u6700\u65b0\u9879\u76ee\u3002",
  "No alerts are open right now.":
    "\u5f53\u524d\u6ca1\u6709\u672a\u89e3\u51b3\u544a\u8b66\u3002",
  "Recent backend activity": "\u6700\u8fd1\u540e\u7aef\u6d3b\u52a8",
  "Helpful for tracking logins and admin changes.":
    "\u6709\u52a9\u4e8e\u8ddf\u8e2a\u767b\u5f55\u548c\u7ba1\u7406\u53d8\u66f4\u3002",
  "No logs recorded yet.": "\u5c1a\u65e0\u65e5\u5fd7\u8bb0\u5f55\u3002",
  "Create user": "\u521b\u5efa\u7528\u6237",
  "Add admin or client accounts with the right starting permissions.":
    "\u6dfb\u52a0\u7ba1\u7406\u7aef\u6216\u5ba2\u6237\u7aef\u8d26\u53f7\uff0c\u5e76\u8bbe\u7f6e\u5408\u9002\u7684\u521d\u59cb\u6743\u9650\u3002",
  "Full name": "\u59d3\u540d",
  Role: "\u89d2\u8272",
  "Client user": "\u5ba2\u6237\u7aef\u7528\u6237",
  "Admin accounts automatically receive full access.":
    "\u7ba1\u7406\u5458\u8d26\u53f7\u5c06\u81ea\u52a8\u83b7\u5f97\u5168\u90e8\u6743\u9650\u3002",
  "Creating user...": "\u6b63\u5728\u521b\u5efa\u7528\u6237...",
  "Team members": "\u56e2\u961f\u6210\u5458",
  "Review account status and select a user for permission editing.":
    "\u67e5\u770b\u8d26\u53f7\u72b6\u6001\u5e76\u9009\u62e9\u7528\u6237\u8fdb\u884c\u6743\u9650\u7f16\u8f91\u3002",
  Status: "\u72b6\u6001",
  Permissions: "\u6743\u9650",
  Actions: "\u64cd\u4f5c",
  "Full access": "\u5168\u90e8\u6743\u9650",
  "No permissions": "\u65e0\u6743\u9650",
  Select: "\u9009\u62e9",
  "Saving...": "\u6b63\u5728\u4fdd\u5b58...",
  Deactivate: "\u505c\u7528",
  Activate: "\u542f\u7528",
  "No users found.": "\u672a\u627e\u5230\u7528\u6237\u3002",
  "Selected user access": "\u5df2\u9009\u7528\u6237\u6743\u9650",
  "Adjust permissions for the selected client user.":
    "\u8c03\u6574\u5df2\u9009\u5ba2\u6237\u7aef\u7528\u6237\u7684\u6743\u9650\u3002",
  "Admin users already include every permission.":
    "\u7ba1\u7406\u5458\u7528\u6237\u5df2\u7ecf\u62e5\u6709\u6240\u6709\u6743\u9650\u3002",
  "Saving permissions...": "\u6b63\u5728\u4fdd\u5b58\u6743\u9650...",
  "Save permissions": "\u4fdd\u5b58\u6743\u9650",
  "Select a user from the table to edit permissions.":
    "\u8bf7\u4ece\u8868\u683c\u4e2d\u9009\u62e9\u7528\u6237\u4ee5\u7f16\u8f91\u6743\u9650\u3002",
  "Register device": "\u6ce8\u518c\u8bbe\u5907",
  "Add a device so heartbeats, monitoring, and remote actions can target it.":
    "\u6dfb\u52a0\u8bbe\u5907\u540e\uff0c\u5fc3\u8df3\u3001\u76d1\u63a7\u548c\u8fdc\u7a0b\u64cd\u4f5c\u624d\u80fd\u4f5c\u7528\u4e8e\u5b83\u3002",
  "Device name": "\u8bbe\u5907\u540d\u79f0",
  "Device type": "\u8bbe\u5907\u7c7b\u578b",
  Model: "\u578b\u53f7",
  "IP address": "IP \u5730\u5740",
  "Server room": "\u673a\u623f",
  Remarks: "\u5907\u6ce8",
  "Adding device...": "\u6b63\u5728\u6dfb\u52a0\u8bbe\u5907...",
  "Add device": "\u6dfb\u52a0\u8bbe\u5907",
  "Managed devices": "\u5df2\u7ba1\u7406\u8bbe\u5907",
  "Review live status, recent heartbeat metrics, and quick actions.":
    "\u67e5\u770b\u5b9e\u65f6\u72b6\u6001\u3001\u6700\u8fd1\u7684\u5fc3\u8df3\u6307\u6807\u548c\u5feb\u6377\u64cd\u4f5c\u3002",
  Device: "\u8bbe\u5907",
  Heartbeat: "\u5fc3\u8df3",
  "No IP address": "\u65e0 IP \u5730\u5740",
  Delete: "\u5220\u9664",
  "No devices have been added yet.":
    "\u5c1a\u672a\u6dfb\u52a0\u4efb\u4f55\u8bbe\u5907\u3002",
  "Resolve alert records after the underlying issue has been handled.":
    "\u5728\u5e95\u5c42\u95ee\u9898\u5904\u7406\u5b8c\u6210\u540e\u89e3\u51b3\u544a\u8b66\u8bb0\u5f55\u3002",
  ID: "ID",
  Type: "\u7c7b\u578b",
  Severity: "\u4e25\u91cd\u7a0b\u5ea6",
  Created: "\u521b\u5efa\u65f6\u95f4",
  Resolved: "\u5df2\u89e3\u51b3",
  "Resolving...": "\u6b63\u5728\u89e3\u51b3...",
  Resolve: "\u89e3\u51b3",
  "No alerts are available right now.":
    "\u5f53\u524d\u6ca1\u6709\u53ef\u7528\u544a\u8b66\u3002",
  "Recent login activity and backend operations recorded by the API.":
    "API \u8bb0\u5f55\u7684\u6700\u8fd1\u767b\u5f55\u6d3b\u52a8\u548c\u540e\u7aef\u64cd\u4f5c\u3002",
  Target: "\u76ee\u6807",
  "No log entries recorded yet.": "\u5c1a\u65e0\u65e5\u5fd7\u6761\u76ee\u3002",
  "Admin session": "\u7ba1\u7406\u5458\u4f1a\u8bdd",
  "Current authenticated admin details and effective access.":
    "\u5f53\u524d\u5df2\u9a8c\u8bc1\u7684\u7ba1\u7406\u5458\u4fe1\u606f\u548c\u751f\u6548\u6743\u9650\u3002",
  "Admin accounts automatically have full permissions in this system.":
    "\u7ba1\u7406\u5458\u8d26\u53f7\u5728\u6b64\u7cfb\u7edf\u4e2d\u81ea\u52a8\u62e5\u6709\u5168\u90e8\u6743\u9650\u3002",
  "Backend reference": "\u540e\u7aef\u53c2\u8003",
  "Useful local information for development and testing.":
    "\u5bf9\u5f00\u53d1\u548c\u6d4b\u8bd5\u6709\u5e2e\u52a9\u7684\u672c\u5730\u4fe1\u606f\u3002",
  "API base URL": "API \u57fa\u7840 URL",
  "Available sections": "\u53ef\u7528\u5206\u533a",
  "Current inventory": "\u5f53\u524d\u7edf\u8ba1",
  success: "\u6210\u529f",
  active: "\u542f\u7528",
  inactive: "\u505c\u7528",
  online: "\u5728\u7ebf",
  offline: "\u79bb\u7ebf",
  open: "\u672a\u89e3\u51b3",
  resolved: "\u5df2\u89e3\u51b3",
  critical: "\u4e25\u91cd",
  high: "\u9ad8",
  "Send a shutdown request for this device?":
    "\u8981\u5411\u6b64\u8bbe\u5907\u53d1\u9001\u5173\u673a\u8bf7\u6c42\u5417\uff1f",
  "Delete this device from the admin inventory?":
    "\u8981\u4ece\u7ba1\u7406\u5458\u8bbe\u5907\u6e05\u5355\u4e2d\u5220\u9664\u6b64\u8bbe\u5907\u5417\uff1f",
  "Remove this device from monitoring and uninstall the agent from the computer?":
    "\u8981\u4ece\u76d1\u63a7\u4e2d\u79fb\u9664\u6b64\u8bbe\u5907\uff0c\u5e76\u540c\u65f6\u5378\u8f7d\u7535\u8111\u4e0a\u7684\u4ee3\u7406\u5417\uff1f",
  "Delete this device from the dashboard only? The agent will not be removed remotely.":
    "\u53ea\u4ece\u4eea\u8868\u677f\u5220\u9664\u6b64\u8bbe\u5907\u5417\uff1f\u4ee3\u7406\u4e0d\u4f1a\u88ab\u8fdc\u7a0b\u79fb\u9664\u3002",
  "Created {username}.": "\u5df2\u521b\u5efa {username}\u3002",
  "Admin users already have full access.":
    "\u7ba1\u7406\u5458\u7528\u6237\u5df2\u7ecf\u62e5\u6709\u5b8c\u6574\u8bbf\u95ee\u6743\u9650\u3002",
  "Updated permissions for {username}.":
    "\u5df2\u66f4\u65b0 {username} \u7684\u6743\u9650\u3002",
  "{username} is now {status}.": "{username} \u73b0\u5728\u4e3a {status}\u3002",
  "Device added successfully.": "\u8bbe\u5907\u6dfb\u52a0\u6210\u529f\u3002",
  "Device added and install script is ready.":
    "\u8bbe\u5907\u5df2\u6dfb\u52a0\uff0c\u5b89\u88c5\u811a\u672c\u5df2\u51c6\u5907\u597d\u3002",
  "Device added, but the install script could not be generated.":
    "\u8bbe\u5907\u5df2\u6dfb\u52a0\uff0c\u4f46\u65e0\u6cd5\u751f\u6210\u5b89\u88c5\u811a\u672c\u3002",
  "Resolved alert #{id}.": "\u5df2\u89e3\u51b3\u544a\u8b66 #{id}\u3002",
  "Device {action} action completed.":
    "\u8bbe\u5907 {action} \u64cd\u4f5c\u5df2\u5b8c\u6210\u3002",
  "Device {action} request sent.":
    "\u5df2\u53d1\u9001\u8bbe\u5907 {action} \u8bf7\u6c42\u3002",
  "Agent removal was queued. This device will disappear after the uninstall finishes.":
    "\u5df2\u52a0\u5165\u4ee3\u7406\u79fb\u9664\u961f\u5217\u3002\u5378\u8f7d\u5b8c\u6210\u540e\uff0c\u6b64\u8bbe\u5907\u4f1a\u4ece\u5217\u8868\u4e2d\u6d88\u5931\u3002",
  "Device removed from the dashboard only. The agent was not removed remotely.":
    "\u6b64\u8bbe\u5907\u4ec5\u4ece\u4eea\u8868\u677f\u4e2d\u5220\u9664\u3002\u4ee3\u7406\u672a\u88ab\u8fdc\u7a0b\u79fb\u9664\u3002",
  "The device must be online before the agent can be removed remotely.":
    "\u8bbe\u5907\u5fc5\u987b\u5728\u7ebf\uff0c\u624d\u80fd\u8fdc\u7a0b\u79fb\u9664\u4ee3\u7406\u3002",
  "Remote agent removal is only available for Linux/Ubuntu devices that reported their OS.":
    "\u53ea\u6709\u5df2\u4e0a\u62a5\u64cd\u4f5c\u7cfb\u7edf\u7684 Linux/Ubuntu \u8bbe\u5907\u624d\u652f\u6301\u8fdc\u7a0b\u79fb\u9664\u4ee3\u7406\u3002",
  "Something went wrong.": "\u53d1\u751f\u4e86\u4e00\u4e9b\u95ee\u9898\u3002",
  "See device lists and monitoring metrics.":
    "\u67e5\u770b\u8bbe\u5907\u5217\u8868\u548c\u76d1\u63a7\u6307\u6807\u3002",
  "Create and update device records.":
    "\u521b\u5efa\u548c\u66f4\u65b0\u8bbe\u5907\u8bb0\u5f55\u3002",
  "Send restart and shutdown requests.":
    "\u53d1\u9001\u91cd\u542f\u548c\u5173\u673a\u8bf7\u6c42\u3002",
  "Run remote actions on multiple devices.":
    "\u5728\u591a\u53f0\u8bbe\u5907\u4e0a\u6267\u884c\u8fdc\u7a0b\u64cd\u4f5c\u3002",
  "Read and resolve monitoring alerts.":
    "\u67e5\u770b\u5e76\u89e3\u51b3\u76d1\u63a7\u544a\u8b66\u3002",
  "Inspect backend activity history.":
    "\u68c0\u67e5\u540e\u7aef\u6d3b\u52a8\u5386\u53f2\u3002",
  "Create and administer accounts.":
    "\u521b\u5efa\u5e76\u7ba1\u7406\u8d26\u53f7\u3002",
  "N/A": "\u6682\u65e0",
  "0 disables process capture. The device agent supports up to 25 processes.":
    "0 \u4f1a\u7981\u7528\u8fdb\u7a0b\u6293\u53d6\u3002\u8bbe\u5907\u4ee3\u7406\u6700\u591a\u652f\u6301 25 \u4e2a\u8fdb\u7a0b\u3002",
  "API URL": "API \u5730\u5740",
  "Alert settings saved.": "\u544a\u8b66\u8bbe\u7f6e\u5df2\u4fdd\u5b58\u3002",
  "Alert thresholds": "\u544a\u8b66\u9608\u503c",
  "Batch import devices": "\u6279\u91cf\u5bfc\u5165\u8bbe\u5907",
  "Batch import devices, export current inventory CSV, and run batch restart or shutdown actions.":
    "\u6279\u91cf\u5bfc\u5165\u8bbe\u5907\u3001\u5bfc\u51fa\u5f53\u524d\u5e93\u5b58 CSV\uff0c\u5e76\u6267\u884c\u6279\u91cf\u91cd\u542f\u6216\u5173\u673a\u64cd\u4f5c\u3002",
  "Batch power actions": "\u6279\u91cf\u7535\u6e90\u64cd\u4f5c",
  "Batch tools": "\u6279\u91cf\u5de5\u5177",
  "Bot token": "\u673a\u5668\u4eba\u4ee4\u724c",
  "CPU info": "CPU \u4fe1\u606f",
  Cancel: "\u53d6\u6d88",
  "Captured time unavailable": "\u6293\u53d6\u65f6\u95f4\u4e0d\u53ef\u7528",
  "Captured {time}": "\u6293\u53d6\u65f6\u95f4 {time}",
  "Chat ID": "\u804a\u5929 ID",
  "Choose CSV file": "\u9009\u62e9 CSV \u6587\u4ef6",
  Clear: "\u6e05\u9664",
  "Clear selection": "\u6e05\u9664\u9009\u62e9",
  "Click Generate token first. After that, this box will show the full PowerShell env commands for this device.":
    "\u8bf7\u5148\u70b9\u51fb\u751f\u6210\u4ee4\u724c\u3002\u4e4b\u540e\u6b64\u5904\u4f1a\u663e\u793a\u8be5\u8bbe\u5907\u5b8c\u6574\u7684 PowerShell \u73af\u5883\u547d\u4ee4\u3002",
  "Connect a Telegram bot to receive alert reports and send a test message from this admin page.":
    "\u8fde\u63a5 Telegram \u673a\u5668\u4eba\u4ee5\u63a5\u6536\u544a\u8b66\u62a5\u544a\uff0c\u5e76\u4ece\u6b64\u7ba1\u7406\u9875\u53d1\u9001\u6d4b\u8bd5\u6d88\u606f\u3002",
  "Connect this device": "\u8fde\u63a5\u6b64\u8bbe\u5907",
  Connecting: "\u8fde\u63a5\u4e2d",
  Copied: "\u5df2\u590d\u5236",
  "Copy PowerShell": "\u590d\u5236 PowerShell",
  "Control when offline, CPU, memory, and disk alerts are created by the monitoring backend.":
    "\u63a7\u5236\u76d1\u63a7\u540e\u7aef\u4f55\u65f6\u521b\u5efa\u79bb\u7ebf\u3001CPU\u3001\u5185\u5b58\u548c\u78c1\u76d8\u544a\u8b66\u3002",
  "Copy these rows if you want to deploy the imported devices right away.":
    "\u5982\u679c\u4f60\u60f3\u7acb\u5373\u90e8\u7f72\u5df2\u5bfc\u5165\u7684\u8bbe\u5907\uff0c\u8bf7\u590d\u5236\u8fd9\u4e9b\u884c\u3002",
  "Create a bot with BotFather, get your bot token, then open a chat with the bot and capture the target chat ID.":
    "\u4f7f\u7528 BotFather \u521b\u5efa\u673a\u5668\u4eba\uff0c\u83b7\u53d6\u673a\u5668\u4eba\u4ee4\u724c\uff0c\u7136\u540e\u4e0e\u673a\u5668\u4eba\u6253\u5f00\u804a\u5929\u5e76\u83b7\u53d6\u76ee\u6807\u804a\u5929 ID\u3002",
  "Created {count}": "\u5df2\u521b\u5efa {count}",
  "Device ID": "\u8bbe\u5907 ID",
  "Device action completed.":
    "\u8bbe\u5907\u64cd\u4f5c\u5df2\u5b8c\u6210\u3002",
  "Device details": "\u8bbe\u5907\u8be6\u60c5",
  "Device details: {name}": "\u8bbe\u5907\u8be6\u60c5\uff1a{name}",
  "Device info": "\u8bbe\u5907\u4fe1\u606f",
  "Device token generated and copied.":
    "\u8bbe\u5907\u4ee4\u724c\u5df2\u751f\u6210\u5e76\u590d\u5236\u3002",
  "Disk info": "\u78c1\u76d8\u4fe1\u606f",
  Down: "\u4e0b\u884c",
  "Enable Telegram reporting": "\u542f\u7528 Telegram \u62a5\u544a",
  "Ending...": "\u6b63\u5728\u7ed3\u675f...",
  "End task": "\u7ed3\u675f\u4efb\u52a1",
  "End task for {name} (PID {pid})?":
    "\u8981\u7ed3\u675f {name}\uff08PID {pid}\uff09\u5417\uff1f",
  "End task: PID {pid}": "\u7ed3\u675f\u4efb\u52a1\uff1aPID {pid}",
  "End task: {name}": "\u7ed3\u675f\u4efb\u52a1\uff1a{name}",
  "End task: {name} (PID {pid})":
    "\u7ed3\u675f\u4efb\u52a1\uff1a{name}\uff08PID {pid}\uff09",
  Error: "\u9519\u8bef",
  "Errors {count}": "\u9519\u8bef {count}",
  "Example: -1001234567890": "\u793a\u4f8b\uff1a-1001234567890",
  "Example: 123456:ABCDEF": "\u793a\u4f8b\uff1a123456:ABCDEF",
  "Example: PCONE": "\u793a\u4f8b\uff1aPCONE",
  "Example: Rack 12": "\u793a\u4f8b\uff1a12 \u53f7\u673a\u67b6",
  "Example: Room A": "\u793a\u4f8b\uff1aA \u673a\u623f",
  "Fix these CSV rows and import again.":
    "\u8bf7\u4fee\u590d\u8fd9\u4e9b CSV \u884c\u540e\u91cd\u65b0\u5bfc\u5165\u3002",
  "Generate agent tokens": "\u751f\u6210\u4ee3\u7406\u4ee4\u724c",
  "Generate the token, copy the PowerShell block, paste it into the agent terminal, then run it.":
    "\u751f\u6210\u4ee4\u724c\uff0c\u590d\u5236 PowerShell \u547d\u4ee4\u5757\uff0c\u7c98\u8d34\u5230\u4ee3\u7406\u7ec8\u7aef\u540e\u8fd0\u884c\u3002",
  "Generated agent tokens": "\u5df2\u751f\u6210\u7684\u4ee3\u7406\u4ee4\u724c",
  "The device was added and the PowerShell install script is ready.":
    "\u8bbe\u5907\u5df2\u6dfb\u52a0\uff0cPowerShell \u5b89\u88c5\u811a\u672c\u5df2\u51c6\u5907\u597d\u3002",
  HTTP: "HTTP",
  "HTTP refresh is running every 3 seconds. Click start live for faster real-time updates.":
    "HTTP \u5237\u65b0\u6bcf 3 \u79d2\u8fd0\u884c\u4e00\u6b21\u3002\u70b9\u51fb\u5f00\u59cb\u5b9e\u65f6\u4ee5\u83b7\u5f97\u66f4\u5feb\u7684\u5b9e\u65f6\u66f4\u65b0\u3002",
  "HTTP refresh is running every 3 seconds while this window is open.":
    "\u5f53\u6b64\u7a97\u53e3\u6253\u5f00\u65f6\uff0cHTTP \u6bcf 3 \u79d2\u5237\u65b0\u4e00\u6b21\u3002",
  "High CPU alert (%)": "\u9ad8 CPU \u544a\u8b66 (%)",
  "High disk usage alert (%)": "\u9ad8\u78c1\u76d8\u4f7f\u7528\u544a\u8b66 (%)",
  "High memory alert (%)": "\u9ad8\u5185\u5b58\u544a\u8b66 (%)",
  "If enabled, Telegram will also receive a follow-up report when an alert is resolved.":
    "\u542f\u7528\u540e\uff0c\u5f53\u544a\u8b66\u88ab\u89e3\u51b3\u65f6\uff0cTelegram \u4e5f\u4f1a\u6536\u5230\u540e\u7eed\u62a5\u544a\u3002",
  "If the agent runs on another PC, replace localhost in DEVICE_AGENT_URL with your server IP before running the script.":
    "\u5982\u679c\u4ee3\u7406\u5728\u5176\u4ed6 PC \u4e0a\u8fd0\u884c\uff0c\u8bf7\u5728\u8fd0\u884c\u811a\u672c\u524d\u5c06 DEVICE_AGENT_URL \u4e2d\u7684 localhost \u66ff\u6362\u4e3a\u4f60\u7684\u670d\u52a1\u5668 IP\u3002",
  "Import many devices fast, or export your current inventory as a real CSV file and edit it before importing again.":
    "\u5feb\u901f\u5bfc\u5165\u591a\u4e2a\u8bbe\u5907\uff0c\u6216\u5c06\u5f53\u524d\u5e93\u5b58\u5bfc\u51fa\u4e3a\u771f\u5b9e CSV \u6587\u4ef6\uff0c\u7f16\u8f91\u540e\u518d\u5bfc\u5165\u3002",
  "Import many devices, export real inventory CSV, and run power actions from one popup.":
    "\u5728\u4e00\u4e2a\u5f39\u7a97\u4e2d\u5bfc\u5165\u591a\u4e2a\u8bbe\u5907\u3001\u5bfc\u51fa\u771f\u5b9e\u5e93\u5b58 CSV\uff0c\u5e76\u6267\u884c\u7535\u6e90\u64cd\u4f5c\u3002",
  "Import options": "\u5bfc\u5165\u9009\u9879",
  "Import row errors": "\u5bfc\u5165\u884c\u9519\u8bef",
  "Keep it simple. Add the name first, then the real machine fills in the rest.":
    "\u4fdd\u6301\u7b80\u5355\u3002\u5148\u6dfb\u52a0\u540d\u79f0\uff0c\u5176\u4f59\u4fe1\u606f\u7531\u771f\u5b9e\u8bbe\u5907\u81ea\u52a8\u8865\u5168\u3002",
  "Last import result": "\u6700\u8fd1\u4e00\u6b21\u5bfc\u5165\u7ed3\u679c",
  "Latest monitoring samples received from this device agent.":
    "\u4ece\u6b64\u8bbe\u5907\u4ee3\u7406\u63a5\u6536\u7684\u6700\u65b0\u76d1\u63a7\u6837\u672c\u3002",
  "Latest restart and shutdown requests for this device.":
    "\u8be5\u8bbe\u5907\u6700\u65b0\u7684\u91cd\u542f\u548c\u5173\u673a\u8bf7\u6c42\u3002",
  Live: "\u5b9e\u65f6",
  Linux: "Linux",
  "Live mode could not start on this agent. HTTP refresh is active again.":
    "\u6b64\u4ee3\u7406\u65e0\u6cd5\u542f\u52a8\u5b9e\u65f6\u6a21\u5f0f\u3002HTTP \u5237\u65b0\u5df2\u91cd\u65b0\u751f\u6548\u3002",
  "Live mode is active. Device detail and Task Manager refresh from fresh heartbeats.":
    "\u5b9e\u65f6\u6a21\u5f0f\u5df2\u542f\u7528\u3002\u8bbe\u5907\u8be6\u60c5\u548c\u4efb\u52a1\u7ba1\u7406\u5668\u4f1a\u6839\u636e\u6700\u65b0\u5fc3\u8df3\u5237\u65b0\u3002",
  "Live monitoring, device information, task manager, and heartbeat history for the selected device.":
    "\u6240\u9009\u8bbe\u5907\u7684\u5b9e\u65f6\u76d1\u63a7\u3001\u8bbe\u5907\u4fe1\u606f\u3001\u4efb\u52a1\u7ba1\u7406\u5668\u548c\u5fc3\u8df3\u5386\u53f2\u3002",
  "Loading device details...":
    "\u6b63\u5728\u52a0\u8f7d\u8bbe\u5907\u8be6\u60c5...",
  "MAC address": "MAC \u5730\u5740",
  "Memory info": "\u5185\u5b58\u4fe1\u606f",
  Name: "\u540d\u79f0",
  "Network down": "\u7f51\u7edc\u4e0b\u884c",
  "Network up": "\u7f51\u7edc\u4e0a\u884c",
  "No CSV file selected": "\u672a\u9009\u62e9 CSV \u6587\u4ef6",
  "No Task Manager snapshot has been received yet.":
    "\u5c1a\u672a\u6536\u5230\u4efb\u52a1\u7ba1\u7406\u5668\u5feb\u7167\u3002",
  "No command history for this device yet.":
    "\u8be5\u8bbe\u5907\u5c1a\u65e0\u547d\u4ee4\u5386\u53f2\u3002",
  "No devices match your search right now.":
    "\u5f53\u524d\u6ca1\u6709\u8bbe\u5907\u5339\u914d\u4f60\u7684\u641c\u7d22\u3002",
  "No heartbeat history has been received for this device yet.":
    "\u8be5\u8bbe\u5907\u5c1a\u672a\u6536\u5230\u5fc3\u8df3\u5386\u53f2\u3002",
  "Offline alert timeout (seconds)":
    "\u79bb\u7ebf\u544a\u8b66\u8d85\u65f6\uff08\u79d2\uff09",
  "Offline alerts are raised after the timeout expires. High CPU, memory, and disk alerts open when a heartbeat crosses these percentages.":
    "\u8d85\u65f6\u540e\u4f1a\u89e6\u53d1\u79bb\u7ebf\u544a\u8b66\u3002\u5f53\u5fc3\u8df3\u8d85\u8fc7\u8fd9\u4e9b\u767e\u5206\u6bd4\u65f6\uff0c\u4f1a\u6253\u5f00 CPU\u3001\u5185\u5b58\u548c\u78c1\u76d8\u9ad8\u4f7f\u7528\u544a\u8b66\u3002",
  "Open batch tools": "\u6253\u5f00\u6279\u91cf\u5de5\u5177",
  "Open one popup for batch import, real CSV export, and batch restart or shutdown.":
    "\u6253\u5f00\u4e00\u4e2a\u5f39\u7a97\u8fdb\u884c\u6279\u91cf\u5bfc\u5165\u3001\u771f\u5b9e CSV \u5bfc\u51fa\u4ee5\u53ca\u6279\u91cf\u91cd\u542f\u6216\u5173\u673a\u3002",
  "Open this device to load its monitoring details.":
    "\u6253\u5f00\u6b64\u8bbe\u5907\u4ee5\u52a0\u8f7d\u76d1\u63a7\u8be6\u60c5\u3002",
  "Optional note": "\u53ef\u9009\u5907\u6ce8",
  "Process snapshot limit": "\u8fdb\u7a0b\u5feb\u7167\u6570\u91cf\u9650\u5236",
  Processes: "\u8fdb\u7a0b",
  RAM: "RAM",
  Rack: "\u673a\u67b6",
  "Recent commands": "\u6700\u8fd1\u547d\u4ee4",
  "Recent heartbeat history": "\u6700\u8fd1\u5fc3\u8df3\u5386\u53f2",
  "Return fresh tokens for newly imported devices.":
    "\u4e3a\u65b0\u5bfc\u5165\u7684\u8bbe\u5907\u8fd4\u56de\u65b0\u4ee4\u724c\u3002",
  "Row {row}": "\u7b2c {row} \u884c",
  "Save info": "\u4fdd\u5b58\u4fe1\u606f",
  "Search by name, IP address, or status and open the full device screen.":
    "\u6309\u540d\u79f0\u3001IP \u5730\u5740\u6216\u72b6\u6001\u641c\u7d22\uff0c\u5e76\u6253\u5f00\u5b8c\u6574\u8bbe\u5907\u754c\u9762\u3002",
  "Search devices": "\u641c\u7d22\u8bbe\u5907",
  "Search devices...": "\u641c\u7d22\u8bbe\u5907...",
  "Select all visible devices":
    "\u9009\u62e9\u6240\u6709\u53ef\u89c1\u8bbe\u5907",
  "Select devices from the list, then restart or shut them down together from admin.":
    "\u4ece\u5217\u8868\u4e2d\u9009\u62e9\u8bbe\u5907\uff0c\u7136\u540e\u5728\u7ba1\u7406\u7aef\u4e00\u8d77\u91cd\u542f\u6216\u5173\u673a\u3002",
  "Send a restart request for {label}?":
    "\u8981\u5411 {label} \u53d1\u9001\u91cd\u542f\u8bf7\u6c42\u5417\uff1f",
  "Send a shutdown request for {label}?":
    "\u8981\u5411 {label} \u53d1\u9001\u5173\u673a\u8bf7\u6c42\u5417\uff1f",
  "Send resolved alerts too":
    "\u540c\u65f6\u53d1\u9001\u5df2\u89e3\u51b3\u544a\u8b66",
  "Skipped {count}": "\u5df2\u8df3\u8fc7 {count}",
  "Start live": "\u5f00\u542f\u5b9e\u65f6",
  "Stop live": "\u505c\u6b62\u5b9e\u65f6",
  "Switching live mode...":
    "\u6b63\u5728\u5207\u6362\u5b9e\u65f6\u6a21\u5f0f...",
  "Task Manager": "\u4efb\u52a1\u7ba1\u7406\u5668",
  "Telegram reporting": "Telegram \u62a5\u544a",
  "Telegram settings saved.": "Telegram \u8bbe\u7f6e\u5df2\u4fdd\u5b58\u3002",
  Template: "\u6a21\u677f",
  "Top running processes captured from the latest heartbeat.":
    "\u4ece\u6700\u65b0\u5fc3\u8df3\u6293\u53d6\u7684\u4e3b\u8981\u8fd0\u884c\u8fdb\u7a0b\u3002",
  "Unknown OS": "\u672a\u77e5\u64cd\u4f5c\u7cfb\u7edf",
  Up: "\u4e0a\u884c",
  "Update existing devices": "\u66f4\u65b0\u73b0\u6709\u8bbe\u5907",
  "Update matching device names instead of skipping them.":
    "\u5982\u679c\u8bbe\u5907\u540d\u5339\u914d\uff0c\u5219\u66f4\u65b0\u5b83\u800c\u4e0d\u662f\u8df3\u8fc7\u3002",
  "Update the placement and note fields shown with this device.":
    "\u66f4\u65b0\u6b64\u8bbe\u5907\u7684\u4f4d\u7f6e\u548c\u5907\u6ce8\u5b57\u6bb5\u3002",
  "Updated {count}": "\u5df2\u66f4\u65b0 {count}",
  Uptime: "\u8fd0\u884c\u65f6\u95f4",
  "Use the real export or the template, edit the rows, then import here.":
    "\u4f7f\u7528\u771f\u5b9e\u5bfc\u51fa\u6587\u4ef6\u6216\u6a21\u677f\uff0c\u7f16\u8f91\u540e\u5728\u6b64\u5bfc\u5165\u3002",
  View: "\u67e5\u770b",
  "Waiting for device agent data":
    "\u7b49\u5f85\u8bbe\u5907\u4ee3\u7406\u6570\u636e",
  "Waiting for first heartbeat": "\u7b49\u5f85\u7b2c\u4e00\u6b21\u5fc3\u8df3",
  "When enabled, new alerts can be pushed to your Telegram chat.":
    "\u542f\u7528\u540e\uff0c\u65b0\u544a\u8b66\u53ef\u4ee5\u63a8\u9001\u5230\u4f60\u7684 Telegram \u804a\u5929\u3002",
  Windows: "Windows",
  "{count} devices": "{count} \u53f0\u8bbe\u5907",
  "{count} online": "{count} \u53f0\u5728\u7ebf",
  "{count} running processes": "{count} \u4e2a\u8fd0\u884c\u4e2d\u8fdb\u7a0b",
  "{count} selected": "\u5df2\u9009\u62e9 {count}",
  "{count} total": "\u5171 {count} \u53f0",
  "Add Ubuntu device": "\u6dfb\u52a0 Ubuntu \u8bbe\u5907",
  "Admin users automatically keep full permissions.":
    "\u7ba1\u7406\u5458\u7528\u6237\u4f1a\u81ea\u52a8\u4fdd\u7559\u5168\u90e8\u6743\u9650\u3002",
  "Ask your admin to enable Ubuntu enrollment before adding a device from this page.":
    "\u8bf7\u5148\u8ba9\u7ba1\u7406\u5458\u542f\u7528 Ubuntu \u81ea\u52a9\u6ce8\u518c\uff0c\u7136\u540e\u518d\u4ece\u6b64\u9875\u9762\u6dfb\u52a0\u8bbe\u5907\u3002",
  "Copy install command": "\u590d\u5236\u5b89\u88c5\u547d\u4ee4",
  "Copy one command and run it on the Ubuntu machine you want to add. The device will register itself and start sending data to this dashboard.":
    "\u590d\u5236\u4e00\u6761\u547d\u4ee4\u5e76\u5728\u8981\u6dfb\u52a0\u7684 Ubuntu \u8bbe\u5907\u4e0a\u8fd0\u884c\u3002\u8bbe\u5907\u4f1a\u81ea\u52a8\u6ce8\u518c\u5e76\u5f00\u59cb\u5411\u6b64\u4eea\u8868\u677f\u53d1\u9001\u6570\u636e\u3002",
  "Create one shared token so Ubuntu devices can install themselves with one command instead of CSV imports or per-device file editing.":
    "\u521b\u5efa\u4e00\u4e2a\u5171\u4eab\u4ee4\u724c\uff0c\u8ba9 Ubuntu \u8bbe\u5907\u53ef\u901a\u8fc7\u4e00\u6761\u547d\u4ee4\u81ea\u52a9\u5b89\u88c5\uff0c\u800c\u65e0\u9700 CSV \u5bfc\u5165\u6216\u9010\u53f0\u7f16\u8f91\u6587\u4ef6\u3002",
  "Edit selected user": "\u7f16\u8f91\u6240\u9009\u7528\u6237",
  "Enable Ubuntu self-enrollment": "\u542f\u7528 Ubuntu \u81ea\u52a9\u6ce8\u518c",
  "Example: 192.168.1.10": "\u793a\u4f8b\uff1a192.168.1.10",
  "Failed to get IPMI status.": "\u83b7\u53d6 IPMI \u72b6\u6001\u5931\u8d25\u3002",
  "Generate a token first. After that, this box will show the one-line Ubuntu install command for your users.":
    "\u8bf7\u5148\u751f\u6210\u4ee4\u724c\u3002\u751f\u6210\u540e\uff0c\u6b64\u5904\u5c06\u663e\u793a\u53ef\u63d0\u4f9b\u7ed9\u7528\u6237\u7684\u4e00\u884c Ubuntu \u5b89\u88c5\u547d\u4ee4\u3002",
  "IPMI Cycle": "IPMI \u7535\u6e90\u91cd\u542f",
  "IPMI Host": "IPMI \u4e3b\u673a",
  "IPMI Off": "IPMI \u5173\u673a",
  "IPMI On": "IPMI \u5f00\u673a",
  "IPMI Password": "IPMI \u5bc6\u7801",
  "IPMI Reset": "IPMI \u590d\u4f4d",
  "IPMI Status": "IPMI \u72b6\u6001",
  "IPMI Username": "IPMI \u7528\u6237\u540d",
  "IPMI action failed.": "IPMI \u64cd\u4f5c\u5931\u8d25\u3002",
  "Installer URL": "\u5b89\u88c5\u811a\u672c URL",
  "Last token rotation": "\u4e0a\u6b21\u4ee4\u724c\u8f6e\u6362\u65f6\u95f4",
  "Leave blank to keep the current password.":
    "\u7559\u7a7a\u5219\u4fdd\u7559\u5f53\u524d\u5bc6\u7801\u3002",
  "Leave blank to use global default":
    "\u7559\u7a7a\u5219\u4f7f\u7528\u5168\u5c40\u9ed8\u8ba4\u503c",
  "Loading Ubuntu installer...":
    "\u6b63\u5728\u52a0\u8f7d Ubuntu \u5b89\u88c5\u5668...",
  "New password": "\u65b0\u5bc6\u7801",
  "No token": "\u65e0\u4ee4\u724c",
  "No token generated yet.": "\u5c1a\u672a\u751f\u6210\u4ee4\u724c\u3002",
  "Run this command on the target Ubuntu PC. If you are already on that machine, paste it into Terminal and enter the sudo password.":
    "\u5728\u76ee\u6807 Ubuntu \u7535\u8111\u4e0a\u8fd0\u884c\u6b64\u547d\u4ee4\u3002\u5982\u679c\u4f60\u5f53\u524d\u5c31\u5728\u8be5\u8bbe\u5907\u4e0a\uff0c\u8bf7\u5c06\u5176\u7c98\u8d34\u5230\u7ec8\u7aef\u4e2d\u5e76\u8f93\u5165 sudo \u5bc6\u7801\u3002",
  "Save user changes": "\u4fdd\u5b58\u7528\u6237\u66f4\u6539",
  "Saving user...": "\u6b63\u5728\u4fdd\u5b58\u7528\u6237...",
  "Select a user from the table to edit this account.":
    "\u8bf7\u4ece\u8868\u683c\u4e2d\u9009\u62e9\u4e00\u4e2a\u7528\u6237\u6765\u7f16\u8f91\u6b64\u8d26\u6237\u3002",
  "Select devices and send IPMI power commands to all of them at once.":
    "\u9009\u62e9\u8bbe\u5907\u540e\uff0c\u53ef\u4e00\u6b21\u6027\u5411\u5168\u90e8\u8bbe\u5907\u53d1\u9001 IPMI \u7535\u6e90\u547d\u4ee4\u3002",
  "Send IPMI {action} to {label}?":
    "\u8981\u5411 {label} \u53d1\u9001 IPMI {action} \u547d\u4ee4\u5417\uff1f",
  "Set IPMI Host in device info to enable":
    "\u8bf7\u5148\u5728\u8bbe\u5907\u4fe1\u606f\u4e2d\u8bbe\u7f6e IPMI \u4e3b\u673a\u4ee5\u542f\u7528\u6b64\u529f\u80fd",
  "This token is only shown when you generate it. Rotate again any time if you need a fresh installer command.":
    "\u6b64\u4ee4\u724c\u4ec5\u5728\u751f\u6210\u65f6\u663e\u793a\u3002\u5982\u9700\u65b0\u7684\u5b89\u88c5\u547d\u4ee4\uff0c\u53ef\u968f\u65f6\u518d\u6b21\u8f6e\u6362\u3002",
  "Token ready": "\u4ee4\u724c\u5df2\u5c31\u7eea",
  "Token updated {time}": "\u4ee4\u724c\u5df2\u4e8e {time} \u66f4\u65b0",
  "Ubuntu enrollment": "Ubuntu \u81ea\u52a9\u6ce8\u518c",
  "Ubuntu enrollment is enabled, but the shared install token is not available yet. Ask your admin to generate a fresh token.":
    "Ubuntu \u81ea\u52a9\u6ce8\u518c\u5df2\u542f\u7528\uff0c\u4f46\u5171\u4eab\u5b89\u88c5\u4ee4\u724c\u5c1a\u4e0d\u53ef\u7528\u3002\u8bf7\u8ba9\u7ba1\u7406\u5458\u91cd\u65b0\u751f\u6210\u4ee4\u724c\u3002",
  "Ubuntu enrollment on": "Ubuntu \u81ea\u52a9\u6ce8\u518c\u5df2\u5f00\u542f",
  "Ubuntu install command copied.":
    "Ubuntu \u5b89\u88c5\u547d\u4ee4\u5df2\u590d\u5236\u3002",
  "Unable to copy the install command.":
    "\u65e0\u6cd5\u590d\u5236\u5b89\u88c5\u547d\u4ee4\u3002",
  "Update username, name, role, password, and permissions for the selected account.":
    "\u66f4\u65b0\u6240\u9009\u8d26\u6237\u7684\u7528\u6237\u540d\u3001\u59d3\u540d\u3001\u89d2\u8272\u3001\u5bc6\u7801\u548c\u6743\u9650\u3002",
  "Updated user {username}.":
    "\u5df2\u66f4\u65b0\u7528\u6237 {username}\u3002",
  "Use this for production onboarding: give users one install command, or run the same command remotely over SSH. Device name defaults to the machine hostname.":
    "\u751f\u4ea7\u73af\u5883\u63a5\u5165\u5efa\u8bae\u4f7f\u7528\u6b64\u65b9\u5f0f\uff1a\u7ed9\u7528\u6237\u4e00\u6761\u5b89\u88c5\u547d\u4ee4\uff0c\u6216\u901a\u8fc7 SSH \u8fdc\u7a0b\u6267\u884c\u540c\u4e00\u547d\u4ee4\u3002\u8bbe\u5907\u540d\u79f0\u9ed8\u8ba4\u4f7f\u7528\u673a\u5668\u4e3b\u673a\u540d\u3002",
  "When enabled, any Ubuntu machine with the shared token can self-register and receive its own device agent token.":
    "\u542f\u7528\u540e\uff0c\u4efb\u4f55\u6301\u6709\u5171\u4eab\u4ee4\u724c\u7684 Ubuntu \u8bbe\u5907\u90fd\u53ef\u81ea\u52a9\u6ce8\u518c\u5e76\u83b7\u5f97\u81ea\u5df1\u7684\u8bbe\u5907\u4ee3\u7406\u4ee4\u724c\u3002",
  disabled: "\u5df2\u7981\u7528",
  enabled: "\u5df2\u542f\u7528",
  "{succeeded} succeeded, {failed} failed":
    "\u6210\u529f {succeeded}\uff0c\u5931\u8d25 {failed}",
};

const VN: Record<string, string> = {
  Theme: "Giao dien",
  Language: "Ngon ngu",
  Light: "Sang",
  Dark: "Toi",
  "Device Monitor": "Giam sat thiet bi",
  Operations: "Tac vu",
  Overview: "Tong quan",
  Users: "Nguoi dung",
  Devices: "Thiet bi",
  Alerts: "Canh bao",
  Logs: "Nhat ky",
  Settings: "Cai dat",
  Refresh: "Lam moi",
  "Refreshing...": "Dang lam moi...",
  "Refresh data": "Lam moi du lieu",
  "Sign out": "Dang xuat",
  Admin: "Quan tri",
  Client: "Khach hang",
  "Admin workspace": "Khong gian quan tri",
  "Client workspace": "Khong gian khach hang",
  Administrator: "Quan tri vien",
  "Admin Overview": "Tong quan quan tri",
  "Live status across users, devices, alerts, and activity.":
    "Trang thai truc tiep cua nguoi dung, thiet bi, canh bao va hoat dong.",
  "User Management": "Quan ly nguoi dung",
  "Create accounts, assign roles, and update permissions.":
    "Tao tai khoan, gan vai tro va cap nhat quyen.",
  "Device Management": "Quan ly thiet bi",
  "Register hardware and perform quick remote actions.":
    "Dang ky phan cung va thuc hien thao tac tu xa nhanh.",
  "Track open issues and resolve them after remediation.":
    "Theo doi van de dang mo va giai quyet sau khi xu ly.",
  "Operation Logs": "Nhat ky hoat dong",
  "Review recent backend events and admin activity.":
    "Xem su kien backend gan day va hoat dong quan tri.",
  "Reference backend details and admin access summary.":
    "Thong tin backend va tom tat quyen truy cap cua quan tri.",
  "Opening your workspace": "Dang mo khong gian lam viec",
  "Checking your session and sending you to the right dashboard.":
    "Dang kiem tra phien va chuyen den bang dieu khien phu hop.",
  "Preparing sign in": "Dang chuan bi dang nhap",
  "Restoring your session and loading the authentication screen.":
    "Dang khoi phuc phien va tai man hinh xac thuc.",
  "Opening admin workspace": "Dang mo khong gian quan tri",
  "Checking your session and loading the admin dashboard.":
    "Dang kiem tra phien va tai bang dieu khien quan tri.",
  "Opening client workspace": "Dang mo khong gian khach hang",
  "Loading device visibility and your permission-based tools.":
    "Dang tai du lieu thiet bi va cong cu theo quyen.",
  "One project, one login, separate admin and client workspaces.":
    "Mot du an, mot lan dang nhap, tach rieng khong gian quan tri va khach hang.",
  "This frontend now talks directly to your FastAPI backend for authentication, device monitoring, user access control, alerts, and activity logs.":
    "Frontend nay ket noi truc tiep voi FastAPI backend de xac thuc, giam sat thiet bi, quan ly quyen, canh bao va nhat ky.",
  "Admin ready": "San sang cho quan tri",
  "Create users, assign permissions, add devices, resolve alerts, and review logs.":
    "Tao nguoi dung, gan quyen, them thiet bi, xu ly canh bao va xem nhat ky.",
  "Client ready": "San sang cho khach hang",
  "Give regular users a focused monitoring page with only the permissions they need.":
    "Cung cap trang giam sat gon cho nguoi dung thuong voi dung quyen can thiet.",
  "Sign in": "Dang nhap",
  "Enter your username and password to continue.":
    "Nhap ten dang nhap va mat khau de tiep tuc.",
  Username: "Ten dang nhap",
  Password: "Mat khau",
  "Signing in...": "Dang dang nhap...",
  "Continue to dashboard": "Vao bang dieu khien",
  "Unable to sign in.": "Khong the dang nhap.",
  "Admin Console": "Bang quan tri",
  "Client Workspace": "Khong gian khach hang",
  "Review devices, follow alerts, and use only the actions your account is allowed to access.":
    "Xem thiet bi, theo doi canh bao va chi dung nhung thao tac duoc cap quyen.",
  "Visible Devices": "Thiet bi co the xem",
  "Devices you can monitor": "Thiet bi ban co the giam sat",
  "Online Now": "Dang truc tuyen",
  "Currently reporting healthy heartbeats": "Dang gui heartbeat on dinh",
  "Open Alerts": "Canh bao dang mo",
  "Unresolved issues in your view":
    "Van de chua giai quyet trong tam nhin cua ban",
  "Log Access": "Quyen xem nhat ky",
  "Recent backend events if permitted":
    "Su kien backend gan day neu duoc cap quyen",
  Off: "Tat",
  "Your permissions": "Quyen cua ban",
  "These controls come directly from your backend role and permission flags.":
    "Cac quyen nay duoc lay truc tiep tu vai tro va co quyen trong backend.",
  "No permissions were assigned to this account yet.":
    "Tai khoan nay chua duoc gan quyen nao.",
  "Live status, recent heartbeat data, and optional remote controls.":
    "Trang thai truc tiep, du lieu heartbeat gan day va dieu khien tu xa neu duoc phep.",
  "Your account cannot view device data right now.":
    "Tai khoan cua ban hien khong the xem du lieu thiet bi.",
  "No devices are available in your current view.":
    "Khong co thiet bi nao trong man hinh hien tai.",
  "CPU usage": "Muc dung CPU",
  "Memory usage": "Muc dung bo nho",
  "Disk usage": "Muc dung dia",
  "Last heartbeat: {time}": "Heartbeat cuoi: {time}",
  Restart: "Khoi dong lai",
  Shutdown: "Tat may",
  Remove: "Go",
  "Remove agent": "Go agent",
  "Only shown when your permissions allow alert visibility.":
    "Chi hien thi khi quyen cua ban cho phep xem canh bao.",
  "Your account cannot view alerts.":
    "Tai khoan cua ban khong the xem canh bao.",
  "No open alerts are visible for this account.":
    "Khong co canh bao dang mo nao hien cho tai khoan nay.",
  "Recent logs": "Nhat ky gan day",
  "Visible because this account includes log access.":
    "Hien thi vi tai khoan nay co quyen xem nhat ky.",
  Time: "Thoi gian",
  User: "Nguoi dung",
  Action: "Hanh dong",
  Result: "Ket qua",
  Message: "Thong diep",
  System: "He thong",
  "View devices": "Xem thiet bi",
  "Edit devices": "Sua thiet bi",
  "Remote control": "Dieu khien tu xa",
  "Batch actions": "Hanh dong hang loat",
  "View alerts": "Xem canh bao",
  "View logs": "Xem nhat ky",
  "Manage users": "Quan ly nguoi dung",
  "{count} inactive accounts": "{count} tai khoan dang tat",
  "{count} online right now": "{count} dang online",
  "Issues currently needing admin review": "Van de hien can quan tri xem xet",
  "Recent Logs": "Nhat ky gan day",
  "Latest backend operations recorded":
    "Nhung thao tac backend duoc ghi nhan gan day",
  "Devices needing attention": "Thiet bi can chu y",
  "Offline systems and devices nearing critical utilization.":
    "He thong offline va thiet bi dang gan muc tai nguy hiem.",
  "No IP": "Khong co IP",
  "Last heartbeat": "Heartbeat cuoi",
  CPU: "CPU",
  Memory: "Bo nho",
  Disk: "Dia",
  "No critical device conditions are visible right now.":
    "Hien tai khong co tinh trang thiet bi nghiem trong.",
  "Latest alerts": "Canh bao moi nhat",
  "Newest items reported by monitoring.":
    "Muc moi nhat duoc he thong giam sat ghi nhan.",
  "No alerts are open right now.": "Hien tai khong co canh bao dang mo.",
  "Recent backend activity": "Hoat dong backend gan day",
  "Helpful for tracking logins and admin changes.":
    "Huu ich de theo doi dang nhap va thay doi cua quan tri.",
  "No logs recorded yet.": "Chua co nhat ky nao.",
  "Create user": "Tao nguoi dung",
  "Add admin or client accounts with the right starting permissions.":
    "Them tai khoan quan tri hoac khach hang voi quyen phu hop ban dau.",
  "Full name": "Ho ten",
  Role: "Vai tro",
  "Client user": "Nguoi dung khach hang",
  "Admin accounts automatically receive full access.":
    "Tai khoan quan tri tu dong nhan day du quyen.",
  "Creating user...": "Dang tao nguoi dung...",
  "Team members": "Thanh vien",
  "Review account status and select a user for permission editing.":
    "Xem trang thai tai khoan va chon nguoi dung de sua quyen.",
  Status: "Trang thai",
  Permissions: "Quyen",
  Actions: "Thao tac",
  "Full access": "Toan quyen",
  "No permissions": "Khong co quyen",
  Select: "Chon",
  "Saving...": "Dang luu...",
  Deactivate: "Vo hieu hoa",
  Activate: "Kich hoat",
  "No users found.": "Khong tim thay nguoi dung.",
  "Selected user access": "Quyen cua nguoi dung duoc chon",
  "Adjust permissions for the selected client user.":
    "Dieu chinh quyen cho nguoi dung khach hang da chon.",
  "Admin users already include every permission.":
    "Nguoi dung quan tri da co day du moi quyen.",
  "Saving permissions...": "Dang luu quyen...",
  "Save permissions": "Luu quyen",
  "Select a user from the table to edit permissions.":
    "Chon mot nguoi dung trong bang de sua quyen.",
  "Register device": "Dang ky thiet bi",
  "Add a device so heartbeats, monitoring, and remote actions can target it.":
    "Them thiet bi de heartbeat, giam sat va thao tac tu xa co the ap dung.",
  "Device name": "Ten thiet bi",
  "Device type": "Loai thiet bi",
  Model: "Model",
  "IP address": "Dia chi IP",
  "Server room": "Phong server",
  Remarks: "Ghi chu",
  "Adding device...": "Dang them thiet bi...",
  "Add device": "Them thiet bi",
  "Managed devices": "Thiet bi duoc quan ly",
  "Review live status, recent heartbeat metrics, and quick actions.":
    "Xem trang thai truc tiep, chi so heartbeat gan day va thao tac nhanh.",
  Device: "Thiet bi",
  Heartbeat: "Heartbeat",
  "No IP address": "Khong co dia chi IP",
  Delete: "Xoa",
  "No devices have been added yet.": "Chua co thiet bi nao duoc them.",
  "Resolve alert records after the underlying issue has been handled.":
    "Danh dau da xu ly canh bao sau khi van de goc da duoc khac phuc.",
  ID: "Ma",
  Type: "Loai",
  Severity: "Muc do",
  Created: "Tao luc",
  Resolved: "Da giai quyet",
  "Resolving...": "Dang giai quyet...",
  Resolve: "Giai quyet",
  "No alerts are available right now.": "Hien tai khong co canh bao nao.",
  "Recent login activity and backend operations recorded by the API.":
    "Hoat dong dang nhap va thao tac backend gan day duoc API ghi lai.",
  Target: "Doi tuong",
  "No log entries recorded yet.": "Chua co ban ghi nhat ky nao.",
  "Admin session": "Phien quan tri",
  "Current authenticated admin details and effective access.":
    "Thong tin quan tri da xac thuc va quyen truy cap hien hanh.",
  "Admin accounts automatically have full permissions in this system.":
    "Tai khoan quan tri mac dinh co day du quyen trong he thong nay.",
  "Backend reference": "Thong tin backend",
  "Useful local information for development and testing.":
    "Thong tin cuc bo huu ich cho phat trien va kiem thu.",
  "API base URL": "Dia chi goc API",
  "Available sections": "Cac muc co san",
  "Current inventory": "Ton kho hien tai",
  success: "thanh cong",
  active: "kich hoat",
  inactive: "vo hieu hoa",
  online: "online",
  offline: "offline",
  open: "dang mo",
  resolved: "da giai quyet",
  critical: "nghiem trong",
  high: "cao",
  "Send a shutdown request for this device?":
    "Gui yeu cau tat may cho thiet bi nay?",
  "Delete this device from the admin inventory?":
    "Xoa thiet bi nay khoi danh sach quan tri?",
  "Remove this device from monitoring and uninstall the agent from the computer?":
    "Go thiet bi nay khoi giam sat va go agent tren may tinh nay?",
  "Delete this device from the dashboard only? The agent will not be removed remotely.":
    "Chi xoa thiet bi nay khoi dashboard? Agent se khong bi go tu xa.",
  "Created {username}.": "Da tao {username}.",
  "Admin users already have full access.":
    "Nguoi dung quan tri da co day du quyen.",
  "Updated permissions for {username}.": "Da cap nhat quyen cho {username}.",
  "{username} is now {status}.": "{username} hien dang {status}.",
  "Device added successfully.": "Da them thiet bi thanh cong.",
  "Device added and install script is ready.":
    "Đã thêm thiết bị và script cài đặt đã sẵn sàng.",
  "Device added, but the install script could not be generated.":
    "Đã thêm thiết bị, nhưng không thể tạo script cài đặt.",
  "Resolved alert #{id}.": "Da giai quyet canh bao #{id}.",
  "Device {action} action completed.":
    "Da hoan tat thao tac {action} cho thiet bi.",
  "Device {action} request sent.": "Da gui yeu cau {action} cho thiet bi.",
  "Agent removal was queued. This device will disappear after the uninstall finishes.":
    "Da dua vao hang doi go agent. Thiet bi se bien mat sau khi go xong.",
  "Device removed from the dashboard only. The agent was not removed remotely.":
    "Thiet bi chi bi xoa khoi dashboard. Agent khong bi go tu xa.",
  "The device must be online before the agent can be removed remotely.":
    "Thiet bi phai dang truc tuyen thi moi co the go agent tu xa.",
  "Remote agent removal is only available for Linux/Ubuntu devices that reported their OS.":
    "Chi cac thiet bi Linux/Ubuntu da bao cao he dieu hanh moi ho tro go agent tu xa.",
  "Something went wrong.": "Da xay ra loi.",
  "See device lists and monitoring metrics.":
    "Xem danh sach thiet bi va chi so giam sat.",
  "Create and update device records.": "Tao va cap nhat ban ghi thiet bi.",
  "Send restart and shutdown requests.":
    "Gui yeu cau khoi dong lai va tat may.",
  "Run remote actions on multiple devices.":
    "Thuc hien thao tac tu xa tren nhieu thiet bi.",
  "Read and resolve monitoring alerts.": "Xem va giai quyet canh bao giam sat.",
  "Inspect backend activity history.": "Xem lich su hoat dong backend.",
  "Create and administer accounts.": "Tao va quan ly tai khoan.",
  "N/A": "Khong co",
  "0 disables process capture. The device agent supports up to 25 processes.":
    "0 se tat tinh nang chup tien trinh. Agent thiet bi ho tro toi da 25 tien trinh.",
  "API URL": "Dia chi API",
  "Alert settings saved.": "Da luu cai dat canh bao.",
  "Alert thresholds": "Nguong canh bao",
  "Batch import devices": "Nhap hang loat thiet bi",
  "Batch import devices, export current inventory CSV, and run batch restart or shutdown actions.":
    "Nhap hang loat thiet bi, xuat CSV ton kho hien tai va chay thao tac khoi dong lai hoac tat may hang loat.",
  "Batch power actions": "Tac vu nguon hang loat",
  "Batch tools": "Cong cu hang loat",
  "Bot token": "Bot token",
  "CPU info": "Thong tin CPU",
  Cancel: "Huy",
  "Captured time unavailable": "Khong co thoi gian chup du lieu",
  "Captured {time}": "Da chup luc {time}",
  "Chat ID": "Chat ID",
  "Choose CSV file": "Chon file CSV",
  Clear: "Xoa",
  "Clear selection": "Bo chon",
  "Click Generate token first. After that, this box will show the full PowerShell env commands for this device.":
    "Hay bam Generate token truoc. Sau do o nay se hien day du lenh moi truong PowerShell cho thiet bi nay.",
  "Connect a Telegram bot to receive alert reports and send a test message from this admin page.":
    "Ket noi bot Telegram de nhan bao cao canh bao va gui tin nhan thu tu trang quan tri nay.",
  "Connect this device": "Ket noi thiet bi nay",
  Connecting: "Dang ket noi",
  Copied: "Đã sao chép",
  "Copy PowerShell": "Sao chép PowerShell",
  "Control when offline, CPU, memory, and disk alerts are created by the monitoring backend.":
    "Dieu chinh thoi diem backend tao canh bao offline, CPU, bo nho va dia.",
  "Copy these rows if you want to deploy the imported devices right away.":
    "Sao chep cac dong nay neu ban muon trien khai ngay cac thiet bi vua nhap.",
  "Create a bot with BotFather, get your bot token, then open a chat with the bot and capture the target chat ID.":
    "Tao bot bang BotFather, lay bot token, sau do mo cuoc tro chuyen voi bot va lay chat ID dich.",
  "Created {count}": "Da tao {count}",
  "Device ID": "ID thiet bi",
  "Device action completed.": "Da hoan tat thao tac thiet bi.",
  "Device details": "Chi tiet thiet bi",
  "Device details: {name}": "Chi tiet thiet bi: {name}",
  "Device info": "Thong tin thiet bi",
  "Device token generated and copied.": "Da tao va sao chep token thiet bi.",
  "Disk info": "Thong tin dia",
  Down: "Xuong",
  "Enable Telegram reporting": "Bat bao cao Telegram",
  "Ending...": "Dang ket thuc...",
  "End task": "Ket thuc tac vu",
  "End task for {name} (PID {pid})?": "Ket thuc tac vu {name} (PID {pid})?",
  "End task: PID {pid}": "Ket thuc tac vu: PID {pid}",
  "End task: {name}": "Ket thuc tac vu: {name}",
  "End task: {name} (PID {pid})": "Ket thuc tac vu: {name} (PID {pid})",
  Error: "Loi",
  "Errors {count}": "Loi {count}",
  "Example: -1001234567890": "Vi du: -1001234567890",
  "Example: 123456:ABCDEF": "Vi du: 123456:ABCDEF",
  "Example: PCONE": "Vi du: PCONE",
  "Example: Rack 12": "Vi du: Rack 12",
  "Example: Room A": "Vi du: Phong A",
  "Fix these CSV rows and import again.": "Sua cac dong CSV nay roi nhap lai.",
  "Generate agent tokens": "Tao agent token",
  "Generate the token, copy the PowerShell block, paste it into the agent terminal, then run it.":
    "Tao token, sao chep khoi PowerShell, dan vao terminal cua agent roi chay.",
  "Generated agent tokens": "Agent token da tao",
  "The device was added and the PowerShell install script is ready.":
    "Thiết bị đã được thêm và script cài đặt PowerShell đã sẵn sàng.",
  HTTP: "HTTP",
  "HTTP refresh is running every 3 seconds. Click start live for faster real-time updates.":
    "HTTP dang lam moi moi 3 giay. Bam bat live de cap nhat thoi gian thuc nhanh hon.",
  "HTTP refresh is running every 3 seconds while this window is open.":
    "HTTP dang lam moi moi 3 giay khi cua so nay dang mo.",
  "High CPU alert (%)": "Canh bao CPU cao (%)",
  "High disk usage alert (%)": "Canh bao dung luong dia cao (%)",
  "High memory alert (%)": "Canh bao bo nho cao (%)",
  "If enabled, Telegram will also receive a follow-up report when an alert is resolved.":
    "Neu bat, Telegram cung se nhan bao cao tiep theo khi canh bao da duoc giai quyet.",
  "If the agent runs on another PC, replace localhost in DEVICE_AGENT_URL with your server IP before running the script.":
    "Neu agent chay tren may khac, hay thay localhost trong DEVICE_AGENT_URL bang IP server truoc khi chay script.",
  "Import many devices fast, or export your current inventory as a real CSV file and edit it before importing again.":
    "Nhap nhanh nhieu thiet bi, hoac xuat ton kho hien tai thanh file CSV that roi sua truoc khi nhap lai.",
  "Import many devices, export real inventory CSV, and run power actions from one popup.":
    "Nhap nhieu thiet bi, xuat CSV ton kho that va chay thao tac nguon trong mot popup.",
  "Import options": "Tuy chon nhap",
  "Import row errors": "Loi dong import",
  "Keep it simple. Add the name first, then the real machine fills in the rest.":
    "Giu cho don gian. Them ten truoc, may that se tu dien phan con lai.",
  "Last import result": "Ket qua import gan nhat",
  "Latest monitoring samples received from this device agent.":
    "Mau giam sat moi nhat nhan tu agent cua thiet bi nay.",
  "Latest restart and shutdown requests for this device.":
    "Yeu cau khoi dong lai va tat may moi nhat cua thiet bi nay.",
  Live: "Live",
  Linux: "Linux",
  "Live mode could not start on this agent. HTTP refresh is active again.":
    "Khong the bat che do live tren agent nay. HTTP da hoat dong tro lai.",
  "Live mode is active. Device detail and Task Manager refresh from fresh heartbeats.":
    "Che do live dang bat. Chi tiet thiet bi va Task Manager duoc lam moi tu heartbeat moi.",
  "Live monitoring, device information, task manager, and heartbeat history for the selected device.":
    "Giam sat live, thong tin thiet bi, Task Manager va lich su heartbeat cua thiet bi da chon.",
  "Loading device details...": "Dang tai chi tiet thiet bi...",
  "MAC address": "Dia chi MAC",
  "Memory info": "Thong tin bo nho",
  Name: "Ten",
  "Network down": "Mang xuong",
  "Network up": "Mang len",
  "No CSV file selected": "Chua chon file CSV",
  "No Task Manager snapshot has been received yet.":
    "Chua nhan duoc snapshot Task Manager.",
  "No command history for this device yet.":
    "Chua co lich su lenh cho thiet bi nay.",
  "No devices match your search right now.":
    "Hien tai khong co thiet bi nao khop tim kiem.",
  "No heartbeat history has been received for this device yet.":
    "Chua nhan duoc lich su heartbeat cho thiet bi nay.",
  "Offline alert timeout (seconds)":
    "Thoi gian timeout canh bao offline (giay)",
  "Offline alerts are raised after the timeout expires. High CPU, memory, and disk alerts open when a heartbeat crosses these percentages.":
    "Canh bao offline se mo sau khi het thoi gian timeout. Canh bao CPU, bo nho va dia cao se mo khi heartbeat vuot cac muc phan tram nay.",
  "Open batch tools": "Mo cong cu hang loat",
  "Open one popup for batch import, real CSV export, and batch restart or shutdown.":
    "Mo mot popup cho import hang loat, xuat CSV that va khoi dong lai hoac tat may hang loat.",
  "Open this device to load its monitoring details.":
    "Mo thiet bi nay de tai chi tiet giam sat.",
  "Optional note": "Ghi chu tuy chon",
  "Process snapshot limit": "Gioi han snapshot tien trinh",
  Processes: "Tien trinh",
  RAM: "RAM",
  Rack: "Rack",
  "Recent commands": "Lenh gan day",
  "Recent heartbeat history": "Lich su heartbeat gan day",
  "Return fresh tokens for newly imported devices.":
    "Tra ve token moi cho cac thiet bi vua nhap.",
  "Row {row}": "Dong {row}",
  "Save info": "Luu thong tin",
  "Search by name, IP address, or status and open the full device screen.":
    "Tim theo ten, IP hoac trang thai va mo man hinh thiet bi day du.",
  "Search devices": "Tim thiet bi",
  "Search devices...": "Tim thiet bi...",
  "Select all visible devices": "Chon tat ca thiet bi dang hien",
  "Select devices from the list, then restart or shut them down together from admin.":
    "Chon thiet bi trong danh sach, sau do khoi dong lai hoac tat may cung luc tu trang quan tri.",
  "Send a restart request for {label}?":
    "Gui yeu cau khoi dong lai cho {label}?",
  "Send a shutdown request for {label}?": "Gui yeu cau tat may cho {label}?",
  "Send resolved alerts too": "Gui ca canh bao da giai quyet",
  "Skipped {count}": "Da bo qua {count}",
  "Start live": "Bat live",
  "Stop live": "Tat live",
  "Switching live mode...": "Dang chuyen che do live...",
  "Task Manager": "Task Manager",
  "Telegram reporting": "Bao cao Telegram",
  "Telegram settings saved.": "Da luu cai dat Telegram.",
  Template: "Mau",
  "Top running processes captured from the latest heartbeat.":
    "Cac tien trinh dang chay duoc chup tu heartbeat moi nhat.",
  "Unknown OS": "He dieu hanh khong ro",
  Up: "Len",
  "Update existing devices": "Cap nhat thiet bi da co",
  "Update matching device names instead of skipping them.":
    "Cap nhat thiet bi co cung ten thay vi bo qua.",
  "Update the placement and note fields shown with this device.":
    "Cap nhat vi tri va truong ghi chu hien voi thiet bi nay.",
  "Updated {count}": "Da cap nhat {count}",
  Uptime: "Thoi gian hoat dong",
  "Use the real export or the template, edit the rows, then import here.":
    "Dung file xuat that hoac file mau, sua cac dong roi import tai day.",
  View: "Xem",
  "Waiting for device agent data": "Dang cho du lieu agent cua thiet bi",
  "Waiting for first heartbeat": "Dang cho heartbeat dau tien",
  "When enabled, new alerts can be pushed to your Telegram chat.":
    "Khi bat, canh bao moi co the duoc day vao chat Telegram cua ban.",
  Windows: "Windows",
  "{count} devices": "{count} thiet bi",
  "{count} online": "{count} online",
  "{count} running processes": "{count} tien trinh dang chay",
  "{count} selected": "{count} da chon",
  "{count} total": "{count} tong",
  "Add Ubuntu device": "Thêm thiết bị Ubuntu",
  "Admin users automatically keep full permissions.":
    "Tài khoản quản trị luôn giữ toàn bộ quyền.",
  "Ask your admin to enable Ubuntu enrollment before adding a device from this page.":
    "Hãy nhờ quản trị viên bật tự đăng ký Ubuntu trước khi thêm thiết bị từ trang này.",
  "Copy install command": "Sao chép lệnh cài đặt",
  "Copy one command and run it on the Ubuntu machine you want to add. The device will register itself and start sending data to this dashboard.":
    "Sao chép một lệnh và chạy trên máy Ubuntu bạn muốn thêm. Thiết bị sẽ tự đăng ký và bắt đầu gửi dữ liệu về bảng điều khiển này.",
  "Create one shared token so Ubuntu devices can install themselves with one command instead of CSV imports or per-device file editing.":
    "Tạo một token dùng chung để các máy Ubuntu có thể tự cài đặt chỉ với một lệnh, thay vì nhập CSV hoặc chỉnh file cho từng thiết bị.",
  "Edit selected user": "Chỉnh sửa người dùng đã chọn",
  "Enable Ubuntu self-enrollment": "Bật tự đăng ký Ubuntu",
  "Example: 192.168.1.10": "Ví dụ: 192.168.1.10",
  "Failed to get IPMI status.": "Không lấy được trạng thái IPMI.",
  "Generate a token first. After that, this box will show the one-line Ubuntu install command for your users.":
    "Hãy tạo token trước. Sau đó ô này sẽ hiển thị lệnh cài đặt Ubuntu một dòng để gửi cho người dùng.",
  "IPMI Cycle": "Khởi động lại nguồn IPMI",
  "IPMI Host": "Máy chủ IPMI",
  "IPMI Off": "Tắt nguồn IPMI",
  "IPMI On": "Bật nguồn IPMI",
  "IPMI Password": "Mật khẩu IPMI",
  "IPMI Reset": "Đặt lại IPMI",
  "IPMI Status": "Trạng thái IPMI",
  "IPMI Username": "Tên người dùng IPMI",
  "IPMI action failed.": "Thao tác IPMI thất bại.",
  "Installer URL": "URL trình cài đặt",
  "Last token rotation": "Lần xoay token gần nhất",
  "Leave blank to keep the current password.":
    "Để trống để giữ nguyên mật khẩu hiện tại.",
  "Leave blank to use global default":
    "Để trống để dùng giá trị mặc định toàn hệ thống",
  "Loading Ubuntu installer...": "Đang tải trình cài đặt Ubuntu...",
  "New password": "Mật khẩu mới",
  "No token": "Chưa có token",
  "No token generated yet.": "Chưa tạo token nào.",
  "Run this command on the target Ubuntu PC. If you are already on that machine, paste it into Terminal and enter the sudo password.":
    "Chạy lệnh này trên máy Ubuntu đích. Nếu bạn đang ở ngay trên máy đó, hãy dán vào Terminal và nhập mật khẩu sudo.",
  "Save user changes": "Lưu thay đổi người dùng",
  "Saving user...": "Đang lưu người dùng...",
  "Select a user from the table to edit this account.":
    "Chọn một người dùng trong bảng để chỉnh sửa tài khoản này.",
  "Select devices and send IPMI power commands to all of them at once.":
    "Chọn các thiết bị và gửi lệnh nguồn IPMI cho tất cả cùng một lúc.",
  "Send IPMI {action} to {label}?":
    "Gửi lệnh IPMI {action} tới {label}?",
  "Set IPMI Host in device info to enable":
    "Hãy đặt Máy chủ IPMI trong thông tin thiết bị để bật chức năng này",
  "This token is only shown when you generate it. Rotate again any time if you need a fresh installer command.":
    "Token này chỉ hiển thị lúc bạn tạo nó. Bạn có thể xoay lại bất cứ lúc nào nếu cần lệnh cài đặt mới.",
  "Token ready": "Token sẵn sàng",
  "Token updated {time}": "Token được cập nhật lúc {time}",
  "Ubuntu enrollment": "Tự đăng ký Ubuntu",
  "Ubuntu enrollment is enabled, but the shared install token is not available yet. Ask your admin to generate a fresh token.":
    "Tự đăng ký Ubuntu đã được bật, nhưng token cài đặt dùng chung vẫn chưa sẵn sàng. Hãy nhờ quản trị viên tạo token mới.",
  "Ubuntu enrollment on": "Đã bật tự đăng ký Ubuntu",
  "Ubuntu install command copied.":
    "Đã sao chép lệnh cài đặt Ubuntu.",
  "Unable to copy the install command.":
    "Không thể sao chép lệnh cài đặt.",
  "Update username, name, role, password, and permissions for the selected account.":
    "Cập nhật tên đăng nhập, họ tên, vai trò, mật khẩu và quyền cho tài khoản đã chọn.",
  "Updated user {username}.": "Đã cập nhật người dùng {username}.",
  "Use this for production onboarding: give users one install command, or run the same command remotely over SSH. Device name defaults to the machine hostname.":
    "Dùng cách này để onboard môi trường production: đưa cho người dùng một lệnh cài đặt, hoặc chạy chính lệnh đó từ xa qua SSH. Tên thiết bị mặc định là hostname của máy.",
  "When enabled, any Ubuntu machine with the shared token can self-register and receive its own device agent token.":
    "Khi bật, bất kỳ máy Ubuntu nào có token dùng chung đều có thể tự đăng ký và nhận token agent riêng.",
  disabled: "đã tắt",
  enabled: "đã bật",
  "{succeeded} succeeded, {failed} failed":
    "{succeeded} thành công, {failed} thất bại",
};

export const translations: Partial<
  Record<AppLanguage, Record<string, string>>
> = {
  cn: CN,
  vn: VN,
};

export function getTranslation(
  language: AppLanguage,
  message: string,
  variables?: Record<string, string | number>,
) {
  const translated = translations[language]?.[message] ?? message;

  if (!variables) {
    return translated;
  }

  return Object.entries(variables).reduce(
    (result, [key, value]) => result.replaceAll(`{${key}}`, String(value)),
    translated,
  );
}

export function getHtmlLang(language: AppLanguage) {
  return (
    languageOptions.find((option) => option.value === language)?.htmlLang ??
    "en"
  );
}
