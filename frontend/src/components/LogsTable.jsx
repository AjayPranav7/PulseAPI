import StatusBadge from "./StatusBadge";

import {
  formatMetric,
  formatDateTime,
} from "../utils/formatters";

export default function LogsTable({ logs }) {
  return (
    <section className="overflow-hidden rounded-xl border border-slate-800 bg-[#151e2e]">
      <div className="border-b border-slate-800 p-5">
        <h3 className="font-semibold text-slate-100">
          Monitoring History
        </h3>

        <p className="mt-1 text-xs text-slate-400">
          {logs.length} records · Newest first
        </p>
      </div>

      <div className="max-h-96 overflow-auto">
        <table className="w-full min-w-[780px] text-left">
          <thead className="sticky top-0 z-10 bg-[#101827] text-xs text-slate-400">
            <tr>
              <th className="px-5 py-4">
                Checked At
              </th>

              <th className="px-5 py-4">
                Status
              </th>

              <th className="px-5 py-4">
                HTTP Code
              </th>

              <th className="px-5 py-4">
                Response Time
              </th>

              <th className="px-5 py-4">
                Error Message
              </th>
            </tr>
          </thead>

          <tbody>
            {logs.map((log) => (
              <tr
                key={log.id}
                className="border-t border-slate-800 text-sm hover:bg-slate-800/30"
              >
                <td className="whitespace-nowrap px-5 py-4 text-slate-300">
                  {formatDateTime(log.checked_at)}
                </td>

                <td className="px-5 py-4">
                  <StatusBadge
                    status={log.is_up ? "UP" : "DOWN"}
                    isActive={true}
                  />
                </td>

                <td className="px-5 py-4">
                  {log.status_code ?? "N/A"}
                </td>

                <td className="whitespace-nowrap px-5 py-4">
                  {formatMetric(
                    log.response_time_ms,
                    " ms"
                  )}
                </td>

                <td
                  className={`max-w-xs break-words px-5 py-4 text-xs ${
                    log.error_message
                      ? "text-rose-400"
                      : "text-slate-500"
                  }`}
                >
                  {log.error_message || "—"}
                </td>
              </tr>
            ))}

            {logs.length === 0 && (
              <tr>
                <td
                  colSpan={5}
                  className="px-5 py-12 text-center text-slate-400"
                >
                  No monitoring records available.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}