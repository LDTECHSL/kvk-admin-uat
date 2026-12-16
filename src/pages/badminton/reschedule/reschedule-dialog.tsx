import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";
import { notify } from "@/lib/notifications";
import { AlertTriangle, ArrowLeft, ArrowRight, CalendarClock, Check, CheckCircle2, Clock, Loader2, Pencil, X, XCircle } from "lucide-react";
import {
  checkReschedule,
  confirmReschedule,
  getBookingSetup,
  holdReschedule,
  releaseRescheduleHold,
  type BookingSetup,
  type RescheduleCheckResult,
  type RescheduleMove,
} from "@/services/badminton-api";
import {
  addDays,
  formatLkr,
  formatTime,
  toLocalDateString,
  type BookingSession,
  type UpcomingBooking,
} from "./reschedule-utils";

type Props = {
  booking: UpcomingBooking;
  onClose: () => void;
  onRescheduled: () => void;
};

const formatShortDate = (date: string) => {
  const parsed = new Date(`${date}T00:00:00`);
  return Number.isNaN(parsed.getTime())
    ? date
    : parsed.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
};

// "9:00 - 10:00 AM", or "11:00 AM - 12:00 PM" when the range crosses noon.
const formatSlotRange = (start: string, end: string) => {
  const a = formatTime(start);
  const b = formatTime(end);
  const [aTime, aSuffix] = a.split(" ");
  return aSuffix === b.split(" ")[1] ? `${aTime} - ${b}` : `${a} - ${b}`;
};

const formatCountdown = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

const errorMessage = (err: unknown, fallback: string) => {
  if (!axios.isAxiosError(err)) return fallback;
  const serverMessage = err.response?.data?.message ?? err.response?.data?.Message;
  if (serverMessage) return String(serverMessage);
  if (err.response?.status === 403) return "You do not have permission to reschedule bookings.";
  if (err.response?.status) return `${fallback} (server error ${err.response.status})`;
  return `${fallback} (could not reach the server)`;
};

const DAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const initialsOf = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("") || "?";

const SectionLabel = ({ n, title, inline }: { n: number; title: string; inline?: boolean }) => (
  <div className={`flex items-center gap-2.5 ${inline ? "" : "mb-3"}`}>
    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#17243b] text-[10px] font-bold text-white">{n}</span>
    <h4 className="text-sm font-semibold text-[#17243b]">{title}</h4>
  </div>
);

// Keys that carry the booking's usual pattern. One-off moved sessions (e.g. a single Saturday
// moved to a Sunday) are ignored so they don't change the weekly pattern.
const dominantKeys = <T extends string | number>(keys: T[]): T[] => {
  const counts = new Map<T, number>();
  for (const key of keys) counts.set(key, (counts.get(key) ?? 0) + 1);
  const max = Math.max(0, ...counts.values());
  return Array.from(counts.entries())
    .filter(([, count]) => count >= max / 2)
    .map(([key]) => key);
};

export default function RescheduleDialog({ booking, onClose, onRescheduled }: Props) {
  // A single date opened from a special booking behaves like one booking: one new date, same slots.
  const isBulk = booking.sessionCount > 1 && !booking.singleDate;
  const today = toLocalDateString(new Date());
  const [step, setStep] = useState<1 | 2>(1);
  const [editingDate, setEditingDate] = useState<UpcomingBooking | null>(null);

  // Sessions grouped by month, then date, then time, so duplicate dates and times show once.
  const monthGroups = useMemo(() => {
    const byDate = new Map<string, BookingSession[]>();
    for (const s of booking.sessions) byDate.set(s.date, [...(byDate.get(s.date) ?? []), s]);
    const dates = Array.from(byDate.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, sessions]) => {
        const byTime = new Map<string, { time: string; startTime: string; courts: string[] }>();
        for (const s of sessions) {
          const entry = byTime.get(s.slotTime) ?? { time: s.slotTime, startTime: s.startTime, courts: [] };
          if (!entry.courts.includes(s.courtName)) entry.courts.push(s.courtName);
          byTime.set(s.slotTime, entry);
        }
        return {
          date,
          sessions,
          times: Array.from(byTime.values()).sort((a, b) => a.startTime.localeCompare(b.startTime)),
        };
      });
    const months = new Map<string, typeof dates>();
    for (const d of dates) months.set(d.date.slice(0, 7), [...(months.get(d.date.slice(0, 7)) ?? []), d]);
    return Array.from(months.entries()).map(([key, items]) => ({ key, items }));
  }, [booking]);
  const dateCount = monthGroups.reduce((sum, month) => sum + month.items.length, 0);

  const editDate = (group: { date: string; sessions: BookingSession[] }) =>
    setEditingDate({
      ...booking,
      id: group.sessions[0].id,
      sessions: group.sessions,
      sessionCount: group.sessions.length,
      date: group.date,
      endDate: group.date,
      singleDate: true,
      isSpecial: true,
      courtName: Array.from(new Set(group.sessions.map((s) => s.courtName))).join(", "),
      amount: group.sessions.reduce((sum, s) => sum + (s.amount ?? 0), 0),
    });
  const [startDate, setStartDate] = useState(booking.date >= today ? booking.date : today);
  // Weekdays the booking currently uses (0 = Sunday). Special bookings can move to other days.
  const originalDays = useMemo(
    () => dominantKeys(booking.sessions.map((s) => new Date(`${s.date}T00:00:00`).getDay())).sort(),
    [booking],
  );
  const [selectedDays, setSelectedDays] = useState<number[]>(originalDays);
  const daysChanged =
    selectedDays.length !== originalDays.length || selectedDays.some((day) => !originalDays.includes(day));
  const [isChecking, setIsChecking] = useState(false);
  const [result, setResult] = useState<RescheduleCheckResult | null>(null);
  const [error, setError] = useState("");
  // Bring the availability result (or error) into view after checking.
  const feedbackRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (step === 1 && (result || error)) feedbackRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [result, error, step]);
  const [setup, setSetup] = useState<BookingSetup | null>(null);
  const [setupError, setSetupError] = useState("");

  // Hold on the new sessions, created when moving to step 2.
  const holdRef = useRef<string | null>(null);
  const [holdToken, setHoldToken] = useState<string | null>(null);
  const [isHolding, setIsHolding] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [isConfirming, setIsConfirming] = useState(false);

  // Slots start as the booking's current ones; the user can change them.
  const currentSlotIds = useMemo(() => dominantKeys(booking.sessions.map((s) => s.slotId)), [booking]);
  const [selectedSlotIds, setSelectedSlotIds] = useState<string[]>(currentSlotIds);

  // The new schedule must cover the same number of sessions per week as the current one,
  // e.g. 2 days x 2 slots can become 1 day x 4 slots, and 1 day x 2 slots can become 2 days x 1 slot.
  const sessionTotal = booking.sessions.length;
  const perWeek = originalDays.length * currentSlotIds.length;
  const newDayCount = isBulk ? selectedDays.length : 1;
  const newSlotCount = selectedSlotIds.length;
  const balanced =
    newDayCount >= 1 &&
    newSlotCount >= 1 &&
    newDayCount * newSlotCount === perWeek &&
    sessionTotal % newSlotCount === 0;
  const validOptions = Array.from({ length: 7 }, (_, i) => i + 1)
    .filter((days) => perWeek % days === 0)
    .map((days) => `${days} day${days === 1 ? "" : "s"} × ${perWeek / days} slot${perWeek / days === 1 ? "" : "s"}`)
    .join(" or ");
  const balanceHint = balanced
    ? ""
    : isBulk
      ? `Keep ${perWeek} sessions per week, like the current booking. You have ${newDayCount} day${newDayCount === 1 ? "" : "s"} × ${newSlotCount} slot${newSlotCount === 1 ? "" : "s"} = ${newDayCount * newSlotCount}. Valid choices: ${validOptions}.`
      : `Select ${perWeek} time slot${perWeek === 1 ? "" : "s"} to match the current booking.`;

  const releaseHold = useCallback(() => {
    if (holdRef.current) {
      void releaseRescheduleHold(holdRef.current);
      holdRef.current = null;
    }
  }, []);

  const closeDialog = useCallback(() => {
    releaseHold();
    onClose();
  }, [releaseHold, onClose]);

  // Always free held slots when the dialog goes away, including a page reload or tab close.
  useEffect(() => {
    window.addEventListener("beforeunload", releaseHold);
    return () => {
      window.removeEventListener("beforeunload", releaseHold);
      releaseHold();
    };
  }, [releaseHold]);

  const closeRef = useRef(closeDialog);
  closeRef.current = closeDialog;
  const confirmOpenRef = useRef(confirmOpen);
  confirmOpenRef.current = confirmOpen;
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (confirmOpenRef.current) setConfirmOpen(false);
      else closeRef.current();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    getBookingSetup()
      .then(setSetup)
      .catch(() => setSetupError("Could not load courts and time slots."));
  }, []);

  // Hold countdown while on step 2.
  useEffect(() => {
    if (step !== 2 || secondsLeft <= 0) return;
    const timer = window.setTimeout(() => setSecondsLeft((value) => value - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [step, secondsLeft]);

  const slotById = useMemo(() => new Map((setup?.slots ?? []).map((slot) => [slot.slotId, slot])), [setup]);
  const courtNameById = useMemo(() => new Map((setup?.courts ?? []).map((court) => [court.id, court.name])), [setup]);

  // Lay the new sessions out (dates x slots) and pair them one-to-one with the current sessions in time order.
  const plan = useMemo(() => {
    if (!setup || !balanced || !startDate) return null;
    const byTime = (a: { startTime: string; courtId: string }, b: { startTime: string; courtId: string }) =>
      a.startTime.localeCompare(b.startTime) || a.courtId.localeCompare(b.courtId);
    const newSlots = selectedSlotIds.map((id) => slotById.get(id)).filter((slot) => !!slot).map((slot) => slot!);
    if (newSlots.length !== newSlotCount) return null;
    newSlots.sort(byTime);

    // Single bookings move to the chosen date; special bookings fill the chosen weekdays from the start date.
    let dates: string[] = [startDate];
    if (isBulk) {
      const needed = sessionTotal / newSlotCount;
      dates = [];
      for (let offset = 0; dates.length < needed && offset < 3650; offset++) {
        const date = addDays(startDate, offset);
        if (selectedDays.includes(new Date(`${date}T00:00:00`).getDay())) dates.push(date);
      }
      if (dates.length !== needed) return null;
    }
    const pairs = dates.flatMap((date) => newSlots.map((slot) => ({ date, slot })));
    const oldSessions = [...booking.sessions].sort((a, b) => a.date.localeCompare(b.date) || byTime(a, b));
    if (pairs.length !== oldSessions.length) return null;

    const rows = oldSessions.map((s, index) => {
      const { date, slot } = pairs[index];
      return {
        bookingId: s.id,
        oldDate: s.date,
        oldCourt: s.courtName,
        oldSlot: s.slotTime,
        newDate: date,
        newCourt: courtNameById.get(slot.courtId) ?? "",
        newSlot: formatSlotRange(slot.startTime, slot.endTime),
        newSlotId: slot.slotId,
      };
    });
    const moves: RescheduleMove[] = rows.map((r) => ({ bookingId: r.bookingId, newDate: r.newDate, newSlotId: r.newSlotId }));
    return { rows, moves, dates };
  }, [setup, balanced, startDate, selectedSlotIds, newSlotCount, slotById, courtNameById, isBulk, sessionTotal, selectedDays, booking]);

  const proposedDates = plan?.dates ?? [];

  const toggleSlot = (slotId: string) => {
    setSelectedSlotIds((current) => {
      if (current.includes(slotId)) return current.filter((id) => id !== slotId);
      // Never more slots than the whole weekly total; beyond that the newest pick replaces the earliest.
      return current.length >= perWeek ? [...current.slice(current.length - perWeek + 1), slotId] : [...current, slotId];
    });
    setResult(null);
    setError("");
  };

  const handleCheck = async () => {
    setError("");
    setResult(null);
    if (!startDate || startDate < today) {
      setError("Choose a start date that is today or later.");
      return;
    }
    if (!plan) {
      setError(balanceHint || "Select the time slots first.");
      return;
    }

    setIsChecking(true);
    try {
      setResult(await checkReschedule(plan.moves));
    } catch (err) {
      setError(errorMessage(err, "Could not check availability. Please try again."));
    } finally {
      setIsChecking(false);
    }
  };

  const handleNext = async () => {
    if (!plan) return;
    setError("");
    setIsHolding(true);
    try {
      const hold = await holdReschedule(plan.moves);
      holdRef.current = hold.holdToken;
      setHoldToken(hold.holdToken);
      setSecondsLeft(hold.expiresInSeconds);
      setStep(2);
    } catch (err) {
      setResult(null);
      setError(errorMessage(err, "Could not hold the new sessions. Please check availability again."));
    } finally {
      setIsHolding(false);
    }
  };

  const handleBack = () => {
    releaseHold();
    setHoldToken(null);
    setConfirmOpen(false);
    setSecondsLeft(0);
    setError("");
    setResult(null);
    setStep(1);
  };

  const handleConfirm = async () => {
    const token = holdToken ?? holdRef.current;
    if (!plan || !token) {
      const message = "The held sessions were lost. Go back and check availability again.";
      setConfirmOpen(false);
      setError(message);
      notify.error(message);
      return;
    }
    setIsConfirming(true);
    setError("");
    try {
      await confirmReschedule(token, plan.moves);
      holdRef.current = null;
      setHoldToken(null);
      notify.success(
        `Booking for ${booking.customerName} rescheduled to ${formatShortDate(newStartDate)}${isBulk ? ` – ${formatShortDate(newEndDate)}` : ""}.`,
      );
      onRescheduled();
      onClose();
    } catch (err) {
      const message = errorMessage(err, "Could not reschedule the booking. Please try again.");
      console.error("Reschedule confirm failed", err);
      setConfirmOpen(false);
      setError(message);
      notify.error(message);
    } finally {
      setIsConfirming(false);
    }
  };

  const holdExpired = step === 2 && secondsLeft <= 0;
  const newEndDate = proposedDates[proposedDates.length - 1] ?? startDate;
  const newStartDate = proposedDates[0] ?? startDate;
  const newCourts = plan ? Array.from(new Set(plan.rows.map((r) => r.newCourt))) : [];
  const newSlotLabels = plan ? Array.from(new Set(plan.rows.map((r) => r.newSlot))) : [];

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-white">
      {/* Header */}
      <header className="flex items-center justify-between gap-4 border-b border-gray-200 px-8 py-4">
        <div className="flex items-center gap-4">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#315bea] text-white shadow-sm">
            <CalendarClock size={20} />
          </div>
          <div>
            <h2 className="text-lg font-bold tracking-tight text-[#17243b]">Reschedule booking</h2>
            <p className="text-xs text-gray-500">
              {booking.singleDate
                ? `Single date · ${booking.sessionCount} session${booking.sessionCount === 1 ? "" : "s"}`
                : isBulk
                  ? `Special booking · ${booking.sessionCount} upcoming sessions`
                  : "Single booking"}
            </p>
          </div>
        </div>

        <ol className="hidden items-center gap-3 md:flex">
          {[
            { n: 1, label: "New schedule" },
            { n: 2, label: "Review & confirm" },
          ].map((item, index) => {
            const complete = step > item.n;
            const active = step === item.n;
            return (
              <li key={item.n} className="flex items-center gap-3">
                {index > 0 && <span className={`h-px w-10 ${step > 1 ? "bg-[#315bea]" : "bg-gray-200"}`} />}
                <span className="flex items-center gap-2">
                  <span
                    className={`flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold ${
                      complete || active ? "bg-[#315bea] text-white" : "bg-gray-100 text-gray-400"
                    }`}
                  >
                    {complete ? <Check size={13} /> : item.n}
                  </span>
                  <span className={`text-xs font-semibold ${active ? "text-[#17243b]" : "text-gray-400"}`}>{item.label}</span>
                </span>
              </li>
            );
          })}
        </ol>

        <button
          type="button"
          onClick={closeDialog}
          aria-label="Close"
          className="cursor-pointer rounded-lg p-2 text-gray-400 transition hover:bg-gray-100 hover:text-gray-700"
        >
          <X size={18} />
        </button>
      </header>

      <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[minmax(340px,5fr)_7fr]">
        {/* Left: current booking */}
        <aside
          className="flex min-h-0 flex-col text-white"
          style={{ background: "linear-gradient(165deg, #1b2b4a 0%, #131f38 55%, #0c1528 100%)" }}
        >
          <div className="flex min-h-0 flex-1 flex-col">
          <div className="shrink-0 space-y-3 px-6 pb-4 pt-5">
            <div className="flex items-center gap-3">
              <div
                className="flex shrink-0 items-center justify-center rounded-full bg-[#315bea] font-bold text-white"
                style={{ width: 34, height: 34, fontSize: 12 }}
              >
                {initialsOf(booking.customerName)}
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate font-semibold leading-tight" style={{ fontSize: 13 }}>
                  {booking.customerName}
                </div>
                <div className="leading-tight text-blue-100/60" style={{ fontSize: 11 }}>
                  {booking.phoneNumber || "-"}
                </div>
              </div>
              <span
                className="shrink-0 rounded-full border border-white/15 px-2 py-0.5 font-semibold uppercase tracking-wider text-blue-100/70"
                style={{ fontSize: 9 }}
              >
                Current booking
              </span>
            </div>

            <div className="flex divide-x divide-white/10 overflow-hidden rounded-lg border border-white/10 bg-white/[0.04]">
              {[
                { label: "Paid", value: formatLkr(booking.amount) },
                { label: "Sessions", value: String(booking.sessionCount) },
                { label: "Payment", value: booking.paymentType },
              ].map((tile) => (
                <div key={tile.label} className="min-w-0 flex-1 px-2.5 py-1.5">
                  <div className="uppercase tracking-wider text-blue-100/50" style={{ fontSize: 9 }}>
                    {tile.label}
                  </div>
                  <div className="truncate font-semibold" style={{ fontSize: 11.5 }}>
                    {tile.value}
                  </div>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-blue-100/60" style={{ fontSize: 11 }}>
              <span className="font-medium text-white">{booking.courtName}</span>
              <span className="text-white/20">|</span>
              <span>
                {formatShortDate(booking.date)}
                {isBulk && <> &rarr; {formatShortDate(booking.endDate)}</>}
              </span>
            </div>
          </div>

          <div className="flex min-h-0 flex-1 flex-col border-t border-white/10">
            <div className="flex shrink-0 items-center justify-between px-8 py-4">
              <h4 className="text-xs font-semibold text-white">Sessions</h4>
              <span className="text-[11px] text-blue-100/60">
                {booking.sessions.length} session{booking.sessions.length === 1 ? "" : "s"} · {dateCount} date{dateCount === 1 ? "" : "s"}
              </span>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-8 pb-8">
              {monthGroups.map((month) => (
                <div key={month.key} className="mb-5 last:mb-0">
                  <div className="sticky top-0 z-10 -mx-2 mb-2 bg-[#131f38]/95 px-2 py-1.5 text-[10px] font-bold uppercase tracking-[0.16em] text-blue-200/60 backdrop-blur">
                    {new Date(`${month.key}-01T00:00:00`).toLocaleDateString("en-GB", { month: "long", year: "numeric" })}
                  </div>
                  <ul className="space-y-2">
                    {month.items.map((group) => {
                      const day = new Date(`${group.date}T00:00:00`);
                      return (
                        <li
                          key={group.date}
                          className="group flex items-center gap-3 rounded-xl border border-white/[0.07] bg-white/[0.05] p-2.5 transition hover:border-white/20 hover:bg-white/[0.09]"
                        >
                          <div className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-lg bg-white/10">
                            <span className="text-[9px] font-semibold uppercase tracking-wider text-blue-200/70">
                              {day.toLocaleDateString("en-GB", { weekday: "short" })}
                            </span>
                            <span className="text-base font-bold leading-none text-white">{day.getDate()}</span>
                          </div>
                          <div className="min-w-0 flex-1 space-y-1.5">
                            {group.times.map((t) => (
                              <div key={t.time} className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                <span className="whitespace-nowrap font-semibold text-white" style={{ fontSize: 12 }}>
                                  {t.time}
                                </span>
                                {t.courts.map((court) => (
                                  <span
                                    key={court}
                                    className="whitespace-nowrap rounded-md bg-[#315bea]/25 px-1.5 py-0.5 font-medium text-blue-100"
                                    style={{ fontSize: 10 }}
                                  >
                                    {court}
                                  </span>
                                ))}
                              </div>
                            ))}
                          </div>
                          {isBulk && (
                            <button
                              type="button"
                              onClick={() => editDate(group)}
                              title={`Reschedule ${formatShortDate(group.date)} only`}
                              className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1.5 font-medium text-blue-100 transition hover:border-white/30 hover:bg-white/15 hover:text-white"
                              style={{ fontSize: 11 }}
                            >
                              <Pencil size={11} />
                              Edit
                            </button>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </div>
          </div>
          </div>
        </aside>

        {/* Right: steps */}
        <section className="flex min-h-0 flex-col bg-white">
          <div className="flex-1 space-y-8 overflow-y-auto px-10 py-8">
            {step === 1 ? (
              <>
                <div>
                  <h3 className="text-base font-bold tracking-tight text-[#17243b]">Choose the new schedule</h3>
                  <p className="mt-1 text-xs text-gray-500">Pick the new dates and time slots, then check availability.</p>
                </div>

                <div>
                  <SectionLabel n={1} title={isBulk ? "Dates" : "Date"} />
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <label className="flex flex-col gap-1.5">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">
                        {isBulk ? "New start date" : "New date"}
                      </span>
                      <input
                        type="date"
                        min={today}
                        value={startDate}
                        onChange={(event) => {
                          setStartDate(event.target.value);
                          setResult(null);
                          setError("");
                        }}
                        className="field-control w-full rounded-xl border border-gray-200 bg-white px-3.5 text-[#17243b] outline-none transition focus:border-blue-400 focus:ring-4 focus:ring-blue-50"
                        style={{ minHeight: 44, fontSize: 13 }}
                      />
                    </label>
                    {isBulk && (
                      <div className="flex flex-col gap-1.5">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">New end date</span>
                        <div
                          className="flex items-center rounded-xl border border-gray-100 bg-gray-50 px-3.5 font-medium text-[#17243b]"
                          style={{ minHeight: 44, fontSize: 13 }}
                        >
                          {plan ? formatShortDate(newEndDate) : "-"}
                        </div>
                      </div>
                    )}
                  </div>

                  {isBulk && (
                    <div className="mt-5">
                      <div className="mb-2 flex items-center justify-between">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">Booking days</span>
                        {daysChanged && (
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedDays(originalDays);
                              setResult(null);
                              setError("");
                            }}
                            className="cursor-pointer text-[11px] font-semibold text-[#315bea] hover:underline"
                          >
                            Reset to current days
                          </button>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {DAY_LABELS.map((label, day) => {
                          const active = selectedDays.includes(day);
                          const wasCurrent = originalDays.includes(day);
                          return (
                            <button
                              key={label}
                              type="button"
                              onClick={() => {
                                setSelectedDays((current) =>
                                  current.includes(day) ? current.filter((d) => d !== day) : [...current, day].sort(),
                                );
                                setResult(null);
                                setError("");
                              }}
                              style={{ fontSize: 12, lineHeight: "16px", padding: "9px 0", width: 56 }}
                              className={`cursor-pointer rounded-lg border text-center font-medium transition ${
                                active
                                  ? wasCurrent
                                    ? "border-[#315bea] bg-[#315bea] text-white shadow-sm"
                                    : "border-[#17243b] bg-[#17243b] text-white shadow-sm"
                                  : "border-gray-200 bg-white text-gray-600 hover:border-blue-300 hover:bg-blue-50/60 hover:text-blue-700"
                              }`}
                            >
                              {label}
                            </button>
                          );
                        })}
                      </div>
                      <p className="mt-2 text-[11px] text-gray-500">
                        {selectedDays.length === 0
                          ? "Select at least one day."
                          : `Pick any days, as long as days × slots keeps ${perWeek} sessions per week. Your sessions fill the selected days from the start date${plan ? `, starting ${formatShortDate(newStartDate)}` : ""}.`}
                      </p>
                    </div>
                  )}
                </div>

                <div>
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <SectionLabel n={2} title="Time slots" inline />
                    <span
                      className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                        balanced ? "bg-blue-50 text-blue-700" : "bg-amber-50 text-amber-700"
                      }`}
                    >
                      {newDayCount} day{newDayCount === 1 ? "" : "s"} × {newSlotCount} slot{newSlotCount === 1 ? "" : "s"} = {newDayCount * newSlotCount} of {perWeek} per week
                    </span>
                  </div>
                  <div className="mb-4 flex flex-wrap items-center gap-5 text-[11px] text-gray-500">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-[3px] bg-[#315bea]" /> Current slot
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-[3px] bg-[#17243b]" /> New slot
                    </span>
                  </div>

                  {setupError ? (
                    <p className="text-sm text-red-600">{setupError}</p>
                  ) : !setup ? (
                    <div className="flex items-center gap-2 text-xs text-gray-500">
                      <Loader2 size={14} className="animate-spin text-[#315bea]" /> Loading time slots...
                    </div>
                  ) : (
                    <div className="space-y-5">
                      {setup.courts.map((court) => {
                        const slots = setup.slots
                          .filter((slot) => slot.courtId === court.id)
                          .sort((a, b) => a.startTime.localeCompare(b.startTime));
                        if (slots.length === 0) return null;
                        return (
                          <div key={court.id}>
                            <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-gray-400">{court.name}</div>
                            <div className="grid grid-cols-[repeat(auto-fill,minmax(128px,1fr))] gap-2">
                              {slots.map((slot) => {
                                const active = selectedSlotIds.includes(slot.slotId);
                                const isCurrent = currentSlotIds.includes(slot.slotId);
                                return (
                                  <button
                                    key={slot.slotId}
                                    type="button"
                                    onClick={() => toggleSlot(slot.slotId)}
                                    style={{ fontSize: 12, lineHeight: "16px", padding: "9px 6px" }}
                                    className={`cursor-pointer whitespace-nowrap rounded-lg border text-center font-medium transition ${
                                      active
                                        ? isCurrent
                                          ? "border-[#315bea] bg-[#315bea] text-white shadow-sm"
                                          : "border-[#17243b] bg-[#17243b] text-white shadow-sm"
                                        : "border-gray-200 bg-white text-gray-600 hover:border-blue-300 hover:bg-blue-50/60 hover:text-blue-700"
                                    }`}
                                  >
                                    {formatSlotRange(slot.startTime, slot.endTime)}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {balanceHint && (
                  <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800">{balanceHint}</p>
                )}

                <div ref={feedbackRef} className="scroll-mb-4 space-y-3">
                {error && <p className="text-sm text-red-600">{error}</p>}

                {result &&
                  (result.isAvailable ? (
                    <div className="flex items-start gap-3 rounded-xl border border-blue-100 bg-blue-50/70 px-4 py-3.5 text-[13px] text-blue-900">
                      <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-[#315bea]" />
                      <div>
                        <div className="font-semibold">Everything is available</div>
                        <div className="text-xs text-blue-800/80">
                          All {result.bookingCount} session{result.bookingCount === 1 ? " is" : "s are"} free from{" "}
                          {formatShortDate(newStartDate)}. Click Next to hold them.
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3.5 text-[13px] text-red-800">
                      <div className="flex items-center gap-2 font-semibold">
                        <XCircle size={16} />
                        {result.unavailableSchedules.length} session{result.unavailableSchedules.length === 1 ? " is" : "s are"} not
                        available
                      </div>
                      <ul className="mt-2 max-h-40 space-y-1 overflow-auto text-xs">
                        {result.unavailableSchedules.map((c, index) => (
                          <li key={`${c.date}-${c.slotId}-${index}`}>
                            {formatShortDate(String(c.date).slice(0, 10))} · {c.slotName} — {c.message}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <>
                <div>
                  <h3 className="text-base font-bold tracking-tight text-[#17243b]">Review and confirm</h3>
                  <p className="mt-1 text-xs text-gray-500">The new sessions are on hold for you. Confirm to apply the change.</p>
                </div>

                <div
                  className={`flex items-center gap-2.5 rounded-xl border px-4 py-3 text-xs font-medium ${
                    holdExpired
                      ? "border-red-200 bg-red-50 text-red-800"
                      : secondsLeft <= 60
                        ? "border-amber-200 bg-amber-50 text-amber-800"
                        : "border-blue-100 bg-blue-50/70 text-blue-800"
                  }`}
                >
                  {holdExpired ? <AlertTriangle size={15} /> : <Clock size={15} />}
                  {holdExpired
                    ? "The hold expired. Go back and check availability again."
                    : `Sessions held for ${formatCountdown(secondsLeft)}`}
                </div>

                <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
                  <div className="flex items-center justify-between gap-4 border-b border-gray-100 bg-gray-50/60 px-4 py-3">
                    <div>
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-gray-400">
                        {isBulk ? "New period" : "New date"}
                      </div>
                      <div className="mt-0.5 text-[13px] font-semibold text-[#17243b]">
                        {isBulk ? `${formatShortDate(newStartDate)} – ${formatShortDate(newEndDate)}` : formatShortDate(newStartDate)}
                      </div>
                    </div>
                    <span className="shrink-0 rounded-full bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-700">
                      {plan?.rows.length ?? 0} session{(plan?.rows.length ?? 0) === 1 ? "" : "s"}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 divide-y divide-gray-100 sm:grid-cols-[auto_1fr] sm:divide-x sm:divide-y-0">
                    <div className="px-4 py-3">
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-gray-400">
                        Court{newCourts.length === 1 ? "" : "s"}
                      </div>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {newCourts.map((court) => (
                          <span
                            key={court}
                            className="whitespace-nowrap rounded-md bg-[#17243b] px-2.5 py-1 text-[11px] font-semibold text-white"
                          >
                            {court}
                          </span>
                        ))}
                      </div>
                    </div>
                    <div className="px-4 py-3">
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-gray-400">Time slots</div>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {newSlotLabels.map((slot) => (
                          <span
                            key={slot}
                            className="whitespace-nowrap rounded-md border border-blue-100 bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-800"
                          >
                            {slot}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                <div>
                  <div className="mb-3 flex items-center justify-between">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-gray-400">Changes</h4>
                    <span className="text-[11px] text-gray-400">{plan?.rows.length ?? 0} sessions</span>
                  </div>
                  <ul className="space-y-2">
                    {plan?.rows.map((r) => (
                      <li
                        key={r.bookingId}
                        className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 rounded-xl border border-gray-200 bg-white px-4 py-3"
                      >
                        <div>
                          <div className="text-[10px] font-semibold uppercase tracking-wider text-gray-400">From</div>
                          <div className="text-[12px] text-gray-500">{formatShortDate(r.oldDate)}</div>
                          <div className="text-[12px] text-gray-500">{r.oldCourt} · {r.oldSlot}</div>
                        </div>
                        <ArrowRight size={16} className="text-[#315bea]" />
                        <div>
                          <div className="text-[10px] font-semibold uppercase tracking-wider text-[#315bea]">To</div>
                          <div className="text-[12px] font-semibold text-[#17243b]">{formatShortDate(r.newDate)}</div>
                          <div className="text-[12px] font-medium text-[#17243b]">{r.newCourt} · {r.newSlot}</div>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>

                {error && <p className="text-sm text-red-600">{error}</p>}
              </>
            )}
          </div>

          {/* Footer */}
          <div className="flex items-center justify-between gap-4 border-t border-gray-200 bg-gray-50/60 px-10 py-4">
            <div className="hidden min-w-0 truncate text-xs text-gray-500 sm:block">
              {isBulk
                ? `New period: ${formatShortDate(newStartDate)} – ${formatShortDate(newEndDate)}`
                : `New date: ${formatShortDate(newStartDate)}`}
            </div>
            <div className="ml-auto flex items-center gap-3">
              {step === 1 ? (
                <>
                  <button
                    type="button"
                    onClick={closeDialog}
                    className="action-secondary cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleCheck}
                    disabled={isChecking || isHolding || !startDate || !setup || !plan}
                    className="action-secondary cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {isChecking && <Loader2 size={14} className="animate-spin" />}
                    Check availability
                  </button>
                  {result?.isAvailable && (
                    <button
                      type="button"
                      onClick={handleNext}
                      disabled={isHolding}
                      className="action-primary cursor-pointer disabled:cursor-not-allowed"
                    >
                      {isHolding && <Loader2 size={14} className="animate-spin" />}
                      Next
                      <ArrowRight size={14} />
                    </button>
                  )}
                </>
              ) : (
                <>
                  <button type="button" onClick={handleBack} className="action-secondary cursor-pointer">
                    <ArrowLeft size={14} />
                    Back
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmOpen(true)}
                    disabled={holdExpired || isConfirming}
                    className="action-primary cursor-pointer disabled:cursor-not-allowed"
                  >
                    Confirm reschedule
                  </button>
                </>
              )}
            </div>
          </div>
        </section>
      </div>

      {editingDate && (
        <RescheduleDialog
          booking={editingDate}
          onClose={() => setEditingDate(null)}
          onRescheduled={() => {
            onRescheduled();
            onClose();
          }}
        />
      )}

      {confirmOpen && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-[#0c1528]/60 p-4 backdrop-blur-[2px]"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !isConfirming) setConfirmOpen(false);
          }}
        >
          <div className="relative w-full max-w-md overflow-hidden rounded-2xl bg-white p-7 shadow-2xl">
            {isConfirming && (
              <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-white/90">
                <Loader2 size={36} className="animate-spin text-[#315bea]" />
                <span className="text-sm font-medium text-gray-700">Rescheduling booking...</span>
              </div>
            )}
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-[#315bea]">
              <CalendarClock size={20} />
            </div>
            <h3 className="mt-4 text-base font-bold tracking-tight text-[#17243b]">Confirm reschedule?</h3>
            <p className="mt-2 text-[13px] leading-relaxed text-gray-600">
              {booking.customerName}'s {booking.sessionCount === 1 ? "session" : `${booking.sessionCount} sessions`} will move from{" "}
              <span className="font-semibold text-[#17243b]">
                {formatShortDate(booking.date)}
                {isBulk ? ` – ${formatShortDate(booking.endDate)}` : ""}
              </span>{" "}
              to{" "}
              <span className="font-semibold text-[#17243b]">
                {formatShortDate(newStartDate)}
                {isBulk ? ` – ${formatShortDate(newEndDate)}` : ""}
              </span>
              . The existing booking is updated and the old sessions become free.
            </p>
            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                disabled={isConfirming}
                className="action-secondary cursor-pointer disabled:opacity-60"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirm}
                disabled={isConfirming}
                className="action-primary cursor-pointer disabled:opacity-60"
              >
                Yes, reschedule
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
