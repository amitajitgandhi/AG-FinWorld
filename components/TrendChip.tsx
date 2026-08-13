import { formatINR, formatPct } from '@/lib/format';

export default function TrendChip({
  label,
  changeAbs,
  changePct,
}: {
  label: string;
  changeAbs: number | null;
  changePct: number | null;
}) {
  if (changeAbs === null) {
    return (
      <div className="flex-1 rounded-xl bg-gray-50 px-3 py-2 text-center">
        <p className="text-[11px] text-gray-400">{label}</p>
        <p className="text-sm text-gray-400">No data</p>
      </div>
    );
  }
  const positive = changeAbs >= 0;
  return (
    <div
      className={`flex-1 rounded-xl px-3 py-2 text-center ${
        positive ? 'bg-brand-50' : 'bg-red-50'
      }`}
    >
      <p className="text-[11px] text-gray-500">{label}</p>
      <p className={`text-sm font-semibold ${positive ? 'text-brand-700' : 'text-red-600'}`}>
        {positive ? '▲' : '▼'} {formatINR(Math.abs(changeAbs))}
      </p>
      <p className={`text-[11px] ${positive ? 'text-brand-600' : 'text-red-500'}`}>
        {formatPct(changePct)}
      </p>
    </div>
  );
}
