import { notify } from "@/lib/notifications";
import { notifyValidation } from "@/lib/notifications";
import { useFeedbackState } from "@/lib/use-feedback-state";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import {
  Search,
  Plus,
  Pencil,
  Trash2,
  X,
  AlertTriangle,
  Loader2,
  CheckCircle2,
  XCircle,
  Clock,
  Check,
  Layers,
  Wallet,
} from "lucide-react";
import {
  getMembershipPlans,
  createMembershipPlan,
  updateMembershipPlan,
  deleteMembershipPlan,
} from "@/services/membership-plans-api";

type Plan = {
  id: string;
  title: string;
  description: string;
  price: number;
  durationInDays: number;
  isActive: number;
  features: string;
};

type PlanForm = {
  title: string;
  description: string;
  price: string;
  durationInDays: string;
  isActive: number;
  features: string;
};

const emptyForm: PlanForm = {
  title: "",
  description: "",
  price: "",
  durationInDays: "",
  isActive: 1,
  features: "",
};

const formatLkr = (amount: number) =>
  `LKR ${amount.toLocaleString("en-LK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const isDayPass = (title: string) => title.trim().toLowerCase() === "day pass";

export default function MembershipPlans() {
  const [plans, setPlans] = useState<Plan[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useFeedbackState<string>("", "error");
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  const [formModal, setFormModal] = useState<{ mode: "create" | "edit"; plan?: Plan } | null>(
    null,
  );
  const [form, setForm] = useState<PlanForm>(emptyForm);
  const [formErrors, setFormErrors] = useState<Partial<Record<keyof PlanForm, string>>>({});
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useFeedbackState<string>("", "error");

  const [deleteTarget, setDeleteTarget] = useState<Plan | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useFeedbackState<string>("", "error");

  useEffect(() => {
    loadPlans();
  }, []);

  const loadPlans = async () => {
    setIsLoading(true);
    setError("");

    try {
      const response = await getMembershipPlans();

      const rows =
        response?.additionalData?.response ?? response?.response ?? response ?? [];

      const mapped: Plan[] = Array.isArray(rows)
        ? rows.map((plan: any) => ({
            id: plan.id,
            title: plan.title ?? "",
            description: plan.description ?? "",
            price: Number(plan.price ?? 0),
            durationInDays: Number(plan.durationInDays ?? 0),
            isActive: Number(plan.isActive ?? 1),
            features: plan.features ?? "",
          }))
        : [];

      setPlans(mapped);
    } catch {
      setPlans([]);
      setError("Failed to load membership plans.");
    } finally {
      setIsLoading(false);
    }
  };

  const normalizedSearchTerm = searchTerm.trim().toLowerCase();
  const filteredPlans = plans.filter((plan) => {
    if (statusFilter !== "all" && String(plan.isActive) !== statusFilter) return false;
    if (!normalizedSearchTerm) return true;

    return [plan.title, plan.description, plan.features]
      .join(" ")
      .toLowerCase()
      .includes(normalizedSearchTerm);
  });

  const openCreateModal = () => {
    setForm(emptyForm);
    setFormErrors({});
    setSaveError("");
    setFormModal({ mode: "create" });
  };

  const openEditModal = (plan: Plan) => {
    if (isDayPass(plan.title)) return;
    setForm({
      title: plan.title,
      description: plan.description,
      price: String(plan.price),
      durationInDays: String(plan.durationInDays),
      isActive: plan.isActive,
      features: plan.features,
    });
    setFormErrors({});
    setSaveError("");
    setFormModal({ mode: "edit", plan });
  };

  const closeFormModal = () => {
    if (isSaving) return;
    setFormModal(null);
  };

  const validateForm = (): boolean => {
    const errors: Partial<Record<keyof PlanForm, string>> = {};

    if (!form.title.trim()) errors.title = "Title is required.";
    if (isDayPass(form.title) && form.isActive !== 1) {
      errors.isActive = "Day Pass must be active.";
    }

    const price = Number(form.price);
    if (form.price.trim() === "" || Number.isNaN(price) || price < 0) {
      errors.price = "Enter a valid, non-negative price.";
    }

    const duration = Number(form.durationInDays);
    if (form.durationInDays.trim() === "" || !Number.isInteger(duration) || duration <= 0) {
      errors.durationInDays = "Enter a whole number of days greater than zero.";
    }

    setFormErrors(errors);
    notifyValidation(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSave = async () => {
    if (!validateForm() || !formModal) return;

    setIsSaving(true);
    setSaveError("");

    const payload = {
      title: form.title.trim(),
      description: form.description.trim() || null,
      price: Number(form.price),
      durationInDays: Number(form.durationInDays),
      isActive: form.isActive,
      features: form.features.trim() || null,
    };

    try {
      if (formModal.mode === "create") {
        await createMembershipPlan(payload);
      } else if (formModal.plan) {
        await updateMembershipPlan(formModal.plan.id, payload);
      }

      notify.success(`Membership plan ${formModal.mode === "create" ? "created" : "updated"} successfully.`);
      await loadPlans();
      setFormModal(null);
    } catch (err: any) {
      const message =
        err?.response?.data?.message || err?.message || "Failed to save membership plan.";
      setSaveError(message);
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    if (isDayPass(deleteTarget.title)) return;

    setIsDeleting(true);
    setDeleteError("");

    try {
      await deleteMembershipPlan(deleteTarget.id);
      notify.success("Membership plan deleted successfully.");
      await loadPlans();
      setDeleteTarget(null);
    } catch (err: any) {
      const message =
        err?.response?.data?.message || err?.message || "Failed to delete membership plan.";
      setDeleteError(message);
    } finally {
      setIsDeleting(false);
    }
  };

  const activeCount = plans.filter((plan) => plan.isActive === 1).length;
  const inactiveCount = plans.length - activeCount;
  const lowestPrice = plans.length ? Math.min(...plans.map((plan) => plan.price)) : 0;
  const stats = [
    { label: "Total plans", value: String(plans.length), icon: Layers, color: "#315bea" },
    { label: "Active plans", value: String(activeCount), icon: CheckCircle2, color: "#2748c4" },
    { label: "Inactive plans", value: String(inactiveCount), icon: XCircle, color: "#1e3a9f" },
    { label: "Starting from", value: formatLkr(lowestPrice), icon: Wallet, color: "#17243b" },
  ];
  const statusPills = [
    { value: "all", label: "All", count: plans.length },
    { value: "1", label: "Active", count: activeCount },
    { value: "2", label: "Inactive", count: inactiveCount },
  ];
  const durationLabel = (days: number) => (days === 1 ? "1 day" : `${days} days`);

  return (
    <div className="page-container">
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="eyebrow">Gym</p>
            <h1 className="page-heading">Membership Plans</h1>
            <p className="mt-1.5 text-sm text-gray-500">Create and manage the gym's membership plans.</p>
          </div>
          <div className="flex w-full flex-wrap items-center gap-3 sm:w-auto sm:flex-nowrap">
            <div className="relative w-full sm:w-[340px]">
              <Search size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                value={searchTerm}
                onChange={(event) => setSearchTerm(event.target.value)}
                className="field-control w-full rounded-xl border border-gray-200 bg-white py-2.5 pl-10 pr-9 shadow-sm outline-none transition focus:border-blue-400 focus:ring-4 focus:ring-blue-50"
                style={{ minHeight: 44 }}
                placeholder="Search title, description or features"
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
              New Plan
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

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-1.5">
          {statusPills.map((pill) => (
            <button
              key={pill.value}
              type="button"
              onClick={() => setStatusFilter(pill.value)}
              style={{ fontSize: 12, lineHeight: "16px" }}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1.5 font-medium transition ${
                statusFilter === pill.value ? "bg-gray-900 text-white shadow-sm" : "bg-gray-100 text-gray-600 hover:bg-gray-200/70"
              }`}
            >
              {pill.label}
              <span className={statusFilter === pill.value ? "text-white/60" : "text-gray-400"}>{pill.count}</span>
            </button>
          ))}
        </div>

        {/* Plans */}
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {isLoading ? (
            Array.from({ length: 3 }).map((_, index) => (
              <div key={index} className="surface-panel space-y-4 p-5">
                <div className="h-4 w-28 animate-pulse rounded bg-gray-100" />
                <div className="h-8 w-40 animate-pulse rounded bg-gray-100" />
                <div className="h-3 w-full animate-pulse rounded bg-gray-100" />
                <div className="h-3 w-2/3 animate-pulse rounded bg-gray-100" />
              </div>
            ))
          ) : error ? (
            <div className="col-span-full rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
          ) : filteredPlans.length === 0 ? (
            <div className="surface-panel col-span-full py-16 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-gray-100 text-gray-400">
                <Layers size={22} />
              </div>
              <div className="mt-3 text-sm font-medium text-gray-900">No membership plans found</div>
              <div className="mt-1 text-xs text-gray-500">Try a different search or filter.</div>
            </div>
          ) : (
            filteredPlans.map((plan) => {
              const features = plan.features.split(",").map((feature) => feature.trim()).filter(Boolean);
              const active = plan.isActive === 1;
              const locked = isDayPass(plan.title);
              return (
                <div
                  key={plan.id}
                  className="surface-panel group relative flex flex-col overflow-hidden transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lg"
                >
                  <div
                    className="px-5 pb-4 pt-5 text-white"
                    style={{ background: "linear-gradient(135deg, #1b2b4a 0%, #0f1b33 100%)" }}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="truncate font-semibold" style={{ fontSize: 14 }}>{plan.title}</h3>
                      <span
                        className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 font-semibold ${
                          active ? "bg-emerald-400/15 text-emerald-300" : "bg-white/10 text-blue-100/70"
                        }`}
                        style={{ fontSize: 10.5 }}
                      >
                        {active ? <CheckCircle2 size={11} /> : <XCircle size={11} />}
                        {active ? "Active" : "Inactive"}
                      </span>
                    </div>
                    <div className="mt-2 flex items-baseline gap-2">
                      <span className="font-bold tabular-nums tracking-tight" style={{ fontSize: 22 }}>{formatLkr(plan.price)}</span>
                    </div>
                    <div className="mt-1.5 inline-flex items-center gap-1.5 text-blue-100/70" style={{ fontSize: 11.5 }}>
                      <Clock size={12} />
                      {durationLabel(plan.durationInDays)}
                    </div>
                  </div>

                  <div className="flex flex-1 flex-col p-5">
                    {plan.description ? (
                      <p className="line-clamp-2 text-gray-600" style={{ fontSize: 12.5, lineHeight: "18px" }}>{plan.description}</p>
                    ) : (
                      <p className="text-gray-400" style={{ fontSize: 12.5 }}>No description</p>
                    )}

                    {features.length > 0 && (
                      <ul className="mt-4 space-y-2">
                        {features.map((feature, index) => (
                          <li key={index} className="flex items-start gap-2 text-gray-700" style={{ fontSize: 12 }}>
                            <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-blue-50 text-[#315bea]">
                              <Check size={10} strokeWidth={3} />
                            </span>
                            {feature}
                          </li>
                        ))}
                      </ul>
                    )}

                    <div className="mt-auto flex items-center justify-end gap-2 border-t border-gray-100 pt-4" style={{ marginTop: features.length ? 20 : 16 }}>
                      <button
                        type="button"
                        title={locked ? "Day Pass cannot be edited or deactivated" : "Edit"}
                        disabled={locked}
                        onClick={() => openEditModal(plan)}
                        className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-2.5 font-medium text-gray-700 transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40"
                        style={{ fontSize: 12 }}
                      >
                        <Pencil size={13} />
                        Edit
                      </button>
                      <button
                        type="button"
                        title={locked ? "Day Pass cannot be deleted" : "Delete"}
                        disabled={locked}
                        onClick={() => {
                          setDeleteError("");
                          setDeleteTarget(plan);
                        }}
                        aria-label="Delete plan"
                        className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-red-200 text-red-700 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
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
            <div className="flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
              <div
                className="flex items-center justify-between px-6 py-4 text-white"
                style={{ background: "linear-gradient(135deg, #1b2b4a 0%, #0f1b33 100%)" }}
              >
                <div>
                  <h2 className="font-semibold leading-tight" style={{ fontSize: 14 }}>
                    {formModal.mode === "create" ? "New membership plan" : "Edit membership plan"}
                  </h2>
                  <p className="text-blue-100/60" style={{ fontSize: 11 }}>
                    {formModal.mode === "create"
                      ? "Define a new plan members can subscribe to."
                      : "Update this plan's details."}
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
                  <label className="mb-1 block text-sm font-medium text-gray-700">Title</label>
                  <input
                    value={form.title}
                    onChange={(event) =>
                      setForm((current) => ({ ...current, title: event.target.value, isActive: isDayPass(event.target.value) ? 1 : current.isActive }))
                    }
                    className="field-control w-full rounded-md border border-gray-200 px-3 py-2 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                    placeholder="e.g. Gold Monthly"
                  />
                  {formErrors.title && (
                    <p className="mt-1 text-xs text-red-600">{formErrors.title}</p>
                  )}
                </div>

                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">
                    Description
                  </label>
                  <textarea
                    value={form.description}
                    onChange={(event) =>
                      setForm((current) => ({ ...current, description: event.target.value }))
                    }
                    rows={2}
                    className="field-control w-full rounded-md border border-gray-200 px-3 py-2 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                    placeholder="Optional short description"
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="mb-1 block text-sm font-medium text-gray-700">
                      Price (LKR)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      value={form.price}
                      onChange={(event) =>
                        setForm((current) => ({ ...current, price: event.target.value }))
                      }
                      className="field-control w-full rounded-md border border-gray-200 px-3 py-2 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                      placeholder="0.00"
                    />
                    {formErrors.price && (
                      <p className="mt-1 text-xs text-red-600">{formErrors.price}</p>
                    )}
                  </div>

                  <div>
                    <label className="mb-1 block text-sm font-medium text-gray-700">
                      Duration (days)
                    </label>
                    <input
                      type="number"
                      min={1}
                      step="1"
                      value={form.durationInDays}
                      onChange={(event) =>
                        setForm((current) => ({
                          ...current,
                          durationInDays: event.target.value,
                        }))
                      }
                      className="field-control w-full rounded-md border border-gray-200 px-3 py-2 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                      placeholder="30"
                    />
                    {formErrors.durationInDays && (
                      <p className="mt-1 text-xs text-red-600">{formErrors.durationInDays}</p>
                    )}
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">Status</label>
                  <select
                    value={isDayPass(form.title) ? 1 : form.isActive}
                    disabled={isDayPass(form.title)}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        isActive: Number(event.target.value),
                      }))
                    }
                    className="field-control w-full rounded-md border border-gray-200 px-3 py-2 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                  >
                    <option value={1}>Active</option>
                    <option value={2}>Inactive</option>
                  </select>
                  {isDayPass(form.title) && (
                    <p className="mt-1 text-xs text-gray-500">Day Pass stays active and cannot be edited or deleted after creation.</p>
                  )}
                </div>

                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">
                    Features
                  </label>
                  <textarea
                    value={form.features}
                    onChange={(event) =>
                      setForm((current) => ({ ...current, features: event.target.value }))
                    }
                    rows={2}
                    className="field-control w-full rounded-md border border-gray-200 px-3 py-2 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                    placeholder="Comma separated, e.g. Pool access, Personal trainer, Locker"
                  />
                </div>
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
                  {formModal.mode === "create" ? "Create Plan" : "Save Changes"}
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}

      {deleteTarget &&
        createPortal(
          <div
            className="fixed inset-0 z-60 flex items-center justify-center bg-slate-950/60 px-4 backdrop-blur-sm"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget && !isDeleting) setDeleteTarget(null);
            }}
          >
            <div className="w-full max-w-sm overflow-hidden rounded-2xl bg-white shadow-2xl">
              <div className="flex items-start gap-4 px-6 pt-6">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-red-50 text-red-600">
                  <AlertTriangle size={20} />
                </div>
                <div>
                  <h2 className="text-base font-semibold text-gray-900">Delete Plan</h2>
                  <p className="mt-1 text-sm text-gray-500">
                    This permanently removes the plan. Members currently on it will not be
                    reassigned automatically. This cannot be undone.
                  </p>
                </div>
              </div>

              <div className="mx-6 mt-4 rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm">
                <div className="font-medium text-gray-900">{deleteTarget.title}</div>
                <div className="mt-0.5 text-gray-500">{formatLkr(deleteTarget.price)}</div>
              </div>

              {deleteError && (
                <div className="mx-6 mt-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                  {deleteError}
                </div>
              )}

              <div className="mt-5 flex items-center justify-end gap-3 border-t border-gray-100 px-6 py-4">
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={() => setDeleteTarget(null)}
                  className="cursor-pointer rounded-lg border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 transition hover:bg-gray-50 disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={handleDelete}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-red-700 disabled:opacity-60"
                >
                  {isDeleting && <Loader2 size={14} className="animate-spin" />}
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
