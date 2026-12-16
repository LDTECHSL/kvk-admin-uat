import { useFeedbackState } from "@/lib/use-feedback-state";
import { useEffect, useRef, useState } from "react";
import {
  Wallet,
  Receipt,
  TrendingUp,
  LineChart as LineChartIcon,
  Loader2,
  CalendarDays,
  RefreshCw,
} from "lucide-react";
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";

type Icon = React.ComponentType<{ size?: number; className?: string }>;

export type ModuleDashboardStat = { icon: Icon; label: string; field: string; color: string };

type Props = {
  eyebrow: string;
  title: string;
  subtitle: string;
  stats: [ModuleDashboardStat, ModuleDashboardStat];
  fetcher: (from?: string, to?: string) => Promise<any>;
};

type DashboardData = {
  stats: number[];
  todaysRevenue: number;
  todaysTransactions: number;
  monthlyRevenue: { month: string; revenue: number }[];
  dailyRevenue: { day: string; revenue: number }[];
};

const formatLkr = (amount: number) =>
  `LKR ${amount.toLocaleString("en-LK", { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;

const todayStr = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Colombo" }).format(new Date());
const shiftDay = (iso: string, days: number) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

function StatCard({ icon: Icon, label, value, sub, color }: { icon: Icon; label: string; value: string | number; sub?: string; color: string }) {
  return (
    <div className="surface-panel flex items-center gap-4 p-4 transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lg">
      <span className="flex shrink-0 items-center justify-center rounded-xl" style={{ width: 44, height: 44, backgroundColor: `${color}14`, color }}>
        <Icon size={20} />
      </span>
      <div className="min-w-0">
        <p className="uppercase tracking-wider text-gray-400" style={{ fontSize: 10.5 }}>{label}</p>
        <p className="truncate font-bold tabular-nums tracking-tight text-gray-900" style={{ fontSize: 22, lineHeight: "28px" }}>{value}</p>
        {sub && <p className="text-gray-400" style={{ fontSize: 10.5 }}>{sub}</p>}
      </div>
    </div>
  );
}

function PanelHeader({ icon: Icon, title, sub, color }: { icon: Icon; title: string; sub?: string; color: string }) {
  return (
    <div className="flex items-center gap-3">
      <span className="flex h-9 w-9 items-center justify-center rounded-xl" style={{ backgroundColor: `${color}1a`, color }}>
        <Icon size={17} />
      </span>
      <div>
        <h3 className="font-semibold leading-tight text-gray-900" style={{ fontSize: 14 }}>{title}</h3>
        {sub && <p className="text-gray-500" style={{ fontSize: 11.5 }}>{sub}</p>}
      </div>
    </div>
  );
}

export default function ModuleDashboard({ eyebrow, title, subtitle, stats, fetcher }: Props) {
  const [data, setData] = useState<DashboardData | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isRangeLoading, setIsRangeLoading] = useState(false);
  const [error, setError] = useFeedbackState<string>("", "error");
  const hasLoaded = useRef(false);
  const [range, setRange] = useState(() => ({ from: todayStr(), to: todayStr() }));

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [range.from, range.to]);

  const load = async () => {
    if (hasLoaded.current) setIsRangeLoading(true);
    else setIsLoading(true);
    setError("");
    try {
      const response = await fetcher(range.from, range.to);
      const payload = response?.additionalData?.response ?? response?.response ?? response ?? null;
      if (!payload) {
        setError("Failed to load dashboard.");
        setData(null);
        return;
      }
      setData({
        stats: stats.map((s) => Number(payload[s.field] ?? 0)),
        todaysRevenue: payload.rangeRevenue ?? payload.todaysRevenue ?? 0,
        todaysTransactions: payload.todaysTransactions ?? 0,
        monthlyRevenue: Array.isArray(payload.monthlyRevenue) ? payload.monthlyRevenue : [],
        dailyRevenue: Array.isArray(payload.dailyRevenue) ? payload.dailyRevenue : [],
      });
    } catch {
      setError("Failed to load dashboard.");
      setData(null);
    } finally {
      hasLoaded.current = true;
      setIsRangeLoading(false);
      setIsLoading(false);
    }
  };

  const t = todayStr();
  const presets = [
    { label: "Today", from: t, to: t },
    { label: "Yesterday", from: shiftDay(t, -1), to: shiftDay(t, -1) },
    { label: "Last 7 days", from: shiftDay(t, -6), to: t },
    { label: "This month", from: `${t.slice(0, 7)}-01`, to: t },
    { label: "Last 30 days", from: shiftDay(t, -29), to: t },
  ];
  const isToday = range.from === range.to && range.from === t;
  const rangeLabel = range.from === range.to ? range.from : `${range.from} → ${range.to}`;

  if (isLoading && !data) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Loader2 size={28} className="animate-spin text-[#315bea]" />
      </div>
    );
  }
  if (error && !data) {
    return (
      <div className="page-container">
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-red-700" style={{ fontSize: 13 }}>{error}</div>
      </div>
    );
  }
  if (!data) return null;

  const gid = `${eyebrow.replace(/\W/g, "")}Bar`;
  const axisTick = { fontSize: 11, fill: "#8a94a6" };
  const tooltipStyle = { borderRadius: 12, border: "1px solid #e5e7eb", fontSize: 12, boxShadow: "0 8px 24px rgba(15,27,51,0.08)" };
  const kFmt = (v: unknown) => `${Math.round(Number(v) / 1000)}k`;

  return (
    <div className="page-container">
      <div className="space-y-6">
        <div>
          <p className="eyebrow">{eyebrow}</p>
          <h1 className="page-heading">{title}</h1>
          <p className="mt-1 text-gray-500" style={{ fontSize: 13 }}>{subtitle}</p>
        </div>

        <div className="surface-panel p-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="mr-1 inline-flex items-center gap-1.5 text-gray-500" style={{ fontSize: 12 }}>
              <CalendarDays size={14} /> Revenue range
            </span>
            {presets.map((p) => {
              const active = p.from === range.from && p.to === range.to;
              return (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => setRange({ from: p.from, to: p.to })}
                  className={`cursor-pointer rounded-full px-3 font-medium transition ${active ? "bg-gray-900 text-white" : "bg-gray-100 text-gray-600 hover:bg-gray-200"}`}
                  style={{ minHeight: 30, fontSize: 11.5 }}
                >
                  {p.label}
                </button>
              );
            })}
            <span className="mx-1 hidden h-5 w-px bg-gray-200 sm:block" />
            <input type="date" value={range.from} max={range.to} aria-label="From date"
              onChange={(e) => e.target.value && setRange((r) => ({ ...r, from: e.target.value }))}
              className="rounded-lg border border-gray-200 bg-white px-2.5 text-gray-700" style={{ minHeight: 32, fontSize: 12 }} />
            <span className="text-gray-400" style={{ fontSize: 12 }}>to</span>
            <input type="date" value={range.to} min={range.from} max={t} aria-label="To date"
              onChange={(e) => e.target.value && setRange((r) => ({ ...r, to: e.target.value }))}
              className="rounded-lg border border-gray-200 bg-white px-2.5 text-gray-700" style={{ minHeight: 32, fontSize: 12 }} />
            {isRangeLoading && (
              <span className="inline-flex items-center gap-1.5 text-[#315bea]" style={{ fontSize: 11.5 }} role="status">
                <RefreshCw size={13} className="animate-spin" /> Loading {rangeLabel}...
              </span>
            )}
          </div>
          <div className="relative mt-3 h-1 overflow-hidden rounded-full bg-gray-100" style={{ opacity: isRangeLoading ? 1 : 0, transition: "opacity .2s" }} aria-hidden>
            <style>{"@keyframes modProgress{0%{left:-40%}100%{left:100%}}"}</style>
            <div className="absolute top-0 h-full w-2/5 rounded-full bg-gradient-to-r from-transparent via-[#315bea] to-transparent" style={{ animation: "modProgress 1.1s ease-in-out infinite" }} />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard icon={stats[0].icon} label={stats[0].label} value={data.stats[0]} color={stats[0].color} />
          <StatCard icon={stats[1].icon} label={stats[1].label} value={data.stats[1]} color={stats[1].color} />
          <div className={`transition-opacity ${isRangeLoading ? "animate-pulse opacity-50" : ""}`}>
            <StatCard icon={Wallet} label={isToday ? "Today's Revenue" : "Revenue"} value={formatLkr(data.todaysRevenue)} sub={isToday ? undefined : rangeLabel} color="#f59e0b" />
          </div>
          <StatCard icon={Receipt} label="Today's Transactions" value={data.todaysTransactions} color="#10b981" />
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="surface-panel p-5">
            <PanelHeader icon={TrendingUp} title="Monthly Revenue Comparison" sub="Last 6 months" color="#2563eb" />
            <div className="mt-3">
              <ResponsiveContainer width="100%" height={280}>
                <BarChart data={data.monthlyRevenue} margin={{ left: 8, right: 8 }}>
                  <defs>
                    <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#315bea" stopOpacity={0.95} />
                      <stop offset="100%" stopColor="#17243b" stopOpacity={0.9} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#eef0f4" />
                  <XAxis dataKey="month" tick={axisTick} axisLine={false} tickLine={false} />
                  <YAxis tick={axisTick} axisLine={false} tickLine={false} tickFormatter={kFmt} />
                  <Tooltip cursor={{ fill: "rgba(49,91,234,0.06)" }} formatter={(v) => [formatLkr(Number(v)), "Revenue"] as [string, string]} contentStyle={tooltipStyle} />
                  <Bar dataKey="revenue" fill={`url(#${gid})`} radius={[8, 8, 0, 0]} animationDuration={1100} animationEasing="ease-out" maxBarSize={52} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="surface-panel p-5">
            <PanelHeader icon={LineChartIcon} title="Daily Revenue" sub="Last 14 days" color="#10b981" />
            <div className="mt-3">
              <ResponsiveContainer width="100%" height={280}>
                <AreaChart data={data.dailyRevenue} margin={{ left: 8, right: 8 }}>
                  <defs>
                    <linearGradient id={`${gid}Area`} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#10b981" stopOpacity={0.3} />
                      <stop offset="100%" stopColor="#10b981" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#eef0f4" />
                  <XAxis dataKey="day" tick={axisTick} axisLine={false} tickLine={false} interval="preserveStartEnd" />
                  <YAxis tick={axisTick} axisLine={false} tickLine={false} tickFormatter={kFmt} />
                  <Tooltip formatter={(v) => [formatLkr(Number(v)), "Revenue"] as [string, string]} contentStyle={tooltipStyle} />
                  <Area type="monotone" dataKey="revenue" stroke="#10b981" strokeWidth={2.5} fill={`url(#${gid}Area)`} dot={{ r: 3, fill: "#10b981", strokeWidth: 0 }} activeDot={{ r: 5 }} animationDuration={1200} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
