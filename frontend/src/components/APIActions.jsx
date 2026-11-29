import {
  Play,
  PauseCircle,
  PlayCircle,
  Pencil,
  Trash2,
  LoaderCircle,
} from "lucide-react";

const buttonClass =
  "rounded-lg p-2 transition-colors hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-40";

export default function APIActions({
  monitor,
  busy,
  disabled,
  onCheck,
  onToggle,
  onEdit,
  onDelete,
}) {
  return (
    <div className="flex items-center justify-end gap-1">
      {busy ? (
        <LoaderCircle
          size={20}
          className="mr-2 animate-spin text-sky-400"
          aria-label="Processing"
        />
      ) : (
        <button
          type="button"
          title="Check Now"
          aria-label={`Check ${monitor.name} now`}
          disabled={disabled}
          onClick={() => onCheck(monitor.api_id)}
          className={`${buttonClass} text-sky-400`}
        >
          <Play size={18} />
        </button>
      )}

      <button
        type="button"
        title={monitor.is_active ? "Pause" : "Resume"}
        aria-label={`${monitor.is_active ? "Pause" : "Resume"} ${monitor.name}`}
        disabled={disabled}
        onClick={() => onToggle(monitor.api_id)}
        className={`${buttonClass} ${
          monitor.is_active
            ? "text-amber-400"
            : "text-emerald-400"
        }`}
      >
        {monitor.is_active ? (
          <PauseCircle size={18} />
        ) : (
          <PlayCircle size={18} />
        )}
      </button>

      <button
        type="button"
        title="Edit API"
        aria-label={`Edit ${monitor.name}`}
        disabled={disabled}
        onClick={() => onEdit(monitor.api_id)}
        className={`${buttonClass} text-slate-400`}
      >
        <Pencil size={18} />
      </button>

      <button
        type="button"
        title="Delete API"
        aria-label={`Delete ${monitor.name}`}
        disabled={disabled}
        onClick={() => onDelete(monitor)}
        className={`${buttonClass} text-rose-400`}
      >
        <Trash2 size={18} />
      </button>
    </div>
  );
}