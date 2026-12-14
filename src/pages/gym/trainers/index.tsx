import { notify } from "@/lib/notifications";
import { useFeedbackState } from "@/lib/use-feedback-state";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Dumbbell,
  Eye,
  Loader2,
  RotateCcw,
  Search,
  Trash2,
  UserCheck,
  UserX,
  Users,
  X,
} from "lucide-react";
import AssignedMembersModal, { type AssignedMember } from "./assigned-members-modal";
import ApprovalRequestsButton from "./approval-requests-button";
import {
  getMembers,
  reactivateMember,
  permanentlyDeleteMember,
} from "@/services/gym-members-api";

const paymentStatusLabel = (status: number) => {
  switch (status) {
    case 1:
      return "Pending";
    case 2:
      return "Paid";
    case 3:
      return "Overdue";
    case 4:
      return "Completed";
    case 5:
      return "Cancelled";
    default:
      return "Unknown";
  }
};

const MEMBERSHIP_STATUS_OPTIONS = ["Active", "Inactive", "Blocked", "Suspended"];
const PAYMENT_STATUS_OPTIONS: { value: string; label: string }[] = [
  { value: "1", label: "Pending" },
  { value: "2", label: "Paid" },
  { value: "3", label: "Overdue" },
  { value: "4", label: "Completed" },
  { value: "5", label: "Cancelled" },
];

const AVATAR_COLORS = ["#315bea", "#2748c4", "#1e3a9f", "#17243b", "#0f1b33", "#3d4f73"];
const avatarColor = (name: string) =>
  AVATAR_COLORS[Array.from(name).reduce((sum, char) => sum + char.charCodeAt(0), 0) % AVATAR_COLORS.length];

const paymentTone = (status: number) =>
  status === 2 || status === 4
    ? "bg-[#17243b] text-white ring-[#17243b]"
    : status === 1
      ? "bg-blue-50 text-blue-700 ring-blue-100"
      : status === 3
        ? "bg-red-50 text-red-700 ring-red-100"
        : "bg-slate-100 text-slate-700 ring-slate-200";

// A compact window of page numbers around the current page.
const pageWindow = (page: number, totalPages: number) => {
  const pages = new Set([1, totalPages, page - 1, page, page + 1]);
  const sorted = Array.from(pages).filter((n) => n >= 1 && n <= totalPages).sort((a, b) => a - b);
  const out: (number | "gap")[] = [];
  sorted.forEach((n, index) => {
    if (index > 0 && n - sorted[index - 1] > 1) out.push("gap");
    out.push(n);
  });
  return out;
};

const statusBadgeClasses = (trainer: { isDeleted: boolean; membershipStatus: string }) => {
  if (trainer.isDeleted) return "bg-red-50 text-red-700";

  const status = (trainer.membershipStatus || "").toLowerCase();
  if (status === "blocked" || status === "suspended") return "bg-red-50 text-red-700";
  if (status === "active") return "bg-emerald-50 text-emerald-700";
  return "bg-amber-50 text-amber-700";
};

export default function GymTrainers() {
  const [tab, setTab] = useState<"active" | "deleted">("active");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [planFilter, setPlanFilter] = useState("all");
  const [paymentFilter, setPaymentFilter] = useState("all");
  const [trainers, setTrainers] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useFeedbackState<string>("", "error");
  const [viewTrainer, setViewTrainer] = useState<any | null>(null);
  const [rosterTrainer, setRosterTrainer] = useState<any | null>(null);
  const [assignedMembers, setAssignedMembers] = useState<AssignedMember[]>([]);
  const [actionError, setActionError] = useFeedbackState<string>("", "error");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmModal, setConfirmModal] = useState<
    { type: "reactivate" | "delete"; trainer: any } | null
  >(null);

  useEffect(() => {
    loadTrainers();
    const refresh = () => { if (!document.hidden) void loadTrainers(true); };
    const interval = window.setInterval(refresh, 30000);
    window.addEventListener("focus", refresh);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", refresh);
    };
  }, []);

  const loadTrainers = async (background = false) => {
    if (!background) setIsLoading(true);
    setError("");

    try {
      const response = await getMembers(true);

      const rows =
        response?.additionalData?.response ??
        response?.response ??
        response ??
        [];

      const mapped = Array.isArray(rows)
        ? rows
            .filter((trainer: any) =>
              (trainer.membershipNumber ?? "").startsWith("GYM-TRA"),
            )
            .map((trainer: any) => ({
              id: trainer.id,
              name: `${trainer.firstName ?? ""} ${trainer.lastName ?? ""}`.trim(),
              firstName: trainer.firstName ?? "",
              lastName: trainer.lastName ?? "",
              membershipNumber: trainer.membershipNumber ?? "",
              email: trainer.email ?? "",
              phoneNumber: trainer.phoneNumber ?? "",
              dateOfBirth: trainer.dateOfBirth ?? "",
              membershipStatus: trainer.membershipStatus ?? "",
              membershipPlanTitle: trainer.membershipPlanTitle ?? "",
              paymentStatus: trainer.paymentStatus ?? 0,
              isSavedFingerprints: !!trainer.isSavedFingerprints,
              isDeleted: !!trainer.isDeleted,
              deletedAt: trainer.deletedAt ?? null,
            }))
        : [];

      setTrainers(mapped);
      setAssignedMembers(Array.isArray(rows) ? rows.filter((member: any) =>
        !member.isDeleted && member.trainerId && (member.membershipNumber ?? "").startsWith("GYM-MEM"))
        .map((member: any) => ({
          id: member.id, trainerId: member.trainerId,
          name: `${member.firstName ?? ""} ${member.lastName ?? ""}`.trim(),
          membershipNumber: member.membershipNumber ?? "", email: member.email ?? "",
          phoneNumber: member.phoneNumber ?? "", membershipPlanTitle: member.membershipPlanTitle ?? "",
          membershipStatus: member.membershipStatus ?? "",
        })) : []);
      setViewTrainer((current: any) => current ? mapped.find((trainer) => trainer.id === current.id) ?? current : null);
    } catch {
      if (!background) {
        setTrainers([]);
        setError("Failed to load trainers.");
      }
    } finally {
      if (!background) setIsLoading(false);
    }
  };

  useEffect(() => {
    setPage(1);
  }, [searchTerm, tab, statusFilter, planFilter, paymentFilter]);

  const tabFiltered = trainers.filter((trainer) =>
    tab === "deleted" ? trainer.isDeleted : !trainer.isDeleted,
  );

  const planOptions = Array.from(
    new Set(
      trainers
        .map((trainer) => trainer.membershipPlanTitle)
        .filter((title): title is string => !!title),
    ),
  ).sort();

  const normalizedSearchTerm = searchTerm.trim().toLowerCase();
  const filteredTrainers = tabFiltered.filter((trainer) => {
    if (statusFilter !== "all" && trainer.membershipStatus !== statusFilter) return false;
    if (planFilter !== "all" && trainer.membershipPlanTitle !== planFilter) return false;
    if (paymentFilter !== "all" && String(trainer.paymentStatus) !== paymentFilter) return false;

    if (!normalizedSearchTerm) return true;

    return [trainer.name, trainer.membershipNumber, trainer.email, trainer.phoneNumber]
      .join(" ")
      .toLowerCase()
      .includes(normalizedSearchTerm);
  });

  const hasActiveFilters =
    statusFilter !== "all" || planFilter !== "all" || paymentFilter !== "all";

  const clearFilters = () => {
    setStatusFilter("all");
    setPlanFilter("all");
    setPaymentFilter("all");
  };

  const total = filteredTrainers.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const start = (page - 1) * pageSize;
  const pageItems = filteredTrainers.slice(start, start + pageSize);

  const activeCount = trainers.filter((trainer) => !trainer.isDeleted).length;
  const deletedCount = trainers.filter((trainer) => trainer.isDeleted).length;

  const handleReactivate = async (id: string) => {
    setActionError("");
    setBusyId(id);
    try {
      await reactivateMember(id);
      notify.success("Trainer reactivated successfully.");
      await loadTrainers();
    } catch {
      setActionError("Failed to reactivate trainer.");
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
      notify.success("Trainer deleted successfully.");
      await loadTrainers();
    } catch {
      setActionError("Failed to permanently delete trainer.");
    } finally {
      setBusyId(null);
      setConfirmModal(null);
    }
  };

  const rosterCount = (trainerId: string) => assignedMembers.filter((member) => member.trainerId === trainerId).length;
  const stats = [
    { label: "Total trainers", value: String(activeCount), icon: Dumbbell, color: "#315bea" },
    {
      label: "Active now",
      value: String(trainers.filter((trainer) => !trainer.isDeleted && (trainer.membershipStatus || "").toLowerCase() === "active").length),
      icon: UserCheck,
      color: "#2748c4",
    },
    { label: "Members assigned", value: String(assignedMembers.length), icon: Users, color: "#1e3a9f" },
    {
      label: "Without members",
      value: String(trainers.filter((trainer) => !trainer.isDeleted && rosterCount(trainer.id) === 0).length),
      icon: UserX,
      color: "#17243b",
    },
  ];

  const selectClass =
    "field-control rounded-lg border border-gray-200 bg-white px-2.5 text-[#17243b] shadow-sm outline-none transition hover:border-gray-300 focus:border-blue-400";
  const iconButton =
    "flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-gray-200 bg-white text-gray-600 transition hover:bg-gray-50 disabled:opacity-50";

  return (
    <div className="page-container">
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="eyebrow">Gym</p>
            <h1 className="page-heading">Trainers</h1>
            <p className="mt-1.5 text-sm text-gray-500">View gym trainers and manage soft-deleted records.</p>
          </div>
          <div className="flex w-full flex-wrap items-center gap-3 sm:w-auto sm:flex-nowrap">
          <ApprovalRequestsButton onChanged={() => { void loadTrainers(); }} />
          <div className="relative w-full sm:w-[340px]">
            <Search size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              className="field-control w-full rounded-xl border border-gray-200 bg-white py-2.5 pl-10 pr-9 shadow-sm outline-none transition focus:border-blue-400 focus:ring-4 focus:ring-blue-50"
              style={{ minHeight: 44 }}
              placeholder="Search name, membership no, email or phone"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm("")}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer rounded-md p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
              >
                <X size={14} />
              </button>
            )}
          </div>
          </div>
        </div>

        {actionError && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">{actionError}</div>
        )}
        {/* Summary */}
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {stats.map((card) => (
            <div key={card.label} className="surface-panel flex items-center gap-4 p-4">
              <div
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl"
                style={{ backgroundColor: `${card.color}14`, color: card.color }}
              >
                <card.icon size={20} />
              </div>
              <div className="min-w-0">
                <div className="text-[11px] font-medium text-gray-500">{card.label}</div>
                <div className="truncate text-xl font-bold tabular-nums tracking-tight text-gray-900">
                  {isLoading ? "–" : card.value}
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Table card */}
        <div className="surface-panel overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 px-5 py-3.5">
            <div className="flex flex-wrap items-center gap-1.5">
              {([
                { key: "active", label: "Active", count: activeCount },
                { key: "deleted", label: "Deleted", count: deletedCount },
              ] as const).map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setTab(item.key)}
                  style={{ fontSize: 12, lineHeight: "16px" }}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1.5 font-medium transition ${
                    tab === item.key ? "bg-gray-900 text-white shadow-sm" : "bg-gray-100 text-gray-600 hover:bg-gray-200/70"
                  }`}
                >
                  {item.label}
                  <span className={tab === item.key ? "text-white/60" : "text-gray-400"}>{item.count}</span>
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={statusFilter}
                onChange={(event) => setStatusFilter(event.target.value)}
                className={selectClass}
                style={{ minHeight: 36, fontSize: 12 }}
                aria-label="Filter by status"
              >
                <option value="all">All statuses</option>
                {MEMBERSHIP_STATUS_OPTIONS.map((status) => (
                  <option key={status} value={status}>{status}</option>
                ))}
              </select>
              <select
                value={planFilter}
                onChange={(event) => setPlanFilter(event.target.value)}
                className={selectClass}
                style={{ minHeight: 36, fontSize: 12 }}
                aria-label="Filter by plan"
              >
                <option value="all">All plans</option>
                {planOptions.map((plan) => (
                  <option key={plan} value={plan}>{plan}</option>
                ))}
              </select>
              <select
                value={paymentFilter}
                onChange={(event) => setPaymentFilter(event.target.value)}
                className={selectClass}
                style={{ minHeight: 36, fontSize: 12 }}
                aria-label="Filter by payment"
              >
                <option value="all">All payments</option>
                {PAYMENT_STATUS_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="cursor-pointer rounded-lg px-2 py-1.5 font-medium text-[#315bea] hover:bg-blue-50"
                  style={{ fontSize: 12 }}
                >
                  Clear
                </button>
              )}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="data-table w-full table-auto">
              <thead>
                <tr className="text-left">
                  <th className="px-5">MEMBER</th>
                  <th className="px-3">MEMBERSHIP NO</th>
                  <th className="px-3">ASSIGNED MEMBERS</th>
                  <th className="px-3">PAYMENT</th>
                  <th className="px-3">STATUS</th>
                  <th className="px-5 text-right">ACTIONS</th>
                </tr>
              </thead>
              <tbody>
                {isLoading ? (
                  Array.from({ length: 6 }).map((_, row) => (
                    <tr key={row}>
                      {[44, 36, 20, 18, 18, 24].map((width, col) => (
                        <td key={col} className={col === 0 || col === 5 ? "px-5" : "px-3"}>
                          <div className="h-3.5 animate-pulse rounded bg-gray-100" style={{ width: `${width * 2}px` }} />
                        </td>
                      ))}
                    </tr>
                  ))
                ) : error ? (
                  <tr>
                    <td colSpan={6} className="py-14 text-center text-sm text-red-600">{error}</td>
                  </tr>
                ) : pageItems.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-16 text-center">
                      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-gray-100 text-gray-400">
                        <Users size={22} />
                      </div>
                      <div className="mt-3 text-sm font-medium text-gray-900">No trainers found</div>
                      <div className="mt-1 text-xs text-gray-500">
                        {normalizedSearchTerm || hasActiveFilters ? "Try a different search or filter." : "There are no trainers here yet."}
                      </div>
                    </td>
                  </tr>
                ) : (
                  pageItems.map((member) => (
                    <tr key={member.id}>
                      <td className="px-5">
                        <div className="flex items-center gap-3">
                          <div
                            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-white"
                            style={{ backgroundColor: avatarColor(member.name) }}
                          >
                            {`${member.firstName?.charAt(0) ?? ""}${member.lastName?.charAt(0) ?? ""}`.toUpperCase() || "?"}
                          </div>
                          <div className="min-w-0">
                            <div className="truncate text-[13px] font-semibold text-gray-900">{member.name}</div>
                            <div className="truncate text-[11px] text-gray-500">{member.email || "-"}</div>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 text-[13px] tabular-nums text-gray-700">{member.membershipNumber}</td>
                      <td className="px-3">
                        <button
                          type="button"
                          onClick={() => setRosterTrainer(member)}
                          aria-label={`View members assigned to ${member.name}`}
                          className="inline-flex min-w-8 cursor-pointer items-center justify-center rounded-lg bg-blue-50 px-2.5 py-1 font-semibold text-[#1e3a9f] transition hover:bg-blue-100"
                          style={{ fontSize: 12 }}
                        >
                          {rosterCount(member.id)}
                        </button>
                      </td>
                      <td className="px-3">
                        <span
                          className={`inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ring-inset ${paymentTone(member.paymentStatus)}`}
                        >
                          {paymentStatusLabel(member.paymentStatus)}
                        </span>
                      </td>
                      <td className="px-3">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ${statusBadgeClasses(member)}`}
                        >
                          <span className="h-1.5 w-1.5 rounded-full bg-current opacity-70" />
                          {member.isDeleted ? "Deleted" : member.membershipStatus || "-"}
                        </span>
                      </td>
                      <td className="px-5">
                        <div className="flex items-center justify-end gap-2">
                          <button type="button" title="View" onClick={() => setViewTrainer(member)} className={iconButton}>
                            <Eye size={14} />
                          </button>

                          <button
                            type="button"
                            title="View assigned members"
                            onClick={() => setRosterTrainer(member)}
                            className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border border-blue-200 bg-blue-50/50 px-2.5 font-medium text-[#1e3a9f] transition hover:bg-blue-50"
                            style={{ fontSize: 12 }}
                          >
                            <Users size={13} />
                            Members
                          </button>

                          {member.isDeleted && (
                            <>
                              <button
                                type="button"
                                title="Reactivate"
                                disabled={busyId === member.id}
                                onClick={() => setConfirmModal({ type: "reactivate", trainer: member })}
                                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-emerald-200 text-emerald-700 transition hover:bg-emerald-50 disabled:opacity-50"
                              >
                                <RotateCcw size={14} />
                              </button>
                              <button
                                type="button"
                                title="Delete permanently"
                                disabled={busyId === member.id}
                                onClick={() => setConfirmModal({ type: "delete", trainer: member })}
                                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-red-200 text-red-700 transition hover:bg-red-50 disabled:opacity-50"
                              >
                                <Trash2 size={14} />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Footer */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 bg-gray-50/50 px-5 py-3">
            <div className="text-xs text-gray-500">
              Showing <span className="font-semibold text-gray-800">{total === 0 ? 0 : start + 1}</span>–
              <span className="font-semibold text-gray-800">{Math.min(start + pageSize, total)}</span> of{" "}
              <span className="font-semibold text-gray-800">{total}</span>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <label className="flex items-center gap-2 text-xs text-gray-500">
                Rows
                <select
                  value={pageSize}
                  onChange={(event) => {
                    setPageSize(Number(event.target.value));
                    setPage(1);
                  }}
                  className="field-control rounded-lg border border-gray-200 bg-white px-2 py-1"
                  style={{ minHeight: 32 }}
                >
                  <option value={5}>5</option>
                  <option value={10}>10</option>
                  <option value={25}>25</option>
                </select>
              </label>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setPage(Math.max(1, page - 1))}
                  disabled={page === 1}
                  aria-label="Previous page"
                  className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-gray-200 bg-white text-gray-600 transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ChevronLeft size={15} />
                </button>
                {pageWindow(page, totalPages).map((item, index) =>
                  item === "gap" ? (
                    <span key={`gap-${index}`} className="px-1 text-xs text-gray-400">…</span>
                  ) : (
                    <button
                      key={item}
                      type="button"
                      onClick={() => setPage(item)}
                      style={{ fontSize: 12 }}
                      className={`h-8 min-w-8 cursor-pointer rounded-lg px-2 font-medium transition ${
                        page === item
                          ? "bg-gray-900 text-white shadow-sm"
                          : "border border-gray-200 bg-white text-gray-600 hover:bg-gray-50"
                      }`}
                    >
                      {item}
                    </button>
                  ),
                )}
                <button
                  type="button"
                  onClick={() => setPage(Math.min(totalPages, page + 1))}
                  disabled={page === totalPages}
                  aria-label="Next page"
                  className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-gray-200 bg-white text-gray-600 transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ChevronRight size={15} />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {rosterTrainer && <AssignedMembersModal trainer={rosterTrainer}
        members={assignedMembers.filter((member) => member.trainerId === rosterTrainer.id)} onClose={() => setRosterTrainer(null)} />}

      {viewTrainer && createPortal(
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setViewTrainer(null);
            }
          }}
        >
          <div className="w-full max-w-lg rounded-lg bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-gray-100 px-5 py-4">
              <h2 className="text-lg font-semibold text-gray-900">Trainer Details</h2>
              <button
                type="button"
                onClick={() => setViewTrainer(null)}
                className="cursor-pointer text-gray-400 hover:text-gray-600"
              >
                <X size={18} />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-x-4 gap-y-3 px-5 py-4 text-sm">
              <div>
                <p className="text-xs text-gray-500">Name</p>
                <p className="font-medium text-gray-900">{viewTrainer.name}</p>
              </div>
              <div>
                <p className="text-xs text-gray-500">Membership No</p>
                <p className="font-medium text-gray-900">{viewTrainer.membershipNumber}</p>
              </div>
              <div>
                <p className="text-xs text-gray-500">Email</p>
                <p className="font-medium text-gray-900">{viewTrainer.email || "-"}</p>
              </div>
              <div>
                <p className="text-xs text-gray-500">Phone</p>
                <p className="font-medium text-gray-900">{viewTrainer.phoneNumber || "-"}</p>
              </div>
              <div>
                <p className="text-xs text-gray-500">Date of Birth</p>
                <p className="font-medium text-gray-900">{viewTrainer.dateOfBirth || "-"}</p>
              </div>
              <div>
                <p className="text-xs text-gray-500">Plan</p>
                <p className="font-medium text-gray-900">
                  {viewTrainer.membershipPlanTitle || "-"}
                </p>
              </div>
              <div>
                <p className="text-xs text-gray-500">Payment Status</p>
                <p className="font-medium text-gray-900">
                  {paymentStatusLabel(viewTrainer.paymentStatus)}
                </p>
              </div>
              <div>
                <p className="text-xs text-gray-500">Membership Status</p>
                <span
                  className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${statusBadgeClasses(viewTrainer)}`}
                >
                  {viewTrainer.isDeleted ? "Deleted" : viewTrainer.membershipStatus}
                </span>
              </div>
              <div>
                <p className="text-xs text-gray-500">Fingerprint Saved</p>
                <p className="font-medium text-gray-900">
                  {viewTrainer.isSavedFingerprints ? "Yes" : "No"}
                </p>
              </div>
              {viewTrainer.isDeleted && (
                <div className="col-span-2">
                  <p className="text-xs text-gray-500">Deleted At</p>
                  <p className="font-medium text-gray-900">
                    {viewTrainer.deletedAt
                      ? new Date(viewTrainer.deletedAt).toLocaleString()
                      : "-"}
                  </p>
                </div>
              )}
            </div>

            <div className="flex justify-end border-t border-gray-100 px-5 py-3">
              <button
                type="button"
                onClick={() => setViewTrainer(null)}
                className="cursor-pointer rounded-md border border-gray-200 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50"
              >
                Close
              </button>
            </div>
          </div>
        </div>,
        document.body,
      )}

      {confirmModal && createPortal(
        <div
          className="fixed inset-0 z-60 flex items-center justify-center bg-slate-950/60 px-4 backdrop-blur-sm"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && busyId !== confirmModal.trainer.id) {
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
                  {confirmModal.type === "delete" ? "Delete Trainer" : "Reactivate Trainer"}
                </h2>
                <p className="mt-1 text-sm text-gray-500">
                  {confirmModal.type === "delete"
                    ? "This permanently removes the trainer and their records. This cannot be undone."
                    : "This trainer will be moved to Pending status, same as a newly registered trainer."}
                </p>
              </div>
            </div>

            <div className="mx-6 mt-4 rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm">
              <div className="font-medium text-gray-900">{confirmModal.trainer.name}</div>
              <div className="mt-0.5 text-gray-500">{confirmModal.trainer.membershipNumber}</div>
            </div>

            <div className="mt-5 flex items-center justify-end gap-3 border-t border-gray-100 px-6 py-4">
              <button
                type="button"
                disabled={busyId === confirmModal.trainer.id}
                onClick={() => setConfirmModal(null)}
                className="cursor-pointer rounded-lg border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 transition hover:bg-gray-50 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyId === confirmModal.trainer.id}
                onClick={() =>
                  confirmModal.type === "delete"
                    ? handlePermanentDelete(confirmModal.trainer.id)
                    : handleReactivate(confirmModal.trainer.id)
                }
                className={`inline-flex cursor-pointer items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium text-white transition disabled:opacity-60 ${
                  confirmModal.type === "delete"
                    ? "bg-red-600 hover:bg-red-700"
                    : "bg-emerald-600 hover:bg-emerald-700"
                }`}
              >
                {busyId === confirmModal.trainer.id && (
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
