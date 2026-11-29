export default function StatCard({
  title,
  value,
  subtitle,
  icon: Icon,
  color = "text-slate-100"
}) {
  return (
    <div className="rounded-xl border border-slate-800 bg-[#151e2e] p-5">

      <div className="flex items-center justify-between">

        <p className="text-sm text-slate-400">
          {title}
        </p>

        <Icon
          size={20}
          className="text-slate-400"
        />

      </div>

      <h2 className={`mt-4 text-3xl font-bold ${color}`}>
        {value}
      </h2>

      <p className="mt-2 text-xs text-slate-400">
        {subtitle}
      </p>

    </div>
  );
}