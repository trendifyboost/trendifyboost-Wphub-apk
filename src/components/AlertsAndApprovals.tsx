import React, { useState } from 'react';
import { ChildProfile, ActivityAlert, TimeRequest } from '../types';
import {
  Bell,
  AlertTriangle,
  Clock,
  ShieldAlert,
  MapPin,
  CheckCircle2,
  XCircle,
  Filter,
  Check,
  Smartphone,
  Trash2,
} from 'lucide-react';

interface AlertsAndApprovalsProps {
  child: ChildProfile;
  alerts: ActivityAlert[];
  requests: TimeRequest[];
  onApproveRequest: (requestId: string, minutes: number) => void;
  onRejectRequest: (requestId: string) => void;
  onDismissAlert: (alertId: string) => void;
  onClearAllAlerts: () => void;
}

export const AlertsAndApprovals: React.FC<AlertsAndApprovalsProps> = ({
  child,
  alerts,
  requests,
  onApproveRequest,
  onRejectRequest,
  onDismissAlert,
  onClearAllAlerts,
}) => {
  const [filterType, setFilterType] = useState<string>('all');

  const pendingRequests = requests.filter((r) => r.childId === child.id && r.status === 'pending');
  const childAlerts = alerts.filter((a) => a.childId === child.id);

  const filteredAlerts = childAlerts.filter((alert) => {
    if (filterType === 'all') return true;
    if (filterType === 'sos') return alert.type === 'sos';
    if (filterType === 'web') return alert.type === 'block_site';
    if (filterType === 'time') return alert.type === 'time_limit' || alert.type === 'bedtime';
    if (filterType === 'zone') return alert.type === 'zone_event';
    return true;
  });

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-900 border border-slate-800 p-5 rounded-2xl">
        <div>
          <h1 className="text-xl font-bold text-white flex items-center gap-2">
            <Bell className="w-5 h-5 text-amber-400" />
            Alerts & Approval Center
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Review screen time extension requests, geofence arrivals, and blocked content incidents for{' '}
            <strong>{child.name}</strong>.
          </p>
        </div>

        {childAlerts.length > 0 && (
          <button
            onClick={onClearAllAlerts}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-750 text-slate-300 hover:text-white border border-slate-700 transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" /> Clear History
          </button>
        )}
      </div>

      {/* Pending Requests Section */}
      {pendingRequests.length > 0 && (
        <div className="bg-slate-900 border border-amber-500/40 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-amber-500/20 text-amber-400 border border-amber-500/30">
                <Clock className="w-5 h-5" />
              </div>
              <div>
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
                <div>
                  <div className="flex items-center gap-2">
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

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => onApproveRequest(req.id, 15)}
                    className="flex items-center gap-1 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold px-3 py-1.5 rounded-xl transition-colors shadow-sm"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" /> +15m
                  </button>
                  <button
                    onClick={() => onApproveRequest(req.id, 30)}
                    className="flex items-center gap-1 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold px-3 py-1.5 rounded-xl transition-colors shadow-sm"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" /> +30m
                  </button>
                  <button
                    onClick={() => onRejectRequest(req.id)}
                    className="flex items-center gap-1 bg-slate-700 hover:bg-slate-650 text-slate-300 hover:text-white text-xs font-medium px-3 py-1.5 rounded-xl border border-slate-600 transition-colors"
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
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {[
          { id: 'all', label: 'All Alerts' },
          { id: 'sos', label: '🚨 SOS & Emergency' },
          { id: 'web', label: 'Web Blocks' },
          { id: 'time', label: 'Screen Limits' },
          { id: 'zone', label: 'Location & Zones' },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setFilterType(tab.id)}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors ${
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
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3">
        {filteredAlerts.length === 0 ? (
          <div className="text-center py-10 text-slate-500 text-xs">
            No safety incidents or alerts found in this category.
          </div>
        ) : (
          filteredAlerts.map((alert) => (
            <div
              key={alert.id}
              className="bg-slate-800/60 p-4 rounded-xl border border-slate-700/60 flex items-start justify-between gap-3 transition-colors hover:border-slate-600"
            >
              <div className="flex items-start gap-3">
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

                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-bold text-white">{alert.title}</span>
                    <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-slate-700 text-slate-300">
                      {alert.timestamp}
                    </span>
                  </div>
                  <p className="text-xs text-slate-300 mt-1">{alert.details}</p>
                </div>
              </div>

              <button
                onClick={() => onDismissAlert(alert.id)}
                className="text-slate-500 hover:text-slate-300 p-1 text-xs"
                title="Dismiss alert"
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
