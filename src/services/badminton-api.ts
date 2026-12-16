import axios from "axios";
import { getEnv } from "@/env";

const { API_URL } = getEnv();

const getToken = () => {
    const admin = localStorage.getItem("admin")
        ? JSON.parse(localStorage.getItem("admin") as string)
        : null;

    return admin ? admin.token : null;
};

const authHeaders = () => ({
    headers: {
        Authorization: `Bearer ${getToken()}`,
    },
});

export const getBadmintonDashboard = async (from?: string, to?: string) => {
    const response = await axios.get(`${API_URL}badminton/dashboard`, { ...authHeaders(), params: { from, to } });
    return response.data;
};

export const getBadmintonBookings = async (fromDate: string, toDate: string, pageNumber = 1) => {
    const query = `?fromDate=${encodeURIComponent(fromDate)}&toDate=${encodeURIComponent(toDate)}&pageNumber=${pageNumber}&pageSize=1000`;
    const response = await axios.get(`${API_URL}badminton/bookings${query}`, authHeaders());
    return response.data;
};

// Bookings created (booked and paid) on one local calendar day, regardless of the day they are played.
export const getBadmintonBookingsCreatedOn = async (date: string, pageNumber = 1) => {
    const query = `?createdOn=${encodeURIComponent(date)}&pageNumber=${pageNumber}&pageSize=1000`;
    const response = await axios.get(`${API_URL}badminton/bookings${query}`, authHeaders());
    return response.data;
};

export const getCourts = async () => {
    const response = await axios.get(`${API_URL}badminton/courts`, authHeaders());
    return response.data;
};

export type CourtPayload = {
    name: string;
    pricePerSlot: number;
};

export const createCourt = async (payload: CourtPayload) => {
    const response = await axios.post(`${API_URL}badminton/courts`, payload, authHeaders());
    return response.data;
};

export const updateCourt = async (
    id: string,
    payload: CourtPayload & { status: number },
) => {
    const response = await axios.put(
        `${API_URL}badminton/courts/${id}`,
        { id, ...payload },
        authHeaders(),
    );
    return response.data;
};

export const getSlotConfigurationByCourt = async (courtId: string) => {
    const response = await axios.get(
        `${API_URL}badminton/court-slot-configurations/court/${courtId}`,
        authHeaders(),
    );
    return response.data;
};

export type SlotConfigurationPayload = {
    courtId: string;
    startTime: string;
    endTime: string;
    slotDurationMinutes: number;
    slotGapMinutes: number;
    isActive: number;
};

export const createSlotConfiguration = async (payload: SlotConfigurationPayload) => {
    const response = await axios.post(
        `${API_URL}badminton/court-slot-configurations`,
        payload,
        authHeaders(),
    );
    return response.data;
};

export const updateSlotConfiguration = async (
    id: string,
    payload: SlotConfigurationPayload & { id: string },
) => {
    const response = await axios.put(
        `${API_URL}badminton/court-slot-configurations/${id}`,
        payload,
        authHeaders(),
    );
    return response.data;
};


export type MemberSlipReview = {
    reference: string;
    customerName: string;
    phoneNumber: string;
    email: string;
    couponCode: string | null;
    createdAt: string;
    finalAmount: number;
    hasSlip: boolean;
    status: "awaiting_payment" | "awaiting_approval" | "retry_payment" | "expired" | "approved" | "rejected" | "cancelled";
    slipRevision?: string | null;
};

const slipReviewUrl = `${API_URL}member-badminton-bookings/slip-review`;

export type MemberBookingDetails = {
    startDate: string | null;
    endDate: string | null;
    sessions: { date: string; startTime: string; endTime: string }[];
};

export const getMemberBookingDetails = async (reference: string, signal: AbortSignal) =>
    (await axios.get<MemberBookingDetails>(`${slipReviewUrl}/${reference}/details`, { ...authHeaders(), signal })).data;

export const getMemberSlipReview = async (signal: AbortSignal) =>
    (await axios.get<MemberSlipReview[]>(slipReviewUrl, { ...authHeaders(), signal })).data;

export const getMemberSlip = async (reference: string, slipRevision?: string | null, signal?: AbortSignal) =>
    (await axios.get<Blob>(`${slipReviewUrl}/${reference}/slip`, { ...authHeaders(), params: { slipRevision }, responseType: "blob", signal })).data;

export const downloadMemberSlip = async (reference: string, slipRevision?: string | null) => {
    const slip = await getMemberSlip(reference, slipRevision);
    const url = URL.createObjectURL(slip);
    const link = document.createElement("a");
    link.href = url;
    const extension = slip.type === "application/pdf" ? "pdf" : slip.type === "image/png" ? "png" : "jpg";
    link.download = `badminton-${reference}.${extension}`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
};

export const reviewMemberSlip = async (reference: string, approve: boolean, slipRevision?: string | null, reason?: string) => {
    return (await axios.post<{ smsSent?: boolean }>(`${slipReviewUrl}/${reference}`, { approve, reason, slipRevision }, authHeaders())).data;
};

export type AvailabilityCheckPayload = {
    courtIds: string[];
    startDate: string;
    weeks: number;
    slotIds: string[];
    daysOfWeek: string[];
};

export type AvailabilityCheckResult = {
    isAvailable: boolean;
    endDate: string;
    bookingCount: number;
    unavailableSchedules: { courtId?: string; date: string; slotId: string; slotName: string; message: string }[];
};

export const checkScheduleAvailability = async (payload: AvailabilityCheckPayload) => {
    const response = await axios.post<AvailabilityCheckResult>(
        `${API_URL}member-badminton-bookings/check-availability`,
        payload,
        authHeaders(),
    );
    return response.data;
};

export type BookingSetup = {
    courts: { id: string; name: string }[];
    slots: { slotId: string; courtId: string; startTime: string; endTime: string; price: number }[];
};

export const getBookingSetup = async () => {
    const response = await axios.get<BookingSetup>(
        `${API_URL}member-badminton-bookings/cashier-setup`,
        authHeaders(),
    );
    return response.data;
};

export type RescheduleMove = { bookingId: string; newDate: string; newSlotId: string };

export type RescheduleCheckResult = {
    isAvailable: boolean;
    bookingCount: number;
    unavailableSchedules: { courtId?: string; date: string; slotId: string; slotName: string; message: string }[];
};

const memberBookingsUrl = `${API_URL}member-badminton-bookings`;

export const checkReschedule = async (moves: RescheduleMove[]) =>
    (await axios.post<RescheduleCheckResult>(`${memberBookingsUrl}/reschedule-check`, { moves }, authHeaders())).data;

export const holdReschedule = async (moves: RescheduleMove[]) =>
    (await axios.post<{ holdToken: string; expiresInSeconds: number; bookingCount: number }>(
        `${memberBookingsUrl}/reschedule-hold`,
        { moves },
        authHeaders(),
    )).data;

export const confirmReschedule = async (holdToken: string, moves: RescheduleMove[]) =>
    (await axios.post<{ succeeded: boolean; bookings: { id: string; bookingNumber: string; bookingDate: string }[] }>(
        `${memberBookingsUrl}/reschedule-confirm`,
        { holdToken, moves },
        authHeaders(),
    )).data;

// keepalive lets the release finish even while the page is closing or reloading.
export const releaseRescheduleHold = (holdToken: string) =>
    fetch(`${memberBookingsUrl}/hold/${encodeURIComponent(holdToken)}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${getToken()}` },
        keepalive: true,
    }).catch(() => undefined);
