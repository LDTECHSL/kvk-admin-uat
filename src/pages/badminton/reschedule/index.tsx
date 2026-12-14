import { useEffect, useState } from "react";
import {
  CalendarCheck2,
  CalendarClock,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Layers,
  Search,
  Ticket,
  X,
} from "lucide-react";
import { useFeedbackState } from "@/lib/use-feedback-state";
import { getBadmintonBookings } from "@/services/badminton-api";
import RescheduleDialog from "./reschedule-dialog";
import {
  formatLkr,
  formatTime,
  paymentTypeLabel,
  toLocalDateString,
  type UpcomingBooking,
} from "./reschedule-utils";

const UPCOMING_RANGE_DAYS = 365;

type Filter = "all" | "today" | "week" | "special" | "single";
const FILTERS: { key: Filter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "today", label: "Today" },
  { key: "week", label: "Next 7 days" },
  { key: "special", label: "Special" },
  { key: "single", label: "Single" },
];

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("") || "?";

const AVATAR_COLORS = ["#315bea", "#2748c4", "#1e3a9f", "#17243b", "#0f1b33", "#3d4f73"];
const avatarColor = (name: string) =>
  AVATAR_COLORS[Array.from(name).reduce((sum, char) => sum + char.charCodeAt(0), 0) % AVATAR_COLORS.length];

const shortDate = (date: string, withYear = true) => {
  const parsed = new Date(`${date}T00:00:00`);
  return Number.isNaN(parsed.getTime())
    ? date
    : parsed.toLocaleDateString("en-GB", { day: "2-digit", month: "short", ...(withYear ? { year: "numeric" } : {}) });
};

// "14 Dec 2026", or "14 Dec – 15 Feb 2027" when the year is shared.
const dateRange = (start: string, end: string) => {
  if (start === end) return shortDate(start);
  return start.slice(0, 4) === end.slice(0, 4)
    ? `${shortDate(start, false)} – ${shortDate(end)}`
    : `${shortDate(start)} – ${shortDate(end)}`;
};

const relativeDay = (date: string, today: string) => {
  const diff = Math.round(
    (new Date(`${date}T00:00:00`).getTime() - new Date(`${today}T00:00:00`).getTime()) / 86400000,
  );
  if (diff <= 0) return { label: "Today", tone: "bg-[#315bea] text-white ring-[#315bea]" };
  if (diff === 1) return { label: "Tomorrow", tone: "bg-blue-50 text-blue-700 ring-blue-100" };
  if (diff <= 7) return { label: `In ${diff} days`, tone: "bg-slate-100 text-slate-700 ring-slate-200" };
  return { label: `In ${diff} days`, tone: "bg-slate-50 text-slate-500 ring-slate-200" };
};

const paymentTone = (method: string) =>
  method === "Cash"
    ? "bg-[#17243b] text-white ring-[#17243b]"
    : method === "Card"
      ? "bg-blue-50 text-blue-700 ring-blue-100"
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

export default function BadmintonReschedule() {
  const [searchTerm, setSearchTerm] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [bookings, setBookings] = useState<UpcomingBooking[]>([]);
  const [selectedBooking, setSelectedBooking] = useState<UpcomingBooking | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useFeedbackState<string>("", "error");

  useEffect(() => {
    const load = async () => {
      setIsLoading(true);
      setError("");
      try {
        const today = new Date();
        const todayKey = toLocalDateString(today);
        const end = new Date(today);
        end.setDate(end.getDate() + UPCOMING_RANGE_DAYS);

        // The API caps a page at 1000 rows, so keep fetching until a page comes back short.
        const rows: any[] = [];
        for (let pageNumber = 1; pageNumber <= 50; pageNumber++) {
          const response = await getBadmintonBookings(todayKey, toLocalDateString(end), pageNumber);
          const batch = response?.additionalData?.response ?? response?.response ?? response ?? [];
          if (!Array.isArray(batch)) break;
          rows.push(...batch);
          if (batch.length < 1000) break;
        }

        const sessions = Array.isArray(rows)
          ? rows
              .map((b: any) => ({
                id: b.id as string,
                status: b.status,
                // Special bookings share a walk-in id or a "MEMBER:" payment id across all their sessions.
                groupKey:
                  b.walkInId
                    ? `walk-in:${b.walkInId}`
                    : typeof b.paymentId === "string" && b.paymentId.startsWith("MEMBER:")
                      ? `payment:${b.paymentId}`
                      : "",
                date: String(b.slotDate ?? b.bookingDate ?? b.date ?? "").slice(0, 10),
                customerName: b.customerName || "Walk-in",
                phoneNumber: b.phoneNumber ?? "",
                courtId: b.courtId as string,
                slotId: b.courtSlotId as string,
                courtName: b.courtName ?? "",
                startTime: b.slotStartTime ?? "",
                slotTime: `${formatTime(b.slotStartTime)} - ${formatTime(b.slotEndTime)}`,
                amount: Number(b.bookingAmount ?? 0),
                paymentType: paymentTypeLabel(b.paymentType),
              }))
              // Confirmed only; today and future dates (compared by date).
              .filter((b) => b.status === 2 && b.date >= todayKey)
              .sort((a, b) => a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime))
          : [];

        // Collapse each special booking's sessions into a single record.
        const grouped = new Map<string, UpcomingBooking>();
        for (const s of sessions) {
          const key = s.groupKey ? `${s.groupKey}|${s.customerName}|${s.phoneNumber}` : `single:${s.id}`;
          const existing = grouped.get(key);
          const session = {
            id: s.id,
            date: s.date,
            courtId: s.courtId,
            slotId: s.slotId,
            courtName: s.courtName,
            startTime: s.startTime,
            slotTime: s.slotTime,
            amount: s.amount,
          };
          if (!existing) {
            grouped.set(key, {
              id: s.id,
              sessions: [session],
              date: s.date,
              endDate: s.date,
              sessionCount: 1,
              isSpecial: Boolean(s.groupKey),
              customerName: s.customerName,
              phoneNumber: s.phoneNumber,
              courtName: s.courtName,
              startTime: s.startTime,
              slotTime: s.slotTime,
              amount: s.amount,
              paymentType: s.paymentType,
            });
          } else {
            existing.sessions.push(session);
            existing.endDate = s.date > existing.endDate ? s.date : existing.endDate;
            existing.sessionCount += 1;
            existing.amount += s.amount;
            if (!existing.courtName.split(", ").includes(s.courtName)) {
              existing.courtName += `, ${s.courtName}`;
            }
          }
        }

        setBookings(Array.from(grouped.values()));
      } catch {
        setBookings([]);
        setError("Failed to load upcoming bookings.");
      } finally {
        setIsLoading(false);
      }
    };
    load();
  }, [reloadKey]);

  const handleReschedule = (booking: UpcomingBooking) => setSelectedBooking(booking);

  useEffect(() => {
    setPage(1);
  }, [searchTerm, filter]);

  const todayKey = toLocalDateString(new Date());
  const weekEnd = toLocalDateString(new Date(Date.now() + 7 * 86400000));
  const stats = {
    total: bookings.length,
    special: bookings.filter((b) => b.sessionCount > 1).length,
    today: bookings.filter((b) => b.date <= todayKey && b.endDate >= todayKey).length,
    week: bookings.filter((b) => b.date <= weekEnd).length,
  };

  const term = searchTerm.trim().toLowerCase();
  const filtered = bookings.filter((b) => {
    if (term && ![b.customerName, b.phoneNumber, b.courtName].join(" ").toLowerCase().includes(term)) return false;
    switch (filter) {
      case "today":
        return b.date <= todayKey && b.endDate >= todayKey;
      case "week":
        return b.date <= weekEnd;
      case "special":
        return b.sessionCount > 1;
      case "single":
        return b.sessionCount === 1;
      default:
        return true;
    }
  });

  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const start = (page - 1) * pageSize;
  const pageItems = filtered.slice(start, start + pageSize);

  return (
    <div className="page-container">
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="eyebrow">Badminton</p>
            <h1 className="page-heading">Reschedule</h1>
            <p className="mt-1.5 text-sm text-gray-500">
              Move upcoming bookings, including today's, to a new date or time slot.
            </p>
          </div>
          <div className="relative w-full max-w-sm">
            <Search size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              className="field-control w-full rounded-xl border border-gray-200 bg-white py-2.5 pl-10 pr-9 shadow-sm outline-none transition focus:border-blue-400 focus:ring-4 focus:ring-blue-50"
              placeholder="Search customer, phone or court"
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

        {/* Summary */}
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {[
            { label: "Upcoming bookings", value: stats.total, icon: CalendarDays, color: "#315bea" },
            { label: "Special bookings", value: stats.special, icon: Layers, color: "#2748c4" },
            { label: "Active today", value: stats.today, icon: CalendarCheck2, color: "#1e3a9f" },
            { label: "Next 7 days", value: stats.week, icon: Ticket, color: "#17243b" },
          ].map((card) => (
            <div key={card.label} className="surface-panel flex items-center gap-4 p-4">
              <div
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl"
                style={{ backgroundColor: `${card.color}14`, color: card.color }}
              >
                <card.icon size={20} />
              </div>
              <div className="min-w-0">
                <div className="text-[11px] font-medium text-gray-500">{card.label}</div>
                <div className="text-2xl font-bold tabular-nums tracking-tight text-gray-900">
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
              {FILTERS.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setFilter(item.key)}
                  style={{ fontSize: 12, lineHeight: "16px" }}
                  className={`cursor-pointer rounded-full px-3.5 py-1.5 font-medium transition ${
                    filter === item.key
                      ? "bg-gray-900 text-white shadow-sm"
                      : "bg-gray-100 text-gray-600 hover:bg-gray-200/70"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <div className="text-xs text-gray-500">
              {isLoading ? "Loading…" : `${total} booking${total === 1 ? "" : "s"}`}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="data-table w-full table-auto">
              <thead>
                <tr className="text-left">
                  <th className="px-5">CUSTOMER</th>
                  <th className="px-3">SCHEDULE</th>
                  <th className="px-3">COURT</th>
                  <th className="px-3">SLOT</th>
                  <th className="px-3">AMOUNT</th>
                  <th className="px-3">PAYMENT</th>
                  <th className="px-5 text-right">ACTION</th>
                </tr>
              </thead>
              <tbody>
                {isLoading ? (
                  Array.from({ length: 6 }).map((_, row) => (
                    <tr key={row}>
                      {[40, 32, 20, 24, 20, 16, 20].map((width, col) => (
                        <td key={col} className={col === 0 ? "px-5" : "px-3"}>
                          <div className="h-3.5 animate-pulse rounded bg-gray-100" style={{ width: `${width * 2}px` }} />
                        </td>
                      ))}
                    </tr>
                  ))
                ) : error ? (
                  <tr>
                    <td colSpan={7} className="py-14 text-center text-sm text-red-600">{error}</td>
                  </tr>
                ) : pageItems.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-16 text-center">
                      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-gray-100 text-gray-400">
                        <CalendarClock size={22} />
                      </div>
                      <div className="mt-3 text-sm font-medium text-gray-900">No bookings found</div>
                      <div className="mt-1 text-xs text-gray-500">
                        {term || filter !== "all" ? "Try a different search or filter." : "There are no upcoming bookings to reschedule."}
                      </div>
                    </td>
                  </tr>
                ) : (
                  pageItems.map((b) => {
                    const day = relativeDay(b.date, todayKey);
                    const isBulk = b.sessionCount > 1;
                    return (
                      <tr key={b.id}>
                        <td className="px-5">
                          <div className="flex items-center gap-3">
                            <div
                              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-white"
                              style={{ backgroundColor: avatarColor(b.customerName) }}
                            >
                              {initials(b.customerName)}
                            </div>
                            <div className="min-w-0">
                              <div className="truncate text-[13px] font-semibold text-gray-900">{b.customerName}</div>
                              <div className="text-[11px] text-gray-500">{b.phoneNumber || "-"}</div>
                            </div>
                          </div>
                        </td>
                        <td className="px-3">
                          <div className="whitespace-nowrap font-medium text-gray-900" style={{ fontSize: 12 }}>
                            {dateRange(b.date, b.endDate)}
                          </div>
                          <span
                            className={`mt-1 inline-flex items-center rounded-full px-2 py-0.5 font-semibold ring-1 ring-inset ${day.tone}`}
                            style={{ fontSize: 10 }}
                          >
                            {day.label}
                          </span>
                        </td>
                        <td className="px-3 text-[13px] text-gray-700">{b.courtName}</td>
                        <td className="px-3">
                          {isBulk ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-800 ring-1 ring-inset ring-blue-200">
                              <Layers size={11} />
                              Special · {b.sessionCount} sessions
                            </span>
                          ) : (
                            <span className="text-[13px] text-gray-700">{b.slotTime}</span>
                          )}
                        </td>
                        <td className="px-3 text-[13px] font-semibold text-gray-900">{formatLkr(b.amount)}</td>
                        <td className="px-3">
                          <span
                            className={`inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ring-inset ${paymentTone(b.paymentType)}`}
                          >
                            {b.paymentType}
                          </span>
                        </td>
                        <td className="px-5 text-right">
                          <button
                            type="button"
                            onClick={() => handleReschedule(b)}
                            className="action-secondary cursor-pointer !min-h-9 hover:!border-blue-300 hover:!bg-blue-50 hover:!text-blue-700"
                          >
                            <CalendarClock size={13} />
                            Reschedule
                          </button>
                        </td>
                      </tr>
                    );
                  })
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

      {selectedBooking && (
        <RescheduleDialog
          booking={selectedBooking}
          onClose={() => setSelectedBooking(null)}
          onRescheduled={() => setReloadKey((key) => key + 1)}
        />
      )}
    </div>
  );
}
