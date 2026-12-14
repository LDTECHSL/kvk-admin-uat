export const toLocalDateString = (date: Date) => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
};

export const formatTime = (time: string) => {
  if (!time) return "";
  const [hours, minutes] = time.split(":");
  const hour = Number(hours);
  const suffix = hour >= 12 ? "PM" : "AM";
  const displayHour = hour % 12 === 0 ? 12 : hour % 12;
  return `${displayHour}:${minutes} ${suffix}`;
};

export const formatDate = (date: string) => {
  const parsed = new Date(`${date}T00:00:00`);
  return Number.isNaN(parsed.getTime())
    ? date
    : parsed.toLocaleDateString("en-GB", { weekday: "short", day: "2-digit", month: "short", year: "numeric" });
};

export const formatLkr = (amount: number) =>
  `LKR ${amount.toLocaleString("en-LK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export const paymentTypeLabel = (type: number) => {
  switch (type) {
    case 1:
      return "Cash";
    case 2:
      return "Card";
    case 3:
      return "Bank transfer";
    default:
      return "-";
  }
};

export const addDays = (date: string, days: number) => {
  const d = new Date(`${date}T00:00:00`);
  d.setDate(d.getDate() + days);
  return toLocalDateString(d);
};

export const daysBetween = (from: string, to: string) =>
  Math.round((new Date(`${to}T00:00:00`).getTime() - new Date(`${from}T00:00:00`).getTime()) / 86400000);

export type BookingSession = {
  id: string;
  date: string;
  courtId: string;
  slotId: string;
  courtName: string;
  startTime: string;
  slotTime: string;
  amount?: number;
};

export type UpcomingBooking = {
  id: string;
  date: string;
  endDate: string;
  sessions: BookingSession[];
  sessionCount: number;
  isSpecial: boolean;
  /** A single date of a special booking, opened for editing on its own. */
  singleDate?: boolean;
  customerName: string;
  phoneNumber: string;
  courtName: string;
  startTime: string;
  slotTime: string;
  amount: number;
  paymentType: string;
};
