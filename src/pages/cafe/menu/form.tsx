import { useId, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { Check, Coffee, Loader2, Plus, X } from "lucide-react";
import ImageDropzone from "@/components/image-dropzone";
import { CATEGORY_OPTIONS, isDrink, type MenuForm, type MenuErrors } from "./form-model";

type Props = {
  form: MenuForm; errors: MenuErrors; error: string; image: File | null;
  existingImage?: string | null; editing: boolean; busy: boolean;
  onChange: (form: MenuForm) => void; onImage: (file: File | null) => void;
  onClose: () => void; onSubmit: (event: FormEvent) => void;
};
const ingredientOptions = ["Coffee", "Espresso", "Milk", "Sugar", "Water", "Ice", "Chocolate", "Vanilla", "Caramel", "Whipped Cream", "Cinnamon", "Honey"];
const fieldClass = "field-control mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 shadow-sm outline-none transition focus:border-blue-400 focus:ring-4 focus:ring-blue-50";
const fieldStyle = { fontSize: 13 } as const;
function ErrorText({ value }: { value?: string }) { return value ? <p role="alert" className="mt-1.5 text-xs font-medium text-red-600">{value}</p> : null; }

export default function MenuFormModal({ form, errors, error, image, existingImage, editing, busy, onChange, onImage, onClose, onSubmit }: Props) {
  const titleId = useId();
  const [includeText, setIncludeText] = useState("");
  const drink = isDrink(form.category);
  const update = <K extends keyof MenuForm>(key: K, value: MenuForm[K]) => onChange({ ...form, [key]: value });
  const addInclude = () => {
    const value = includeText.trim();
    if (!value) return;
    update("ingredients", [...new Set([...form.ingredients, value])]); setIncludeText("");
  };
  return createPortal(<div className="fixed inset-0 z-60 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}>
    <form onSubmit={onSubmit} noValidate role="dialog" aria-modal="true" aria-labelledby={titleId} className="flex max-h-[calc(100dvh-2rem)] min-h-0 w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
      <div className="flex shrink-0 items-center justify-between px-5 py-4 text-white sm:px-6" style={{ background: "linear-gradient(135deg, #1b2b4a 0%, #0f1b33 100%)" }}><div className="flex items-center gap-3"><div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/10"><Coffee size={17} /></div>
        <div><h2 id={titleId} className="font-semibold leading-tight" style={{ fontSize: 14 }}>{editing ? "Edit" : "Add"} café menu item</h2><p className="text-blue-100/60" style={{ fontSize: 11 }}>Menu details, ingredients, pricing and image.</p></div></div>
        <button type="button" aria-label="Close form" disabled={busy} onClick={onClose} className="cursor-pointer rounded-lg p-1.5 text-blue-100/70 transition hover:bg-white/10 hover:text-white"><X size={16} /></button></div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5 sm:px-6">
      <fieldset disabled={busy} className="min-w-0">
        {error && <p role="alert" className="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        <p className="mb-4 text-xs text-slate-500">Fields marked <span className="text-red-500">*</span> are required.</p>
        <div className="grid gap-6 lg:grid-cols-[1fr_300px]"><div className="space-y-5">
          <div><label className="block font-semibold text-slate-700" style={{ fontSize: 12 }}>Name <span className="text-red-500">*</span><input autoFocus required maxLength={100} value={form.name} onChange={(event) => update("name", event.target.value)} placeholder={drink ? "e.g. Cappuccino" : "e.g. English Breakfast"} aria-invalid={!!errors.name} className={fieldClass} style={fieldStyle} /></label><ErrorText value={errors.name} /></div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div><label className="block font-semibold text-slate-700" style={{ fontSize: 12 }}>Category <span className="text-red-500">*</span><select value={form.category} onChange={(event) => {
              const category = Number(event.target.value); onChange({ ...form, category, preparationTimeInMinutes: isDrink(category) ? "0" : "", portionSize: isDrink(category) ? "0" : "" });
            }} className={fieldClass} style={fieldStyle}>{CATEGORY_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label><ErrorText value={errors.category} /></div>
            <div><label className="block font-semibold text-slate-700" style={{ fontSize: 12 }}>Price (LKR) <span className="text-red-500">*</span><input required type="number" min="0.01" step="0.01" value={form.price} onChange={(event) => update("price", event.target.value)} aria-invalid={!!errors.price} placeholder="0.00" className={fieldClass} style={fieldStyle} /></label><ErrorText value={errors.price} /></div>
          </div>
          <label className="block font-semibold text-slate-700" style={{ fontSize: 12 }}>Description<textarea maxLength={1000} rows={3} value={form.description} onChange={(event) => update("description", event.target.value)} placeholder="Describe this menu item..." className={fieldClass} style={fieldStyle} /></label>
          <label className="block font-semibold text-slate-700" style={{ fontSize: 12 }}>Facts<textarea maxLength={500} rows={2} value={form.facts} onChange={(event) => update("facts", event.target.value)} placeholder="Interesting facts about this item..." className={fieldClass} style={fieldStyle} /></label>
          <div><p className="mb-2 font-semibold text-slate-700" style={{ fontSize: 12 }}>{drink ? "Ingredients" : "Includes"}</p>
            {drink && <div className="mb-3 flex flex-wrap gap-2">{ingredientOptions.map((ingredient) => <button key={ingredient} type="button" aria-pressed={form.ingredients.includes(ingredient)} onClick={() => update("ingredients", form.ingredients.includes(ingredient) ? form.ingredients.filter((value) => value !== ingredient) : [...form.ingredients, ingredient])} className={`rounded-lg border px-3 py-2 text-xs font-medium ${form.ingredients.includes(ingredient) ? "border-[#315bea] bg-blue-50/70 text-[#1e3a9f]" : "border-slate-200 text-slate-600 hover:border-slate-300"}`}>{ingredient}</button>)}</div>}
            <div className="flex items-center gap-2"><input aria-label={drink ? "Add ingredient" : "Add included item"} value={includeText} onChange={(event) => setIncludeText(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); addInclude(); } }} maxLength={100} placeholder={drink ? "Add another ingredient" : "e.g. Eggs, toast, sausage"} className={fieldClass} style={fieldStyle} />
              <button type="button" onClick={addInclude} className="action-primary mt-1.5 cursor-pointer"><Plus size={15} />Add</button></div>
            <div className="mt-3 flex flex-wrap gap-2">{form.ingredients.map((value, index) => <span key={`${value}-${index}`} className="inline-flex items-center gap-2 rounded-lg border border-blue-100 bg-blue-50 px-3 py-1.5 text-xs text-[#1e3a9f]">{value}<button type="button" aria-label={`Remove ${value}`} onClick={() => update("ingredients", form.ingredients.filter((_, i) => i !== index))}><X size={13} /></button></span>)}</div><ErrorText value={errors.ingredients} />
          </div>
          {!drink && <div className="grid gap-4 sm:grid-cols-2"><div><label className="block font-semibold text-slate-700" style={{ fontSize: 12 }}>Portion <span className="text-red-500">*</span><select required value={form.portionSize} onChange={(event) => update("portionSize", event.target.value)} className={fieldClass} style={fieldStyle}><option value="">Select portion</option>{[1, 2, 3, 4].map((size) => <option key={size} value={size}>For {size}</option>)}</select></label><ErrorText value={errors.portionSize} /></div>
            <div><label className="block font-semibold text-slate-700" style={{ fontSize: 12 }}>Preparation Time (minutes) <span className="text-red-500">*</span><input required type="number" min={0} max={60} step={1} value={form.preparationTimeInMinutes} onChange={(event) => update("preparationTimeInMinutes", event.target.value)} placeholder="0–60" className={fieldClass} style={fieldStyle} /></label><ErrorText value={errors.preparationTimeInMinutes} /></div></div>}
        </div><div className="space-y-5"><div><p className="mb-1.5 font-semibold text-slate-700" style={{ fontSize: 12 }}>Image {(!editing || !existingImage) && <span className="text-red-500">*</span>}</p><ImageDropzone image={image} existingImage={existingImage} error={errors.image} disabled={busy} onChange={onImage} />
          {editing && !image && existingImage && <p className="mt-2 text-xs text-slate-500">The current image is kept unless you choose a replacement.</p>}</div>
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4"><div className="flex items-center justify-between gap-4"><div><p className="text-sm font-semibold text-slate-800">Menu Item Status</p><p className="mt-1 text-xs text-slate-500">Set this item active or inactive.</p></div>
            <button type="button" role="switch" aria-label="Menu item active" aria-checked={form.isActive} onClick={() => update("isActive", !form.isActive)} className={`relative h-7 w-12 shrink-0 rounded-full ${form.isActive ? "bg-[#315bea]" : "bg-slate-300"}`}><span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition ${form.isActive ? "left-6" : "left-1"}`} /></button></div><p className="mt-2 text-xs font-semibold text-slate-600">{form.isActive ? "Active" : "Inactive"}</p></div>
        </div></div>
      </fieldset>
      </div>
      <div className="flex shrink-0 items-center justify-end gap-2.5 border-t border-slate-100 bg-slate-50/60 px-5 py-3.5 sm:px-6"><button type="button" disabled={busy} onClick={onClose} className="action-secondary cursor-pointer disabled:opacity-50">Cancel</button>
        <button type="submit" disabled={busy} className="action-primary cursor-pointer disabled:opacity-50">{busy ? <Loader2 size={14} className="animate-spin" /> : editing ? <Check size={14} /> : <Plus size={14} />}{busy ? "Saving" : editing ? "Save changes" : "Add menu item"}</button></div>
    </form>
  </div>, document.body);
}
