import { useFeedbackState } from "@/lib/use-feedback-state";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import {
  Banknote,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Download,
  Eye,
  Receipt,
  Search,
  Wallet,
  X,
} from "lucide-react";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { getBadmintonBookingsCreatedOn } from "@/services/badminton-api";

const paymentTypeLabel = (type: number) => {
  switch (type) {
    case 1:
      return "Cash";
    case 2:
      return "Card";
    case 3:
      return "Bank transfer";
    default:
      return "Unknown";
  }
};

const METHOD_FILTERS = ["All", "Cash", "Card", "Bank transfer"] as const;

const methodTone = (method: string) =>
  method === "Cash"
    ? "bg-[#17243b] text-white ring-[#17243b]"
    : method === "Card"
      ? "bg-blue-50 text-blue-700 ring-blue-100"
      : method === "Bank transfer"
        ? "bg-blue-100 text-blue-900 ring-blue-200"
        : "bg-slate-100 text-slate-700 ring-slate-200";

const AVATAR_COLORS = ["#315bea", "#2748c4", "#1e3a9f", "#17243b", "#0f1b33", "#3d4f73"];
const avatarColor = (name: string) =>
  AVATAR_COLORS[Array.from(name).reduce((sum, char) => sum + char.charCodeAt(0), 0) % AVATAR_COLORS.length];

// Folds a payment's bookings into one row per play date and time, listing the courts together.
const groupPaymentItems = (items: any[]) => {
  const rows = new Map<string, { key: string; date: string; time: string; courts: string[]; amount: number }>();
  for (const item of items) {
    const key = `${item.date}|${item.time}`;
    const row = rows.get(key) ?? { key, date: item.date, time: item.time, courts: [] as string[], amount: 0 };
    if (item.courtName && !row.courts.includes(item.courtName)) row.courts.push(item.courtName);
    row.amount += item.amount;
    rows.set(key, row);
  }
  let lastDate = "";
  return Array.from(rows.values())
    .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`))
    .map((row) => {
      const firstOfDate = row.date !== lastDate;
      lastDate = row.date;
      const parsed = row.date ? new Date(`${row.date}T00:00:00`) : null;
      const weekday = parsed && !Number.isNaN(parsed.getTime()) ? parsed.toLocaleDateString("en-GB", { weekday: "short" }) : "";
      return { ...row, firstOfDate, weekday };
    });
};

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

const formatTime = (time: string) => {
  if (!time) return "";
  const [hours, minutes] = time.split(":");
  const hour = Number(hours);
  const suffix = hour >= 12 ? "PM" : "AM";
  const displayHour = hour % 12 === 0 ? 12 : hour % 12;
  return `${displayHour}:${minutes} ${suffix}`;
};

export default function BadmintonPayments() {
  const today = new Date();
  const defaultDate = today.toISOString().split("T")[0];

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [selectedDate, setSelectedDate] = useState(defaultDate);
  const [searchTerm, setSearchTerm] = useState("");
  const [methodFilter, setMethodFilter] = useState<(typeof METHOD_FILTERS)[number]>("All");
  const [payments, setPayments] = useState<any[]>([]);
  const [viewPayment, setViewPayment] = useState<any | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useFeedbackState<string>("", "error");

  const formatLkr = (amount: number) =>
    `LKR ${amount.toLocaleString("en-LK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  useEffect(() => {
    loadPayments();
  }, [selectedDate]);

  const loadPayments = async () => {
    setIsLoading(true);
    setError("");

    try {
      // Payments belong to the day the booking was created and paid, not the day it is played.
      const rows: any[] = [];
      for (let pageNumber = 1; pageNumber <= 20; pageNumber++) {
        const response = await getBadmintonBookingsCreatedOn(selectedDate, pageNumber);
        const pageRows = response?.additionalData?.response ?? response?.response ?? response ?? [];
        if (!Array.isArray(pageRows)) break;
        rows.push(...pageRows);
        if (pageRows.length < 1000) break;
      }

      // One row per customer and payment method: every booked slot is folded into a single total.
      const grouped = new Map<string, any>();
      for (const booking of Array.isArray(rows) ? rows : []) {
        if (booking.status !== 2 && booking.status !== 4) continue;
        const customerName = booking.customerName || "Walk-in";
        const phoneNumber = booking.phoneNumber ?? "";
        const paymentType = paymentTypeLabel(booking.paymentType);
        const key = `${customerName}|${phoneNumber}|${paymentType}`;
        const group =
          grouped.get(key) ??
          { id: key, customerName, phoneNumber, paymentType, amount: 0, slotCount: 0, courts: [] as string[], times: [] as string[], bookingNumbers: [] as string[], items: [] as any[] };
        const time = `${formatTime(booking.slotStartTime)} - ${formatTime(booking.slotEndTime)}`;
        group.amount += Number(booking.bookingAmount ?? 0);
        group.slotCount += 1;
        if (booking.courtName && !group.courts.includes(booking.courtName)) group.courts.push(booking.courtName);
        if (!group.times.includes(time)) group.times.push(time);
        group.bookingNumbers.push(booking.bookingNumber ?? "");
        group.items.push({
          id: booking.id,
          bookingNumber: booking.bookingNumber ?? "",
          courtName: booking.courtName ?? "",
          date: String(booking.slotDate ?? booking.bookingDate ?? "").slice(0, 10),
          time,
          amount: Number(booking.bookingAmount ?? 0),
        });
        grouped.set(key, group);
      }

      setPayments(Array.from(grouped.values()));
    } catch {
      setPayments([]);
      setError("Failed to load payments for the selected date.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    setPage(1);
  }, [searchTerm, methodFilter]);

  const normalizedSearchTerm = searchTerm.trim().toLowerCase();
  const filteredPayments = payments.filter((payment) => {
    if (methodFilter !== "All" && payment.paymentType !== methodFilter) return false;
    if (!normalizedSearchTerm) return true;

    return [payment.customerName, payment.phoneNumber, payment.courts.join(" "), payment.paymentType, ...payment.bookingNumbers]
      .join(" ")
      .toLowerCase()
      .includes(normalizedSearchTerm);
  });

  const total = filteredPayments.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const start = (page - 1) * pageSize;
  const pageItems = filteredPayments.slice(start, start + pageSize);

  const exportPdf = () => {
    const doc = new jsPDF();

    doc.setFontSize(18);
    doc.text("Badminton Payment Report", 14, 20);

    doc.setFontSize(10);
    doc.text(`Date: ${selectedDate}`, 14, 28);

    autoTable(doc, {
      startY: 45,
      head: [["Customer", "Phone", "Courts", "Slots", "Total", "Method"]],
      body: filteredPayments.map((payment) => [
        payment.customerName,
        payment.phoneNumber,
        payment.courts.join(", "),
        `${payment.slotCount} slot${payment.slotCount === 1 ? "" : "s"}`,
        formatLkr(payment.amount),
        payment.paymentType,
      ]),
      styles: { fontSize: 9 },
      headStyles: { fillColor: [41, 107, 225] },
    });

    doc.save(`badminton-payments-${selectedDate}.pdf`);
  };

  const collected = payments.reduce((sum, payment) => sum + payment.amount, 0);
  const byMethod = (method: string) =>
    payments.filter((payment) => payment.paymentType === method).reduce((sum, payment) => sum + payment.amount, 0);
  const stats = [
    { label: "Total collected", value: formatLkr(collected), icon: Banknote, color: "#315bea" },
    { label: "Slots booked", value: String(payments.reduce((sum, payment) => sum + payment.slotCount, 0)), icon: Receipt, color: "#2748c4" },
    { label: "Cash collected", value: formatLkr(byMethod("Cash")), icon: Wallet, color: "#1e3a9f" },
    { label: "Card & transfer", value: formatLkr(byMethod("Card") + byMethod("Bank transfer")), icon: CreditCard, color: "#17243b" },
  ];

  return (
    <div className="page-container">
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="eyebrow">Badminton</p>
            <h1 className="page-heading">Payments</h1>
            <p className="mt-1.5 text-sm text-gray-500">Search, review and export badminton booking payments.</p>
          </div>
          <div className="flex w-full flex-wrap items-center gap-3 sm:w-auto sm:flex-nowrap">
            <div className="relative w-full sm:w-[340px]">
              <Search size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                value={searchTerm}
                onChange={(event) => setSearchTerm(event.target.value)}
                className="field-control w-full rounded-xl border border-gray-200 bg-white py-2.5 pl-10 pr-9 shadow-sm outline-none transition focus:border-blue-400 focus:ring-4 focus:ring-blue-50"
                style={{ minHeight: 44 }}
                placeholder="Search customer, booking no, court or method"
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
            <button type="button" onClick={exportPdf} className="action-primary shrink-0 cursor-pointer" style={{ minHeight: 44 }}>
              <Download size={14} />
              Export PDF
            </button>
          </div>
        </div>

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
              {METHOD_FILTERS.map((method) => {
                const count = method === "All" ? payments.length : payments.filter((payment) => payment.paymentType === method).length;
                return (
                  <button
                    key={method}
                    type="button"
                    onClick={() => setMethodFilter(method)}
                    style={{ fontSize: 12, lineHeight: "16px" }}
                    className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1.5 font-medium transition ${
                      methodFilter === method ? "bg-gray-900 text-white shadow-sm" : "bg-gray-100 text-gray-600 hover:bg-gray-200/70"
                    }`}
                  >
                    {method}
                    <span className={methodFilter === method ? "text-white/60" : "text-gray-400"}>{count}</span>
                  </button>
                );
              })}
            </div>

            <label className="flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-3 shadow-sm transition hover:border-gray-300">
              <CalendarDays size={15} className="text-gray-400" />
              <input
                type="date"
                value={selectedDate}
                onChange={(event) => {
                  setSelectedDate(event.target.value);
                  setPage(1);
                }}
                className="field-control border-0 bg-transparent text-[#17243b] outline-none"
                style={{ minHeight: 38, fontSize: 12 }}
              />
            </label>
          </div>

          <div className="overflow-x-auto">
            <table className="data-table w-full table-auto">
              <thead>
                <tr className="text-left">
                  <th className="px-5">CUSTOMER</th>
                  <th className="px-3">COURTS</th>
                  <th className="px-3">SLOTS</th>
                  <th className="px-3">TOTAL</th>
                  <th className="px-3">METHOD</th>
                  <th className="px-5 text-right">ACTIONS</th>
                </tr>
              </thead>
              <tbody>
                {isLoading ? (
                  Array.from({ length: 6 }).map((_, row) => (
                    <tr key={row}>
                      {[44, 24, 36, 28, 18, 14].map((width, col) => (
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
                        <Receipt size={22} />
                      </div>
                      <div className="mt-3 text-sm font-medium text-gray-900">No payments found</div>
                      <div className="mt-1 text-xs text-gray-500">
                        {normalizedSearchTerm || methodFilter !== "All"
                          ? "Try a different search or filter."
                          : "There are no payments for this date."}
                      </div>
                    </td>
                  </tr>
                ) : (
                  pageItems.map((payment) => (
                    <tr key={payment.id}>
                      <td className="px-5">
                        <div className="flex items-center gap-3">
                          <div
                            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-white"
                            style={{ backgroundColor: avatarColor(payment.customerName) }}
                          >
                            {payment.customerName.charAt(0).toUpperCase() || "?"}
                          </div>
                          <div className="min-w-0">
                            <div className="truncate text-[13px] font-semibold text-gray-900">{payment.customerName}</div>
                            <div className="text-[11px] text-gray-500">{payment.phoneNumber || "-"}</div>
                          </div>
                        </div>
                      </td>
                      <td className="px-3">
                        <div className="flex flex-wrap gap-1">
                          {payment.courts.map((court: string) => (
                            <span key={court} className="inline-flex items-center rounded-lg bg-blue-50 px-2 py-0.5 font-semibold text-[#1e3a9f]" style={{ fontSize: 11 }}>
                              {court}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="px-3">
                        <div className="text-[13px] font-medium text-gray-900">
                          {payment.slotCount} slot{payment.slotCount === 1 ? "" : "s"}
                        </div>
                        <div className="max-w-[220px] truncate text-[11px] text-gray-500" title={payment.times.join(", ")}>
                          {payment.times.join(", ")}
                        </div>
                      </td>
                      <td className="px-3 text-[13px] font-semibold text-gray-900">{formatLkr(payment.amount)}</td>
                      <td className="px-3">
                        <span
                          className={`inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ring-inset ${methodTone(payment.paymentType)}`}
                        >
                          {payment.paymentType}
                        </span>
                      </td>
                      <td className="px-5">
                        <div className="flex justify-end">
                          <button
                            type="button"
                            title="View details"
                            aria-label={`View payment details for ${payment.customerName}`}
                            onClick={() => setViewPayment(payment)}
                            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-gray-200 bg-white text-gray-600 transition hover:bg-gray-50"
                          >
                            <Eye size={14} />
                          </button>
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
                        page === item ? "bg-gray-900 text-white shadow-sm" : "border border-gray-200 bg-white text-gray-600 hover:bg-gray-50"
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

      {viewPayment && createPortal(
        <div
          className="fixed inset-0 z-60 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
          onMouseDown={(event) => { if (event.target === event.currentTarget) setViewPayment(null); }}
        >
          <div role="dialog" aria-modal="true" className="flex max-h-[calc(100dvh-2rem)] min-h-0 w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex shrink-0 items-center justify-between gap-3 px-5 py-4 text-white" style={{ background: "linear-gradient(135deg, #1b2b4a 0%, #0f1b33 100%)" }}>
              <div className="flex items-center gap-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/10"><Receipt size={18} /></span>
                <div>
                  <h2 className="font-semibold leading-tight" style={{ fontSize: 14 }}>Payment details</h2>
                  <p className="text-blue-100/60" style={{ fontSize: 11 }}>{selectedDate} · {viewPayment.slotCount} slot{viewPayment.slotCount === 1 ? "" : "s"}</p>
                </div>
              </div>
              <button type="button" aria-label="Close" onClick={() => setViewPayment(null)} className="cursor-pointer rounded-lg p-1.5 text-blue-100/70 transition hover:bg-white/10 hover:text-white"><X size={16} /></button>
            </div>

            <div className="shrink-0 space-y-3 px-5 pt-4">
              <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                <div className="flex shrink-0 items-center justify-center rounded-full font-semibold text-white" style={{ width: 36, height: 36, fontSize: 12, backgroundColor: avatarColor(viewPayment.customerName) }}>
                  {viewPayment.customerName.charAt(0).toUpperCase() || "?"}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-slate-900" style={{ fontSize: 13 }}>{viewPayment.customerName}</p>
                  <p className="text-slate-500" style={{ fontSize: 11 }}>{viewPayment.phoneNumber || "-"}</p>
                </div>
                <span className={`inline-flex items-center rounded-full px-2.5 py-1 font-semibold ring-1 ring-inset ${methodTone(viewPayment.paymentType)}`} style={{ fontSize: 11 }}>{viewPayment.paymentType}</span>
              </div>
              <div className="flex divide-x divide-slate-100 overflow-hidden rounded-xl border border-slate-200">
                {[
                  { label: "Total paid", value: formatLkr(viewPayment.amount) },
                  { label: "Slots", value: String(viewPayment.slotCount) },
                  { label: "Courts", value: viewPayment.courts.join(", ") || "-" },
                ].map((tile) => (
                  <div key={tile.label} className="min-w-0 flex-1 px-3 py-2">
                    <div className="uppercase tracking-wider text-slate-400" style={{ fontSize: 9.5 }}>{tile.label}</div>
                    <div className="truncate font-semibold text-slate-900" style={{ fontSize: 12.5 }}>{tile.value}</div>
                  </div>
                ))}
              </div>
            </div>

            <div className="min-h-0 flex-1 overflow-auto px-5 pb-5 pt-3">
              <table className="data-table w-full text-left">
                <thead>
                  <tr>
                    <th className="px-3">PLAY DATE</th>
                    <th className="px-3">SLOT</th>
                    <th className="px-3">COURTS</th>
                    <th className="px-3 text-right">AMOUNT</th>
                  </tr>
                </thead>
                <tbody>
                  {groupPaymentItems(viewPayment.items).map((row) => (
                    <tr key={row.key}>
                      <td className="whitespace-nowrap px-3 text-slate-700" style={{ fontSize: 12.5 }}>
                        {row.firstOfDate ? (
                          <>
                            <span className="font-semibold text-slate-900">{row.date || "-"}</span>
                            {row.weekday && <span className="ml-1.5 text-slate-400" style={{ fontSize: 11 }}>{row.weekday}</span>}
                          </>
                        ) : null}
                      </td>
                      <td className="whitespace-nowrap px-3 text-slate-700" style={{ fontSize: 12.5 }}>{row.time}</td>
                      <td className="px-3">
                        <div className="flex flex-wrap gap-1">
                          {row.courts.map((court: string) => (
                            <span key={court} className="inline-flex items-center rounded-lg bg-blue-50 px-2 py-0.5 font-semibold text-[#1e3a9f]" style={{ fontSize: 11 }}>{court}</span>
                          ))}
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-3 text-right font-semibold text-slate-900" style={{ fontSize: 12.5 }}>{formatLkr(row.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex shrink-0 justify-end border-t border-slate-100 bg-slate-50/60 px-5 py-3.5">
              <button type="button" onClick={() => setViewPayment(null)} className="action-secondary cursor-pointer">Close</button>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}
