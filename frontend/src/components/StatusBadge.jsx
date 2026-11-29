const styles = {
  UP: "bg-emerald-500/10 text-emerald-400",
  DOWN: "bg-rose-500/10 text-rose-400",
  PAUSED: "bg-amber-500/10 text-amber-400",
  UNKNOWN: "bg-slate-500/10 text-slate-400"
};


export default function StatusBadge({
  status,
  isActive
}) {
  const displayStatus = isActive
    ? status
    : "PAUSED";

  return (
    <span
      className={`
        inline-flex items-center gap-2
        rounded-full px-3 py-1
        text-xs font-medium
        ${styles[displayStatus] || styles.UNKNOWN}
      `}
    >
      <span className="h-2 w-2 rounded-full bg-current" />

      {displayStatus}
    </span>
  );
}