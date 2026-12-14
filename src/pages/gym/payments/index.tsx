import { useFeedbackState } from "@/lib/use-feedback-state";
import { useEffect, useState } from "react";
import {
  Banknote,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Download,
  Receipt,
  Search,
  Users,
  Wallet,
  X,
} from "lucide-react";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { getPayments } from "@/services/payments-api";


const METHOD_FILTERS = ["All", "Cash", "Card", "Online", "Receipt upload"] as const;

const methodTone = (method: string) =>
  method === "Cash"
    ? "bg-[#17243b] text-white ring-[#17243b]"
    : method === "Card"
      ? "bg-blue-50 text-blue-700 ring-blue-100"
      : method === "Online"
        ? "bg-blue-100 text-blue-900 ring-blue-200"
        : "bg-slate-100 text-slate-700 ring-slate-200";

const AVATAR_COLORS = ["#315bea", "#2748c4", "#1e3a9f", "#17243b", "#0f1b33", "#3d4f73"];
const avatarColor = (name: string) =>
  AVATAR_COLORS[Array.from(name).reduce((sum, char) => sum + char.charCodeAt(0), 0) % AVATAR_COLORS.length];

const formatTime = (value?: string) => {
  const parsed = value ? new Date(value) : null;
  return parsed && !Number.isNaN(parsed.getTime())
    ? parsed.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: true })
    : "";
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

export default function GymPayments() {
  const today = new Date();
  const defaultDate = today.toISOString().split("T")[0];

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [selectedDate, setSelectedDate] = useState(defaultDate);
  const [searchTerm, setSearchTerm] = useState("");
  const [methodFilter, setMethodFilter] = useState<(typeof METHOD_FILTERS)[number]>("All");
  const [payments, setPayments] = useState<any[]>([]);
  const [isLoadingPayments, setIsLoadingPayments] = useState(false);
  const [paymentsError, setPaymentsError] = useFeedbackState<string>("", "error");

  const exportPdf = () => {
    const doc = new jsPDF();

    doc.setFontSize(18);
    doc.text("Payment Report", 14, 20);

    doc.setFontSize(10);
    doc.text(`Date: ${selectedDate}`, 14, 28);

    autoTable(doc, {
      startY: 45,
      head: [["Member", "Membership No", "Plan", "Amount", "Date", "Method"]],
      body: filteredPayments.map((payment) => [
        payment.member,
        payment.membershipNumber,
        payment.membershipPlanTitle,
        formatLkr(payment.amount),
        payment.date?.slice(0, 10),
        payment.method,
      ]),
      styles: {
        fontSize: 9,
      },
      headStyles: {
        fillColor: [41, 107, 225],
      },
    });

    doc.save(`payments-${selectedDate}.pdf`);
  };

  useEffect(() => {
    loadPayments();
    const refresh = () => { if (!document.hidden) void loadPayments(true); };
    const interval = window.setInterval(refresh, 30000);
    window.addEventListener("focus", refresh);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", refresh);
    };
  }, [selectedDate]);

  const loadPayments = async (background = false) => {
    if (!background) setIsLoadingPayments(true);
    setPaymentsError("");

    const from = selectedDate;
    const to = selectedDate; // or next day if needed

    try {
      const response = await getPayments(from, to);

      const rows =
        response?.additionalData?.response ??
        response?.response ??
        response ??
        [];

      const mappedPayments = Array.isArray(rows)
        ? rows.map((payment: any) => ({
          id: payment.id,
          member: `${payment.memberFirstName ?? ""} ${payment.memberLastName ?? ""
            }`.trim(),
          memberFirstName: payment.memberFirstName ?? "",
          memberLastName: payment.memberLastName ?? "",
          membershipNumber: payment.membershipNumber ?? "",
          membershipPlanTitle: payment.membershipPlanTitle ?? "",
          amount: Number(payment.amount ?? 0),
          date: payment.createdAt ?? payment.startDate,
          method:
            payment.paymentType === 6 ? "Receipt upload" :
            payment.paymentType === 1
              ? "Cash"
              : payment.paymentType === 2
                ? "Card"
                : payment.paymentType === 3
                  ? "Online"
                  : "Unknown",
          paymentStatus: payment.paymentStatus,
        }))
        : [];

      setPayments(mappedPayments);
    } catch {
      if (!background) {
        setPayments([]);
        setPaymentsError("Failed to load payments for the selected date.");
      }
    } finally {
      if (!background) setIsLoadingPayments(false);
    }
  };

  useEffect(() => {
    setPage(1);
  }, [searchTerm, methodFilter]);

  const normalizedSearchTerm = searchTerm.trim().toLowerCase();
  const filteredPayments = payments.filter((payment) => {
    if (methodFilter !== "All" && payment.method !== methodFilter) return false;
    if (!normalizedSearchTerm) return true;

    return [
      payment.member,
      payment.membershipNumber,
      payment.membershipPlanTitle,
      payment.amount.toLocaleString(),
      payment.method,
      payment.date,
    ]
      .join(" ")
      .toLowerCase()
      .includes(normalizedSearchTerm);
  });

  const total = filteredPayments.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const start = (page - 1) * pageSize;
  const pageItems = filteredPayments.slice(start, start + pageSize);
  const formatLkr = (amount: number) =>
    `LKR ${amount.toLocaleString("en-LK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  // Collected = paid or completed payments for the selected day.
  const collectedRows = payments.filter((payment) => payment.paymentStatus === 2 || payment.paymentStatus === 4);
  const collected = collectedRows.reduce((sum, payment) => sum + payment.amount, 0);
  const stats = [
    { label: "Total collected", value: formatLkr(collected), icon: Banknote, color: "#315bea" },
    { label: "Transactions", value: String(payments.length), icon: Receipt, color: "#2748c4" },
    {
      label: "Cash collected",
      value: formatLkr(
        collectedRows.filter((payment) => payment.method === "Cash").reduce((sum, payment) => sum + payment.amount, 0),
      ),
      icon: Wallet,
      color: "#1e3a9f",
    },
    {
      label: "Needs attention",
      value: String(payments.filter((payment) => payment.paymentStatus === 1 || payment.paymentStatus === 3).length),
      icon: Users,
      color: "#17243b",
    },
  ];

  return (
    <div className="page-container">
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="eyebrow">Gym</p>
            <h1 className="page-heading">Payments</h1>
            <p className="mt-1.5 text-sm text-gray-500">Search, review and export membership payment records.</p>
          </div>
          <div className="flex w-full flex-wrap items-center gap-3 sm:w-auto sm:flex-nowrap">
            <div className="relative w-full sm:w-[340px]">
              <Search size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                value={searchTerm}
                onChange={(event) => setSearchTerm(event.target.value)}
                className="field-control w-full rounded-xl border border-gray-200 bg-white py-2.5 pl-10 pr-9 shadow-sm outline-none transition focus:border-blue-400 focus:ring-4 focus:ring-blue-50"
                style={{ minHeight: 44 }}
                placeholder="Search member, plan, amount or method"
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
                  {isLoadingPayments ? "–" : card.value}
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
                const count = method === "All" ? payments.length : payments.filter((payment) => payment.method === method).length;
                return (
                  <button
                    key={method}
                    type="button"
                    onClick={() => setMethodFilter(method)}
                    style={{ fontSize: 12, lineHeight: "16px" }}
                    className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1.5 font-medium transition ${
                      methodFilter === method
                        ? "bg-gray-900 text-white shadow-sm"
                        : "bg-gray-100 text-gray-600 hover:bg-gray-200/70"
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
                  <th className="px-5">MEMBER</th>
                  <th className="px-3">PLAN</th>
                  <th className="px-3">AMOUNT</th>
                  <th className="px-3">DATE &amp; TIME</th>
                  <th className="px-5">METHOD</th>
                </tr>
              </thead>
              <tbody>
                {isLoadingPayments ? (
                  Array.from({ length: 6 }).map((_, row) => (
                    <tr key={row}>
                      {[44, 36, 24, 28, 18].map((width, col) => (
                        <td key={col} className={col === 0 || col === 4 ? "px-5" : "px-3"}>
                          <div className="h-3.5 animate-pulse rounded bg-gray-100" style={{ width: `${width * 2}px` }} />
                        </td>
                      ))}
                    </tr>
                  ))
                ) : paymentsError ? (
                  <tr>
                    <td colSpan={5} className="py-14 text-center text-sm text-red-600">{paymentsError}</td>
                  </tr>
                ) : pageItems.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-16 text-center">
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
                  pageItems.map((payment) => {
                    return (
                      <tr key={payment.id}>
                        <td className="px-5">
                          <div className="flex items-center gap-3">
                            <div
                              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-white"
                              style={{ backgroundColor: avatarColor(payment.member) }}
                            >
                              {`${payment.memberFirstName?.charAt(0) ?? ""}${payment.memberLastName?.charAt(0) ?? ""}`.toUpperCase() || "?"}
                            </div>
                            <div className="min-w-0">
                              <div className="truncate text-[13px] font-semibold text-gray-900">{payment.member}</div>
                              <div className="text-[11px] text-gray-500">{payment.membershipNumber}</div>
                            </div>
                          </div>
                        </td>
                        <td className="px-3 text-[13px] text-gray-700">{payment.membershipPlanTitle || "-"}</td>
                        <td className="px-3 text-[13px] font-semibold text-gray-900">{formatLkr(payment.amount)}</td>
                        <td className="px-3">
                          <div className="text-[13px] font-medium text-gray-900">{payment.date?.slice(0, 10)}</div>
                          <div className="text-[11px] text-gray-500">{formatTime(payment.date)}</div>
                        </td>
                        <td className="px-5">
                          <span
                            className={`inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ring-inset ${methodTone(payment.method)}`}
                          >
                            {payment.method}
                          </span>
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
    </div>
  );
}
