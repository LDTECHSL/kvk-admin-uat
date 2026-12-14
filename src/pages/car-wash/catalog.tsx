import { notifyValidation } from "@/lib/notifications";
import { useFeedbackState } from "@/lib/use-feedback-state";
import { useEffect, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { Check, CheckCircle2, ImageOff, Layers, Loader2, Pencil, Plus, Power, RefreshCw, Search, Trash2, Wallet, X, XCircle } from "lucide-react";
import CatalogFormModal from "./catalog-form";
import { validateCatalogForm, type CatalogForm, type FormErrors } from "./catalog-form-model";
import {
  getCarWashServices, getCarWashPackages, createCarWashService, updateCarWashService,
  deleteCarWashService, createCarWashPackage, updateCarWashPackage, deleteCarWashPackage,
} from "@/services/car-wash-api";

type Item = {
  id: string; title: string; description: string; price: number;
  basPrice: number; pricesWithoutDiscounts: number; isActive: boolean;
  image: string | null; services: Item[];
};
const emptyForm: CatalogForm = {
  title: "", description: "", price: "", pricesWithoutDiscounts: "0",
  isActive: true, serviceIds: [],
};
const rowsFrom = (data: any): any[] => {
  const rows = data?.additionalData?.response ?? data?.response ?? data;
  return Array.isArray(rows) ? rows : [];
};
const mapItem = (row: any): Item => ({
  id: row.id, title: row.title ?? "", description: row.description ?? "",
  price: Number(row.price ?? 0),
  basPrice: Number(row.basPrice ?? 0), pricesWithoutDiscounts: Number(row.pricesWithoutDiscounts ?? 0),
  isActive: row.isActive ?? true, image: row.image || null,
  services: Array.isArray(row.services) ? row.services.map(mapItem) : [],
});
const formFrom = (item: Item, isPackage: boolean): CatalogForm => ({
  title: item.title, description: item.description,
  price: String(isPackage ? item.basPrice : item.price),
  pricesWithoutDiscounts: String(item.pricesWithoutDiscounts),
  isActive: item.isActive, serviceIds: item.services.map((service) => service.id),
});
const messageFrom = (error: any) => {
  const data = error?.response?.data;
  if (data?.message) return data.message;
  if (data?.errors) return Object.values(data.errors).flat().join(" ");
  return error?.message || "The operation failed. Please try again.";
};
const requireSuccess = (data: any) => {
  if (data?.succeeded === false) throw new Error(data.message || "The operation failed.");
};
const formatLkr = (value: number) => `LKR ${value.toLocaleString("en-LK", { minimumFractionDigits: 2 })}`;

export default function CarWashCatalog({ kind }: { kind: "services" | "packages" }) {
  const isPackage = kind === "packages";
  const singular = isPackage ? "package" : "service";
  const [items, setItems] = useState<Item[]>([]);
  const [services, setServices] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useFeedbackState<string>("", "error");
  const [notice, setNotice] = useFeedbackState<string>("", "success");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [modal, setModal] = useState<{ item?: Item } | null>(null);
  const [form, setForm] = useState<CatalogForm>(emptyForm);
  const [image, setImage] = useState<File | null>(null);
  const [formError, setFormError] = useFeedbackState<string>("", "error");
  const [fieldErrors, setFieldErrors] = useState<FormErrors>({});
  const [deleteTarget, setDeleteTarget] = useState<Item | null>(null);
  const [deleteError, setDeleteError] = useFeedbackState<string>("", "error");
  const [busy, setBusy] = useState(false);

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const [catalog, availableServices] = await Promise.all([
        isPackage ? getCarWashPackages() : getCarWashServices(),
        isPackage ? getCarWashServices() : Promise.resolve([]),
      ]);
      requireSuccess(catalog);
      requireSuccess(availableServices);
      setItems(rowsFrom(catalog).map(mapItem));
      setServices(rowsFrom(availableServices).map(mapItem));
    } catch (err) { setError(messageFrom(err)); }
    finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, [kind]);

  const openForm = (item?: Item) => {
    setForm(item ? formFrom(item, isPackage) : { ...emptyForm, serviceIds: [] });
    setImage(null); setFormError(""); setFieldErrors({}); setNotice(""); setModal({ item });
  };
  const saveItem = async (values: CatalogForm, item?: Item, file?: File | null) => {
    const payload = new FormData();
    if (item) payload.append("Id", item.id);
    payload.append("Title", values.title.trim());
    payload.append("Description", values.description.trim());
    payload.append("IsActive", String(values.isActive));
    payload.append(isPackage ? "BasPrice" : "Price", String(Number(values.price)));
    if (isPackage) {
      payload.append("PricesWithoutDiscounts", String(Number(values.pricesWithoutDiscounts)));
      values.serviceIds.forEach((id) => payload.append("ServiceIds", id));
    }
    if (file) payload.append("Image", file);
    requireSuccess(isPackage
      ? await (item ? updateCarWashPackage(payload) : createCarWashPackage(payload))
      : await (item ? updateCarWashService(payload) : createCarWashService(payload)));
  };
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!modal || busy) return;
    setFormError("");
    const regularTotal = services.filter((service) => form.serviceIds.includes(service.id))
      .reduce((total, service) => total + service.price, 0);
    const errors = validateCatalogForm(form, isPackage, regularTotal, !modal.item, !!image);
    setFieldErrors(errors);
    notifyValidation(errors);
    if (Object.keys(errors).length) return;
    setBusy(true);
    try {
      await saveItem(isPackage ? { ...form, pricesWithoutDiscounts: String(regularTotal) } : form, modal.item, image);
      setModal(null);
      setNotice(`${isPackage ? "Package" : "Service"} ${modal.item ? "updated" : "created"}.`);
      await load();
    } catch (err) { setFormError(messageFrom(err)); }
    finally { setBusy(false); }
  };
  const toggleStatus = async (item: Item) => {
    if (busy) return;
    setBusy(true); setNotice(""); setError("");
    try {
      await saveItem({ ...formFrom(item, isPackage), isActive: !item.isActive }, item);
      setNotice(`${item.title} ${item.isActive ? "deactivated" : "activated"}.`);
      await load();
    } catch (err) { setError(messageFrom(err)); }
    finally { setBusy(false); }
  };
  const remove = async () => {
    if (!deleteTarget || busy) return;
    setBusy(true); setDeleteError("");
    try {
      requireSuccess(await (isPackage ? deleteCarWashPackage(deleteTarget.id) : deleteCarWashService(deleteTarget.id)));
      setDeleteTarget(null); setNotice(`${isPackage ? "Package" : "Service"} deleted.`);
      await load();
    } catch (err) { setDeleteError(messageFrom(err)); }
    finally { setBusy(false); }
  };
  const filtered = items.filter((item) => {
    if (status !== "all" && item.isActive !== (status === "active")) return false;
    return [item.title, item.description, ...item.services.map((service) => service.title)]
      .join(" ").toLowerCase().includes(search.trim().toLowerCase());
  });

  const activeCount = items.filter((item) => item.isActive).length;
  const priceOf = (item: Item) => (isPackage ? item.basPrice : item.price);
  const lowestPrice = items.length ? Math.min(...items.map(priceOf)) : 0;
  const stats = [
    { label: `Total ${kind}`, value: String(items.length), icon: Layers, color: "#315bea" },
    { label: "Active", value: String(activeCount), icon: CheckCircle2, color: "#2748c4" },
    { label: "Inactive", value: String(items.length - activeCount), icon: XCircle, color: "#1e3a9f" },
    { label: "Starting from", value: formatLkr(lowestPrice), icon: Wallet, color: "#17243b" },
  ];
  const pills = [
    { value: "all", label: "All", count: items.length },
    { value: "active", label: "Active", count: activeCount },
    { value: "inactive", label: "Inactive", count: items.length - activeCount },
  ];
  const smallButton = "inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border bg-white px-2.5 font-medium transition disabled:cursor-not-allowed disabled:opacity-50";

  return <div className="page-container"><div className="space-y-6">
    {/* Header */}
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <p className="eyebrow">Car Wash</p>
        <h1 className="page-heading">{isPackage ? "Packages" : "Services"}</h1>
        <p className="mt-1.5 text-sm text-gray-500">Manage car wash {kind}.</p>
      </div>
      <div className="flex w-full flex-wrap items-center gap-3 sm:w-auto sm:flex-nowrap">
        <div className="relative w-full sm:w-[340px]">
          <Search size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
          <input aria-label={`Search ${kind}`} value={search} onChange={(event) => setSearch(event.target.value)} placeholder={`Search ${kind}`}
            className="field-control w-full rounded-xl border border-gray-200 bg-white py-2.5 pl-10 pr-9 shadow-sm outline-none transition focus:border-blue-400 focus:ring-4 focus:ring-blue-50" style={{ minHeight: 44 }} />
          {search && <button type="button" aria-label="Clear search" onClick={() => setSearch("")} className="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer rounded-md p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600"><X size={14} /></button>}
        </div>
        <button type="button" disabled={busy} onClick={() => openForm()} className="action-primary shrink-0 cursor-pointer disabled:opacity-50" style={{ minHeight: 44 }}><Plus size={14} />New {singular}</button>
      </div>
    </div>

    {notice && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-700">{notice}</p>}
    {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">{error}</p>}

    {/* Summary */}
    <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
      {stats.map((card) => <div key={card.label} className="surface-panel flex items-center gap-4 p-4">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl" style={{ backgroundColor: `${card.color}14`, color: card.color }}><card.icon size={20} /></div>
        <div className="min-w-0"><div className="text-[11px] font-medium text-gray-500">{card.label}</div><div className="truncate text-xl font-bold tabular-nums tracking-tight text-gray-900">{loading ? "–" : card.value}</div></div>
      </div>)}
    </div>

    {/* Filters */}
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap items-center gap-1.5">
        {pills.map((pill) => <button key={pill.value} type="button" onClick={() => setStatus(pill.value)} style={{ fontSize: 12, lineHeight: "16px" }}
          className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1.5 font-medium transition ${status === pill.value ? "bg-gray-900 text-white shadow-sm" : "bg-gray-100 text-gray-600 hover:bg-gray-200/70"}`}>
          {pill.label}<span className={status === pill.value ? "text-white/60" : "text-gray-400"}>{pill.count}</span></button>)}
      </div>
      <button type="button" onClick={() => void load()} disabled={loading || busy} className="action-secondary inline-flex cursor-pointer items-center gap-1.5 disabled:opacity-50"><RefreshCw size={13} className={loading ? "animate-spin" : ""} />Refresh</button>
    </div>

    {loading ? <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">{Array.from({ length: 3 }).map((_, index) => <div key={index} className="surface-panel overflow-hidden"><div className="h-40 animate-pulse bg-gray-100" /><div className="space-y-3 p-5"><div className="h-4 w-32 animate-pulse rounded bg-gray-100" /><div className="h-3 w-full animate-pulse rounded bg-gray-100" /><div className="h-3 w-2/3 animate-pulse rounded bg-gray-100" /></div></div>)}</div>
      : <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
        {filtered.length === 0 && <div className="surface-panel col-span-full py-16 text-center"><div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-gray-100 text-gray-400"><Layers size={22} /></div><div className="mt-3 text-sm font-medium text-gray-900">No {kind} found</div><div className="mt-1 text-xs text-gray-500">Try a different search or filter.</div></div>}
        {filtered.map((item) => <article key={item.id} className="surface-panel group flex flex-col overflow-hidden transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lg">
          <div className="relative h-40 overflow-hidden" style={{ background: "linear-gradient(135deg, #1b2b4a 0%, #0f1b33 100%)" }}>
            {item.image ? <img src={`data:image/jpeg;base64,${item.image}`} alt={item.title} className="h-full w-full object-cover transition duration-500 group-hover:scale-105" /> : <div className="flex h-full items-center justify-center text-white/30"><ImageOff size={28} /></div>}
            <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#0c1528]/80 to-transparent" />
            <span className={`absolute right-3 top-3 inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-semibold backdrop-blur ${item.isActive ? "bg-emerald-500/90 text-white" : "bg-slate-900/70 text-slate-200"}`} style={{ fontSize: 10.5 }}>
              <span className="h-1.5 w-1.5 rounded-full bg-current opacity-80" />{item.isActive ? "Active" : "Inactive"}</span>
            <div className="absolute bottom-3 left-4 right-4 flex items-end justify-between gap-2 text-white">
              <h2 className="truncate font-semibold" style={{ fontSize: 14 }}>{item.title}</h2>
              <div className="shrink-0 text-right"><div className="font-bold tabular-nums" style={{ fontSize: 15 }}>{formatLkr(priceOf(item))}</div>
                {isPackage && item.pricesWithoutDiscounts > item.basPrice && <div className="text-white/60 line-through" style={{ fontSize: 10.5 }}>{formatLkr(item.pricesWithoutDiscounts)}</div>}</div>
            </div>
          </div>
          <div className="flex flex-1 flex-col p-5">
            <p className="line-clamp-3 text-gray-600" style={{ fontSize: 12.5, lineHeight: "18px" }}>{item.description || "No description"}</p>
            {isPackage && item.services.length > 0 && <div className="mt-4 space-y-1.5 border-t border-gray-100 pt-3"><p className="font-semibold uppercase tracking-wider text-gray-400" style={{ fontSize: 10 }}>Included services</p>
              {item.services.map((service) => <div key={service.id} className="flex items-center justify-between gap-2 text-gray-600" style={{ fontSize: 12 }}>
                <span className="flex min-w-0 items-center gap-2"><span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-blue-50 text-[#315bea]"><Check size={10} strokeWidth={3} /></span><span className="truncate">{service.title}{!service.isActive && " (Inactive)"}</span></span>
                <span className="shrink-0 tabular-nums text-gray-500">{formatLkr(service.price)}</span></div>)}</div>}
            <div className="mt-auto flex flex-wrap items-center justify-end gap-2 border-t border-gray-100 pt-4" style={{ marginTop: 16 }}>
              <button type="button" disabled={busy} onClick={() => openForm(item)} className={`${smallButton} border-gray-200 text-gray-700 hover:bg-gray-50`} style={{ fontSize: 12 }}><Pencil size={13} />Edit</button>
              <button type="button" disabled={busy} onClick={() => void toggleStatus(item)} className={`${smallButton} border-gray-200 text-gray-700 hover:bg-gray-50`} style={{ fontSize: 12 }}><Power size={13} />{item.isActive ? "Deactivate" : "Activate"}</button>
              <button type="button" disabled={busy} aria-label={`Delete ${item.title}`} onClick={() => { setDeleteTarget(item); setDeleteError(""); setNotice(""); }} className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-red-200 text-red-700 transition hover:bg-red-50 disabled:opacity-50"><Trash2 size={13} /></button>
            </div>
          </div>
        </article>)}
      </div>}
    {modal && <CatalogFormModal
      isPackage={isPackage}
      editing={!!modal.item}
      form={form}
      errors={fieldErrors}
      error={formError}
      image={image}
      existingImage={modal.item?.image}
      services={services}
      busy={busy}
      onChange={(values) => { setForm(values); setFieldErrors({}); }}
      onImage={(file) => { setImage(file); setFieldErrors((errors) => ({ ...errors, image: undefined })); }}
      onClose={() => { if (!busy) setModal(null); }}
      onSubmit={submit}
    />}
    {deleteTarget && createPortal(<div className="fixed inset-0 z-60 flex items-center justify-center bg-slate-950/60 px-4 backdrop-blur-sm">
      <div role="dialog" aria-modal="true" aria-labelledby="carwash-delete-title" className="w-full max-w-sm overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="flex items-start gap-4 px-6 pt-6"><div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-red-50 text-red-600"><Trash2 size={20} /></div>
          <div><h2 id="carwash-delete-title" className="text-base font-semibold text-gray-900">Delete {singular}</h2><p className="mt-1 text-sm text-gray-500">Permanently delete “{deleteTarget.title}”? This cannot be undone.</p></div></div>
        {deleteError && <p role="alert" className="mx-6 mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{deleteError}</p>}
        <div className="mt-5 flex items-center justify-end gap-3 border-t border-gray-100 px-6 py-4"><button type="button" disabled={busy} onClick={() => setDeleteTarget(null)} className="action-secondary cursor-pointer disabled:opacity-50">Cancel</button><button type="button" disabled={busy} onClick={() => void remove()} className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-red-700 disabled:opacity-50">{busy && <Loader2 size={14} className="animate-spin" />}Delete</button></div>
      </div>
    </div>, document.body)}
  </div></div>;
}