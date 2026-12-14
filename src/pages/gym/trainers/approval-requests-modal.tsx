import { useEffect, useId, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowLeft, Check, ClipboardCheck, Eye, Loader2, X } from "lucide-react";
import {
  decideTrainerRequest,
  getTrainerApprovalRequests,
  type TrainerApprovalRequest,
} from "@/services/trainer-approval-api";
import { notify } from "@/lib/notifications";

export default function ApprovalRequestsModal({
  onClose,
  onApproved,
}: {
  onClose: () => void;
  onApproved: () => void;
}) {
  const titleId = useId();
  const [requests, setRequests] = useState<TrainerApprovalRequest[]>([]);
  const [selected, setSelected] = useState<TrainerApprovalRequest | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [decision, setDecision] = useState<"approve" | "reject" | null>(null);
  const [error, setError] = useState("");
  const load = async () => {
    setLoading(true);
    setError("");
    try {
      setRequests(await getTrainerApprovalRequests());
    } catch {
      setError("Failed to load approval requests. Please try again.");
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    void load();
  }, []);
  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busy) onClose();
    };
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [busy, onClose]);
  const decide = async (action: "approve" | "reject") => {
    if (!selected?.trainerId || busy) return;
    setBusy(true);
    setDecision(action);
    setError("");
    try {
      const result = await decideTrainerRequest(selected.trainerId, action);
      setRequests((rows) => rows.filter((row) => row.id !== selected.id));
      setSelected(null);
      notify.success(`Trainer profile changes ${action === "approve" ? "approved" : "rejected"}.`);
      if (result.smsSent === false) notify.warning("The decision was saved, but the SMS could not be sent. Please contact the trainer.");
      onApproved();
    } catch {
      setError(`Failed to ${action} request. Please try again.`);
    } finally {
      setBusy(false);
      setDecision(null);
    }
  };
  const nameOf = (request: TrainerApprovalRequest) =>
    `${request.firstName} ${request.lastName}`.trim() || request.userName;
  const initials = (name: string) =>
    name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("") || "?";
  const colors = ["#315bea", "#2748c4", "#1e3a9f", "#17243b", "#0f1b33", "#3d4f73"];
  return createPortal(
    <div
      className="fixed inset-0 z-60 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="flex max-h-[calc(100dvh-2rem)] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
      >
        <div
          className="flex shrink-0 items-center justify-between gap-3 px-5 py-4 text-white"
          style={{ background: "linear-gradient(135deg, #1b2b4a 0%, #0f1b33 100%)" }}
        >
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/10">
              <ClipboardCheck size={18} />
            </span>
            <div>
              <h2 id={titleId} className="font-semibold leading-tight" style={{ fontSize: 14 }}>
                Trainer approval requests
              </h2>
              <p className="text-blue-100/60" style={{ fontSize: 11 }}>
                {selected ? "Review the submitted profile changes" : `Profile changes submitted from the gym profile${loading ? "" : ` · ${requests.length} pending`}`}
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close approval requests"
            disabled={busy}
            onClick={onClose}
            className="cursor-pointer rounded-lg p-1.5 text-blue-100/70 transition hover:bg-white/10 hover:text-white"
          >
            <X size={16} />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-auto p-5">
          {error && (
            <div role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-red-700" style={{ fontSize: 12 }}>
              {error}
              {!selected && (
                <button type="button" onClick={() => void load()} className="ml-3 cursor-pointer font-medium underline">
                  Retry
                </button>
              )}
            </div>
          )}
          {loading ? (
            <p className="flex items-center justify-center gap-2 py-10 text-slate-500" style={{ fontSize: 12 }}>
              <Loader2 size={16} className="animate-spin" />
              Loading requests...
            </p>
          ) : selected ? (
            <div>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setSelected(null);
                  setError("");
                }}
                className="mb-4 inline-flex cursor-pointer items-center gap-1.5 font-medium text-[#315bea] hover:underline"
                style={{ fontSize: 12 }}
              >
                <ArrowLeft size={13} />
                Back to requests
              </button>

              <div className="mb-4 flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                {selected.profilePicture ? (
                  <img
                    src={`data:image/jpeg;base64,${selected.profilePicture}`}
                    alt="Requested trainer profile"
                    className="h-12 w-12 rounded-full object-cover"
                  />
                ) : (
                  <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#315bea] font-bold text-white" style={{ fontSize: 14 }}>
                    {initials(nameOf(selected))}
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-slate-900" style={{ fontSize: 14 }}>{nameOf(selected)}</p>
                  <p className="truncate text-slate-500" style={{ fontSize: 11.5 }}>{selected.email}</p>
                </div>
                <span className="rounded-full bg-amber-50 px-2.5 py-1 font-semibold text-amber-700" style={{ fontSize: 10.5 }}>
                  Pending approval
                </span>
              </div>

              <dl className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {[
                  ["First name", selected.firstName],
                  ["Last name", selected.lastName],
                  ["Username", selected.userName],
                  ["Email", selected.email],
                  ["Phone", selected.phoneNumber],
                  ["Specialization", selected.specialization],
                  ["Experience (years)", selected.yearsOfExperience],
                  ["Role", selected.role],
                  ["Freelance", selected.isFreelance ? "Yes" : "No"],
                  ["Submitted", new Date(selected.createdAt).toLocaleString()],
                ].map(([label, value]) => (
                  <div key={label} className="rounded-lg border border-slate-100 bg-white px-3 py-2 shadow-sm">
                    <dt className="uppercase tracking-wider text-slate-400" style={{ fontSize: 9.5 }}>{label}</dt>
                    <dd className="mt-0.5 break-words font-medium text-slate-900" style={{ fontSize: 12.5 }}>
                      {value ?? "-"}
                    </dd>
                  </div>
                ))}
              </dl>
              {!selected.trainerId && (
                <p className="mt-4 text-red-700" style={{ fontSize: 12 }}>
                  This request has no trainer ID and cannot be processed.
                </p>
              )}
              <div className="mt-5 flex flex-wrap justify-end gap-2.5 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  disabled={busy || !selected.trainerId}
                  onClick={() => void decide("reject")}
                  className="action-secondary cursor-pointer border-red-200 text-red-700 hover:bg-red-50 disabled:opacity-50"
                >
                  {busy && decision === "reject" ? <Loader2 size={14} className="animate-spin" /> : <X size={14} />}
                  {busy && decision === "reject" ? "Rejecting..." : "Reject"}
                </button>
                <button
                  type="button"
                  disabled={busy || !selected.trainerId}
                  onClick={() => void decide("approve")}
                  className="action-primary cursor-pointer disabled:opacity-50"
                >
                  {busy && decision === "approve" ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
                  {busy && decision === "approve" ? "Approving..." : "Approve changes"}
                </button>
              </div>
            </div>
          ) : (
            !error &&
            (requests.length ? (
              <div className="space-y-2.5">
                {requests.map((request, index) => (
                  <div
                    key={request.id}
                    className="flex items-center gap-3 rounded-xl border border-slate-200 p-3 transition hover:border-slate-300 hover:bg-slate-50/60"
                  >
                    <span
                      className="flex shrink-0 items-center justify-center rounded-full font-semibold text-white"
                      style={{ width: 36, height: 36, fontSize: 12, backgroundColor: colors[index % colors.length] }}
                    >
                      {initials(nameOf(request))}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold text-slate-900" style={{ fontSize: 13 }}>{nameOf(request)}</p>
                      <p className="truncate text-slate-500" style={{ fontSize: 11.5 }}>{request.email}</p>
                    </div>
                    <span className="hidden rounded-full bg-amber-50 px-2.5 py-1 font-semibold text-amber-700 sm:inline" style={{ fontSize: 10.5 }}>
                      Pending
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelected(request)}
                      className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50/50 px-2.5 py-1.5 font-medium text-[#1e3a9f] transition hover:bg-blue-50"
                      style={{ fontSize: 12 }}
                    >
                      <Eye size={13} />
                      Review
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <div className="py-12 text-center">
                <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-slate-400">
                  <ClipboardCheck size={20} />
                </div>
                <p className="mt-3 font-medium text-slate-900" style={{ fontSize: 13 }}>All caught up</p>
                <p className="mt-1 text-slate-500" style={{ fontSize: 11.5 }}>No pending trainer approval requests.</p>
              </div>
            ))
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
