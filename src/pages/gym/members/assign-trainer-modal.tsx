import { useFeedbackState } from "@/lib/use-feedback-state";
import { useEffect, useId, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { Check, Loader2, Search, UserRoundCheck, X } from "lucide-react";
import { assignTrainer, getGymTrainers } from "@/services/gym-members-api";

type Trainer = { id: string; name: string; email: string; specialization: string; membershipStatus: string };
type Member = { id: string; name: string; membershipNumber: string; trainerId: string | null; assignedTrainer: string };
type Props = { member: Member; onClose: () => void; onAssigned: (trainer: Trainer) => void };

export default function AssignTrainerModal({ member, onClose, onAssigned }: Props) {
  const titleId = useId();
  const [trainers, setTrainers] = useState<Trainer[]>([]);
  const [selectedId, setSelectedId] = useState(member.trainerId ?? "");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useFeedbackState<string>("", "error");
  useEffect(() => {
    let cancelled = false;
    getGymTrainers().then((data) => {
      const rows = data?.additionalData?.response ?? data?.response ?? data;
      if (!Array.isArray(rows)) throw new Error("Unable to load trainer options");
      if (!cancelled) setTrainers(rows.filter((trainer) => !trainer.isDeleted).map((trainer) => ({
        id: trainer.id, name: `${trainer.firstName ?? ""} ${trainer.lastName ?? ""}`.trim(),
        email: trainer.email ?? "", specialization: trainer.specialization ?? "",
        membershipStatus: trainer.membershipStatus ?? "Unknown",
      })).sort((a, b) => a.name.localeCompare(b.name)));
    }).catch((err) => {
      if (!cancelled) setError(err?.response?.data?.message || err?.message || "Unable to load trainers");
    }).finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, []);
  const selected = trainers.find((trainer) => trainer.id === selectedId);
  const filtered = trainers.filter((trainer) => `${trainer.name} ${trainer.email} ${trainer.specialization}`
    .toLowerCase().includes(search.trim().toLowerCase()));
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!selected || selected.membershipStatus !== "Active" || saving) return;
    setSaving(true);
    setError("");
    try {
      const result = await assignTrainer(member.id, selected.id);
      if (result?.succeeded === false) throw new Error(result.message || "Unable to assign trainer");
      onAssigned(selected);
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || "Unable to assign trainer");
    } finally { setSaving(false); }
  };

  const initials = (name: string) =>
    name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("") || "?";
  const statusTone = (status: string) =>
    status === "Active" ? "bg-emerald-50 text-emerald-700" : status === "Blocked" ? "bg-red-50 text-red-700" : "bg-amber-50 text-amber-700";
  const canSubmit = !(loading || saving || !selected || selected.membershipStatus !== "Active" || selectedId === member.trainerId);

  return createPortal(<div className="fixed inset-0 z-60 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
    onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) onClose(); }}>
    <form onSubmit={submit} role="dialog" aria-modal="true" aria-labelledby={titleId}
      className="flex max-h-[calc(100dvh-2rem)] min-h-0 w-full max-w-md flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
      {/* Header */}
      <div className="flex shrink-0 items-center justify-between px-5 py-4 text-white"
        style={{ background: "linear-gradient(135deg, #1b2b4a 0%, #0f1b33 100%)" }}>
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/10"><UserRoundCheck size={18} /></span>
          <div>
            <h2 id={titleId} className="font-semibold leading-tight" style={{ fontSize: 14 }}>Assign trainer</h2>
            <p className="text-blue-100/60" style={{ fontSize: 11 }}>One trainer per member</p>
          </div>
        </div>
        <button type="button" aria-label="Close assignment" disabled={saving} onClick={onClose}
          className="cursor-pointer rounded-lg p-1.5 text-blue-100/70 transition hover:bg-white/10 hover:text-white"><X size={16} /></button>
      </div>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-5">
        {/* Member */}
        <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
          <div className="flex shrink-0 items-center justify-center rounded-full bg-[#315bea] font-bold text-white" style={{ width: 36, height: 36, fontSize: 12 }}>
            {initials(member.name)}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold text-slate-900" style={{ fontSize: 13 }}>{member.name}</p>
            <p className="text-slate-500" style={{ fontSize: 11 }}>{member.membershipNumber}</p>
          </div>
          <div className="text-right">
            <p className="uppercase tracking-wider text-slate-400" style={{ fontSize: 9 }}>Current trainer</p>
            <p className="font-medium text-slate-800" style={{ fontSize: 12 }}>{member.assignedTrainer || "Not assigned"}</p>
          </div>
        </div>

        {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-red-700" style={{ fontSize: 12 }}>{error}</p>}

        {/* Search */}
        <label className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 shadow-sm transition focus-within:border-blue-400 focus-within:ring-4 focus-within:ring-blue-50">
          <Search size={14} className="text-slate-400" />
          <input aria-label="Search trainers" value={search} onChange={(event) => setSearch(event.target.value)} disabled={saving || loading}
            placeholder="Search name, email or specialization" className="field-control min-w-0 flex-1 outline-none" style={{ minHeight: 38, fontSize: 12 }} />
        </label>

        {loading ? <p className="flex items-center justify-center gap-2 py-8 text-slate-500" style={{ fontSize: 12 }}><Loader2 size={15} className="animate-spin" />Loading trainers...</p>
          : <fieldset disabled={saving} className="min-w-0 space-y-2">
            <legend className="mb-2 font-semibold uppercase tracking-wider text-slate-500" style={{ fontSize: 10 }}>Choose trainer · {filtered.length}</legend>
            {!filtered.length && <p className="py-6 text-center text-slate-500" style={{ fontSize: 12 }}>{trainers.length ? "No trainers match your search." : "No trainers are available for assignment."}</p>}
            {filtered.map((trainer) => {
              const disabled = trainer.membershipStatus !== "Active";
              const isSelected = selectedId === trainer.id;
              return <label key={trainer.id} className={`flex items-center gap-3 rounded-xl border p-2.5 transition ${disabled ? "cursor-not-allowed border-slate-100 bg-slate-50 opacity-55" : isSelected ? "cursor-pointer border-[#315bea] bg-blue-50/70 ring-2 ring-blue-100" : "cursor-pointer border-slate-200 hover:border-slate-300 hover:bg-slate-50"}`}>
                <input type="radio" name="trainer" value={trainer.id} disabled={disabled} checked={isSelected} onChange={() => setSelectedId(trainer.id)} className="sr-only" />
                <span className={`flex shrink-0 items-center justify-center rounded-full font-semibold text-white ${isSelected ? "bg-[#315bea]" : "bg-[#17243b]"}`} style={{ width: 32, height: 32, fontSize: 11 }}>
                  {isSelected ? <Check size={14} /> : initials(trainer.name)}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold text-slate-800" style={{ fontSize: 12.5 }}>{trainer.name}</span>
                  <span className="block truncate text-slate-500" style={{ fontSize: 11 }}>{trainer.email}</span>
                  {trainer.specialization && <span className="mt-0.5 block truncate text-slate-400" style={{ fontSize: 10.5 }}>{trainer.specialization}</span>}
                </span>
                <span className={`shrink-0 rounded-full px-2 py-0.5 font-semibold ${statusTone(trainer.membershipStatus)}`} style={{ fontSize: 10 }}>{trainer.membershipStatus}</span>
              </label>;
            })}
          </fieldset>}
      </div>

      <div className="flex shrink-0 items-center justify-end gap-2.5 border-t border-slate-100 bg-slate-50/60 px-5 py-3.5">
        <button type="button" disabled={saving} onClick={onClose} className="action-secondary cursor-pointer disabled:opacity-50">Cancel</button>
        <button type="submit" disabled={!canSubmit} className="action-primary cursor-pointer disabled:cursor-not-allowed disabled:opacity-50">
          {saving ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}{saving ? "Saving..." : "Assign trainer"}</button>
      </div>
    </form>
  </div>, document.body);
}
