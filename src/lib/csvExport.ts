import type { RemoteCommandDto } from '../../shared/api';
import type {
  ActivityAlert,
  ChildProfile,
  PermissionAccessEvent,
  RemotePushSyncEvent,
  TimeRequest,
} from '../types';

export type CsvCellValue = string | number | boolean | null | undefined;

const FORMULA_PREFIX = /^[=+\-@\t\r]/;

/**
 * Escapes a single CSV cell according to RFC 4180 and neutralizes spreadsheet
 * formula injection (cells starting with =, +, -, @, tab, or CR).
 */
export function escapeCsvCell(value: CsvCellValue): string {
  if (value === null || value === undefined) return '""';
  let str = String(value);
  if (FORMULA_PREFIX.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
}

export function safeFilenamePart(value: string, fallback = 'device'): string {
  const cleaned = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned || fallback;
}

export function toCsvString(
  headers: string[],
  rows: ReadonlyArray<ReadonlyArray<CsvCellValue>>
): string {
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ];
  return `\uFEFF${lines.join('\r\n')}`;
}

export function downloadCsvFile(
  filename: string,
  headers: string[],
  rows: ReadonlyArray<ReadonlyArray<CsvCellValue>>
): void {
  const csv = toCsvString(headers, rows);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function buildSyncHistoryCsv(
  child: Pick<ChildProfile, 'name' | 'deviceModel'>,
  events: RemotePushSyncEvent[]
): { filename: string; headers: string[]; rows: CsvCellValue[][] } {
  const dateStamp = new Date().toISOString().slice(0, 10);
  const headers = [
    'Timestamp',
    'Child Name',
    'Device Model',
    'Status',
    'Latency (ms)',
    'Policy Category',
    'Policy Change',
    'Message ID',
    'Payload Summary',
  ];
  const rows: CsvCellValue[][] = events.map((evt) => [
    evt.timestamp,
    child.name,
    child.deviceModel,
    evt.status,
    evt.deliveryLatencyMs ?? '',
    evt.policyCategory,
    evt.policyChange,
    evt.fcmMessageId,
    evt.payloadSummary ?? '',
  ]);
  return {
    filename: `familyguard-${safeFilenamePart(child.name)}-sync-history-${dateStamp}.csv`,
    headers,
    rows,
  };
}

export function buildRemoteCommandsCsv(
  child: Pick<ChildProfile, 'name' | 'deviceModel'>,
  commands: RemoteCommandDto[]
): { filename: string; headers: string[]; rows: CsvCellValue[][] } {
  const dateStamp = new Date().toISOString().slice(0, 10);
  const headers = [
    'Created At',
    'Child Name',
    'Device Model',
    'Action',
    'Status',
    'Delivered At',
    'Acknowledged At',
    'Command ID',
    'Payload',
    'Result',
  ];
  const rows: CsvCellValue[][] = commands.map((cmd) => [
    cmd.createdAt,
    child.name,
    child.deviceModel,
    cmd.action,
    cmd.status,
    cmd.deliveredAt ?? '',
    cmd.acknowledgedAt ?? '',
    cmd.id,
    Object.keys(cmd.payload).length > 0 ? JSON.stringify(cmd.payload) : '',
    cmd.resultMessage ?? '',
  ]);
  return {
    filename: `familyguard-${safeFilenamePart(child.name)}-remote-commands-${dateStamp}.csv`,
    headers,
    rows,
  };
}

export function buildDeviceActivityAndSyncCsv(params: {
  child: ChildProfile;
  syncEvents: RemotePushSyncEvent[];
  alerts?: ActivityAlert[];
  timeRequests?: TimeRequest[];
  remoteCommands?: RemoteCommandDto[];
  diagnosticLogs?: PermissionAccessEvent[];
}): { filename: string; headers: string[]; rows: CsvCellValue[][] } {
  const {
    child,
    syncEvents,
    alerts = [],
    timeRequests = [],
    remoteCommands = [],
    diagnosticLogs = [],
  } = params;

  const dateStamp = new Date().toISOString().slice(0, 10);
  const headers = [
    'Record Category',
    'Timestamp',
    'Child Name',
    'Device Model',
    'Status / Severity',
    'Event / Action',
    'Latency (ms)',
    'Reference ID',
    'Details / Payload',
  ];

  const rows: CsvCellValue[][] = [
    [
      'Device Snapshot',
      new Date().toISOString(),
      child.name,
      child.deviceModel,
      child.wsConnected ? '24/7 Live Socket' : child.isOnline ? 'Online' : 'Offline',
      `Screen ${child.screenTimeTodayMinutes}m / ${child.dailyLimitMinutes}m`,
      '',
      child.id,
      `Battery: ${child.batteryLevel}%${child.isCharging ? ' (Charging)' : ''} | Active App: ${child.foregroundAppName || child.foregroundPackage || 'None'} | Network: ${child.networkInfo?.connectionType ?? 'unknown'} (${child.networkInfo?.carrierOrSsid ?? '—'}) | Location: ${child.location.address}`,
    ],
  ];

  for (const evt of syncEvents) {
    rows.push([
      'Policy Sync',
      evt.timestamp,
      child.name,
      child.deviceModel,
      evt.status,
      `${evt.policyCategory}: ${evt.policyChange}`,
      evt.deliveryLatencyMs ?? '',
      evt.fcmMessageId,
      evt.payloadSummary ?? '',
    ]);
  }

  for (const cmd of remoteCommands) {
    rows.push([
      'Remote Command',
      cmd.createdAt,
      child.name,
      child.deviceModel,
      cmd.status,
      cmd.action,
      cmd.acknowledgedAt
        ? Math.max(0, Date.parse(cmd.acknowledgedAt) - Date.parse(cmd.createdAt))
        : '',
      cmd.id,
      cmd.resultMessage || (Object.keys(cmd.payload).length > 0 ? JSON.stringify(cmd.payload) : ''),
    ]);
  }

  for (const alert of alerts.filter((a) => a.childId === child.id)) {
    rows.push([
      'Safety Alert',
      alert.timestamp,
      child.name,
      child.deviceModel,
      alert.severity,
      `${alert.type}: ${alert.title}`,
      '',
      alert.id,
      alert.details,
    ]);
  }

  for (const req of timeRequests.filter((r) => r.childId === child.id)) {
    rows.push([
      'Time Request',
      req.timestamp,
      child.name,
      child.deviceModel,
      req.status,
      `+${req.requestedMinutes}m (${req.appName || 'General'})`,
      '',
      req.id,
      req.reason,
    ]);
  }

  for (const log of diagnosticLogs) {
    rows.push([
      'Permission Audit',
      log.timestamp,
      child.name,
      child.deviceModel,
      log.actionTaken,
      `${log.subsystem} (${log.permission})`,
      '',
      log.id,
      `${log.triggerApp}: ${log.details}`,
    ]);
  }

  return {
    filename: `familyguard-${safeFilenamePart(child.name)}-activity-sync-log-${dateStamp}.csv`,
    headers,
    rows,
  };
}
