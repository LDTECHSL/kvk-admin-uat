import { useFeedbackState } from "@/lib/use-feedback-state";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { Check, ImagePlus, Loader2, Pencil, Plus, Search, UploadCloud, X } from "lucide-react";
import { validateImage, type CatalogForm, type FormErrors } from "./catalog-form-model";

type ServiceOption = { id: string; title: string; price: number; isActive: boolean };
type Props = {
  isPackage: boolean;
  editing: boolean;
  form: CatalogForm;
  errors: FormErrors;
  error: string;
  image: File | null;
  existingImage?: string | null;
  services: ServiceOption[];
  busy: boolean;
  onChange: (form: CatalogForm) => void;
  onImage: (image: File | null) => void;
  onClose: () => void;
  onSubmit: (event: FormEvent) => void;
};
const money = (value: number) => `LKR ${value.toLocaleString("en-LK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const inputClass = "field-control mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 shadow-sm outline-none transition focus:border-blue-400 focus:ring-4 focus:ring-blue-50";
const inputStyle = { fontSize: 13 } as const;
const labelClass = "block font-semibold text-slate-700";
const labelStyle = { fontSize: 12 } as const;

function ErrorText({ children }: { children?: string }) {
  return children ? <p role="alert" className="mt-1.5 text-xs font-medium text-red-600">{children}</p> : null;
}

export default function CatalogFormModal({
  isPackage, editing, form, errors, error, image, existingImage, services, busy,
  onChange, onImage, onClose, onSubmit,
}: Props) {
  const titleId = useId();
  const fileInput = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState("");
  const [dragging, setDragging] = useState(false);
  const [imageError, setImageError] = useFeedbackState<string>("", "error");
  const [serviceSearch, setServiceSearch] = useState("");
  useEffect(() => {
    if (!image) { setPreview(""); return; }
    const url = URL.createObjectURL(image);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [image]);
  const imageSource = preview || (existingImage
    ? existingImage.startsWith("data:") ? existingImage : `data:image/jpeg;base64,${existingImage}`
    : "");
  const selectFile = (file?: File) => {
    if (!file || busy) return;
    const validationError = validateImage(file);
    setImageError(validationError ?? "");
    if (!validationError) onImage(file);
  };
  const selectedServices = services.filter((service) => form.serviceIds.includes(service.id));
  const regularTotal = selectedServices.reduce((total, service) => total + service.price, 0);
  const savings = Math.max(0, regularTotal - Number(form.price || 0));
  const discount = regularTotal > 0 ? Math.round(savings / regularTotal * 100) : 0;
  const filteredServices = services.filter((service) => service.title.toLowerCase().includes(serviceSearch.trim().toLowerCase()));
  const singular = isPackage ? "Package" : "Service";
  const update = <K extends keyof CatalogForm>(key: K, value: CatalogForm[K]) => onChange({ ...form, [key]: value });

  return createPortal(
    <div className="fixed inset-0 z-60 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
      onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}>
      <form onSubmit={onSubmit} noValidate role="dialog" aria-modal="true" aria-labelledby={titleId}
        className="flex max-h-[calc(100dvh-2rem)] min-h-0 w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="flex shrink-0 items-center justify-between px-5 py-4 text-white sm:px-6" style={{ background: "linear-gradient(135deg, #1b2b4a 0%, #0f1b33 100%)" }}>
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/10">{editing ? <Pencil size={17} /> : <Plus size={18} />}</div>
            <div><h2 id={titleId} className="font-semibold leading-tight" style={{ fontSize: 14 }}>{editing ? "Edit" : "Add"} car wash {singular.toLowerCase()}</h2>
              <p className="text-blue-100/60" style={{ fontSize: 11 }}>{isPackage ? "Package details, pricing and included services." : "Service information and one image."}</p></div>
          </div>
          <button type="button" aria-label="Close form" onClick={onClose} disabled={busy} className="cursor-pointer rounded-lg p-1.5 text-blue-100/70 transition hover:bg-white/10 hover:text-white"><X size={16} /></button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5 sm:px-6">
        <fieldset disabled={busy} className="min-w-0">
          {error && <p role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
          <p className="mb-4 text-slate-500" style={{ fontSize: 11 }}>Fields marked <span className="text-red-500">*</span> are required.</p>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_300px]">
            <div className="space-y-5">
              <div><label className={labelClass} style={labelStyle}>{singular} Title <span className="text-red-500">*</span>
                <input required autoFocus maxLength={100} value={form.title} placeholder={`Enter ${singular.toLowerCase()} title`} onChange={(event) => update("title", event.target.value)} aria-invalid={!!errors.title} className={inputClass} style={inputStyle} /></label><ErrorText>{errors.title}</ErrorText></div>
              <div><label className={labelClass} style={labelStyle}>Description <span className="text-red-500">*</span>
                <textarea required maxLength={1000} rows={3} value={form.description} placeholder={`Describe the ${singular.toLowerCase()} and its benefits`} onChange={(event) => update("description", event.target.value)} aria-invalid={!!errors.description} className={inputClass} style={inputStyle} /></label><ErrorText>{errors.description}</ErrorText></div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div><label className={labelClass} style={labelStyle}>{isPackage ? "Package Price" : "Price"} (LKR) <span className="text-red-500">*</span>
                  <input required type="number" min="0.01" step="0.01" value={form.price} placeholder="Enter price" onChange={(event) => update("price", event.target.value)} aria-invalid={!!errors.price} className={inputClass} style={inputStyle} /></label><ErrorText>{errors.price}</ErrorText></div>
                {isPackage && <div><label className={labelClass} style={labelStyle}>Regular Total Price (LKR) <span className="text-red-500">*</span>
                  <input readOnly value={regularTotal ? regularTotal.toFixed(2) : ""} placeholder="Select services to calculate" className={`${inputClass} bg-slate-50`} style={inputStyle} /></label><ErrorText>{errors.pricesWithoutDiscounts}</ErrorText></div>}
              </div>
              {isPackage ? <>
                <div className="grid grid-cols-3 gap-3">{[["Package price", money(Number(form.price || 0))], ["Customer saves", money(savings)], ["Discount", `${discount}%`]].map(([label, value]) =>
                  <div key={label} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3"><p className="text-slate-500" style={{ fontSize: 10.5 }}>{label}</p><p className="mt-1 font-bold text-[#17243b]" style={{ fontSize: 13 }}>{value}</p></div>)}</div>
                <div><div className="mb-2 flex justify-between"><p className="font-semibold text-slate-700" style={labelStyle}>Included Services <span className="text-red-500">*</span></p><span className="text-xs text-slate-500">{form.serviceIds.length} selected</span></div>
                  <div className={`overflow-hidden rounded-2xl border ${errors.serviceIds ? "border-red-300" : "border-slate-200"}`}>
                    <div className="flex items-center gap-2 border-b border-slate-200 bg-slate-50 p-3"><Search size={16} className="text-slate-400" /><input aria-label="Search available services" value={serviceSearch} onChange={(event) => setServiceSearch(event.target.value)} placeholder="Search available services..." className="field-control w-full rounded-xl border border-slate-200 bg-white px-3 py-2 outline-none" style={{ fontSize: 12.5 }} /></div>
                    <div className="grid max-h-64 grid-cols-1 gap-2 overflow-y-auto p-3 sm:grid-cols-2">
                      {!filteredServices.length && <p className="col-span-full py-8 text-center text-sm text-slate-500">No services found.</p>}
                      {filteredServices.map((service) => {
                        const selected = form.serviceIds.includes(service.id);
                        return <button key={service.id} type="button" aria-pressed={selected} disabled={!service.isActive && !selected}
                          onClick={() => update("serviceIds", selected ? form.serviceIds.filter((id) => id !== service.id) : [...form.serviceIds, service.id])}
                          className={`flex items-center gap-3 rounded-xl border p-3 text-left transition disabled:opacity-50 ${selected ? "border-[#315bea] bg-blue-50/70" : "border-slate-200 hover:border-slate-300"}`}>
                          <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${selected ? "border-[#315bea] bg-[#315bea] text-white" : "border-slate-300"}`}>{selected && <Check size={13} />}</span>
                          <span className="min-w-0"><span className="block truncate font-semibold text-slate-800" style={{ fontSize: 12.5 }}>{service.title}</span><span className="block text-slate-500" style={{ fontSize: 11 }}>{money(service.price)}{!service.isActive && " · Inactive"}</span></span>
                        </button>;
                      })}
                    </div>
                  </div><ErrorText>{errors.serviceIds}</ErrorText>
                </div>
              </> : null}
            </div>
            <div className="space-y-5">
              <div><p className="mb-1.5 font-semibold text-slate-700" style={labelStyle}>{singular} Image {!editing && <span className="text-red-500">*</span>}</p>
                <input ref={fileInput} type="file" aria-label={`${singular} image`} accept="image/png,image/jpeg,image/jpg,image/webp" className="sr-only" onChange={(event) => { selectFile(event.target.files?.[0]); event.target.value = ""; }} />
                <div onDrop={(event) => { event.preventDefault(); setDragging(false); selectFile(event.dataTransfer.files[0]); }}
                  onDragOver={(event) => { event.preventDefault(); if (!busy) setDragging(true); }}
                  onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false); }}
                  className={`overflow-hidden rounded-2xl border-2 border-dashed transition ${dragging ? "border-blue-500 bg-blue-50" : imageError || errors.image ? "border-red-300 bg-red-50/30" : "border-slate-300 bg-slate-50"}`}>
                  {imageSource ? <><img src={imageSource} alt={`${singular} preview`} className="h-48 w-full object-cover" />
                    <div className="space-y-2 bg-white p-3"><p className="truncate text-xs text-slate-500">{image?.name || "Current image"}</p>
                      <div className="flex gap-2"><button type="button" onClick={() => fileInput.current?.click()} className="action-secondary inline-flex flex-1 cursor-pointer items-center justify-center gap-2"><UploadCloud size={15} />Replace</button>
                        {image && <button type="button" onClick={() => { onImage(null); setImageError(""); }} className="cursor-pointer rounded-lg border border-red-200 px-3 py-2 text-red-600 hover:bg-red-50" style={{ fontSize: 12 }}>{existingImage ? "Undo" : "Remove"}</button>}</div>
                      <p className="text-xs text-slate-400">You can also drop a replacement image here.</p></div></>
                    : <div className="flex min-h-52 flex-col items-center justify-center p-5 text-center"><div className="mb-3 rounded-xl bg-blue-50 p-3 text-[#315bea]"><ImagePlus size={24} /></div>
                      <p className="font-semibold text-slate-800" style={{ fontSize: 13 }}>Drag and drop image</p><p className="mt-1 leading-5 text-slate-500" style={{ fontSize: 11 }}>PNG, JPG, JPEG or WEBP<br />Maximum size 5 MB</p>
                      <button type="button" onClick={() => fileInput.current?.click()} className="action-primary mt-4 cursor-pointer">Browse image</button></div>}
                </div><ErrorText>{imageError || errors.image}</ErrorText>
                {editing && !image && <p className="mt-2 text-xs text-slate-500">The existing image is kept when you save.</p>}
              </div>
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4"><div className="flex items-center justify-between gap-4"><div><p className="font-semibold text-slate-800" style={{ fontSize: 12.5 }}>{singular} status</p><p className="mt-1 leading-5 text-slate-500" style={{ fontSize: 11 }}>Inactive {isPackage ? "packages" : "services"} will not be available to customers.</p></div>
                <button type="button" role="switch" aria-label={`${singular} active`} aria-checked={form.isActive} onClick={() => update("isActive", !form.isActive)} className={`relative h-6 w-11 shrink-0 cursor-pointer rounded-full transition ${form.isActive ? "bg-[#315bea]" : "bg-slate-300"}`}><span className={`absolute top-1 h-4 w-4 rounded-full bg-white shadow transition ${form.isActive ? "left-6" : "left-1"}`} /></button></div>
                <p className={`mt-2 inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 font-semibold ${form.isActive ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"}`} style={{ fontSize: 10.5 }}>{form.isActive ? "Active" : "Inactive"}</p>
              </div>
            </div>
          </div>
        </fieldset>
        </div>
        <div className="flex shrink-0 items-center justify-end gap-2.5 border-t border-slate-100 bg-slate-50/60 px-5 py-3.5 sm:px-6">
          <button type="button" onClick={onClose} disabled={busy} className="action-secondary cursor-pointer disabled:opacity-50">Cancel</button>
          <button type="submit" disabled={busy} className="action-primary cursor-pointer disabled:opacity-50">{busy ? <Loader2 size={14} className="animate-spin" /> : editing ? <Check size={14} /> : <Plus size={14} />}{busy ? "Saving" : editing ? "Save changes" : `Add ${singular.toLowerCase()}`}</button>
        </div>
      </form>
    </div>, document.body,
  );
}
