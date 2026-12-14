import { notifyValidation } from "@/lib/notifications";
import { useFeedbackState } from "@/lib/use-feedback-state";
import { useEffect, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import {
  Search,
  Loader2,
  Clock,
  ImageOff,
  CheckCircle2,
  XCircle,
  Users,
  Eye,
  X,
  Sparkles,
  Plus,
  Pencil,
  Utensils,
  RefreshCw,
  Trash2,
  Wallet,
} from "lucide-react";
import { getCafeMenu, createCafeMenuItem, updateCafeMenuItem, deleteCafeMenuItem } from "@/services/cafe-api";
import MenuFormModal from "./form";
import { CATEGORY_OPTIONS, emptyMenuForm, buildMenuPayload, validateMenuForm, type MenuForm, type MenuErrors } from "./form-model";

type MenuItem = {
  id: string;
  name: string;
  description: string;
  price: number;
  category: number;
  isActive: boolean;
  facts: string;
  ingredients: string;
  preparationTimeInMinutes: number;
  portionSize: number;
  image: string | null;
};

const categoryLabel = (category: number) =>
  CATEGORY_OPTIONS.find((option) => Number(option.value) === category)?.label ?? "Other";

const portionSizeLabel = (size: number) => {
  switch (size) {
    case 1:
      return "For 1";
    case 2:
      return "For 2";
    case 3:
      return "For 3";
    case 4:
      return "For 4";
    default:
      return null;
  }
};

const formatLkr = (amount: number) =>
  `LKR ${amount.toLocaleString("en-LK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const formFrom = (item: MenuItem): MenuForm => ({
  name: item.name, price: String(item.price), category: item.category,
  description: item.description, facts: item.facts,
  ingredients: item.ingredients.split(",").map((value) => value.trim()).filter(Boolean),
  preparationTimeInMinutes: String(item.preparationTimeInMinutes),
  portionSize: String(item.portionSize), isActive: item.isActive,
});
const errorMessage = (error: any) => {
  const data = error?.response?.data;
  if (data?.message) return data.message;
  if (data?.errors) return Object.values(data.errors).flat().join(" ");
  return error?.message || "The operation failed. Please try again.";
};
const requireSuccess = (data: any) => {
  if (data?.succeeded === false) throw new Error(data.message || "The operation failed.");
};

export default function CafeMenu() {
  const [items, setItems] = useState<MenuItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useFeedbackState<string>("", "error");
  const [searchTerm, setSearchTerm] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [viewItem, setViewItem] = useState<MenuItem | null>(null);
  const [modal, setModal] = useState<{ item?: MenuItem } | null>(null);
  const [form, setForm] = useState<MenuForm>(emptyMenuForm);
  const [image, setImage] = useState<File | null>(null);
  const [fieldErrors, setFieldErrors] = useState<MenuErrors>({});
  const [formError, setFormError] = useFeedbackState<string>("", "error");
  const [deleteTarget, setDeleteTarget] = useState<MenuItem | null>(null);
  const [deleteError, setDeleteError] = useFeedbackState<string>("", "error");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useFeedbackState<string>("", "success");

  useEffect(() => {
    loadMenu();
  }, []);

  const loadMenu = async () => {
    setIsLoading(true);
    setError("");

    try {
      const response = await getCafeMenu();

      const rows =
        response?.additionalData?.response ?? response?.response ?? response ?? [];

      const mapped: MenuItem[] = Array.isArray(rows)
        ? rows.map((item: any) => ({
            id: item.id,
            name: item.name ?? "",
            description: item.description ?? "",
            price: Number(item.price ?? 0),
            category: Number(item.category ?? 1),
            isActive: !!item.isActive,
            facts: item.facts ?? "",
            ingredients: item.ingredients ?? "",
            preparationTimeInMinutes: Number(item.preparationTimeInMinutes ?? 0),
            portionSize: Number(item.portionSize ?? 0),
            image: item.image || null,
          }))
        : [];

      setItems(mapped.filter((item) => item.category === 1 || item.category === 4));
    } catch {
      setItems([]);
      setError("Failed to load the menu.");
    } finally {
      setIsLoading(false);
    }
  };

  const openForm = (item?: MenuItem) => {
    setForm(item ? formFrom(item) : { ...emptyMenuForm, ingredients: [] });
    setImage(null); setFieldErrors({}); setFormError(""); setNotice(""); setModal({ item });
  };
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!modal || busy) return;
    setFormError("");
    const errors = validateMenuForm(form, !!image || !!modal.item?.image);
    setFieldErrors(errors);
    notifyValidation(errors);
    if (Object.keys(errors).length) return;
    setBusy(true);
    try {
      const payload = buildMenuPayload(form, modal.item?.id, image);
      requireSuccess(await (modal.item ? updateCafeMenuItem(payload) : createCafeMenuItem(payload)));
      setModal(null); setNotice(`Menu item ${modal.item ? "updated" : "created"}.`);
      await loadMenu();
    } catch (err) { setFormError(errorMessage(err)); }
    finally { setBusy(false); }
  };
  const remove = async () => {
    if (!deleteTarget || busy) return;
    setBusy(true); setDeleteError("");
    try {
      requireSuccess(await deleteCafeMenuItem(deleteTarget.id));
      setDeleteTarget(null); setNotice("Menu item deleted.");
      await loadMenu();
    } catch (err) { setDeleteError(errorMessage(err)); }
    finally { setBusy(false); }
  };

  const normalizedSearchTerm = searchTerm.trim().toLowerCase();
  const filteredItems = items.filter((item) => {
    if (categoryFilter !== "all" && String(item.category) !== categoryFilter) return false;
    if (statusFilter === "active" && !item.isActive) return false;
    if (statusFilter === "inactive" && item.isActive) return false;
    if (!normalizedSearchTerm) return true;

    return [item.name, item.description, item.ingredients]
      .join(" ")
      .toLowerCase()
      .includes(normalizedSearchTerm);
  });

  const shownCategories = CATEGORY_OPTIONS.filter((option) => [1, 4].includes(Number(option.value)));
  const activeCount = items.filter((item) => item.isActive).length;
  const lowestPrice = items.length ? Math.min(...items.map((item) => item.price)) : 0;
  const stats = [
    { label: "Menu items", value: String(items.length), icon: Utensils, color: "#315bea" },
    { label: "Active", value: String(activeCount), icon: CheckCircle2, color: "#2748c4" },
    { label: "Inactive", value: String(items.length - activeCount), icon: XCircle, color: "#1e3a9f" },
    { label: "Starting from", value: formatLkr(lowestPrice), icon: Wallet, color: "#17243b" },
  ];
  const pill = (selected: boolean) =>
    `inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1.5 font-medium transition ${
      selected ? "bg-gray-900 text-white shadow-sm" : "bg-gray-100 text-gray-600 hover:bg-gray-200/70"
    }`;
  const countIn = (category: string) =>
    category === "all" ? items.length : items.filter((item) => String(item.category) === category).length;

  return (
    <div className="page-container">
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="eyebrow">Cafe</p>
            <h1 className="page-heading">Menu</h1>
            <p className="mt-1.5 text-sm text-gray-500">Manage café items, pricing and availability.</p>
          </div>
          <div className="flex w-full flex-wrap items-center gap-3 sm:w-auto sm:flex-nowrap">
            <div className="relative w-full sm:w-[320px]">
              <Search size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                aria-label="Search menu"
                value={searchTerm}
                onChange={(event) => setSearchTerm(event.target.value)}
                placeholder="Search items or ingredients"
                className="field-control w-full rounded-xl border border-gray-200 bg-white py-2.5 pl-10 pr-9 shadow-sm outline-none transition focus:border-blue-400 focus:ring-4 focus:ring-blue-50"
                style={{ minHeight: 44 }}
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
            <button type="button" disabled={busy} onClick={() => openForm()} className="action-primary shrink-0 cursor-pointer disabled:opacity-50" style={{ minHeight: 44 }}>
              <Plus size={14} />
              Add Menu Item
            </button>
          </div>
        </div>

        {notice && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-700">{notice}</p>}
        {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">{error}</p>}

        {/* Summary */}
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {stats.map((card) => (
            <div key={card.label} className="surface-panel flex items-center gap-4 p-4">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl" style={{ backgroundColor: `${card.color}14`, color: card.color }}>
                <card.icon size={20} />
              </div>
              <div className="min-w-0">
                <div className="text-[11px] font-medium text-gray-500">{card.label}</div>
                <div className="truncate text-xl font-bold tabular-nums tracking-tight text-gray-900">{isLoading ? "–" : card.value}</div>
              </div>
            </div>
          ))}
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {[{ value: "all", label: "All" }, ...shownCategories.map((option) => ({ value: String(option.value), label: option.label }))].map((option) => (
              <button key={option.value} type="button" onClick={() => setCategoryFilter(option.value)} style={{ fontSize: 12, lineHeight: "16px" }} className={pill(categoryFilter === option.value)}>
                {option.label}
                <span className={categoryFilter === option.value ? "text-white/60" : "text-gray-400"}>{countIn(option.value)}</span>
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {([["all", "Any status"], ["active", "Active"], ["inactive", "Inactive"]] as const).map(([value, label]) => (
              <button key={value} type="button" onClick={() => setStatusFilter(value)} style={{ fontSize: 12, lineHeight: "16px" }} className={pill(statusFilter === value)}>
                {label}
              </button>
            ))}
            <button type="button" onClick={() => void loadMenu()} disabled={isLoading || busy} className="action-secondary ml-1 inline-flex cursor-pointer items-center gap-1.5 disabled:opacity-50">
              <RefreshCw size={13} className={isLoading ? "animate-spin" : ""} />
              Refresh
            </button>
          </div>
        </div>

        {/* Items */}
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3" aria-busy={isLoading}>
          {isLoading ? (
            Array.from({ length: 3 }).map((_, index) => (
              <div key={index} className="surface-panel overflow-hidden">
                <div className="h-40 animate-pulse bg-gray-100" />
                <div className="space-y-3 p-5">
                  <div className="h-3 w-full animate-pulse rounded bg-gray-100" />
                  <div className="h-3 w-2/3 animate-pulse rounded bg-gray-100" />
                </div>
              </div>
            ))
          ) : !filteredItems.length ? (
            <div className="surface-panel col-span-full py-16 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-gray-100 text-gray-400">
                <Utensils size={22} />
              </div>
              <div className="mt-3 text-sm font-medium text-gray-900">{error ? "Menu could not be loaded" : "No menu items found"}</div>
              <div className="mt-1 text-xs text-gray-500">{error ? "Try refreshing." : "Try a different search or filter."}</div>
            </div>
          ) : (
            filteredItems.map((item) => (
              <article key={item.id} className="surface-panel group flex flex-col overflow-hidden transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lg">
                <div className="relative h-40 overflow-hidden" style={{ background: "linear-gradient(135deg, #1b2b4a 0%, #0f1b33 100%)" }}>
                  {item.image ? (
                    <img src={`data:image/png;base64,${item.image}`} alt="" className="h-full w-full object-cover transition duration-500 group-hover:scale-105" />
                  ) : (
                    <div className="flex h-full items-center justify-center text-white/30"><ImageOff size={28} /></div>
                  )}
                  <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#0c1528]/80 to-transparent" />
                  <span
                    className={`absolute right-3 top-3 inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-semibold backdrop-blur ${item.isActive ? "bg-emerald-500/90 text-white" : "bg-slate-900/70 text-slate-200"}`}
                    style={{ fontSize: 10.5 }}
                  >
                    <span className="h-1.5 w-1.5 rounded-full bg-current opacity-80" />
                    {item.isActive ? "Active" : "Inactive"}
                  </span>
                  <span className="absolute left-3 top-3 rounded-full bg-white/90 px-2.5 py-1 font-semibold text-[#17243b] backdrop-blur" style={{ fontSize: 10.5 }}>
                    {categoryLabel(item.category)}
                  </span>
                  <div className="absolute bottom-3 left-4 right-4 flex items-end justify-between gap-2 text-white">
                    <h2 className="truncate font-semibold" style={{ fontSize: 14 }}>{item.name}</h2>
                    <div className="shrink-0 font-bold tabular-nums" style={{ fontSize: 15 }}>{formatLkr(item.price)}</div>
                  </div>
                </div>
                <div className="flex flex-1 flex-col p-5">
                  <p className="line-clamp-2 text-gray-600" style={{ fontSize: 12.5, lineHeight: "18px" }} title={item.description}>{item.description || "No description"}</p>
                  {(item.preparationTimeInMinutes > 0 || portionSizeLabel(item.portionSize)) && (
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      {item.preparationTimeInMinutes > 0 && (
                        <span className="inline-flex items-center gap-1.5 rounded-lg bg-blue-50 px-2 py-1 font-medium text-[#1e3a9f]" style={{ fontSize: 11 }}><Clock size={12} />{item.preparationTimeInMinutes} min</span>
                      )}
                      {portionSizeLabel(item.portionSize) && (
                        <span className="inline-flex items-center gap-1.5 rounded-lg bg-blue-50 px-2 py-1 font-medium text-[#1e3a9f]" style={{ fontSize: 11 }}><Users size={12} />{portionSizeLabel(item.portionSize)}</span>
                      )}
                    </div>
                  )}
                  <div className="mt-auto flex items-center justify-end gap-2 border-t border-gray-100 pt-4" style={{ marginTop: 16 }}>
                    <button type="button" title="View item" aria-label={`View ${item.name}`} onClick={() => setViewItem(item)} className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-2.5 font-medium text-gray-700 transition hover:bg-gray-50" style={{ fontSize: 12 }}><Eye size={13} />View</button>
                    <button type="button" title="Edit item" aria-label={`Edit ${item.name}`} disabled={busy} onClick={() => openForm(item)} className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-2.5 font-medium text-gray-700 transition hover:bg-gray-50 disabled:opacity-50" style={{ fontSize: 12 }}><Pencil size={13} />Edit</button>
                    <button type="button" title="Delete item" aria-label={`Delete ${item.name}`} disabled={busy} onClick={() => { setDeleteTarget(item); setDeleteError(""); setNotice(""); }} className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-red-200 text-red-700 transition hover:bg-red-50 disabled:opacity-50"><Trash2 size={13} /></button>
                  </div>
                </div>
              </article>
            ))
          )}
        </div>
      </div>
      {modal && <MenuFormModal form={form} errors={fieldErrors} error={formError} image={image}
        existingImage={modal.item?.image} editing={!!modal.item} busy={busy}
        onChange={(values) => { setForm(values); setFieldErrors({}); }}
        onImage={(file) => { setImage(file); setFieldErrors((errors) => ({ ...errors, image: undefined })); }}
        onClose={() => { if (!busy) setModal(null); }} onSubmit={submit} />}
      {deleteTarget && createPortal(<div className="fixed inset-0 z-60 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
        <div role="dialog" aria-modal="true" aria-labelledby="cafe-delete-title" className="w-full max-w-sm overflow-hidden rounded-2xl bg-white shadow-2xl">
          <div className="flex items-start gap-4 px-6 pt-6"><div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-red-50 text-red-600"><Trash2 size={20} /></div>
            <div><h2 id="cafe-delete-title" className="text-base font-semibold text-gray-900">Delete menu item</h2><p className="mt-1 text-sm text-gray-500">Permanently delete “{deleteTarget.name}”? This cannot be undone.</p></div></div>
          {deleteError && <p role="alert" className="mx-6 mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{deleteError}</p>}
          <div className="mt-5 flex items-center justify-end gap-3 border-t border-gray-100 px-6 py-4"><button type="button" disabled={busy} onClick={() => setDeleteTarget(null)} className="action-secondary cursor-pointer disabled:opacity-50">Cancel</button>
            <button type="button" disabled={busy} onClick={() => void remove()} className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-red-700 disabled:opacity-50">{busy && <Loader2 size={14} className="animate-spin" />}Delete</button></div>
        </div>
      </div>, document.body)}
      {viewItem &&
        createPortal(
          <div
            className="fixed inset-0 z-60 flex items-center justify-center bg-slate-950/60 px-4 py-6 backdrop-blur-sm"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) setViewItem(null);
            }}
          >
            <div className="flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
              <div className="relative flex h-48 shrink-0 items-center justify-center overflow-hidden bg-gradient-to-br from-amber-50 to-gray-50">
                {viewItem.image ? (
                  <img
                    src={`data:image/png;base64,${viewItem.image}`}
                    alt={viewItem.name}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <ImageOff size={36} className="text-gray-300" />
                )}
                <button
                  type="button"
                  onClick={() => setViewItem(null)}
                  className="absolute right-3 top-3 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-white/90 text-gray-600 shadow-sm transition hover:bg-white hover:text-gray-900"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto px-6 py-5">
                <div className="flex items-start justify-between gap-2">
                  <h2 className="text-base font-semibold text-gray-900">{viewItem.name}</h2>
                  <span
                    className={`flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${
                      viewItem.isActive
                        ? "bg-emerald-50 text-emerald-700"
                        : "bg-gray-100 text-gray-600"
                    }`}
                  >
                    {viewItem.isActive ? <CheckCircle2 size={12} /> : <XCircle size={12} />}
                    {viewItem.isActive ? "Active" : "Inactive"}
                  </span>
                </div>

                <p className="mt-1 text-2xl font-bold text-[#17243b]">
                  {formatLkr(viewItem.price)}
                </p>

                <div className="mt-3 flex flex-wrap items-center gap-3 text-sm text-gray-500">
                  <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2 py-0.5 text-xs font-medium text-[#1e3a9f]">
                    {categoryLabel(viewItem.category)}
                  </span>
                  {viewItem.preparationTimeInMinutes > 0 && (
                    <span className="flex items-center gap-1">
                      <Clock size={14} />
                      {viewItem.preparationTimeInMinutes} min
                    </span>
                  )}
                  {portionSizeLabel(viewItem.portionSize) && (
                    <span className="flex items-center gap-1">
                      <Users size={14} />
                      {portionSizeLabel(viewItem.portionSize)}
                    </span>
                  )}
                </div>

                {viewItem.description && (
                  <div className="mt-4">
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-400">
                      Description
                    </h3>
                    <p className="mt-1 text-sm text-gray-700">{viewItem.description}</p>
                  </div>
                )}

                {viewItem.ingredients && (
                  <div className="mt-4">
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-400">
                      Ingredients
                    </h3>
                    <p className="mt-1 text-sm text-gray-700">{viewItem.ingredients}</p>
                  </div>
                )}

                {viewItem.facts && (
                  <div className="mt-4 flex items-start gap-2 rounded-xl border border-amber-100 bg-amber-50 px-4 py-3">
                    <Sparkles size={16} className="mt-0.5 shrink-0 text-amber-500" />
                    <p className="text-sm text-amber-800">{viewItem.facts}</p>
                  </div>
                )}
              </div>

              <div className="flex justify-end border-t border-gray-100 px-6 py-4">
                <button
                  type="button"
                  onClick={() => setViewItem(null)}
                  className="action-secondary cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
