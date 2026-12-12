import React, { useState } from 'react';
import { ChildProfile, ActivityAlert, TimeRequest } from '../types';
import { downloadCsvFile, safeFilenamePart, type CsvCellValue } from '../lib/csvExport';
import {
  Bell,
  AlertTriangle,
  Clock,
  ShieldAlert,
  MapPin,
  CheckCircle2,
  XCircle,
  Trash2,
  Download,
} from 'lucide-react';

interface AlertsAndApprovalsProps {
  child: ChildProfile;
  alerts: ActivityAlert[];
  requests: TimeRequest[];
  onApproveRequest: (requestId: string, minutes: number) => void;
  onRejectRequest: (requestId: string) => void;
  onDismissAlert: (alertId: string) => void;
  onClearAllAlerts: () => void;
  onExportFullActivityCsv?: () => void;
}

export const AlertsAndApprovals: React.FC<AlertsAndApprovalsProps> = ({
  child,
  alerts,
  requests,
  onApproveRequest,
  onRejectRequest,
  onDismissAlert,
  onClearAllAlerts,
  onExportFullActivityCsv,
}) => {
  const [filterType, setFilterType] = useState<string>('all');

  const childRequests = requests.filter((r) => r.childId === child.id);
  const pendingRequests = childRequests.filter((r) => r.status === 'pending');
  const childAlerts = alerts.filter((a) => a.childId === child.id);

  const filteredAlerts = childAlerts.filter((alert) => {
    if (filterType === 'all') return true;
    if (filterType === 'sos') return alert.type === 'sos';
    if (filterType === 'web') return alert.type === 'block_site';
    if (filterType === 'time') return alert.type === 'time_limit' || alert.type === 'bedtime';
    if (filterType === 'zone') return alert.type === 'zone_event';
    return true;
  });

  const handleExportCsv = () => {
    const headers = ['Timestamp', 'Child', 'Category', 'Type / Status', 'Severity', 'Title / Request', 'Details'];
    const rows: CsvCellValue[][] = [
      ...filteredAlerts.map((alert) => [
        alert.timestamp,
        child.name,
        'Safety Alert',
        alert.type,
        alert.severity,
        alert.title,
        alert.details,
      ]),
      ...childRequests.map((req) => [
        req.timestamp,
        child.name,
        'Time Request',
        req.status,
        'info',
        `+${req.requestedMinutes}m (${req.appName || 'General'})`,
        req.reason,
      ]),
    ];

    const dateStamp = new Date().toISOString().slice(0, 10);
    downloadCsvFile(
      `familyguard-${safeFilenamePart(child.name)}-activity-log-${dateStamp}.csv`,
      headers,
      rows
    );
  };

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-900 border border-slate-800 p-4 sm:p-5 rounded-2xl">
        <div className="min-w-0">
          <h1 className="text-lg sm:text-xl font-bold text-white flex items-center gap-2">
            <Bell className="w-5 h-5 text-amber-400 shrink-0" />
            <span>Alerts &amp; Approval Center</span>
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Review screen time extension requests, geofence arrivals, and blocked content incidents for{' '}
            <strong>{child.name}</strong>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto shrink-0">
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredAlerts.length === 0 && childRequests.length === 0}
            className="flex-1 sm:flex-initial min-h-[44px] flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-teal-500/15 hover:bg-teal-500/25 disabled:opacity-40 disabled:cursor-not-allowed text-teal-300 border border-teal-500/35 transition-colors whitespace-nowrap shrink-0"
            title={
              filteredAlerts.length === 0 && childRequests.length === 0
                ? 'No activity alerts or requests to export'
                : `Download ${filteredAlerts.length} alert(s) and ${childRequests.length} request(s) as CSV`
            }
          >
            <Download className="w-3.5 h-3.5 shrink-0" />
            <span>Export CSV</span>
          </button>

          {onExportFullActivityCsv && (
            <button
              type="button"
              onClick={onExportFullActivityCsv}
              className="flex-1 sm:flex-initial min-h-[44px] flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-colors whitespace-nowrap shrink-0"
              title="Download combined device activity, remote commands, and sync history CSV"
            >
              <Download className="w-3.5 h-3.5 text-teal-400 shrink-0" />
              <span>Full Activity &amp; Sync CSV</span>
            </button>
          )}

          {childAlerts.length > 0 && (
            <button
              type="button"
              onClick={onClearAllAlerts}
              className="flex-1 sm:flex-initial min-h-[44px] flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-750 text-slate-300 hover:text-white border border-slate-700 transition-colors whitespace-nowrap shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5 shrink-0" /> Clear History
            </button>
          )}
        </div>
      </div>

      {/* Pending Requests Section */}
      {pendingRequests.length > 0 && (
        <div className="bg-slate-900 border border-amber-500/40 rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="p-2 rounded-xl bg-amber-500/20 text-amber-400 border border-amber-500/30 shrink-0">
                <Clock className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h2 className="text-base font-bold text-white">
                  Pending Screen Time Requests ({pendingRequests.length})
                </h2>
                <p className="text-xs text-slate-400">Child sent a request to grant additional allowance</p>
              </div>
            </div>
          </div>

          <div className="space-y-3">
            {pendingRequests.map((req) => (
              <div
                key={req.id}
                className="bg-slate-800/80 p-4 rounded-xl border border-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-bold text-white">+{req.requestedMinutes} minutes requested</span>
                    {req.appName && (
                      <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-300 border border-purple-500/30">
                        {req.appName}
                      </span>
                    )}
                    <span className="text-xs text-slate-400">• {req.timestamp}</span>
                  </div>
                  <p className="text-xs text-slate-300 mt-1 italic">"{req.reason}"</p>
                </div>

                <div className="flex items-center gap-2 w-full sm:w-auto">
                  <button
                    onClick={() => onApproveRequest(req.id, 15)}
                    className="flex-1 sm:flex-initial min-h-[40px] flex items-center justify-center gap-1 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold px-3 py-1.5 rounded-xl transition-colors shadow-sm"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" /> +15m
                  </button>
                  <button
                    onClick={() => onApproveRequest(req.id, 30)}
                    className="flex-1 sm:flex-initial min-h-[40px] flex items-center justify-center gap-1 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold px-3 py-1.5 rounded-xl transition-colors shadow-sm"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" /> +30m
                  </button>
                  <button
                    onClick={() => onRejectRequest(req.id)}
                    className="flex-1 sm:flex-initial min-h-[40px] flex items-center justify-center gap-1 bg-slate-700 hover:bg-slate-650 text-slate-300 hover:text-white text-xs font-medium px-3 py-1.5 rounded-xl border border-slate-600 transition-colors"
                  >
                    <XCircle className="w-3.5 h-3.5" /> Decline
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Filter Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
        {[
          { id: 'all', label: 'All Alerts' },
          { id: 'sos', label: 'SOS & Emergency' },
          { id: 'web', label: 'Web Blocks' },
          { id: 'time', label: 'Screen Limits' },
          { id: 'zone', label: 'Location & Zones' },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setFilterType(tab.id)}
            className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
              filterType === tab.id
                ? 'bg-slate-700 text-white border border-slate-600 shadow-sm'
                : 'bg-slate-900 text-slate-400 hover:text-white border border-slate-800'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Alerts Timeline List */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-3">
        {filteredAlerts.length === 0 ? (
          <div className="text-center py-10 text-slate-500 text-xs">
            No safety incidents or alerts found in this category.
          </div>
        ) : (
          filteredAlerts.map((alert) => (
            <div
              key={alert.id}
              className="bg-slate-800/60 p-3.5 sm:p-4 rounded-xl border border-slate-700/60 flex items-start justify-between gap-2.5 transition-colors hover:border-slate-600"
            >
              <div className="flex items-start gap-3 min-w-0 flex-1">
                <div
                  className={`p-2 rounded-xl mt-0.5 flex-shrink-0 ${
                    alert.severity === 'danger'
                      ? 'bg-rose-500/20 text-rose-400 border border-rose-500/30'
                      : alert.severity === 'warning'
                      ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                      : 'bg-teal-500/20 text-teal-400 border border-teal-500/30'
                  }`}
                >
                  {alert.type === 'sos' ? (
                    <AlertTriangle className="w-5 h-5 text-rose-400 animate-pulse" />
                  ) : alert.type === 'zone_event' ? (
                    <MapPin className="w-5 h-5 text-teal-400" />
                  ) : alert.type === 'block_site' ? (
                    <ShieldAlert className="w-5 h-5 text-amber-400" />
                  ) : (
                    <Clock className="w-5 h-5 text-indigo-400" />
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-bold text-white">{alert.title}</span>
                    <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-slate-700 text-slate-300">
                      {alert.timestamp}
                    </span>
                  </div>
                  <p className="text-xs text-slate-300 mt-1 break-words">{alert.details}</p>
                </div>
              </div>

              <button
                onClick={() => onDismissAlert(alert.id)}
                className="min-w-[40px] min-h-[40px] -mt-1 -mr-1 flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-200 hover:bg-slate-700/60 text-xs shrink-0 transition-colors"
                title="Dismiss alert"
                aria-label="Dismiss alert"
              >
                ✕
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
