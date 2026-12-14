import { notify } from "@/lib/notifications";
import { notifyValidation } from "@/lib/notifications";
import { useFeedbackState } from "@/lib/use-feedback-state";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { isAxiosError } from "axios";
import {
  Plus,
  Pencil,
  Trash2,
  X,
  Loader2,
  Clock,
  Save,
  AlertTriangle,
  Monitor,
} from "lucide-react";
import {
  getGamingCategories,
  createGamingCategory,
  getGamingStationsByCategory,
  createGamingStation,
  updateGamingStation,
  deleteGamingStation,
  getSlotConfigurationByCategory,
  createGamingSlotConfiguration,
  updateGamingSlotConfiguration,
} from "@/services/gaming-api";

type Category = {
  id: string;
  name: string;
  code: string;
  isActive: boolean;
  price: number;
};

type Station = {
  id: string;
  gamingCategoryId: string;
  stationCode: string;
  name: string;
  isActive: boolean;
};

type StationForm = {
  name: string;
  isActive: boolean;
};

const emptyStationForm: StationForm = { name: "", isActive: true };

type SlotConfigForm = {
  startTime: string;
  endTime: string;
  slotDurationMinutes: string;
  slotGapMinutes: string;
  price: string;
};

const defaultSlotConfigForm: SlotConfigForm = {
  startTime: "09:00",
  endTime: "22:00",
  slotDurationMinutes: "60",
  slotGapMinutes: "0",
  price: "0",
};

function requestError(error: unknown, fallback: string) {
  if (isAxiosError(error)) {
    const data = error.response?.data;
    const details: unknown[] = Array.isArray(data?.errors) ? data.errors : Object.values(data?.errors ?? {}).flat();
    return details.filter((item): item is string => typeof item === "string").join(" ")
      || data?.message || data?.title || fallback;
  }
  return error instanceof Error ? error.message : fallback;
}

export default function GamingSettings() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [activeCategoryId, setActiveCategoryId] = useState("");
  const [isLoadingCategories, setIsLoadingCategories] = useState(false);
  const [categoriesError, setCategoriesError] = useFeedbackState<string>("", "error");
  const [isAddingCategory, setIsAddingCategory] = useState(false);
  const [isSavingCategory, setIsSavingCategory] = useState(false);
  const [categoryForm, setCategoryForm] = useState({ name: "", code: "" });

  const [stations, setStations] = useState<Station[]>([]);
  const [isLoadingStations, setIsLoadingStations] = useState(false);
  const [stationsError, setStationsError] = useFeedbackState<string>("", "error");

  const [stationFormModal, setStationFormModal] = useState<
    { mode: "create" | "edit"; station?: Station } | null
  >(null);
  const [stationForm, setStationForm] = useState<StationForm>(emptyStationForm);
  const [stationFormErrors, setStationFormErrors] = useState<Partial<Record<keyof StationForm, string>>>({});
  const [isSavingStation, setIsSavingStation] = useState(false);
  const [stationSaveError, setStationSaveError] = useFeedbackState<string>("", "error");

  const [stationConfirmTarget, setStationConfirmTarget] = useState<
    { station: Station } | null
  >(null);
  const [busyStationId, setBusyStationId] = useState<string | null>(null);
  const [stationActionError, setStationActionError] = useFeedbackState<string>("", "error");

  const [slotConfigId, setSlotConfigId] = useState<string | null>(null);
  const [slotForm, setSlotForm] = useState<SlotConfigForm>(defaultSlotConfigForm);
  const [slotFormErrors, setSlotFormErrors] = useState<Partial<Record<keyof SlotConfigForm, string>>>({});
  const [isLoadingSlotConfig, setIsLoadingSlotConfig] = useState(false);
  const [isSavingSlotConfig, setIsSavingSlotConfig] = useState(false);
  const [slotConfigError, setSlotConfigError] = useFeedbackState<string>("", "error");
  const [slotConfigSuccess, setSlotConfigSuccess] = useFeedbackState<string>("", "success");

  useEffect(() => {
    loadCategories();
  }, []);

  useEffect(() => {
    if (activeCategoryId) {
      loadStations(activeCategoryId);
      loadSlotConfig(activeCategoryId);
    }
  }, [activeCategoryId]);

  const loadCategories = async () => {
    setIsLoadingCategories(true);
    setCategoriesError("");

    try {
      const response = await getGamingCategories();

      const rows =
        response?.additionalData?.response ?? response?.response ?? response ?? [];

      const mapped: Category[] = Array.isArray(rows)
        ? rows.map((category: any) => ({
            id: category.id,
            name: category.name ?? "",
            code: category.code ?? "",
            isActive: !!category.isActive,
            price: Number(category.price ?? 0),
          }))
        : [];

      setCategories(mapped);
      setActiveCategoryId((current) => mapped.some((category) => category.id === current) ? current : mapped[0]?.id ?? "");
    } catch (error) {
      setCategories([]);
      setCategoriesError(requestError(error, "Failed to load categories."));
    } finally {
      setIsLoadingCategories(false);
    }
  };

  const handleCreateCategory = async () => {
    const name = categoryForm.name.trim();
    const code = categoryForm.code.trim();
    if (!name || !code || isSavingCategory) return;
    setIsSavingCategory(true);
    try {
      const result = await createGamingCategory({ name, code, price: 0 });
      const categoryId = result?.additionalData?.response?.id;
      if (categoryId) setActiveCategoryId(categoryId);
      await loadCategories();
      setCategoryForm({ name: "", code: "" });
      setIsAddingCategory(false);
      notify.success("Gaming category created. You can now add stations and set the slot price.");
    } catch (error) {
      notify.error(requestError(error, "Failed to create the gaming category."));
    } finally {
      setIsSavingCategory(false);
    }
  };

  const loadStations = async (categoryId: string) => {
    setIsLoadingStations(true);
    setStationsError("");

    try {
      const response = await getGamingStationsByCategory(categoryId);

      const rows =
        response?.additionalData?.response ?? response?.response ?? response ?? [];

      const mapped: Station[] = Array.isArray(rows)
        ? rows.map((station: any) => ({
            id: station.id,
            gamingCategoryId: station.gamingCategoryId,
            stationCode: station.stationCode ?? "",
            name: station.name ?? "",
            isActive: !!station.isActive,
          }))
        : [];

      setStations(mapped);
    } catch {
      setStations([]);
      setStationsError("Failed to load stations.");
    } finally {
      setIsLoadingStations(false);
    }
  };

  const loadSlotConfig = async (categoryId: string) => {
    setIsLoadingSlotConfig(true);
    setSlotConfigError("");
    setSlotConfigSuccess("");

    try {
      const response = await getSlotConfigurationByCategory(categoryId);
      const data =
        response?.additionalData?.response ?? response?.response ?? response ?? null;

      if (data && data.id) {
        setSlotConfigId(data.id);
        setSlotForm({
          startTime: String(data.startTime ?? "09:00:00").slice(0, 5),
          endTime: String(data.endTime ?? "22:00:00").slice(0, 5),
          slotDurationMinutes: String(data.slotDurationMinutes ?? 60),
          slotGapMinutes: String(data.slotGapMinutes ?? 0),
          price: String(data.price ?? 0),
        });
      } else {
        setSlotConfigId(null);
        setSlotForm(defaultSlotConfigForm);
      }
    } catch (error) {
      if ((error as { response?: { status?: number } })?.response?.status !== 404) {
        setSlotConfigError("Failed to load slot configuration. Please try again.");
      }
      setSlotConfigId(null);
      setSlotForm(defaultSlotConfigForm);
    } finally {
      setIsLoadingSlotConfig(false);
    }
  };

  const activeCategory = categories.find((category) => category.id === activeCategoryId) ?? null;

  // ---------- Stations ----------

  const openCreateStationModal = () => {
    setStationForm(emptyStationForm);
    setStationFormErrors({});
    setStationSaveError("");
    setStationFormModal({ mode: "create" });
  };

  const openEditStationModal = (station: Station) => {
    setStationForm({ name: station.name, isActive: station.isActive });
    setStationFormErrors({});
    setStationSaveError("");
    setStationFormModal({ mode: "edit", station });
  };

  const closeStationFormModal = () => {
    if (isSavingStation) return;
    setStationFormModal(null);
  };

  const validateStationForm = (): boolean => {
    const errors: Partial<Record<keyof StationForm, string>> = {};
    if (!stationForm.name.trim()) errors.name = "Name is required.";
    setStationFormErrors(errors);
    notifyValidation(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSaveStation = async () => {
    if (isSavingStation || !validateStationForm() || !stationFormModal || !activeCategoryId) return;

    setIsSavingStation(true);
    setStationSaveError("");

    try {
      if (stationFormModal.mode === "create") {
        const result = await createGamingStation({
          gamingCategoryId: activeCategoryId,
          stationCode: stationForm.name.trim().toUpperCase().replace(/\s+/g, "_"),
          name: stationForm.name.trim(),
          isActive: stationForm.isActive,
        });
        if (result?.succeeded === false) throw new Error(result.message || "Failed to save station.");
      } else if (stationFormModal.station) {
        const result = await updateGamingStation({
          id: stationFormModal.station.id,
          gamingCategoryId: activeCategoryId,
          stationCode: stationFormModal.station.stationCode,
          name: stationForm.name.trim(),
          isActive: stationForm.isActive,
        });
        if (result?.succeeded === false) throw new Error(result.message || "Failed to save station.");
      }

      notify.success(`Station ${stationFormModal.mode === "create" ? "created" : "updated"} successfully.`);
      await loadStations(activeCategoryId);
      setStationFormModal(null);
    } catch (error) {
      setStationSaveError(requestError(error, "Failed to save station."));
    } finally {
      setIsSavingStation(false);
    }
  };

  const handleConfirmStationAction = async () => {
    if (!stationConfirmTarget || !activeCategoryId || busyStationId) return;

    setStationActionError("");
    setBusyStationId(stationConfirmTarget.station.id);

    try {
      const result = await deleteGamingStation(stationConfirmTarget.station.id);
      if (result?.succeeded === false) throw new Error(result.message || "Failed to delete station.");
      notify.success("Station deleted successfully.");
      await loadStations(activeCategoryId);
      setStationConfirmTarget(null);
    } catch (error) {
      setStationActionError(requestError(error, "Failed to delete station."));
    } finally {
      setBusyStationId(null);
    }
  };

  // ---------- Slot Configuration ----------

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

    const price = Number(slotForm.price);
    if (Number.isNaN(price) || price < 0) {
      errors.price = "Enter a valid, non-negative price.";
    }

    setSlotFormErrors(errors);
    notifyValidation(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSaveSlotConfig = async () => {
    if (!activeCategoryId || !validateSlotForm()) return;

    setIsSavingSlotConfig(true);
    setSlotConfigError("");
    setSlotConfigSuccess("");

    const payload = {
      gamingCategoryId: activeCategoryId,
      startTime: slotForm.startTime,
      endTime: slotForm.endTime,
      slotDurationMinutes: Number(slotForm.slotDurationMinutes),
      slotGapMinutes: Number(slotForm.slotGapMinutes),
      isActive: 1,
      price: Number(slotForm.price),
    };

    try {
      if (slotConfigId) {
        await updateGamingSlotConfiguration({ id: slotConfigId, ...payload });
      } else {
        await createGamingSlotConfiguration(payload);
      }

      await loadSlotConfig(activeCategoryId);
      await loadCategories();
      setSlotConfigSuccess("Slot configuration saved. Slots have been regenerated for this category.");
    } catch (error) {
      setSlotConfigError(requestError(error, "Failed to save slot configuration."));
    } finally {
      setIsSavingSlotConfig(false);
    }
  };

  return (
    <div className="page-container">
      <div className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="eyebrow">Gaming</p>
            <h1 className="page-heading">Gaming Settings</h1>
            <p className="mt-1.5 text-sm text-gray-500">Manage stations and slot configuration for each category.</p>
          </div>
          <button type="button" className="action-primary cursor-pointer" style={{ minHeight: 44 }} disabled={isLoadingCategories || !!categoriesError}
            onClick={() => setIsAddingCategory(true)}><Plus size={14} /> New category</button>
        </div>

        {isAddingCategory && <form className="surface-panel flex flex-wrap items-end gap-3 p-4"
          onSubmit={(event) => { event.preventDefault(); void handleCreateCategory(); }}>
          <label className="font-semibold text-gray-700" style={{ fontSize: 12 }}>Category name
            <input className="field-control mt-1.5 block w-full rounded-xl border border-gray-200 bg-white px-3.5 py-2.5 shadow-sm outline-none transition focus:border-blue-400 focus:ring-4 focus:ring-blue-50" style={{ fontSize: 13 }} required maxLength={100}
              value={categoryForm.name} disabled={isSavingCategory}
              onChange={(event) => setCategoryForm({ ...categoryForm, name: event.target.value })} />
          </label>
          <label className="font-semibold text-gray-700" style={{ fontSize: 12 }}>Category code
            <input className="field-control mt-1.5 block w-full rounded-xl border border-gray-200 bg-white px-3.5 py-2.5 shadow-sm outline-none transition focus:border-blue-400 focus:ring-4 focus:ring-blue-50" style={{ fontSize: 13 }} required
              value={categoryForm.code} disabled={isSavingCategory}
              onChange={(event) => setCategoryForm({ ...categoryForm, code: event.target.value })} />
          </label>
          <button type="submit" className="action-primary cursor-pointer" disabled={isSavingCategory || !categoryForm.name.trim() || !categoryForm.code.trim()}>
            {isSavingCategory ? "Creating…" : "Create category"}
          </button>
          <button type="button" className="action-secondary cursor-pointer" disabled={isSavingCategory}
            onClick={() => setIsAddingCategory(false)}>Cancel</button>
        </form>}

        {categoriesError && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">
            {categoriesError}
          </div>
        )}

        {isLoadingCategories ? (
          <div className="flex items-center justify-center py-16 text-sm text-gray-500">
            <Loader2 size={20} className="mr-2 animate-spin text-blue-700" />
            Loading categories...
          </div>
        ) : categories.length === 0 ? (
          <div className="rounded-lg border border-dashed border-gray-300 bg-white px-4 py-12 text-center text-sm text-gray-500">
            {categoriesError ? "Gaming categories are unavailable." : "Create a gaming category to add stations and configure slots."}
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-1.5">
              {categories.map((category) => (
                <button
                  key={category.id}
                  type="button"
                  disabled={isSavingStation || !!busyStationId || isSavingSlotConfig || isSavingCategory || isLoadingStations || isLoadingSlotConfig}
                  onClick={() => setActiveCategoryId(category.id)}
                  style={{ fontSize: 12, lineHeight: "16px" }}
                  className={`inline-flex cursor-pointer items-center rounded-full px-3.5 py-1.5 font-medium transition disabled:cursor-not-allowed ${
                    activeCategoryId === category.id
                      ? "bg-gray-900 text-white shadow-sm"
                      : "bg-gray-100 text-gray-600 hover:bg-gray-200/70"
                  }`}
                >
                  {category.name}
                </button>
              ))}
            </div>

            {activeCategory && (
              <div className="space-y-6">
                {/* Stations */}
                <div className="surface-panel overflow-hidden">
                  <div className="flex flex-wrap items-center justify-between gap-4 border-b border-gray-100 px-5 py-4">
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-[#315bea]">
                        <Monitor size={18} />
                      </div>
                      <div>
                        <h2 className="font-semibold text-gray-900" style={{ fontSize: 14 }}>{activeCategory.name} stations</h2>
                        <p className="text-gray-500" style={{ fontSize: 11.5 }}>{isLoadingStations ? "Loading…" : `${stations.length} station${stations.length === 1 ? "" : "s"}`}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={openCreateStationModal}
                      className="action-primary cursor-pointer"
                    >
                      <Plus size={14} />
                      New Station
                    </button>
                  </div>

                  {stationActionError && (
                    <div className="mx-5 mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">
                      {stationActionError}
                    </div>
                  )}

                  <div className="overflow-x-auto px-5 pb-2 pt-3">
                    <table className="data-table w-full table-auto">
                      <thead>
                        <tr className="text-left">
                          <th className="px-3">STATION CODE</th>
                          <th className="px-3">NAME</th>
                          <th className="px-3">STATUS</th>
                          <th className="px-3 text-right">ACTIONS</th>
                        </tr>
                      </thead>
                      <tbody>
                        {isLoadingStations ? (
                          Array.from({ length: 3 }).map((_, row) => (
                            <tr key={row}>
                              {[40, 36, 20, 14].map((width, col) => (
                                <td key={col} className="px-3">
                                  <div className="h-3.5 animate-pulse rounded bg-gray-100" style={{ width: `${width * 2}px` }} />
                                </td>
                              ))}
                            </tr>
                          ))
                        ) : stationsError ? (
                          <tr>
                            <td colSpan={4} className="py-8 text-center text-sm text-red-600">
                              {stationsError}
                            </td>
                          </tr>
                        ) : stations.length === 0 ? (
                          <tr>
                            <td colSpan={4} className="py-14 text-center">
                              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-gray-100 text-gray-400">
                                <Monitor size={22} />
                              </div>
                              <div className="mt-3 text-sm font-medium text-gray-900">No stations yet</div>
                              <div className="mt-1 text-xs text-gray-500">Add a station to this category to start taking bookings.</div>
                            </td>
                          </tr>
                        ) : (
                          stations.map((station) => (
                            <tr key={station.id}>
                              <td className="px-3 text-[12px] tabular-nums text-gray-500">
                                {station.stationCode}
                              </td>
                              <td className="px-3 text-[13px] font-semibold text-gray-900">
                                {station.name}
                              </td>
                              <td className="px-3">
                                <span
                                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                                    station.isActive
                                      ? "bg-emerald-50 text-emerald-700"
                                      : "bg-gray-100 text-gray-600"
                                  }`}
                                >
                                  <span className="h-1.5 w-1.5 rounded-full bg-current opacity-70" />
                                  {station.isActive ? "Active" : "Inactive"}
                                </span>
                              </td>
                              <td className="px-3">
                                <div className="flex items-center justify-end gap-2">
                                  <button
                                    type="button"
                                    title="Edit"
                                    onClick={() => openEditStationModal(station)}
                                    className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-gray-200 bg-white text-gray-600 transition hover:bg-gray-50"
                                  >
                                    <Pencil size={14} />
                                  </button>
                                  <button
                                    type="button"
                                    title="Delete"
                                    aria-label={`Delete ${station.name}`}
                                    disabled={busyStationId === station.id}
                                    onClick={() => {
                                      setStationActionError("");
                                      setStationConfirmTarget({ station });
                                    }}
                                    className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-red-200 text-red-700 transition hover:bg-red-50 disabled:opacity-50"
                                  >
                                    <Trash2 size={14} />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Slot Configuration */}
                <div className="surface-panel overflow-hidden">
                  <div className="flex items-center gap-3 border-b border-gray-100 px-5 py-4">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-[#315bea]">
                      <Clock size={18} />
                    </div>
                    <div>
                      <h2 className="font-semibold text-gray-900" style={{ fontSize: 14 }}>
                        {activeCategory.name} slot configuration
                      </h2>
                      <p className="text-gray-500" style={{ fontSize: 11.5 }}>
                        Define booking hours, slot length and price for every {activeCategory.name} station. Saving regenerates all bookable slots in this category.
                      </p>
                    </div>
                  </div>

                  {isLoadingSlotConfig ? (
                    <div className="flex items-center justify-center py-10 text-sm text-gray-500">
                      <Loader2 size={18} className="mr-2 animate-spin text-[#315bea]" />
                      Loading configuration...
                    </div>
                  ) : (
                    <div className="p-5">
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

                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
                        <div>
                          <label className="mb-1.5 block font-semibold text-gray-700" style={{ fontSize: 12 }}>
                            Start Time
                          </label>
                          <input
                            type="time"
                            value={slotForm.startTime}
                            onChange={(event) =>
                              setSlotForm((current) => ({
                                ...current,
                                startTime: event.target.value,
                              }))
                            }
                            className="field-control w-full rounded-xl border border-gray-200 bg-white px-3.5 py-2.5 shadow-sm outline-none transition focus:border-blue-400 focus:ring-4 focus:ring-blue-50" style={{ fontSize: 13 }}
                          />
                          {slotFormErrors.startTime && (
                            <p className="mt-1 text-xs text-red-600">{slotFormErrors.startTime}</p>
                          )}
                        </div>

                        <div>
                          <label className="mb-1.5 block font-semibold text-gray-700" style={{ fontSize: 12 }}>
                            End Time
                          </label>
                          <input
                            type="time"
                            value={slotForm.endTime}
                            onChange={(event) =>
                              setSlotForm((current) => ({
                                ...current,
                                endTime: event.target.value,
                              }))
                            }
                            className="field-control w-full rounded-xl border border-gray-200 bg-white px-3.5 py-2.5 shadow-sm outline-none transition focus:border-blue-400 focus:ring-4 focus:ring-blue-50" style={{ fontSize: 13 }}
                          />
                          {slotFormErrors.endTime && (
                            <p className="mt-1 text-xs text-red-600">{slotFormErrors.endTime}</p>
                          )}
                        </div>

                        <div>
                          <label className="mb-1.5 block font-semibold text-gray-700" style={{ fontSize: 12 }}>
                            Duration (min)
                          </label>
                          <input
                            type="number"
                            min={1}
                            step="1"
                            value={slotForm.slotDurationMinutes}
                            onChange={(event) =>
                              setSlotForm((current) => ({
                                ...current,
                                slotDurationMinutes: event.target.value,
                              }))
                            }
                            className="field-control w-full rounded-xl border border-gray-200 bg-white px-3.5 py-2.5 shadow-sm outline-none transition focus:border-blue-400 focus:ring-4 focus:ring-blue-50" style={{ fontSize: 13 }}
                          />
                          {slotFormErrors.slotDurationMinutes && (
                            <p className="mt-1 text-xs text-red-600">
                              {slotFormErrors.slotDurationMinutes}
                            </p>
                          )}
                        </div>

                        <div>
                          <label className="mb-1.5 block font-semibold text-gray-700" style={{ fontSize: 12 }}>
                            Gap (min)
                          </label>
                          <input
                            type="number"
                            min={0}
                            step="1"
                            value={slotForm.slotGapMinutes}
                            onChange={(event) =>
                              setSlotForm((current) => ({
                                ...current,
                                slotGapMinutes: event.target.value,
                              }))
                            }
                            className="field-control w-full rounded-xl border border-gray-200 bg-white px-3.5 py-2.5 shadow-sm outline-none transition focus:border-blue-400 focus:ring-4 focus:ring-blue-50" style={{ fontSize: 13 }}
                          />
                          {slotFormErrors.slotGapMinutes && (
                            <p className="mt-1 text-xs text-red-600">
                              {slotFormErrors.slotGapMinutes}
                            </p>
                          )}
                        </div>

                        <div>
                          <label className="mb-1.5 block font-semibold text-gray-700" style={{ fontSize: 12 }}>
                            Price per Slot (LKR)
                          </label>
                          <input
                            type="number"
                            min={0}
                            step="0.01"
                            value={slotForm.price}
                            onChange={(event) =>
                              setSlotForm((current) => ({
                                ...current,
                                price: event.target.value,
                              }))
                            }
                            className="field-control w-full rounded-xl border border-gray-200 bg-white px-3.5 py-2.5 shadow-sm outline-none transition focus:border-blue-400 focus:ring-4 focus:ring-blue-50" style={{ fontSize: 13 }}
                          />
                          {slotFormErrors.price && (
                            <p className="mt-1 text-xs text-red-600">{slotFormErrors.price}</p>
                          )}
                        </div>
                      </div>

                      <div className="mt-4 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-amber-800" style={{ fontSize: 11.5 }}>
                        <AlertTriangle size={14} className="mt-0.5 shrink-0" />
                        Saving deletes and regenerates every bookable slot across all active{" "}
                        {activeCategory.name} stations. Do this with care if there are already
                        upcoming bookings.
                      </div>

                      <div className="mt-4 flex justify-end">
                        <button
                          type="button"
                          disabled={isSavingSlotConfig}
                          onClick={handleSaveSlotConfig}
                          className="action-primary cursor-pointer disabled:opacity-60"
                        >
                          {isSavingSlotConfig ? (
                            <Loader2 size={14} className="animate-spin" />
                          ) : (
                            <Save size={14} />
                          )}
                          {slotConfigId ? "Save Changes" : "Create Configuration"}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {stationFormModal &&
        createPortal(
          <div
            className="fixed inset-0 z-60 flex items-center justify-center bg-slate-950/60 px-4 py-6 backdrop-blur-sm"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) closeStationFormModal();
            }}
          >
            <div className="flex max-h-[92vh] w-full max-w-md flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
              <div className="flex items-center justify-between px-6 py-4 text-white" style={{ background: "linear-gradient(135deg, #1b2b4a 0%, #0f1b33 100%)" }}>
                <div>
                  <h2 className="font-semibold leading-tight" style={{ fontSize: 14 }}>
                    {stationFormModal.mode === "create" ? "New station" : "Edit station"}
                  </h2>
                  <p className="text-blue-100/60" style={{ fontSize: 11 }}>
                    {stationFormModal.mode === "create"
                      ? `Add a new ${activeCategory?.name ?? ""} station.`
                      : "Update this station's details."}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={closeStationFormModal}
                  disabled={isSavingStation}
                  className="cursor-pointer rounded-lg p-1.5 text-blue-100/70 transition hover:bg-white/10 hover:text-white disabled:opacity-50"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
                {stationSaveError && (
                  <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                    {stationSaveError}
                  </div>
                )}

                <div>
                  <label className="mb-1.5 block font-semibold text-gray-700" style={{ fontSize: 12 }}>Name</label>
                  <input
                    value={stationForm.name}
                    onChange={(event) =>
                      setStationForm((current) => ({ ...current, name: event.target.value }))
                    }
                    className="field-control w-full rounded-xl border border-gray-200 bg-white px-3.5 py-2.5 shadow-sm outline-none transition focus:border-blue-400 focus:ring-4 focus:ring-blue-50" style={{ fontSize: 13 }}
                    placeholder="e.g. Gaming PC 1"
                  />
                  {stationFormErrors.name && (
                    <p className="mt-1 text-xs text-red-600">{stationFormErrors.name}</p>
                  )}
                </div>
                <div className="flex items-center justify-between rounded-lg border border-gray-200 p-3">
                  <span className="text-sm font-medium text-gray-700">{stationForm.isActive ? "Active" : "Inactive"}</span>
                  <button
                    type="button"
                    role="switch"
                    aria-label="Station active"
                    aria-checked={stationForm.isActive}
                    disabled={isSavingStation}
                    onClick={() => setStationForm((current) => ({ ...current, isActive: !current.isActive }))}
                    className={`relative h-6 w-11 rounded-full transition disabled:opacity-50 ${stationForm.isActive ? "bg-[#315bea]" : "bg-gray-300"}`}
                  >
                    <span className={`absolute top-1 h-4 w-4 rounded-full bg-white transition ${stationForm.isActive ? "left-6" : "left-1"}`} />
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 border-t border-gray-100 px-6 py-4">
                <button
                  type="button"
                  disabled={isSavingStation}
                  onClick={closeStationFormModal}
                  className="action-secondary cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isSavingStation}
                  onClick={handleSaveStation}
                  className="action-primary cursor-pointer disabled:opacity-60"
                >
                  {isSavingStation && <Loader2 size={14} className="animate-spin" />}
                  {stationFormModal.mode === "create" ? "Create Station" : "Save Changes"}
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}

      {stationConfirmTarget &&
        createPortal(
          <div
            className="fixed inset-0 z-60 flex items-center justify-center bg-slate-950/60 px-4 backdrop-blur-sm"
            onMouseDown={(event) => {
              if (
                event.target === event.currentTarget &&
                busyStationId !== stationConfirmTarget.station.id
              ) {
                setStationConfirmTarget(null);
              }
            }}
          >
            <div className="w-full max-w-sm overflow-hidden rounded-2xl bg-white shadow-2xl">
              <div className="flex items-start gap-4 px-6 pt-6">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-red-50 text-red-600">
                  <AlertTriangle size={20} />
                </div>
                <div>
                  <h2 className="text-base font-semibold text-gray-900">Delete Station</h2>
                  <p className="mt-1 text-sm text-gray-500">Permanently delete this station? This cannot be undone.</p>
                </div>
              </div>
              {stationActionError && <p role="alert" className="mx-6 mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{stationActionError}</p>}

              <div className="mx-6 mt-4 rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm">
                <div className="font-medium text-gray-900">{stationConfirmTarget.station.name}</div>
                <div className="mt-0.5 text-gray-500">{stationConfirmTarget.station.stationCode}</div>
              </div>

              <div className="mt-5 flex items-center justify-end gap-3 border-t border-gray-100 px-6 py-4">
                <button
                  type="button"
                  disabled={busyStationId === stationConfirmTarget.station.id}
                  onClick={() => setStationConfirmTarget(null)}
                  className="action-secondary cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={busyStationId === stationConfirmTarget.station.id}
                  onClick={handleConfirmStationAction}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-red-700 disabled:opacity-60"
                >
                  {busyStationId === stationConfirmTarget.station.id && (
                    <Loader2 size={14} className="animate-spin" />
                  )}
                  Delete
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
