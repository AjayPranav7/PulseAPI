import { useState, lazy, Suspense } from "react";

import {
  Activity,
  Layers,
  Timer,
  AlertCircle,
  RefreshCw,
  Plus,
  CheckCircle2,
  BarChart3,
} from "lucide-react";

import { api } from "./services/api";
import StatCard from "./components/StatCard";
import StatusBadge from "./components/StatusBadge";
import APIForm from "./components/APIForm";
import APIActions from "./components/APIActions";
import useDashboard from "./hooks/useDashboard";

const APIDetails = lazy(() => import("./components/APIDetails"));

function formatMetric(value, unit = "") {
  return value == null ? "N/A" : `${value.toFixed(2)}${unit}`;
}

function configurationPayload(config) {
  return {
    name: config.name,
    url: config.url,
    expected_status: config.expected_status,
    check_interval: config.check_interval,
    timeout: config.timeout,
    is_active: config.is_active,
  };
}

export default function App() {
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [showForm, setShowForm] = useState(false);
  const [editingAPI, setEditingAPI] = useState(null);
  const [busyAPI, setBusyAPI] = useState(null);

  const [selectedAPIId, setSelectedAPIId] = useState(null);

  const [autoRefresh, setAutoRefresh] = useState(true);

  const pollingEnabled =
    autoRefresh && busyAPI === null && !showForm && selectedAPIId === null;

  const {
    overview,
    monitors,
    loading,
    refreshing,
    dashboardError,
    lastUpdated,
    loadDashboard,
    clearDashboardError,
  } = useDashboard(pollingEnabled);

  const controlsDisabled =
    loading || busyAPI !== null || showForm || selectedAPIId !== null;

  const visibleError = error || dashboardError;

  // Open the create form
  function handleAdd() {
    setEditingAPI(null);
    setError("");
    setSuccess("");
    setShowForm(true);
  }

  // Close the form
  function handleCloseForm() {
    setShowForm(false);
    setEditingAPI(null);
  }

  // Create or update an API
  async function handleSave(payload) {
    setError("");
    setSuccess("");

    if (editingAPI) {
      await api.updateAPI(editingAPI.id, payload);
      setSuccess("API updated successfully.");
    } else {
      await api.createAPI(payload);
      setSuccess("API added successfully.");
    }

    handleCloseForm();
    await loadDashboard();
  }

  // Retrieve configuration and open edit form
  async function handleEdit(id) {
    setBusyAPI(id);
    setError("");
    setSuccess("");

    try {
      const config = await api.getAPI(id);

      setEditingAPI(config);
      setShowForm(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyAPI(null);
    }
  }

  // Pause or resume automatic monitoring
  async function handleToggle(id) {
    setBusyAPI(id);
    setError("");
    setSuccess("");

    try {
      const config = await api.getAPI(id);

      const payload = {
        ...configurationPayload(config),
        is_active: !config.is_active,
      };

      await api.updateAPI(id, payload);

      setSuccess(
        payload.is_active
          ? "API monitoring resumed."
          : "API monitoring paused.",
      );

      await loadDashboard();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyAPI(null);
    }
  }

  // Manually check an API
  async function handleCheck(id) {
    setBusyAPI(id);
    setError("");
    setSuccess("");

    try {
      const log = await api.checkAPI(id);

      setSuccess(
        log.is_up
          ? "Manual check completed: API is UP."
          : `Manual check completed: API is DOWN. ${log.error_message || ""}`,
      );

      await loadDashboard();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyAPI(null);
    }
  }

  // Delete an API and its monitoring history
  async function handleDelete(monitor) {
    const confirmed = window.confirm(
      `Delete "${monitor.name}"?\n\n` +
        "Its monitoring history will also be permanently deleted.",
    );

    if (!confirmed) return;

    setBusyAPI(monitor.api_id);
    setError("");
    setSuccess("");

    try {
      await api.deleteAPI(monitor.api_id);

      setSuccess("API deleted successfully.");

      await loadDashboard();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyAPI(null);
    }
  }

  return (
    <div className="min-h-screen bg-[#0b1120] text-slate-100">
      {/* Header */}
      <header className="border-b border-slate-800 bg-[#101827]">
        <div className="mx-auto flex max-w-7xl items-center gap-3 px-6 py-5">
          <Activity size={28} className="text-sky-400" />

          <h1 className="text-xl font-bold">PulseAPI</h1>

          <span className="ml-auto hidden text-sm text-slate-400 sm:block">
            API Monitoring Dashboard
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-6 py-8">
        {/* Dashboard heading */}
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-3xl font-bold">Dashboard</h2>

            <p className="mt-2 text-slate-400">
              Monitor availability and API performance.
            </p>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-4">
            <button
              type="button"
              role="switch"
              aria-checked={autoRefresh}
              aria-label="Automatic dashboard refresh"
              onClick={() => setAutoRefresh((previous) => !previous)}
              className="flex items-center gap-2"
            >
              <span
                className={`relative h-6 w-11 rounded-full transition-colors ${
                  autoRefresh ? "bg-emerald-500" : "bg-slate-700"
                }`}
              >
                <span
                  className={`absolute top-1 h-4 w-4 rounded-full bg-white transition-all ${
                    autoRefresh ? "left-6" : "left-1"
                  }`}
                />
              </span>

              <span className="text-sm text-slate-300">
                Auto-refresh {autoRefresh ? "ON" : "OFF"}
              </span>
            </button>

            <span className="text-xs text-slate-500">
              Last updated:{" "}
              {lastUpdated
                ? lastUpdated.toLocaleTimeString("en-IN", {
                    hour12: false,
                  })
                : "Not yet updated"}
            </span>

            {refreshing && (
              <span className="flex items-center gap-1 text-xs text-sky-400">
                <RefreshCw size={12} className="animate-spin" />
                Updating...
              </span>
            )}
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => loadDashboard({ background: true })}
              disabled={controlsDisabled || refreshing}
              className="flex items-center gap-2 rounded-lg border border-slate-700 px-4 py-2 text-slate-300 hover:bg-slate-800 disabled:opacity-50"
            >
              <RefreshCw
                size={16}
                className={refreshing ? "animate-spin" : ""}
              />

              {refreshing ? "Refreshing..." : "Refresh"}
            </button>

            <button
              onClick={handleAdd}
              disabled={controlsDisabled}
              className="flex items-center gap-2 rounded-lg bg-sky-600 px-4 py-2 font-medium text-white hover:bg-sky-500 disabled:opacity-50"
            >
              <Plus size={18} />
              Add API
            </button>
          </div>
        </div>

        {/* Error message */}
        {visibleError && (
          <div
            role="alert"
            className="mb-6 flex items-center gap-3 rounded-lg border border-rose-500/30 bg-rose-500/10 p-4 text-rose-400"
          >
            <AlertCircle size={20} />

            <span className="flex-1">{visibleError}</span>

            <button
              onClick={() => {
                setError("");
                clearDashboardError();
              }}
              aria-label="Dismiss error"
            >
              ×
            </button>
          </div>
        )}

        {/* Operation feedback */}
        {success && (
          <div
            role="status"
            className="mb-6 flex items-center gap-3 rounded-lg border border-sky-500/30 bg-sky-500/10 p-4 text-sky-300"
          >
            <CheckCircle2 size={20} />

            <span className="flex-1">{success}</span>

            <button onClick={() => setSuccess("")} aria-label="Dismiss message">
              ×
            </button>
          </div>
        )}

        {/* Initial loading */}
        {loading && !overview && (
          <p className="py-10 text-center text-slate-400">
            Loading dashboard...
          </p>
        )}

        {/* Analytics cards */}
        {overview && (
          <div className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              title="Total APIs"
              value={overview.total_apis}
              subtitle={`${overview.active_apis} active · ${overview.paused_apis} paused`}
              icon={Layers}
            />

            <StatCard
              title="Overall Uptime"
              value={formatMetric(overview.uptime_percentage, "%")}
              subtitle="All recorded monitoring checks"
              icon={Activity}
              color="text-emerald-400"
            />

            <StatCard
              title="Avg Response Time"
              value={formatMetric(overview.avg_response_time_ms, " ms")}
              subtitle="Across measured responses"
              icon={Timer}
              color="text-sky-400"
            />

            <StatCard
              title="Failed Checks"
              value={overview.failed_checks}
              subtitle={`${overview.total_checks} total checks`}
              icon={AlertCircle}
              color="text-rose-400"
            />
          </div>
        )}

        {/* Monitored API table */}
        <section className="overflow-hidden rounded-xl border border-slate-800 bg-[#151e2e]">
          <div className="flex items-center justify-between border-b border-slate-800 p-5">
            <h3 className="text-lg font-semibold">Monitored APIs</h3>

            <span className="text-sm text-slate-400">
              {monitors.length} APIs
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-left">
              <thead className="bg-[#101827] text-sm text-slate-400">
                <tr>
                  <th className="px-5 py-4">API</th>
                  <th className="px-5 py-4">Status</th>
                  <th className="px-5 py-4">Uptime</th>
                  <th className="px-5 py-4">Avg Response</th>
                  <th className="px-5 py-4">Checks</th>
                  <th className="px-5 py-4 text-right">Actions</th>
                </tr>
              </thead>

              <tbody>
                {monitors.map((monitor) => (
                  <tr
                    key={monitor.api_id}
                    className="border-t border-slate-800 hover:bg-slate-800/30"
                  >
                    <td className="px-5 py-4">
                      <button
                        type="button"
                        disabled={controlsDisabled}
                        onClick={() => setSelectedAPIId(monitor.api_id)}
                        title="View API analytics and history"
                        className="flex items-center gap-2 text-left font-medium text-slate-100 hover:text-sky-400 disabled:opacity-50"
                      >
                        <BarChart3
                          size={16}
                          className="shrink-0 text-sky-400"
                        />

                        {monitor.name}
                      </button>

                      <p
                        title={monitor.url}
                        className="mt-1 max-w-[260px] truncate text-xs text-slate-400"
                      >
                        {monitor.url}
                      </p>
                    </td>

                    <td className="px-5 py-4">
                      <StatusBadge
                        status={monitor.latest_status}
                        isActive={monitor.is_active}
                      />
                    </td>

                    <td className="px-5 py-4 text-sm">
                      {formatMetric(monitor.uptime_percentage, "%")}
                    </td>

                    <td className="px-5 py-4 text-sm">
                      {formatMetric(monitor.avg_response_time_ms, " ms")}
                    </td>

                    <td className="px-5 py-4 text-sm">
                      {monitor.total_checks}
                    </td>

                    <td className="px-5 py-4">
                      <APIActions
                        monitor={monitor}
                        busy={busyAPI === monitor.api_id}
                        disabled={controlsDisabled}
                        onCheck={handleCheck}
                        onToggle={handleToggle}
                        onEdit={handleEdit}
                        onDelete={handleDelete}
                      />
                    </td>
                  </tr>
                ))}

                {monitors.length === 0 && !loading && (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-5 py-12 text-center text-slate-400"
                    >
                      {visibleError
                        ? "Unable to load APIs."
                        : "No APIs registered. Add an API to start monitoring."}
                      {dashboardError && overview && (
                        <p className="mb-6 text-sm text-amber-400">
                          Displaying previously retrieved data. The latest
                          refresh was unsuccessful.
                        </p>
                      )}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </main>

      {/* Create and edit modal */}
      {showForm && (
        <APIForm
          initialData={editingAPI}
          onSubmit={handleSave}
          onClose={handleCloseForm}
        />
      )}
      {selectedAPIId !== null && (
        <Suspense
          fallback={
            <div
              role="status"
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm"
            >
              <div className="flex items-center gap-3 rounded-xl border border-slate-700 bg-[#151e2e] p-6 text-slate-300">
                <RefreshCw size={22} className="animate-spin text-sky-400" />
                Loading API analytics...
              </div>
            </div>
          }
        >
          <APIDetails
            key={selectedAPIId}
            apiId={selectedAPIId}
            autoRefresh={autoRefresh}
            onClose={() => setSelectedAPIId(null)}
          />
        </Suspense>
      )}
    </div>
  );
}
