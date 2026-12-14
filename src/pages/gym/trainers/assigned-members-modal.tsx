import { useId, useState } from "react";
import { createPortal } from "react-dom";
import { Search, Users, X } from "lucide-react";

export type AssignedMember = {
  id: string; trainerId: string; name: string; membershipNumber: string;
  email: string; phoneNumber: string; membershipPlanTitle: string; membershipStatus: string;
};
type Props = { trainer: { name: string }; members: AssignedMember[]; onClose: () => void };

export default function AssignedMembersModal({ trainer, members, onClose }: Props) {
  const titleId = useId();
  const [search, setSearch] = useState("");
  const filtered = members.filter((member) =>
    `${member.name} ${member.membershipNumber} ${member.email} ${member.phoneNumber}`
      .toLowerCase().includes(search.trim().toLowerCase()));
  const initials = (name: string) =>
    name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("") || "?";
  const statusTone = (status: string) => {
    const value = (status || "").toLowerCase();
    return value === "active" ? "bg-emerald-50 text-emerald-700" : value === "blocked" || value === "suspended" ? "bg-red-50 text-red-700" : "bg-amber-50 text-amber-700";
  };
  return createPortal(<div className="fixed inset-0 z-60 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
    onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <div role="dialog" aria-modal="true" aria-labelledby={titleId} className="flex max-h-[calc(100dvh-2rem)] min-h-0 w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
      <div className="flex shrink-0 items-center justify-between gap-3 px-5 py-4 text-white"
        style={{ background: "linear-gradient(135deg, #1b2b4a 0%, #0f1b33 100%)" }}>
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/10"><Users size={18} /></span>
          <div>
            <h2 id={titleId} className="font-semibold leading-tight" style={{ fontSize: 14 }}>Assigned members</h2>
            <p className="text-blue-100/60" style={{ fontSize: 11 }}>{trainer.name} · {members.length} {members.length === 1 ? "member" : "members"}</p>
          </div>
        </div>
        <button type="button" aria-label="Close assigned members" onClick={onClose}
          className="cursor-pointer rounded-lg p-1.5 text-blue-100/70 transition hover:bg-white/10 hover:text-white"><X size={16} /></button>
      </div>

      <div className="shrink-0 px-5 pb-2 pt-4">
        <label className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 shadow-sm transition focus-within:border-blue-400 focus-within:ring-4 focus-within:ring-blue-50">
          <Search size={14} className="text-slate-400" />
          <input aria-label="Search assigned members" value={search} onChange={(event) => setSearch(event.target.value)}
            placeholder="Search name, membership no, email or phone" className="field-control min-w-0 flex-1 outline-none" style={{ minHeight: 38, fontSize: 12 }} />
        </label>
      </div>

      <div className="min-h-0 flex-1 overflow-auto overscroll-contain px-5 pb-5">
        {filtered.length ? <table className="data-table w-full text-left"><thead><tr>
          <th className="px-3">MEMBER</th><th className="px-3">MEMBERSHIP NO</th><th className="px-3">PLAN</th><th className="px-3">STATUS</th></tr></thead>
          <tbody>{filtered.map((member, index) => <tr key={member.id}>
            <td className="px-3"><div className="flex items-center gap-3">
              <span className="flex shrink-0 items-center justify-center rounded-full font-semibold text-white"
                style={{ width: 32, height: 32, fontSize: 11, backgroundColor: ["#315bea", "#2748c4", "#1e3a9f", "#17243b", "#0f1b33", "#3d4f73"][index % 6] }}>{initials(member.name)}</span>
              <div className="min-w-0">
                <p className="truncate font-semibold text-slate-900" style={{ fontSize: 12.5 }}>{member.name}</p>
                <p className="truncate text-slate-500" style={{ fontSize: 11 }}>{[member.email, member.phoneNumber].filter(Boolean).join(" · ") || "-"}</p>
              </div></div></td>
            <td className="whitespace-nowrap px-3 tabular-nums text-slate-600" style={{ fontSize: 12.5 }}>{member.membershipNumber}</td>
            <td className="px-3 text-slate-600" style={{ fontSize: 12.5 }}>{member.membershipPlanTitle || "-"}</td>
            <td className="px-3"><span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-semibold ${statusTone(member.membershipStatus)}`} style={{ fontSize: 11 }}>
              <span className="h-1.5 w-1.5 rounded-full bg-current opacity-70" />{member.membershipStatus || "-"}</span></td></tr>)}</tbody></table>
          : <div className="py-12 text-center"><div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-slate-400"><Users size={20} /></div>
            <p className="mt-3 font-medium text-slate-900" style={{ fontSize: 13 }}>{members.length ? "No members match your search" : "No members assigned"}</p>
            <p className="mt-1 text-slate-500" style={{ fontSize: 11.5 }}>{members.length ? "Try a different search." : "No members are assigned to this trainer yet."}</p></div>}
      </div>

      <div className="flex shrink-0 justify-end border-t border-slate-100 bg-slate-50/60 px-5 py-3.5">
        <button type="button" onClick={onClose} className="action-secondary cursor-pointer">Close</button>
      </div>
    </div>
  </div>, document.body);
}
