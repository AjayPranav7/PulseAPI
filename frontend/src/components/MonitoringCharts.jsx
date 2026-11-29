import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
} from "recharts";

import {
  formatMetric,
  formatTimestamp,
  toTimestamp,
} from "../utils/formatters";

const tooltipStyle = {
  backgroundColor: "#151e2e",
  border: "1px solid #334155",
  borderRadius: "8px",
  color: "#e2e8f0",
};

export default function MonitoringCharts({
  analytics,
  logs,
}) {
  const chartData = [...logs]
    .reverse()
    .map((log) => ({
      id: log.id,
      timestamp: toTimestamp(log.checked_at),
      response_time_ms: log.response_time_ms,
    }))
    .filter((log) => log.timestamp !== null);

  const hasLatencyData = chartData.some(
    (log) => log.response_time_ms !== null
  );

  const uptimeData = [
    {
      name: "Successful",
      value: analytics.successful_checks,
      fill: "#34d399",
    },
    {
      name: "Failed",
      value: analytics.failed_checks,
      fill: "#fb7185",
    },
  ].filter((item) => item.value > 0);

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
      {/* Response time line chart */}
      <section className="min-w-0 rounded-xl border border-slate-800 bg-[#151e2e] p-5 lg:col-span-2">
        <h3 className="font-semibold text-slate-100">
          Response Time History
        </h3>

        <p className="mt-1 text-xs text-slate-400">
          Latest {logs.length} recorded checks
        </p>

        {hasLatencyData ? (
          <div className="mt-6 h-64 w-full">
            <ResponsiveContainer
              width="100%"
              height="100%"
            >
              <LineChart
                data={chartData}
                margin={{
                  top: 5,
                  right: 15,
                  left: 0,
                  bottom: 5,
                }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="#334155"
                  vertical={false}
                />

                <XAxis
                  dataKey="timestamp"
                  type="number"
                  scale="time"
                  domain={["dataMin", "dataMax"]}
                  tickFormatter={(value) =>
                    formatTimestamp(value, false)
                  }
                  stroke="#64748b"
                  tick={{
                    fontSize: 11,
                    fill: "#94a3b8",
                  }}
                  minTickGap={30}
                />

                <YAxis
                  domain={[0, "auto"]}
                  stroke="#64748b"
                  tick={{
                    fontSize: 11,
                    fill: "#94a3b8",
                  }}
                  width={60}
                  unit=" ms"
                />

                <Tooltip
                  contentStyle={tooltipStyle}
                  labelStyle={{
                    color: "#94a3b8",
                  }}
                  labelFormatter={(value) =>
                    formatTimestamp(value)
                  }
                  formatter={(value) => [
                    formatMetric(value, " ms"),
                    "Response Time",
                  ]}
                />

                <Line
                  type="linear"
                  dataKey="response_time_ms"
                  stroke="#38bdf8"
                  strokeWidth={2}
                  dot={{ r: 2 }}
                  activeDot={{ r: 5 }}
                  connectNulls={false}
                  isAnimationActive={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <div className="flex h-64 items-center justify-center text-center text-sm text-slate-400">
            No measured response times available.
          </div>
        )}

        <p className="mt-3 text-xs text-slate-500">
          Gaps indicate checks without a measured HTTP
          response time.
        </p>
      </section>

      {/* Uptime doughnut chart */}
      <section className="min-w-0 rounded-xl border border-slate-800 bg-[#151e2e] p-5">
        <h3 className="font-semibold text-slate-100">
          Check Distribution
        </h3>

        <p className="mt-1 text-xs text-slate-400">
          All recorded checks
        </p>

        {analytics.total_checks > 0 ? (
          <div className="relative mt-3 h-52">
            <ResponsiveContainer
              width="100%"
              height="100%"
            >
              <PieChart>
                <Pie
                  data={uptimeData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius="65%"
                  outerRadius="90%"
                  stroke="none"
                  isAnimationActive={false}
                />

                <Tooltip
                  contentStyle={tooltipStyle}
                  itemStyle={{
                    color: "#e2e8f0",
                  }}
                />
              </PieChart>
            </ResponsiveContainer>

            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-2xl font-bold text-slate-100">
                {formatMetric(
                  analytics.uptime_percentage,
                  "%"
                )}
              </span>

              <span className="text-xs text-slate-400">
                Uptime
              </span>
            </div>
          </div>
        ) : (
          <div className="flex h-52 items-center justify-center text-sm text-slate-400">
            No monitoring checks yet.
          </div>
        )}

        <div className="mt-4 space-y-3 text-sm">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 text-slate-400">
              <span className="h-3 w-3 rounded-full bg-emerald-400" />
              Successful
            </span>

            <span className="font-medium text-emerald-400">
              {analytics.successful_checks}
            </span>
          </div>

          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 text-slate-400">
              <span className="h-3 w-3 rounded-full bg-rose-400" />
              Failed
            </span>

            <span className="font-medium text-rose-400">
              {analytics.failed_checks}
            </span>
          </div>

          <div className="flex items-center justify-between border-t border-slate-700 pt-3">
            <span className="text-slate-400">
              Total Checks
            </span>

            <span className="font-semibold">
              {analytics.total_checks}
            </span>
          </div>
        </div>
      </section>
    </div>
  );
}