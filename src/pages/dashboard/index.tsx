import { useFeedbackState } from "@/lib/use-feedback-state";
import { Link } from "react-router-dom";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  ArrowUpRight,
  RefreshCw,
  Users,
  LayoutGrid,
  Wallet,
  Crown,
  TrendingUp,
  LineChart as LineChartIcon,
  PieChart as PieChartIcon,
  CalendarDays,
  Store,
  X,
  ExternalLink,
  Dumbbell,
  Car,
  Coffee,
  Trophy,
  Gamepad2,
  Scissors,
} from "lucide-react";
import {
  BarChart,
  Bar,
  AreaChart,
  Area,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { getEnv } from "@/env";
import { getGymDashboard } from "@/services/gym-dashboard-api";
import { getCarWashDashboard } from "@/services/car-wash-api";
import { getCafeDashboard } from "@/services/cafe-api";
import { getBadmintonDashboard } from "@/services/badminton-api";
import { getGamingDashboard } from "@/services/gaming-api";
import { getSalonDashboard } from "@/services/salon-api";
import { getStaffMembers } from "@/services/staff-api";
import { getHolidays } from "@/services/holidays-api";

type ModuleKey = "gym" | "carWash" | "cafe" | "badminton" | "gaming" | "salon";

type RevenuePoint = { month: string; revenue: number };

type ModuleData = {
  todaysRevenue: number;
  monthlyRevenue: RevenuePoint[];
};

const MODULE_META: Record<ModuleKey, { label: string; color: string; icon: React.ComponentType<{ size?: number; className?: string }> }> = {
  gym: { label: "Gym", color: "#2563eb", icon: Dumbbell },
  carWash: { label: "Car Wash", color: "#f59e0b", icon: Car },
  cafe: { label: "Cafe", color: "#f97316", icon: Coffee },
  badminton: { label: "Badminton", color: "#8b5cf6", icon: Trophy },
  gaming: { label: "Gaming", color: "#10b981", icon: Gamepad2 },
  salon: { label: "Salon", color: "#ec4899", icon: Scissors },
};

const MODULE_ORDER: ModuleKey[] = ["gym", "carWash", "cafe", "badminton", "gaming"];

const emptyModuleData: ModuleData = { todaysRevenue: 0, monthlyRevenue: [] };

const unwrap = (response: any) =>
  response?.additionalData?.response ?? response?.response ?? response ?? null;

const formatLkr = (amount: number) =>
  `LKR ${amount.toLocaleString("en-LK", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  })}`;

type Holiday = {
  id: string;
  date: Date;
  description: string;
};

export default function Dashboard() {
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useFeedbackState<string>("", "error");

  const [staffCount, setStaffCount] = useState(0);
  const [moduleData, setModuleData] = useState<Record<ModuleKey, ModuleData>>({
    gym: emptyModuleData,
    carWash: emptyModuleData,
    cafe: emptyModuleData,
    badminton: emptyModuleData,
    gaming: emptyModuleData,
    salon: emptyModuleData,
  });
  const [holidays, setHolidays] = useState<Holiday[]>([]);
  const [isCashierModalOpen, setIsCashierModalOpen] = useState(false);

  const todayStr = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Colombo" }).format(new Date());
  const shiftDay = (iso: string, days: number) => {
    const d = new Date(`${iso}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().slice(0, 10);
  };
  const [range, setRange] = useState<{ from: string; to: string }>(() => {
    const t = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Colombo" }).format(new Date());
    return { from: t, to: t };
  });
  const hasLoaded = useRef(false);
  const [isRangeLoading, setIsRangeLoading] = useState(false);

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [range.from, range.to]);

  const presets = (() => {
    const t = todayStr();
    return [
      { label: "Today", from: t, to: t },
      { label: "Yesterday", from: shiftDay(t, -1), to: shiftDay(t, -1) },
      { label: "Last 7 days", from: shiftDay(t, -6), to: t },
      { label: "This month", from: `${t.slice(0, 7)}-01`, to: t },
      { label: "Last 30 days", from: shiftDay(t, -29), to: t },
    ];
  })();
  const isSingleDay = range.from === range.to;
  const isToday = isSingleDay && range.from === todayStr();
  const rangeLabel = isToday ? "today" : isSingleDay ? range.from : `${range.from} → ${range.to}`;

  const loadAll = async () => {
    if (hasLoaded.current) setIsRangeLoading(true);
    else setIsLoading(true);
    setError("");

    try {
      const [gym, carWash, cafe, badminton, gaming, salon, staff, holidaysThisYear, holidaysNextYear] =
        await Promise.allSettled([
          getGymDashboard(range.from, range.to),
          getCarWashDashboard(range.from, range.to),
          getCafeDashboard(range.from, range.to),
          getBadmintonDashboard(range.from, range.to),
          getGamingDashboard(range.from, range.to),
          getSalonDashboard(range.from, range.to),
          getStaffMembers(),
          getHolidays(new Date().getFullYear()),
          getHolidays(new Date().getFullYear() + 1),
        ]);

      const extractModule = (settled: PromiseSettledResult<any>): ModuleData => {
        if (settled.status !== "fulfilled") return emptyModuleData;
        const payload = unwrap(settled.value);
        if (!payload) return emptyModuleData;
        return {
          todaysRevenue: Number(payload.rangeRevenue ?? payload.todaysRevenue ?? 0),
          monthlyRevenue: Array.isArray(payload.monthlyRevenue) ? payload.monthlyRevenue : [],
        };
      };

      setModuleData({
        gym: extractModule(gym),
        carWash: extractModule(carWash),
        cafe: extractModule(cafe),
        badminton: extractModule(badminton),
        gaming: extractModule(gaming),
        salon: extractModule(salon),
      });

      if (staff.status === "fulfilled") {
        const staffRows = Array.isArray(staff.value)
          ? staff.value
          : Array.isArray(staff.value?.response)
            ? staff.value.response
            : [];
        setStaffCount(staffRows.length);
      } else {
        setStaffCount(0);
      }

      const holidayRows: any[] = [];
      for (const settled of [holidaysThisYear, holidaysNextYear]) {
        if (settled.status === "fulfilled" && Array.isArray(settled.value)) {
          holidayRows.push(...settled.value);
        } else if (settled.status === "fulfilled" && Array.isArray(settled.value?.response)) {
          holidayRows.push(...settled.value.response);
        }
      }

      const today = new Date();
      today.setHours(0, 0, 0, 0);

      const parsedHolidays: Holiday[] = holidayRows
        .map((h: any) => {
          const date = new Date(`${h.year}-${h.month}-${h.day}T00:00:00`);
          return {
            id: h.id ?? `${h.year}-${h.month}-${h.day}`,
            date,
            description: h.description || "Holiday",
          };
        })
        .filter((h) => !Number.isNaN(h.date.getTime()) && h.date >= today)
        .sort((a, b) => a.date.getTime() - b.date.getTime())
        .slice(0, 7);

      setHolidays(parsedHolidays);
    } catch {
      setError("Failed to load dashboard.");
    } finally {
      hasLoaded.current = true;
      setIsRangeLoading(false);
      setIsLoading(false);
    }
  };

  const todaysRevenueTotal = MODULE_ORDER.reduce(
    (sum, key) => sum + moduleData[key].todaysRevenue,
    0,
  );

  const highestRevenueModule = MODULE_ORDER.reduce<ModuleKey>((highest, key) =>
    moduleData[key].todaysRevenue > moduleData[highest].todaysRevenue ? key : highest,
    "gym",
  );

  const monthCount = Math.max(...MODULE_ORDER.map((key) => moduleData[key].monthlyRevenue.length), 0);
  const combinedMonthlyRevenue: RevenuePoint[] = Array.from({ length: monthCount }).map((_, index) => {
    let label = "";
    let total = 0;
    for (const key of MODULE_ORDER) {
      const point = moduleData[key].monthlyRevenue[index];
      if (point) {
        total += Number(point.revenue ?? 0);
        label = point.month;
      }
    }
    return { month: label, revenue: total };
  });

  const pieData = MODULE_ORDER.map((key) => {
    const arr = moduleData[key].monthlyRevenue;
    const thisMonth = arr.length > 0 ? Number(arr[arr.length - 1].revenue ?? 0) : 0;
    return { key, name: MODULE_META[key].label, value: thisMonth, color: MODULE_META[key].color };
  });
  const pieTotal = pieData.reduce((sum, p) => sum + p.value, 0);

  const { CASHIER_LINKS } = getEnv();

  const openCashierLink = (key: ModuleKey) => {
    const url = (CASHIER_LINKS as any)?.[key];
    if (url) {
      window.open(url, "_blank", "noopener,noreferrer");
    }
  };

  if (isLoading) {
    return (
      <div className="dashboard-loading" role="status" aria-label="Loading workspace overview"><span className="sr-only">Loading dashboard...</span><div className="skeleton h-9 w-72 mb-3" /><div className="skeleton h-4 w-48 mb-8" /><div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">{[0,1,2,3].map(key => <div key={key} className="skeleton h-32" />)}</div><div className="grid grid-cols-1 lg:grid-cols-2 gap-5 mt-6"><div className="skeleton h-80" /><div className="skeleton h-80" /></div></div>
    );
  }

  const kpis = [
    { label: isToday ? "Revenue today" : "Revenue", sub: isToday ? undefined : rangeLabel, value: formatLkr(todaysRevenueTotal), icon: Wallet, color: "#10b981" },
    { label: "Top module", value: MODULE_META[highestRevenueModule].label, sub: formatLkr(moduleData[highestRevenueModule].todaysRevenue), icon: Crown, color: "#f59e0b" },
    { label: "Team members", value: String(staffCount), icon: Users, color: "#60a5fa" },
    { label: "Business modules", value: String(MODULE_ORDER.length), icon: LayoutGrid, color: "#a78bfa" },
  ];
  const monthRevenueTotal = combinedMonthlyRevenue.length ? combinedMonthlyRevenue[combinedMonthlyRevenue.length - 1].revenue : 0;
  const panelHeader = (Icon: React.ComponentType<{ size?: number }>, title: string, sub?: string, color = "#315bea") => (
    <div className="mb-4 flex items-center gap-3">
      <div className="flex h-9 w-9 items-center justify-center rounded-xl" style={{ backgroundColor: `${color}1a`, color }}>
        <Icon size={17} />
      </div>
      <div>
        <h3 className="font-semibold leading-tight text-gray-900" style={{ fontSize: 14 }}>{title}</h3>
        {sub && <p className="text-gray-500" style={{ fontSize: 11.5 }}>{sub}</p>}
      </div>
    </div>
  );
  const axisTick = { fontSize: 11, fill: "#8a94a6" };
  const tooltipStyle = { borderRadius: 12, border: "1px solid #e5e7eb", fontSize: 12, boxShadow: "0 8px 24px rgba(15,27,51,0.08)" };

  return (
    <div className="page-container">
      <div className="space-y-6">
        {/* Hero */}
        <section
          className="relative overflow-hidden rounded-2xl border border-gray-200 p-6 text-[#17243b] shadow-sm sm:p-8"
          style={{ background: "linear-gradient(135deg, #ffffff 0%, #f3f6ff 55%, #e8eefc 100%)" }}
        >
          <div className="pointer-events-none absolute -right-16 -top-24 h-72 w-72 rounded-full opacity-15 blur-3xl" style={{ background: "#315bea" }} />
          <div className="relative flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="font-semibold uppercase tracking-[0.2em] text-[#315bea]" style={{ fontSize: 10.5 }}>Workspace overview</p>
              <h1 className="mt-2 font-bold tracking-tight" style={{ fontSize: 28, lineHeight: "34px" }}>Your arena, at a glance.</h1>
              <p className="mt-1.5 text-gray-500" style={{ fontSize: 12.5 }}>
                {new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Colombo" }).format(new Date())}
                <span className="mx-2 text-gray-300">/</span>
                A clear view across all modules.
              </p>
            </div>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={loadAll}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3.5 font-medium text-gray-700 shadow-sm transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
                style={{ minHeight: 40, fontSize: 12.5 }}
              >
                <RefreshCw size={14} />
                Refresh
              </button>
              <button
                type="button"
                onClick={() => setIsCashierModalOpen(true)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#315bea] px-3.5 font-semibold text-white shadow-sm transition hover:bg-[#2748c4]"
                style={{ minHeight: 40, fontSize: 12.5 }}
              >
                <Store size={15} />
                Open cashiers
                <ArrowUpRight size={14} />
              </button>
            </div>
          </div>

          {error && (
            <div className="relative mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-red-700" style={{ fontSize: 12.5 }}>{error}</div>
          )}

          <div className="relative mt-6 flex flex-wrap items-center gap-2">
            <span className="mr-1 inline-flex items-center gap-1.5 text-gray-500" style={{ fontSize: 11.5 }}>
              <CalendarDays size={14} /> Date range
            </span>
            {presets.map((preset) => {
              const active = preset.from === range.from && preset.to === range.to;
              return (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => setRange({ from: preset.from, to: preset.to })}
                  className={`cursor-pointer rounded-full border px-3 font-medium transition ${active ? "border-[#17243b] bg-[#17243b] text-white" : "border-gray-200 bg-white text-gray-600 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"}`}
                  style={{ minHeight: 30, fontSize: 11.5 }}
                >
                  {preset.label}
                </button>
              );
            })}
            <span className="mx-1 hidden h-5 w-px bg-gray-200 sm:block" />
            <input
              type="date"
              value={range.from}
              max={range.to}
              onChange={(e) => e.target.value && setRange((r) => ({ ...r, from: e.target.value }))}
              className="rounded-lg border border-gray-200 bg-white px-2.5 text-[#17243b] shadow-sm outline-none focus:border-blue-400 focus:ring-4 focus:ring-blue-50"
              style={{ minHeight: 32, fontSize: 12 }}
              aria-label="From date"
            />
            <span className="text-gray-400" style={{ fontSize: 12 }}>to</span>
            <input
              type="date"
              value={range.to}
              min={range.from}
              max={todayStr()}
              onChange={(e) => e.target.value && setRange((r) => ({ ...r, to: e.target.value }))}
              className="rounded-lg border border-gray-200 bg-white px-2.5 text-[#17243b] shadow-sm outline-none focus:border-blue-400 focus:ring-4 focus:ring-blue-50"
              style={{ minHeight: 32, fontSize: 12 }}
              aria-label="To date"
            />
            {isRangeLoading && (
              <span className="inline-flex items-center gap-1.5 text-[#315bea]" style={{ fontSize: 11.5 }} role="status">
                <RefreshCw size={13} className="animate-spin" /> Loading {rangeLabel}...
              </span>
            )}
          </div>
          <div className="relative mt-3 h-1 overflow-hidden rounded-full bg-blue-100" style={{ opacity: isRangeLoading ? 1 : 0, transition: "opacity .2s" }} aria-hidden>
            <style>{"@keyframes dashProgress{0%{left:-40%}100%{left:100%}}"}</style>
            <div className="absolute top-0 h-full w-2/5 rounded-full bg-gradient-to-r from-transparent via-[#315bea] to-transparent" style={{ animation: "dashProgress 1.1s ease-in-out infinite" }} />
          </div>

          <div className={`relative mt-4 grid grid-cols-2 gap-3 transition-opacity lg:grid-cols-4 ${isRangeLoading ? "animate-pulse opacity-50" : ""}`}>
            {kpis.map((kpi) => (
              <div key={kpi.label} className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
                <div className="flex items-center justify-between">
                  <span className="uppercase tracking-wider text-gray-500" style={{ fontSize: 10 }}>{kpi.label}</span>
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg" style={{ backgroundColor: `${kpi.color}1a`, color: kpi.color }}><kpi.icon size={16} /></span>
                </div>
                <div className="mt-1 truncate font-bold tabular-nums tracking-tight text-[#17243b]" style={{ fontSize: 22 }}>{kpi.value}</div>
                {kpi.sub && <div className="text-gray-500 tabular-nums" style={{ fontSize: 11.5 }}>{kpi.sub}</div>}
              </div>
            ))}
          </div>
        </section>

        {/* Modules */}
        <div className={`grid grid-cols-1 gap-4 transition-opacity sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 ${isRangeLoading ? "animate-pulse opacity-50" : ""}`} aria-label="Business modules">
          {MODULE_ORDER.map((key) => {
            const meta = MODULE_META[key];
            const Icon = meta.icon;
            const revenue = moduleData[key].todaysRevenue;
            const share = todaysRevenueTotal > 0 ? Math.round((revenue / todaysRevenueTotal) * 100) : 0;
            return (
              <Link
                key={key}
                to={"/" + (key === "carWash" ? "car-wash" : key) + "/dashboard"}
                className="surface-panel group flex flex-col gap-3 p-4 transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lg"
              >
                <div className="flex items-center justify-between">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl" style={{ backgroundColor: `${meta.color}14`, color: meta.color }}>
                    <Icon size={19} />
                  </span>
                  <ArrowUpRight size={15} className="text-gray-300 transition group-hover:text-[#315bea]" />
                </div>
                <div>
                  <div className="font-semibold text-gray-900" style={{ fontSize: 13.5 }}>{meta.label}</div>
                  <div className="uppercase tracking-wider text-gray-400" style={{ fontSize: 9.5 }}>{isToday ? "Today's revenue" : "Revenue"}</div>
                </div>
                <div className="font-bold tabular-nums tracking-tight text-gray-900" style={{ fontSize: 17 }}>{formatLkr(revenue)}</div>
                <div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-gray-100">
                    <div className="h-full rounded-full transition-all duration-700" style={{ width: `${share}%`, backgroundColor: meta.color }} />
                  </div>
                  <div className="mt-1 text-gray-400" style={{ fontSize: 10.5 }}>{share}% of {isToday ? "today" : "range"}</div>
                </div>
              </Link>
            );
          })}
        </div>

        {/* Charts */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <div className="surface-panel p-5">
            {panelHeader(TrendingUp, "Revenue performance", "Combined monthly revenue", "#2563eb")}
            <ResponsiveContainer width="100%" height={270}>
              <BarChart data={combinedMonthlyRevenue} margin={{ left: 0, right: 8 }}>
                <defs>
                  <linearGradient id="mainBarGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#315bea" stopOpacity={0.95} />
                    <stop offset="100%" stopColor="#17243b" stopOpacity={0.9} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#eef0f4" />
                <XAxis dataKey="month" tick={axisTick} axisLine={false} tickLine={false} />
                <YAxis tick={axisTick} axisLine={false} tickLine={false} tickFormatter={(value) => `${Math.round(Number(value) / 1000)}k`} />
                <Tooltip
                  cursor={{ fill: "rgba(49,91,234,0.06)" }}
                  formatter={(value) => [formatLkr(Number(value)), "Revenue"] as [string, string]}
                  contentStyle={tooltipStyle}
                />
                <Bar dataKey="revenue" fill="url(#mainBarGradient)" radius={[8, 8, 0, 0]} animationDuration={1200} animationEasing="ease-out" maxBarSize={48} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="surface-panel p-5">
            {panelHeader(LineChartIcon, "Revenue trend", monthRevenueTotal ? `Latest month ${formatLkr(monthRevenueTotal)}` : "Month over month", "#10b981")}
            <ResponsiveContainer width="100%" height={270}>
              <AreaChart data={combinedMonthlyRevenue} margin={{ left: 0, right: 8 }}>
                <defs>
                  <linearGradient id="trendArea" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#315bea" stopOpacity={0.25} />
                    <stop offset="100%" stopColor="#315bea" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#eef0f4" />
                <XAxis dataKey="month" tick={axisTick} axisLine={false} tickLine={false} />
                <YAxis tick={axisTick} axisLine={false} tickLine={false} tickFormatter={(value) => `${Math.round(Number(value) / 1000)}k`} />
                <Tooltip formatter={(value) => [formatLkr(Number(value)), "Revenue"] as [string, string]} contentStyle={tooltipStyle} />
                <Area
                  type="monotone"
                  dataKey="revenue"
                  stroke="#315bea"
                  strokeWidth={2.5}
                  fill="url(#trendArea)"
                  dot={{ r: 3, fill: "#315bea", strokeWidth: 0 }}
                  activeDot={{ r: 6 }}
                  animationDuration={1300}
                  animationEasing="ease-out"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Holidays + module split */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <div className="surface-panel p-5">
            {panelHeader(CalendarDays, "Upcoming holidays", holidays.length ? `Next ${holidays.length}` : undefined, "#f59e0b")}
            {holidays.length === 0 ? (
              <div className="py-10 text-center">
                <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-gray-100 text-gray-400"><CalendarDays size={20} /></div>
                <p className="mt-3 text-gray-500" style={{ fontSize: 12.5 }}>No upcoming holidays found.</p>
              </div>
            ) : (
              <div className="space-y-2">
                {holidays.map((holiday) => (
                  <div key={holiday.id} className="flex items-center gap-3 rounded-xl border border-gray-100 bg-gray-50/60 px-3 py-2.5 transition hover:bg-blue-50/50">
                    <div
                      className="flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-lg text-white"
                      style={{ background: "linear-gradient(135deg, #315bea 0%, #17243b 100%)" }}
                    >
                      <span className="font-semibold uppercase leading-none" style={{ fontSize: 9.5 }}>{holiday.date.toLocaleDateString("en-US", { month: "short" })}</span>
                      <span className="font-bold leading-none" style={{ fontSize: 16 }}>{holiday.date.getDate()}</span>
                    </div>
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-gray-900" style={{ fontSize: 13 }}>{holiday.description}</p>
                      <p className="text-gray-500" style={{ fontSize: 11.5 }}>
                        {holiday.date.toLocaleDateString("en-US", { weekday: "long", year: "numeric", month: "long", day: "numeric" })}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="surface-panel p-5">
            {panelHeader(PieChartIcon, "Module-wise revenue", "This month", "#8b5cf6")}
            <div className="flex flex-wrap items-center gap-4">
              <div className="mx-auto h-[220px] w-[220px] shrink-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={pieData} dataKey="value" nameKey="name" innerRadius={62} outerRadius={96} paddingAngle={pieTotal > 0 ? 3 : 0} animationDuration={1200} animationEasing="ease-out" stroke="none">
                      {pieData.map((entry) => (
                        <Cell key={entry.key} fill={pieTotal > 0 ? entry.color : "#eef0f4"} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(value) => [formatLkr(Number(value)), "Revenue"] as [string, string]} contentStyle={tooltipStyle} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <ul className="min-w-[180px] flex-1 space-y-2.5">
                {pieData.map((entry) => (
                  <li key={entry.key} className="flex items-center justify-between gap-3">
                    <span className="flex items-center gap-2 text-gray-700" style={{ fontSize: 12.5 }}>
                      <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: entry.color }} />
                      {entry.name}
                    </span>
                    <span className="tabular-nums text-gray-900" style={{ fontSize: 12.5 }}>
                      <span className="font-semibold">{formatLkr(entry.value)}</span>
                      <span className="ml-2 text-gray-400" style={{ fontSize: 11 }}>{pieTotal > 0 ? Math.round((entry.value / pieTotal) * 100) : 0}%</span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
            {pieTotal === 0 && <p className="mt-2 text-center text-gray-400" style={{ fontSize: 11.5 }}>No revenue recorded yet this month</p>}
          </div>
        </div>
      </div>

      {isCashierModalOpen &&
        createPortal(
          <div
            className="fixed inset-0 z-60 flex items-center justify-center bg-slate-950/60 px-4 py-6 backdrop-blur-sm"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) setIsCashierModalOpen(false);
            }}
          >
            <div className="w-full max-w-lg overflow-hidden rounded-2xl bg-white shadow-2xl">
              <div className="flex items-center justify-between px-6 py-4 text-white" style={{ background: "linear-gradient(135deg, #1b2b4a 0%, #0f1b33 100%)" }}>
                <div>
                  <h2 className="font-semibold leading-tight" style={{ fontSize: 14 }}>Cashier systems</h2>
                  <p className="text-blue-100/60" style={{ fontSize: 11 }}>
                    Open a module's cashier system in a new tab.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsCashierModalOpen(false)}
                  className="cursor-pointer rounded-lg p-1.5 text-blue-100/70 transition hover:bg-white/10 hover:text-white"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3 p-6 sm:grid-cols-3">
                {MODULE_ORDER.filter((key) => key !== "salon").map((key) => {
                  const meta = MODULE_META[key];
                  const Icon = meta.icon;
                  const hasLink = Boolean((CASHIER_LINKS as any)?.[key]);

                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => openCashierLink(key)}
                      disabled={!hasLink}
                      title={hasLink ? `Open ${meta.label} cashier` : "Link not configured"}
                      className="action-secondary group flex cursor-pointer flex-col items-center gap-2 rounded-xl border border-gray-200 bg-white p-4 text-center transition-all duration-300 hover:border-blue-300 hover:shadow-lg disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:translate-y-0 disabled:hover:shadow-none"
                    >
                      <div
                        className="flex h-12 w-12 items-center justify-center rounded-xl text-white shadow-sm transition-transform duration-300 group-hover:scale-110"
                        style={{ backgroundColor: meta.color }}
                      >
                        <Icon size={22} />
                      </div>
                      <span className="text-sm font-medium text-gray-900">{meta.label}</span>
                      <span className="flex items-center gap-1 text-[11px] text-gray-400">
                        <ExternalLink size={10} />
                        {hasLink ? "Open" : "Not configured"}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
