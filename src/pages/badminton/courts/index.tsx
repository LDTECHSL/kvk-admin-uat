import { notify } from "@/lib/notifications";
import { notifyValidation } from "@/lib/notifications";
import { useFeedbackState } from "@/lib/use-feedback-state";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import {
  Search,
  Plus,
  Pencil,
  X,
  Loader2,
  CheckCircle2,
  XCircle,
  Wrench,
  Trophy,
  Clock,
  Wallet,
  Save,
  AlertTriangle,
} from "lucide-react";
import {
  getCourts,
  createCourt,
  updateCourt,
  getSlotConfigurationByCourt,
  createSlotConfiguration,
  updateSlotConfiguration,
} from "@/services/badminton-api";

type Court = {
  id: string;
  name: string;
  pricePerSlot: number;
  status: number;
};

type CourtForm = {
  name: string;
  pricePerSlot: string;
  status: number;
};

const emptyForm: CourtForm = {
  name: "",
  pricePerSlot: "",
  status: 1,
};

const STATUS_OPTIONS = [
  { value: 1, label: "Active" },
  { value: 2, label: "Inactive" },
];

const statusBadge = (status: number) => {
  switch (status) {
    case 1:
      return { label: "Active", classes: "bg-emerald-50 text-emerald-700", icon: CheckCircle2 };
    case 3:
      return { label: "Maintenance", classes: "bg-amber-50 text-amber-700", icon: Wrench };
    default:
      return { label: "Inactive", classes: "bg-gray-100 text-gray-600", icon: XCircle };
  }
};

const formatLkr = (amount: number) =>
  `LKR ${amount.toLocaleString("en-LK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

type SlotConfigForm = {
  startTime: string;
  endTime: string;
  slotDurationMinutes: string;
  slotGapMinutes: string;
};

const defaultSlotConfigForm: SlotConfigForm = {
  startTime: "09:00",
  endTime: "22:00",
  slotDurationMinutes: "60",
  slotGapMinutes: "0",
};

export default function BadmintonCourts() {
  const [courts, setCourts] = useState<Court[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useFeedbackState<string>("", "error");
  const [searchTerm, setSearchTerm] = useState("");

  const [formModal, setFormModal] = useState<{ mode: "create" | "edit"; court?: Court } | null>(
    null,
  );
  const [form, setForm] = useState<CourtForm>(emptyForm);
  const [formErrors, setFormErrors] = useState<Partial<Record<keyof CourtForm, string>>>({});
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useFeedbackState<string>("", "error");

  const [slotCourtId, setSlotCourtId] = useState("");
  const [slotConfigId, setSlotConfigId] = useState<string | null>(null);
  const [slotForm, setSlotForm] = useState<SlotConfigForm>(defaultSlotConfigForm);
  const [slotFormErrors, setSlotFormErrors] = useState<Partial<Record<keyof SlotConfigForm, string>>>({});
  const [isLoadingSlotConfig, setIsLoadingSlotConfig] = useState(false);
  const [isSavingSlotConfig, setIsSavingSlotConfig] = useState(false);
  const [slotConfigError, setSlotConfigError] = useFeedbackState<string>("", "error");
  const [slotConfigSuccess, setSlotConfigSuccess] = useFeedbackState<string>("", "success");

  useEffect(() => {
    loadCourts();
  }, []);

  const loadCourts = async () => {
    setIsLoading(true);
    setError("");

    try {
      const response = await getCourts();

      const rows =
        response?.additionalData?.response ?? response?.response ?? response ?? [];

      const mapped: Court[] = Array.isArray(rows)
        ? rows.map((court: any) => ({
            id: court.id,
            name: court.name ?? "",
            pricePerSlot: Number(court.pricePerSlot ?? 0),
            status: Number(court.status ?? 1),
          }))
        : [];

      setCourts(mapped);
    } catch {
      setCourts([]);
      setError("Failed to load courts.");
    } finally {
      setIsLoading(false);
    }
  };

  const normalizedSearchTerm = searchTerm.trim().toLowerCase();
  const filteredCourts = courts.filter((court) =>
    court.name.toLowerCase().includes(normalizedSearchTerm),
  );

  const openCreateModal = () => {
    setForm(emptyForm);
    setFormErrors({});
    setSaveError("");
    setFormModal({ mode: "create" });
  };

  const openEditModal = (court: Court) => {
    setForm({
      name: court.name,
      pricePerSlot: String(court.pricePerSlot),
      status: court.status,
    });
    setFormErrors({});
    setSaveError("");
    setFormModal({ mode: "edit", court });
  };

  const closeFormModal = () => {
    if (isSaving) return;
    setFormModal(null);
  };

  const validateForm = (): boolean => {
    const errors: Partial<Record<keyof CourtForm, string>> = {};

    if (!form.name.trim()) errors.name = "Name is required.";

    const price = Number(form.pricePerSlot);
    if (form.pricePerSlot.trim() === "" || Number.isNaN(price) || price < 0) {
      errors.pricePerSlot = "Enter a valid, non-negative price.";
    }

    setFormErrors(errors);
    notifyValidation(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSave = async () => {
    if (!validateForm() || !formModal) return;

    setIsSaving(true);
    setSaveError("");

    try {
      if (formModal.mode === "create") {
        await createCourt({
          name: form.name.trim(),
          pricePerSlot: Number(form.pricePerSlot),
        });
      } else if (formModal.court) {
        await updateCourt(formModal.court.id, {
          name: form.name.trim(),
          pricePerSlot: Number(form.pricePerSlot),
          status: form.status,
        });
      }

      notify.success(`Court ${formModal.mode === "create" ? "created" : "updated"} successfully.`);
      await loadCourts();
      setFormModal(null);
    } catch (err: any) {
      const message =
        err?.response?.data?.message || err?.message || "Failed to save court.";
      setSaveError(message);
    } finally {
      setIsSaving(false);
    }
  };

  const handleSelectSlotCourt = async (courtId: string) => {
    setSlotCourtId(courtId);
    setSlotConfigError("");
    setSlotConfigSuccess("");
    setSlotFormErrors({});

    if (!courtId) {
      setSlotConfigId(null);
      setSlotForm(defaultSlotConfigForm);
      return;
    }

    setIsLoadingSlotConfig(true);
    try {
      const response = await getSlotConfigurationByCourt(courtId);
      const data =
        response?.additionalData?.response ?? response?.response ?? response ?? null;

      if (data && data.id) {
        setSlotConfigId(data.id);
        setSlotForm({
          startTime: String(data.startTime ?? "09:00:00").slice(0, 5),
          endTime: String(data.endTime ?? "22:00:00").slice(0, 5),
          slotDurationMinutes: String(data.slotDurationMinutes ?? 60),
          slotGapMinutes: String(data.slotGapMinutes ?? 0),
        });
      } else {
        setSlotConfigId(null);
        setSlotForm(defaultSlotConfigForm);
      }
    } catch (error) {
      // A missing configuration is expected for a new court; other failures
      // must be reported instead of being silently treated as missing data.
      if ((error as { response?: { status?: number } })?.response?.status !== 404) {
        setSlotConfigError("Failed to load slot configuration. Please try again.");
      }
      setSlotConfigId(null);
      setSlotForm(defaultSlotConfigForm);
    } finally {
      setIsLoadingSlotConfig(false);
    }
  };

  const validateSlotForm = (): boolean => {
    const errors: Partial<Record<keyof SlotConfigForm, string>> = {};

    if (!slotForm.startTime) errors.startTime = "Start time is required.";
    if (!slotForm.endTime) errors.endTime = "End time is required.";

    const duration = Number(slotForm.slotDurationMinutes);
    if (!Number.isInteger(duration) || duration <= 0) {
      errors.slotDurationMinutes = "Enter a whole number of minutes greater than zero.";
    }

    const gap = Number(slotForm.slotGapMinutes);
    if (!Number.isInteger(gap) || gap < 0) {
      errors.slotGapMinutes = "Enter a whole number of minutes, zero or more.";
    }

    setSlotFormErrors(errors);
    notifyValidation(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSaveSlotConfig = async () => {
    if (!slotCourtId || !validateSlotForm()) return;

    setIsSavingSlotConfig(true);
    setSlotConfigError("");
    setSlotConfigSuccess("");

    const payload = {
      courtId: slotCourtId,
      startTime: slotForm.startTime,
      endTime: slotForm.endTime,
      slotDurationMinutes: Number(slotForm.slotDurationMinutes),
      slotGapMinutes: Number(slotForm.slotGapMinutes),
      isActive: 1,
    };

    try {
      if (slotConfigId) {
        await updateSlotConfiguration(slotConfigId, { id: slotConfigId, ...payload });
      } else {
        await createSlotConfiguration(payload);
      }

      setSlotConfigSuccess("Slot configuration saved — slots have been regenerated for this court.");
      await handleSelectSlotCourt(slotCourtId);
    } catch (err: any) {
      const message =
        err?.response?.data?.message || err?.message || "Failed to save slot configuration.";
      setSlotConfigError(message);
    } finally {
      setIsSavingSlotConfig(false);
    }
  };

  const activeCourts = courts.filter((court) => court.status === 1).length;
  const lowestPrice = courts.length ? Math.min(...courts.map((court) => court.pricePerSlot)) : 0;
  const stats = [
    { label: "Total courts", value: String(courts.length), icon: Trophy, color: "#315bea" },
    { label: "Active courts", value: String(activeCourts), icon: CheckCircle2, color: "#2748c4" },
    { label: "Unavailable", value: String(courts.length - activeCourts), icon: XCircle, color: "#1e3a9f" },
    { label: "Starting from", value: formatLkr(lowestPrice), icon: Wallet, color: "#17243b" },
  ];

  // Rough preview of how many slots a day the entered hours produce.
  const slotsPerDay = (() => {
    const [startH, startM] = slotForm.startTime.split(":").map(Number);
    const [endH, endM] = slotForm.endTime.split(":").map(Number);
    const duration = Number(slotForm.slotDurationMinutes);
    const gap = Number(slotForm.slotGapMinutes);
    const span = endH * 60 + endM - (startH * 60 + startM);
    if ([startH, startM, endH, endM].some(Number.isNaN) || !(duration > 0) || !(gap >= 0) || span <= 0) return null;
    return Math.floor((span + gap) / (duration + gap));
  })();
  const slotCourt = courts.find((court) => court.id === slotCourtId);
  const inputBase =
    "field-control w-full rounded-xl border border-gray-200 bg-white px-3.5 py-2.5 shadow-sm outline-none transition focus:border-blue-400 focus:ring-4 focus:ring-blue-50";
  const fieldLabel = "mb-1.5 block font-semibold text-gray-700";

  return (
    <div className="page-container">
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="eyebrow">Badminton</p>
            <h1 className="page-heading">Courts</h1>
            <p className="mt-1.5 text-sm text-gray-500">Manage the badminton courts and their booking hours.</p>
          </div>
          <div className="flex w-full flex-wrap items-center gap-3 sm:w-auto sm:flex-nowrap">
            <div className="relative w-full sm:w-[300px]">
              <Search size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                value={searchTerm}
                onChange={(event) => setSearchTerm(event.target.value)}
                className="field-control w-full rounded-xl border border-gray-200 bg-white py-2.5 pl-10 pr-9 shadow-sm outline-none transition focus:border-blue-400 focus:ring-4 focus:ring-blue-50"
                style={{ minHeight: 44 }}
                placeholder="Search courts by name"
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
            <button type="button" onClick={openCreateModal} className="action-primary shrink-0 cursor-pointer" style={{ minHeight: 44 }}>
              <Plus size={14} />
              New Court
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

        {/* Courts */}
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {isLoading ? (
            Array.from({ length: 3 }).map((_, index) => (
              <div key={index} className="surface-panel space-y-4 p-5">
                <div className="h-4 w-28 animate-pulse rounded bg-gray-100" />
                <div className="h-6 w-40 animate-pulse rounded bg-gray-100" />
              </div>
            ))
          ) : error ? (
            <div className="col-span-full rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
          ) : filteredCourts.length === 0 ? (
            <div className="surface-panel col-span-full py-16 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-gray-100 text-gray-400">
                <Trophy size={22} />
              </div>
              <div className="mt-3 text-sm font-medium text-gray-900">No courts found</div>
              <div className="mt-1 text-xs text-gray-500">Try a different search or add a new court.</div>
            </div>
          ) : (
            filteredCourts.map((court) => {
              const badge = statusBadge(court.status);
              const BadgeIcon = badge.icon;

              return (
                <div
                  key={court.id}
                  className="surface-panel group flex flex-col overflow-hidden transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lg"
                >
                  <div className="flex items-center justify-between gap-3 px-5 py-4 text-white" style={{ background: "linear-gradient(135deg, #1b2b4a 0%, #0f1b33 100%)" }}>
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/10">
                        <Trophy size={18} />
                      </div>
                      <h3 className="truncate font-semibold" style={{ fontSize: 14 }}>{court.name}</h3>
                    </div>
                    <span
                      className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 font-semibold ${
                        court.status === 1 ? "bg-emerald-400/15 text-emerald-300" : court.status === 3 ? "bg-amber-400/15 text-amber-300" : "bg-white/10 text-blue-100/70"
                      }`}
                      style={{ fontSize: 10.5 }}
                    >
                      <BadgeIcon size={11} />
                      {badge.label}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-3 px-5 py-4">
                    <div>
                      <div className="uppercase tracking-wider text-gray-400" style={{ fontSize: 9.5 }}>Price per slot</div>
                      <div className="font-bold tabular-nums tracking-tight text-gray-900" style={{ fontSize: 17 }}>{formatLkr(court.pricePerSlot)}</div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        title="Configure slots"
                        onClick={() => {
                          void handleSelectSlotCourt(court.id);
                          document.getElementById("slot-configuration")?.scrollIntoView({ behavior: "smooth", block: "start" });
                        }}
                        className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50/50 px-2.5 font-medium text-[#1e3a9f] transition hover:bg-blue-50"
                        style={{ fontSize: 12 }}
                      >
                        <Clock size={13} />
                        Slots
                      </button>
                      <button
                        type="button"
                        title="Edit"
                        aria-label={`Edit ${court.name}`}
                        onClick={() => openEditModal(court)}
                        className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-gray-200 bg-white text-gray-600 transition hover:bg-gray-50"
                      >
                        <Pencil size={13} />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Slot Configuration */}
        <div id="slot-configuration" className="surface-panel overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 px-5 py-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-[#315bea]">
                <Clock size={18} />
              </div>
              <div>
                <h2 className="font-semibold text-gray-900" style={{ fontSize: 14 }}>Slot configuration</h2>
                <p className="text-gray-500" style={{ fontSize: 11.5 }}>
                  Define each court's booking hours and slot length. Saving regenerates every bookable slot for that court.
                </p>
              </div>
            </div>
          </div>

          <div className="p-5">
            <p className="mb-2 font-semibold uppercase tracking-wider text-gray-400" style={{ fontSize: 10 }}>Select a court</p>
            <div className="flex flex-wrap gap-1.5">
              {courts.length === 0 && <p className="text-gray-500" style={{ fontSize: 12 }}>No courts available yet.</p>}
              {courts.map((court) => (
                <button
                  key={court.id}
                  type="button"
                  onClick={() => void handleSelectSlotCourt(slotCourtId === court.id ? "" : court.id)}
                  style={{ fontSize: 12, lineHeight: "16px" }}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1.5 font-medium transition ${
                    slotCourtId === court.id ? "bg-gray-900 text-white shadow-sm" : "bg-gray-100 text-gray-600 hover:bg-gray-200/70"
                  }`}
                >
                  {court.name}
                </button>
              ))}
            </div>

            {slotCourtId && (
              <div className="mt-5 border-t border-gray-100 pt-5">
                {isLoadingSlotConfig ? (
                  <div className="flex items-center justify-center py-8 text-gray-500" style={{ fontSize: 12 }}>
                    <Loader2 size={18} className="mr-2 animate-spin text-[#315bea]" />
                    Loading configuration...
                  </div>
                ) : (
                  <>
                    {slotConfigError && (
                      <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-red-700" style={{ fontSize: 12 }}>
                        {slotConfigError}
                      </div>
                    )}
                    {slotConfigSuccess && (
                      <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-emerald-700" style={{ fontSize: 12 }}>
                        {slotConfigSuccess}
                      </div>
                    )}

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                      <div>
                        <label className={fieldLabel} style={{ fontSize: 12 }}>Start time</label>
                        <input
                          type="time"
                          value={slotForm.startTime}
                          onChange={(event) => setSlotForm((current) => ({ ...current, startTime: event.target.value }))}
                          className={inputBase}
                          style={{ fontSize: 13 }}
                        />
                        {slotFormErrors.startTime && <p className="mt-1 text-xs text-red-600">{slotFormErrors.startTime}</p>}
                      </div>
                      <div>
                        <label className={fieldLabel} style={{ fontSize: 12 }}>End time</label>
                        <input
                          type="time"
                          value={slotForm.endTime}
                          onChange={(event) => setSlotForm((current) => ({ ...current, endTime: event.target.value }))}
                          className={inputBase}
                          style={{ fontSize: 13 }}
                        />
                        {slotFormErrors.endTime && <p className="mt-1 text-xs text-red-600">{slotFormErrors.endTime}</p>}
                      </div>
                      <div>
                        <label className={fieldLabel} style={{ fontSize: 12 }}>Slot duration (min)</label>
                        <input
                          type="number"
                          min={1}
                          step="1"
                          value={slotForm.slotDurationMinutes}
                          onChange={(event) => setSlotForm((current) => ({ ...current, slotDurationMinutes: event.target.value }))}
                          className={inputBase}
                          style={{ fontSize: 13 }}
                        />
                        {slotFormErrors.slotDurationMinutes && <p className="mt-1 text-xs text-red-600">{slotFormErrors.slotDurationMinutes}</p>}
                      </div>
                      <div>
                        <label className={fieldLabel} style={{ fontSize: 12 }}>Gap between slots (min)</label>
                        <input
                          type="number"
                          min={0}
                          step="1"
                          value={slotForm.slotGapMinutes}
                          onChange={(event) => setSlotForm((current) => ({ ...current, slotGapMinutes: event.target.value }))}
                          className={inputBase}
                          style={{ fontSize: 13 }}
                        />
                        {slotFormErrors.slotGapMinutes && <p className="mt-1 text-xs text-red-600">{slotFormErrors.slotGapMinutes}</p>}
                      </div>
                    </div>

                    {slotsPerDay !== null && (
                      <p className="mt-3 text-gray-500" style={{ fontSize: 11.5 }}>
                        About <span className="font-semibold text-gray-800">{slotsPerDay}</span> slot{slotsPerDay === 1 ? "" : "s"} a day for {slotCourt?.name ?? "this court"}.
                      </p>
                    )}

                    <div className="mt-4 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-amber-800" style={{ fontSize: 11.5 }}>
                      <AlertTriangle size={14} className="mt-0.5 shrink-0" />
                      Saving deletes and regenerates every bookable slot for this court from the hours above. Do this with care if the court already has upcoming bookings.
                    </div>

                    <div className="mt-4 flex justify-end">
                      <button
                        type="button"
                        disabled={isSavingSlotConfig}
                        onClick={handleSaveSlotConfig}
                        className="action-primary cursor-pointer disabled:opacity-60"
                      >
                        {isSavingSlotConfig ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                        {slotConfigId ? "Save changes" : "Create configuration"}
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {formModal &&
        createPortal(
          <div
            className="fixed inset-0 z-60 flex items-center justify-center bg-slate-950/60 px-4 py-6 backdrop-blur-sm"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) closeFormModal();
            }}
          >
            <div className="flex max-h-[92vh] w-full max-w-md flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
              <div className="flex items-center justify-between px-6 py-4 text-white" style={{ background: "linear-gradient(135deg, #1b2b4a 0%, #0f1b33 100%)" }}>
                <div>
                  <h2 className="font-semibold leading-tight" style={{ fontSize: 14 }}>
                    {formModal.mode === "create" ? "New court" : "Edit court"}
                  </h2>
                  <p className="text-blue-100/60" style={{ fontSize: 11 }}>
                    {formModal.mode === "create"
                      ? "Add a new badminton court."
                      : "Update this court's details."}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={closeFormModal}
                  disabled={isSaving}
                  className="cursor-pointer rounded-lg p-1.5 text-blue-100/70 transition hover:bg-white/10 hover:text-white disabled:opacity-50"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
                {saveError && (
                  <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                    {saveError}
                  </div>
                )}

                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">Name</label>
                  <input
                    value={form.name}
                    onChange={(event) =>
                      setForm((current) => ({ ...current, name: event.target.value }))
                    }
                    className="field-control w-full rounded-md border border-gray-200 px-3 py-2 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                    placeholder="e.g. Court 1"
                  />
                  {formErrors.name && (
                    <p className="mt-1 text-xs text-red-600">{formErrors.name}</p>
                  )}
                </div>

                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">
                    Price per Slot (LKR)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={form.pricePerSlot}
                    onChange={(event) =>
                      setForm((current) => ({ ...current, pricePerSlot: event.target.value }))
                    }
                    className="field-control w-full rounded-md border border-gray-200 px-3 py-2 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                    placeholder="0.00"
                  />
                  {formErrors.pricePerSlot && (
                    <p className="mt-1 text-xs text-red-600">{formErrors.pricePerSlot}</p>
                  )}
                </div>

                {formModal.mode === "edit" && (
                  <div>
                    <label className="mb-1 block text-sm font-medium text-gray-700">
                      Status
                    </label>
                    <select
                      value={form.status}
                      onChange={(event) =>
                        setForm((current) => ({
                          ...current,
                          status: Number(event.target.value),
                        }))
                      }
                      className="field-control w-full rounded-md border border-gray-200 px-3 py-2 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                    >
                      {STATUS_OPTIONS.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-3 border-t border-gray-100 px-6 py-4">
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={closeFormModal}
                  className="action-secondary cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={handleSave}
                  className="action-primary cursor-pointer disabled:opacity-60"
                >
                  {isSaving && <Loader2 size={14} className="animate-spin" />}
                  {formModal.mode === "create" ? "Create Court" : "Save Changes"}
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
