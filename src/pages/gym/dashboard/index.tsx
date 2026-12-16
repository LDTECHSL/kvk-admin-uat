import { notify } from "@/lib/notifications";
import { useFeedbackState } from "@/lib/use-feedback-state";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import {
  Users,
  UserCog,
  ClipboardList,
  Wallet,
  Ban,
  ChevronRight,
  RotateCcw,
  Trash2,
  AlertTriangle,
  Loader2,
  TrendingUp,
  Activity,
  CalendarDays,
  RefreshCw,
} from "lucide-react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import { getGymDashboard } from "@/services/gym-dashboard-api";
import ApprovalRequestsButton from "../trainers/approval-requests-button";
import {
  reactivateMember,
  permanentlyDeleteMember,
} from "@/services/gym-members-api";

type PersonSummary = {
  id: string;
  name: string;
  membershipNumber: string;
  membershipStatus: string;
  isDeleted: boolean;
  deletedAt: string | null;
  membershipPlanTitle: string | null;
};

type DashboardData = {
  totalMembers: number;
  totalTrainers: number;
  totalMembershipPlans: number;
  todaysRevenue: number;
  monthlyRevenue: { month: string; revenue: number }[];
  activeCount: number;
  blockedCount: number;
  recentBlockedMembers: PersonSummary[];
  recentBlockedTrainers: PersonSummary[];
  deletedMembers: PersonSummary[];
  deletedTrainers: PersonSummary[];
};

const formatLkr = (amount: number) =>
  `LKR ${amount.toLocaleString("en-LK", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  })}`;

function StatCard({
  icon: Icon,
  label,
  value,
  sub,
  color,
}: {
  icon: React.ComponentType<{ size?: number; className?: string }>;
  label: string;
  value: string | number;
  sub?: string;
  color: string;
}) {
  return (
    <div className="surface-panel flex items-center gap-4 p-4 transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lg">
      <span
        className="flex shrink-0 items-center justify-center rounded-xl"
        style={{ width: 44, height: 44, backgroundColor: `${color}14`, color }}
      >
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

const AVATARS = ["#315bea", "#2748c4", "#1e3a9f", "#17243b", "#0f1b33", "#3d4f73"];
const avatarColor = (name: string) => AVATARS[(name.charCodeAt(0) || 0) % AVATARS.length];
const initials = (name: string) =>
  name.split(" ").filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("") || "?";

function PanelHeader({ icon: Icon, title, sub, color = "#315bea", right }: {
  icon: React.ComponentType<{ size?: number }>;
  title: string;
  sub?: string;
  color?: string;
  right?: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="flex items-center gap-3">
        <span className="flex h-9 w-9 items-center justify-center rounded-xl" style={{ backgroundColor: `${color}1a`, color }}>
          <Icon size={17} />
        </span>
        <div>
          <h3 className="font-semibold leading-tight text-gray-900" style={{ fontSize: 14 }}>{title}</h3>
          {sub && <p className="text-gray-500" style={{ fontSize: 11.5 }}>{sub}</p>}
        </div>
      </div>
      {right}
    </div>
  );
}

function PersonListCard({
  title,
  icon: Icon,
  iconColor,
  people,
  emptyLabel,
  onSeeMore,
}: {
  title: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
  iconColor: string;
  people: PersonSummary[];
  emptyLabel: string;
  onSeeMore: () => void;
}) {
  return (
    <div className="surface-panel overflow-hidden">
      <div className="flex items-center justify-between border-b border-gray-100 px-5 py-4">
        <h3 className="flex items-center gap-2 font-semibold text-gray-900" style={{ fontSize: 14 }}>
          <Icon size={16} className={iconColor} />
          {title}
          <span className="rounded-full bg-gray-100 px-2 py-0.5 font-medium text-gray-600" style={{ fontSize: 11 }}>{people.length}</span>
        </h3>
        <button
          type="button"
          onClick={onSeeMore}
          className="flex cursor-pointer items-center gap-1 font-medium text-[#315bea] transition hover:underline"
          style={{ fontSize: 12 }}
        >
          See more
          <ChevronRight size={14} />
        </button>
      </div>

      <div className="divide-y divide-gray-100">
        {people.length === 0 ? (
          <div className="px-5 py-8 text-center text-gray-500" style={{ fontSize: 12.5 }}>
            <div className="mx-auto mb-2 flex h-10 w-10 items-center justify-center rounded-full bg-gray-100 text-gray-400"><Icon size={18} /></div>
            {emptyLabel}
          </div>
        ) : (
          people.map((person) => (
            <div
              key={person.id}
              className="flex items-center gap-3 px-5 py-3 transition-colors duration-200 hover:bg-gray-50/80"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full font-semibold text-white" style={{ backgroundColor: avatarColor(person.name), fontSize: 12 }}>{initials(person.name)}</span>
              <div className="min-w-0 flex-1">
                <div className="truncate font-medium text-gray-900" style={{ fontSize: 13 }}>
                  {person.name}
                </div>
                <div className="text-gray-500" style={{ fontSize: 11.5 }}>
                  {person.membershipNumber}
                  {person.membershipPlanTitle ? ` · ${person.membershipPlanTitle}` : ""}
                </div>
              </div>
              <span className="shrink-0 rounded-full bg-red-50 px-2 py-0.5 font-medium text-red-700" style={{ fontSize: 11 }}>
                Blocked
              </span>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

export default function GymDashboard() {
  const navigate = useNavigate();
  const [data, setData] = useState<DashboardData | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useFeedbackState<string>("", "error");
  const [actionError, setActionError] = useFeedbackState<string>("", "error");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmModal, setConfirmModal] = useState<
    { type: "reactivate" | "delete"; kind: "Member" | "Trainer"; person: PersonSummary } | null
  >(null);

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
    loadDashboard();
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
  const isToday = range.from === range.to && range.from === todayStr();
  const rangeLabel = range.from === range.to ? range.from : `${range.from} → ${range.to}`;

  const loadDashboard = async () => {
    if (hasLoaded.current) setIsRangeLoading(true);
    else setIsLoading(true);
    setError("");

    try {
      const response = await getGymDashboard(range.from, range.to);

      const payload =
        response?.additionalData?.response ?? response?.response ?? response ?? null;

      if (!payload) {
        setError("Failed to load dashboard.");
        setData(null);
        return;
      }

      setData({
        totalMembers: payload.totalMembers ?? 0,
        totalTrainers: payload.totalTrainers ?? 0,
        totalMembershipPlans: payload.totalMembershipPlans ?? 0,
        todaysRevenue: payload.rangeRevenue ?? payload.todaysRevenue ?? 0,
        monthlyRevenue: Array.isArray(payload.monthlyRevenue) ? payload.monthlyRevenue : [],
        activeCount: payload.activeCount ?? 0,
        blockedCount: payload.blockedCount ?? 0,
        recentBlockedMembers: Array.isArray(payload.recentBlockedMembers)
          ? payload.recentBlockedMembers
          : [],
        recentBlockedTrainers: Array.isArray(payload.recentBlockedTrainers)
          ? payload.recentBlockedTrainers
          : [],
        deletedMembers: Array.isArray(payload.deletedMembers) ? payload.deletedMembers : [],
        deletedTrainers: Array.isArray(payload.deletedTrainers) ? payload.deletedTrainers : [],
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

  const handleReactivate = async (id: string) => {
    setActionError("");
    setBusyId(id);
    try {
      await reactivateMember(id);
      notify.success("Member reactivated successfully.");
      await loadDashboard();
    } catch {
      setActionError("Failed to reactivate. Please try again.");
    } finally {
      setBusyId(null);
      setConfirmModal(null);
    }
  };

  const handlePermanentDelete = async (id: string) => {
    setActionError("");
    setBusyId(id);
    try {
      await permanentlyDeleteMember(id);
      notify.success("Member deleted successfully.");
      await loadDashboard();
    } catch {
      setActionError("Failed to permanently delete. Please try again.");
    } finally {
      setBusyId(null);
      setConfirmModal(null);
    }
  };

  const pieData = data
    ? [
        { name: "Active", value: data.activeCount },
        { name: "Blocked", value: data.blockedCount },
      ]
    : [];

  const pieTotal = (data?.activeCount ?? 0) + (data?.blockedCount ?? 0);

  if (isLoading && !data) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Loader2 size={28} className="animate-spin text-blue-700" />
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="page-container">
        <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      </div>
    );
  }

  if (!data) return null;

  return (
    <div className="page-container">
      <div className="space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="eyebrow">Gym</p>
            <h1 className="page-heading">Gym Dashboard</h1>
            <p className="mt-1 text-gray-500" style={{ fontSize: 13 }}>
              Overview of members, trainers, plans, and revenue
            </p>
          </div>
          <ApprovalRequestsButton onChanged={() => { void loadDashboard(); }} />
        </div>

        {actionError && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-red-700" style={{ fontSize: 12.5 }}>
            {actionError}
          </div>
        )}

        {/* Date range */}
        <div className="surface-panel p-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="mr-1 inline-flex items-center gap-1.5 text-gray-500" style={{ fontSize: 12 }}>
              <CalendarDays size={14} /> Revenue range
            </span>
            {presets.map((preset) => {
              const active = preset.from === range.from && preset.to === range.to;
              return (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => setRange({ from: preset.from, to: preset.to })}
                  className={`cursor-pointer rounded-full px-3 font-medium transition ${active ? "bg-gray-900 text-white" : "bg-gray-100 text-gray-600 hover:bg-gray-200"}`}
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
              className="rounded-lg border border-gray-200 bg-white px-2.5 text-gray-700"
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
              className="rounded-lg border border-gray-200 bg-white px-2.5 text-gray-700"
              style={{ minHeight: 32, fontSize: 12 }}
              aria-label="To date"
            />
            {isRangeLoading && (
              <span className="inline-flex items-center gap-1.5 text-[#315bea]" style={{ fontSize: 11.5 }} role="status">
                <RefreshCw size={13} className="animate-spin" /> Loading {rangeLabel}...
              </span>
            )}
          </div>
          <div className="relative mt-3 h-1 overflow-hidden rounded-full bg-gray-100" style={{ opacity: isRangeLoading ? 1 : 0, transition: "opacity .2s" }} aria-hidden>
            <style>{"@keyframes gymProgress{0%{left:-40%}100%{left:100%}}"}</style>
            <div className="absolute top-0 h-full w-2/5 rounded-full bg-gradient-to-r from-transparent via-[#315bea] to-transparent" style={{ animation: "gymProgress 1.1s ease-in-out infinite" }} />
          </div>
        </div>

        {/* Stat Cards */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard icon={UserCog} label="Trainers" value={data.totalTrainers} color="#2563eb" />
          <StatCard icon={Users} label="Members" value={data.totalMembers} color="#10b981" />
          <StatCard icon={ClipboardList} label="Membership Plans" value={data.totalMembershipPlans} color="#8b5cf6" />
          <div className={isRangeLoading ? "animate-pulse opacity-50 transition-opacity" : "transition-opacity"}>
            <StatCard
              icon={Wallet}
              label={isToday ? "Today's Revenue" : "Revenue"}
              value={formatLkr(data.todaysRevenue)}
              sub={isToday ? undefined : rangeLabel}
              color="#f59e0b"
            />
          </div>
        </div>

        {/* Charts */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <div className="surface-panel p-5 lg:col-span-2">
            <PanelHeader icon={TrendingUp} title="Monthly Revenue Comparison" sub="Last 6 months" color="#2563eb" />
            <div className="mt-3">
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={data.monthlyRevenue} margin={{ left: 8, right: 8 }}>
                  <defs>
                    <linearGradient id="revenueBarGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#315bea" stopOpacity={0.95} />
                      <stop offset="100%" stopColor="#17243b" stopOpacity={0.9} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#eef0f4" />
                  <XAxis dataKey="month" tick={{ fontSize: 11, fill: "#8a94a6" }} axisLine={false} tickLine={false} />
                  <YAxis
                    tick={{ fontSize: 11, fill: "#8a94a6" }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(value) => `${Math.round(Number(value) / 1000)}k`}
                  />
                  <Tooltip
                    cursor={{ fill: "rgba(49,91,234,0.06)" }}
                    formatter={(value) => [formatLkr(Number(value)), "Revenue"] as [string, string]}
                    contentStyle={{ borderRadius: 12, border: "1px solid #e5e7eb", fontSize: 12, boxShadow: "0 8px 24px rgba(15,27,51,0.08)" }}
                  />
                  <Bar dataKey="revenue" fill="url(#revenueBarGradient)" radius={[8, 8, 0, 0]} animationDuration={1100} animationEasing="ease-out" maxBarSize={52} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="surface-panel p-5">
            <PanelHeader icon={Activity} title="Active vs Blocked" sub={`${pieTotal} people`} color="#10b981" />
            <div className="relative mt-3">
              <ResponsiveContainer width="100%" height={210}>
                <PieChart>
                  <Pie data={pieData} dataKey="value" nameKey="name" innerRadius={62} outerRadius={90} paddingAngle={pieTotal > 0 ? 4 : 0} animationDuration={1100} stroke="none">
                    <Cell fill="#10b981" />
                    <Cell fill="#ef4444" />
                  </Pie>
                  <Tooltip contentStyle={{ borderRadius: 12, border: "1px solid #e5e7eb", fontSize: 12 }} />
                </PieChart>
              </ResponsiveContainer>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                <span className="font-bold tabular-nums text-gray-900" style={{ fontSize: 24 }}>{pieTotal}</span>
                <span className="uppercase tracking-wider text-gray-400" style={{ fontSize: 9.5 }}>Total</span>
              </div>
            </div>
            <div className="mt-2 space-y-2">
              {pieData.map((d, i) => (
                <div key={d.name} className="flex items-center justify-between rounded-lg bg-gray-50 px-3 py-2" style={{ fontSize: 12.5 }}>
                  <span className="inline-flex items-center gap-2 text-gray-700">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: i === 0 ? "#10b981" : "#ef4444" }} />
                    {d.name}
                  </span>
                  <span className="font-semibold tabular-nums text-gray-900">{d.value}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Blocked lists */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <PersonListCard
            title="Blocked Members"
            icon={Ban}
            iconColor="text-red-500"
            people={data.recentBlockedMembers}
            emptyLabel="No blocked members"
            onSeeMore={() => navigate("/gym/members")}
          />
          <PersonListCard
            title="Blocked Trainers"
            icon={Ban}
            iconColor="text-red-500"
            people={data.recentBlockedTrainers}
            emptyLabel="No blocked trainers"
            onSeeMore={() => navigate("/gym/trainers")}
          />
        </div>

        {/* Soft-deleted lists */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {(
            [
              { label: "Deleted Members", kind: "Member" as const, list: data.deletedMembers },
              { label: "Deleted Trainers", kind: "Trainer" as const, list: data.deletedTrainers },
            ]
          ).map(({ label, kind, list }) => (
            <div
              key={kind}
              className="surface-panel overflow-hidden"
            >
              <div className="flex items-center justify-between border-b border-gray-100 px-5 py-4">
                <h3 className="flex items-center gap-2 text-sm font-semibold text-gray-900">
                  <Trash2 size={16} className="text-gray-400" />
                  {label}
                  <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-600">
                    {list.length}
                  </span>
                </h3>
              </div>

              <div className="max-h-80 divide-y divide-gray-100 overflow-y-auto">
                {list.length === 0 ? (
                  <div className="px-5 py-8 text-center text-sm text-gray-500">
                    No soft-deleted {kind.toLowerCase()}s
                  </div>
                ) : (
                  list.map((person) => (
                    <div
                      key={person.id}
                      className="flex items-center justify-between gap-3 px-5 py-3 transition-colors duration-200 hover:bg-gray-50/80"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-sm font-medium text-gray-900">
                          {person.name}
                        </div>
                        <div className="text-xs text-gray-500">
                          {person.membershipNumber}
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <button
                          type="button"
                          title="Reactivate"
                          disabled={busyId === person.id}
                          onClick={() =>
                            setConfirmModal({ type: "reactivate", kind, person })
                          }
                          className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-md border border-emerald-200 text-emerald-700 transition hover:bg-emerald-50 disabled:opacity-50"
                        >
                          <RotateCcw size={14} />
                        </button>
                        <button
                          type="button"
                          title="Delete permanently"
                          disabled={busyId === person.id}
                          onClick={() => setConfirmModal({ type: "delete", kind, person })}
                          className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-md border border-red-200 text-red-700 transition hover:bg-red-50 disabled:opacity-50"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {confirmModal &&
        createPortal(
          <div
            className="fixed inset-0 z-60 flex items-center justify-center bg-slate-950/60 px-4 backdrop-blur-sm"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget && busyId !== confirmModal.person.id) {
                setConfirmModal(null);
              }
            }}
          >
            <div className="w-full max-w-sm overflow-hidden rounded-2xl bg-white shadow-2xl">
              <div className="flex items-start gap-4 px-6 pt-6">
                <div
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${
                    confirmModal.type === "delete"
                      ? "bg-red-50 text-red-600"
                      : "bg-emerald-50 text-emerald-600"
                  }`}
                >
                  {confirmModal.type === "delete" ? (
                    <AlertTriangle size={20} />
                  ) : (
                    <RotateCcw size={20} />
                  )}
                </div>
                <div>
                  <h2 className="text-base font-semibold text-gray-900">
                    {confirmModal.type === "delete"
                      ? `Delete ${confirmModal.kind}`
                      : `Reactivate ${confirmModal.kind}`}
                  </h2>
                  <p className="mt-1 text-sm text-gray-500">
                    {confirmModal.type === "delete"
                      ? `This permanently removes the ${confirmModal.kind.toLowerCase()} and their records. This cannot be undone.`
                      : `This ${confirmModal.kind.toLowerCase()} will be moved to Pending status, same as a newly registered ${confirmModal.kind.toLowerCase()}.`}
                  </p>
                </div>
              </div>

              <div className="mx-6 mt-4 rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm">
                <div className="font-medium text-gray-900">{confirmModal.person.name}</div>
                <div className="mt-0.5 text-gray-500">
                  {confirmModal.person.membershipNumber}
                </div>
              </div>

              <div className="mt-5 flex items-center justify-end gap-3 border-t border-gray-100 px-6 py-4">
                <button
                  type="button"
                  disabled={busyId === confirmModal.person.id}
                  onClick={() => setConfirmModal(null)}
                  className="cursor-pointer rounded-lg border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 transition hover:bg-gray-50 disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={busyId === confirmModal.person.id}
                  onClick={() =>
                    confirmModal.type === "delete"
                      ? handlePermanentDelete(confirmModal.person.id)
                      : handleReactivate(confirmModal.person.id)
                  }
                  className={`inline-flex cursor-pointer items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium text-white transition disabled:opacity-60 ${
                    confirmModal.type === "delete"
                      ? "bg-red-600 hover:bg-red-700"
                      : "bg-emerald-600 hover:bg-emerald-700"
                  }`}
                >
                  {busyId === confirmModal.person.id && (
                    <Loader2 size={14} className="animate-spin" />
                  )}
                  {confirmModal.type === "delete" ? "Delete" : "Reactivate"}
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
