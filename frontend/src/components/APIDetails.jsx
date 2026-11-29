import { useEffect, useRef, useState } from "react";
import { REFRESH_INTERVAL } from "../hooks/useDashboard";
import {
  X,
  RefreshCw,
  Activity,
  Timer,
  ArrowDown,
  ArrowUp,
  AlertCircle,
} from "lucide-react";

import { api } from "../services/api";

import StatCard from "./StatCard";
import StatusBadge from "./StatusBadge";
import MonitoringCharts from "./MonitoringCharts";
import LogsTable from "./LogsTable";

import { formatMetric, formatDateTime } from "../utils/formatters";

export default function APIDetails({ apiId, autoRefresh, onClose }) {
  const dialogRef = useRef(null);

  const [limit, setLimit] = useState(50);
  const [refreshKey, setRefreshKey] = useState(0);
  const [result, setResult] = useState(null);

  const dataKey = `${apiId}:${limit}`;

  const requestKey = `${dataKey}:${refreshKey}`;

  const loading = result?.key !== requestKey;

  const hasCurrentData =
    result?.dataKey === dataKey && result?.analytics != null;

  const analytics = hasCurrentData ? result.analytics : null;

  const logs = hasCurrentData ? result.logs : [];

  const lastUpdated = hasCurrentData ? result.lastUpdated : null;

  const error = loading ? "" : result?.error || "";

  // Open the native browser dialog
  useEffect(() => {
    const dialog = dialogRef.current;

    if (!dialog.open) {
      dialog.showModal();
    }

    return () => {
      if (dialog.open) {
        dialog.close();
      }
    };
  }, []);

  // Retrieve analytics and monitoring history
  useEffect(() => {
    const controller = new AbortController();

    let active = true;

    async function loadDetails() {
      try {
        const [analyticsData, logsData] = await Promise.all([
          api.getAnalytics(apiId, controller.signal),

          api.getLogs(apiId, limit, controller.signal),
        ]);

        if (active) {
          setResult({
            key: requestKey,
            dataKey,
            analytics: analyticsData,
            logs: logsData,
            lastUpdated: new Date(),
            error: "",
          });
        }
      } catch (err) {
        controller.abort();

        if (active) {
          setResult((previous) => {
            const keepPrevious = previous?.dataKey === dataKey;

            return {
              key: requestKey,
              dataKey,

              analytics: keepPrevious ? previous.analytics : null,

              logs: keepPrevious ? previous.logs : [],

              lastUpdated: keepPrevious ? previous.lastUpdated : null,

              error: err.message,
            };
          });
        }
      }
    }

    loadDetails();

    return () => {
      active = false;
      controller.abort();
    };
  }, [apiId, limit, dataKey, requestKey]);

  //Automatic Refresh Effect
  useEffect(() => {
    if (!autoRefresh || loading) {
      return;
    }

    const timeoutId = setTimeout(() => {
      setRefreshKey((previous) => previous + 1);
    }, REFRESH_INTERVAL);

    return () => {
      clearTimeout(timeoutId);
    };
  }, [autoRefresh, loading, requestKey]);

  function handleRefresh() {
    setRefreshKey((previous) => previous + 1);
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="api-details-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      className="m-auto max-h-[92vh] w-[95vw] max-w-6xl overflow-y-auto rounded-2xl border border-slate-700 bg-[#0b1120] text-slate-100 shadow-2xl backdrop:bg-black/75"
    >
      {/* Details header */}
      <header className="sticky top-0 z-20 flex items-start justify-between gap-4 border-b border-slate-800 bg-[#101827] p-6">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-3">
            <Activity size={24} className="text-sky-400" />

            <h2
              id="api-details-title"
              className="break-words text-xl font-bold"
            >
              {analytics?.name || "API Details"}
            </h2>

            {analytics && (
              <StatusBadge
                status={analytics.latest_status}
                isActive={analytics.is_active}
              />
            )}
          </div>

          {analytics && (
            <p className="mt-2 break-all text-sm text-slate-400">
              {analytics.url}
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close API details"
          className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-white"
        >
          <X size={22} />
        </button>
      </header>

      <div className="space-y-6 p-6">
        {/* Filter and refresh controls */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h3 className="text-lg font-semibold">Performance Analytics</h3>

            <p className="mt-1 text-xs text-slate-400">
              Latest check: {formatDateTime(analytics?.latest_checked_at)}
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-3 text-xs">
              <span
                className={autoRefresh ? "text-emerald-400" : "text-slate-500"}
              >
                ● Auto-refresh {autoRefresh ? "ON" : "OFF"}
              </span>

              <span className="text-slate-500">
                Last updated:{" "}
                {lastUpdated
                  ? lastUpdated.toLocaleTimeString("en-IN", {
                      hour12: false,
                    })
                  : "Not yet updated"}
              </span>

              {loading && analytics && (
                <span className="text-sky-400">Updating...</span>
              )}

              {error && analytics && (
                <span className="text-amber-400">Displaying previous data</span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label htmlFor="history-limit" className="text-sm text-slate-400">
              History
            </label>

            <select
              id="history-limit"
              value={limit}
              onChange={(event) => {
                setLimit(Number(event.target.value));

                setRefreshKey((previous) => previous + 1);
              }}
              className="rounded-lg border border-slate-700 bg-[#151e2e] px-3 py-2 text-sm text-slate-100 outline-none focus:border-sky-400"
            >
              <option value={25}>Last 25 checks</option>

              <option value={50}>Last 50 checks</option>

              <option value={100}>Last 100 checks</option>

              <option value={200}>Last 200 checks</option>
            </select>

            <button
              type="button"
              onClick={handleRefresh}
              disabled={loading}
              className="flex items-center gap-2 rounded-lg border border-slate-700 px-4 py-2 text-sm text-slate-300 hover:bg-slate-800 disabled:opacity-50"
            >
              <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
              Refresh
            </button>
          </div>
        </div>

        {/* Error message */}
        {error && (
          <div
            role="alert"
            className="flex items-center gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-400"
          >
            <AlertCircle size={20} />

            <span>{error}</span>
          </div>
        )}

        {/* Loading indicator */}
        {loading && !analytics && (
          <div
            role="status"
            className="flex min-h-64 items-center justify-center gap-3 text-slate-400"
          >
            <RefreshCw size={20} className="animate-spin text-sky-400" />
            Loading API details...
          </div>
        )}

        {/* Individual API analytics */}
        {analytics && (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <StatCard
                title="Uptime"
                value={formatMetric(analytics.uptime_percentage, "%")}
                subtitle="All recorded checks"
                icon={Activity}
                color="text-emerald-400"
              />

              <StatCard
                title="Average Response"
                value={formatMetric(analytics.avg_response_time_ms, " ms")}
                subtitle="Measured responses"
                icon={Timer}
                color="text-sky-400"
              />

              <StatCard
                title="Minimum Response"
                value={formatMetric(analytics.min_response_time_ms, " ms")}
                subtitle="Fastest measured response"
                icon={ArrowDown}
              />

              <StatCard
                title="Maximum Response"
                value={formatMetric(analytics.max_response_time_ms, " ms")}
                subtitle="Slowest measured response"
                icon={ArrowUp}
              />
            </div>

            <MonitoringCharts analytics={analytics} logs={logs} />

            <LogsTable logs={logs} />
          </>
        )}
      </div>
    </dialog>
  );
}
