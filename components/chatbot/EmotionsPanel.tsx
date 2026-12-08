"use client";

import { useCallback, useEffect, useState } from "react";
import Swal from "sweetalert2";
import { ChevronDown, ChevronRight, ClipboardPaste, HeartHandshake, Loader2, Pencil, Plus, Trash2, X, Zap } from "lucide-react";
import { emotionsApi, type EmotionGroup, type EmotionScript, type EmotionsPreview } from "@/lib/chatbotApi";

/*
 * AI Training → Emotions (25 Nov 2026): the team's scripts for feelings, pasted from their documents as they are
 * ("01 मैं बहुत परेशान हूँ" / "Hindi | …" / "English | …"). Only the one or two closest to what a visitor says go with
 * that reply — never all of them — so Organic Mitra stays as fast as she is.
 */

const LEVELS: Record<number, { label: string; cls: string }> = {
  1: { label: "General", cls: "border-[#86efac] bg-[#f0fdf4] text-[#15803d]" },
  2: { label: "Persistent", cls: "border-[#fcd34d] bg-[#fffbeb] text-[#b45309]" },
  3: { label: "High concern", cls: "border-[#fdba74] bg-[#fff7ed] text-[#c2410c]" },
  4: { label: "Emergency", cls: "border-[#fca5a5] bg-[#fef2f2] text-[#b91c1c]" },
};
const Level = ({ level }: { level: number }) => (
  <span className={`whitespace-nowrap rounded-full border px-[6px] py-[1px] text-[7.5px] font-bold ${(LEVELS[level] || LEVELS[1]).cls}`}>
    {level} · {(LEVELS[level] || LEVELS[1]).label}
  </span>
);

const toast = (title: string, icon: "success" | "error" = "success") => Swal.fire({ toast: true, position: "bottom", icon, title, showConfirmButton: false, timer: 2400 });
const field =
  "w-full rounded-[7px] border border-[#e2e8f0] bg-white px-[10px] py-[7px] text-[10px] text-[#0f172a] outline-none transition focus:border-[#15633a] focus:ring-2 focus:ring-[#15633a]/10";
const navyBtn = "inline-flex h-[30px] items-center gap-[5px] rounded-[7px] bg-[#15633a] px-[12px] text-[9.5px] font-semibold text-white transition hover:brightness-110 disabled:opacity-50";
const softBtn = "inline-flex h-[30px] items-center gap-[5px] rounded-[7px] border border-[#e2e8f0] bg-white px-[10px] text-[9.5px] font-semibold text-[#475569] transition hover:border-[#15633a]/40 disabled:opacity-50";

type Draft = { id?: string; group: string; title: string; phrases: string; hi: string; en: string; level: number; enabled: boolean };

export default function EmotionsPanel() {
  const [groups, setGroups] = useState<EmotionGroup[] | null>(null);
  const [error, setError] = useState("");
  const [open, setOpen] = useState<Record<string, boolean>>({});
  // Pasting a document: its text, the preview read from it, saving
  const [pasting, setPasting] = useState(false);
  const [text, setText] = useState("");
  const [preview, setPreview] = useState<EmotionsPreview | null>(null);
  const [busy, setBusy] = useState(false);
  // One script being edited (or added by hand)
  const [draft, setDraft] = useState<Draft | null>(null);

  const load = useCallback(() => {
    emotionsApi
      .list()
      .then((r) => {
        setGroups(r.groups);
        setError("");
      })
      .catch((e: Error) => setError(e.message || "Couldn't load the emotions."));
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const closePaste = () => {
    setPasting(false);
    setText("");
    setPreview(null);
  };
  const readIt = async () => {
    setBusy(true);
    try {
      setPreview(await emotionsApi.importText(text, true));
    } catch (e) {
      toast((e as Error).message || "Couldn't read it", "error");
    } finally {
      setBusy(false);
    }
  };
  const saveIt = async () => {
    if (!preview) return;
    const exists = groups?.some((g) => g.group === preview.group);
    if (exists) {
      const ok = await Swal.fire({
        title: "Replace this group?",
        html: `<b>${preview.group}</b> is already saved. Its scripts are replaced with these ${preview.scripts.length}.`,
        icon: "question",
        showCancelButton: true,
        confirmButtonText: "Replace",
        confirmButtonColor: "#15633a",
      });
      if (!ok.isConfirmed) return;
    }
    setBusy(true);
    try {
      const r = await emotionsApi.importText(text, false, preview.group);
      toast(`${r.scripts} scripts saved`);
      closePaste();
      load();
    } catch (e) {
      toast((e as Error).message || "Couldn't save", "error");
    } finally {
      setBusy(false);
    }
  };

  const toggle = async (s: EmotionScript) => {
    try {
      await emotionsApi.update(s.id, { enabled: !s.enabled });
      load();
    } catch (e) {
      toast((e as Error).message || "Couldn't change it", "error");
    }
  };
  const remove = async (s: EmotionScript) => {
    const ok = await Swal.fire({ title: "Delete this script?", text: s.title, icon: "warning", showCancelButton: true, confirmButtonText: "Delete", confirmButtonColor: "#c62828" });
    if (!ok.isConfirmed) return;
    try {
      await emotionsApi.remove(s.id);
      toast("Script deleted");
      load();
    } catch (e) {
      toast((e as Error).message || "Couldn't delete it", "error");
    }
  };
  const removeGroup = async (g: EmotionGroup) => {
    const ok = await Swal.fire({
      title: "Delete the whole group?",
      html: `<b>${g.group}</b> and its ${g.scripts.length} scripts are deleted. This cannot be undone.`,
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: "Delete group",
      confirmButtonColor: "#c62828",
    });
    if (!ok.isConfirmed) return;
    try {
      await emotionsApi.removeGroup(g.group);
      toast("Group deleted");
      load();
    } catch (e) {
      toast((e as Error).message || "Couldn't delete it", "error");
    }
  };
  const saveDraft = async () => {
    if (!draft) return;
    setBusy(true);
    try {
      const body = { group: draft.group, title: draft.title, phrases: draft.phrases, hi: draft.hi, en: draft.en, level: draft.level, enabled: draft.enabled };
      if (draft.id) await emotionsApi.update(draft.id, body);
      else await emotionsApi.create(body);
      toast("Saved");
      setDraft(null);
      load();
    } catch (e) {
      toast((e as Error).message || "Couldn't save", "error");
    } finally {
      setBusy(false);
    }
  };

  const total = groups?.reduce((n, g) => n + g.scripts.length, 0) ?? 0;

  return (
    <div className="space-y-[12px]">
      {/* What this is */}
      <div className="rounded-[12px] border border-[#e2e8f0] bg-white p-[14px]" style={{ boxShadow: "rgba(0, 0, 0, 0.02) 0px 1px 3px 0px, rgba(27, 31, 35, 0.08) 0px 0px 0px 1px" }}>
        <div className="flex flex-wrap items-start justify-between gap-[10px]">
          <div className="flex items-start gap-[8px]">
            <span className="grid h-[28px] w-[28px] shrink-0 place-items-center rounded-[8px] bg-[#fdf2f8] text-[#db2777]">
              <HeartHandshake className="h-[15px] w-[15px]" />
            </span>
            <div>
              <p className="text-[11.5px] font-bold text-[#15633a]">Emotions · {total} scripts</p>
              <p className="max-w-[640px] text-[9px] leading-[1.5] text-[#64748b]">
                The team&apos;s scripts for feelings (stress, sadness, a loss, loneliness, “जीने का मन नहीं करता”…). Paste a document as it is: each numbered
                part with its “Hindi |” and “English |” lines becomes a script. Organic Mitra gets only the one or two closest to what the visitor says, with that
                reply — in the chat, the website call and phone calls.
              </p>
              <p className="mt-[4px] inline-flex items-center gap-[4px] text-[8.5px] font-semibold text-[#15803d]">
                <Zap className="h-[11px] w-[11px]" /> Her replies stay as fast: the scripts aren&apos;t added to her rules.
              </p>
            </div>
          </div>
          <div className="flex gap-[6px]">
            <button type="button" onClick={() => setPasting(true)} className={navyBtn}>
              <ClipboardPaste className="h-[12px] w-[12px]" /> Paste a document
            </button>
            <button
              type="button"
              onClick={() => setDraft({ group: groups?.[0]?.group || "My emotions", title: "", phrases: "", hi: "", en: "", level: 1, enabled: true })}
              className={softBtn}
            >
              <Plus className="h-[12px] w-[12px]" /> Add a script
            </button>
          </div>
        </div>
      </div>

      {/* The groups */}
      {error ? (
        <p className="rounded-[10px] border border-[#fecaca] bg-[#fef2f2] p-[12px] text-[10px] font-semibold text-[#b91c1c]">{error}</p>
      ) : !groups ? (
        <p className="flex items-center gap-2 p-[12px] text-[10px] text-[#64748b]">
          <Loader2 className="h-[13px] w-[13px] animate-spin" /> Loading…
        </p>
      ) : groups.length === 0 ? (
        <div className="rounded-[12px] border border-dashed border-[#cbd5e1] p-[22px] text-center">
          <p className="text-[10.5px] font-semibold text-[#15633a]">No emotions yet</p>
          <p className="mt-[2px] text-[9px] text-[#64748b]">Paste the team&apos;s first document (e.g. “Emotional Support &amp; Mental Distress Handling”).</p>
        </div>
      ) : (
        groups.map((g) => {
          const shown = open[g.group] ?? true;
          return (
            <div key={g.group} className="overflow-hidden rounded-[12px] border border-[#e2e8f0] bg-white">
              <div className="flex flex-wrap items-center justify-between gap-[8px] border-b border-[#eef2f7] bg-[#f8fafc] px-[12px] py-[8px]">
                <button type="button" onClick={() => setOpen((o) => ({ ...o, [g.group]: !shown }))} className="flex items-center gap-[6px] text-left">
                  {shown ? <ChevronDown className="h-[13px] w-[13px] text-[#64748b]" /> : <ChevronRight className="h-[13px] w-[13px] text-[#64748b]" />}
                  <span className="text-[10.5px] font-bold text-[#15633a]">{g.group}</span>
                  <span className="rounded-full bg-[#2f8a4c] px-[6px] text-[8px] font-bold text-white">{g.scripts.length}</span>
                </button>
                <button type="button" onClick={() => removeGroup(g)} className="inline-flex items-center gap-[4px] text-[8.5px] font-semibold text-[#b91c1c] hover:underline">
                  <Trash2 className="h-[11px] w-[11px]" /> Delete group
                </button>
              </div>
              {shown && (
                <>
                  {g.guide && (
                    <details className="border-b border-[#eef2f7] px-[12px] py-[6px]">
                      <summary className="cursor-pointer text-[9px] font-semibold text-[#475569]">The team&apos;s guidance for this group (levels, what not to say…)</summary>
                      <pre className="mt-[6px] max-h-[220px] overflow-y-auto whitespace-pre-wrap font-sans text-[9px] leading-[1.5] text-[#475569]">{g.guide}</pre>
                    </details>
                  )}
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[820px] border-collapse text-left">
                      <thead>
                        <tr className="bg-[#15633a]">
                          {["No", "When they say", "Level", "Hindi", "English", "On", ""].map((h) => (
                            <th key={h} className="px-[10px] py-[6px] text-[7.5px] font-bold uppercase tracking-wide text-white">
                              {h}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#f0f0ec]">
                        {g.scripts.map((s) => (
                          <tr key={s.id} className={s.enabled ? "" : "bg-[#fafafa] opacity-60"}>
                            <td className="px-[10px] py-[7px] text-[8.5px] font-semibold text-[#64748b]">{s.no || "—"}</td>
                            <td className="px-[10px] py-[7px] text-[9px] font-semibold text-[#0f172a]">
                              {s.title}
                              {s.phrases.length > 0 && <span className="block text-[7.5px] font-normal text-[#64748b]">also: {s.phrases.join(", ")}</span>}
                            </td>
                            <td className="px-[10px] py-[7px]">
                              <Level level={s.level} />
                            </td>
                            <td className="max-w-[230px] px-[10px] py-[7px] text-[8.5px] text-[#334155]" title={s.hi}>
                              <span className="line-clamp-2">{s.hi || "—"}</span>
                            </td>
                            <td className="max-w-[230px] px-[10px] py-[7px] text-[8.5px] text-[#334155]" title={s.en}>
                              <span className="line-clamp-2">{s.en || "—"}</span>
                            </td>
                            <td className="px-[10px] py-[7px]">
                              <button
                                type="button"
                                role="switch"
                                aria-checked={s.enabled}
                                onClick={() => toggle(s)}
                                className={`relative h-[16px] w-[28px] rounded-full transition ${s.enabled ? "bg-[#16a34a]" : "bg-[#ef4444]"}`}
                              >
                                <span className={`absolute top-[2px] h-[12px] w-[12px] rounded-full bg-white transition ${s.enabled ? "left-[14px]" : "left-[2px]"}`} />
                              </button>
                            </td>
                            <td className="whitespace-nowrap px-[10px] py-[7px] text-right">
                              <button
                                type="button"
                                aria-label="Edit"
                                onClick={() => setDraft({ id: s.id, group: g.group, title: s.title, phrases: s.phrases.join("\n"), hi: s.hi, en: s.en, level: s.level, enabled: s.enabled })}
                                className="mr-[4px] inline-grid h-[24px] w-[24px] place-items-center rounded-[6px] border border-[#bfdbfe] bg-[#eff6ff] text-[#1d4ed8]"
                              >
                                <Pencil className="h-[11px] w-[11px]" />
                              </button>
                              <button
                                type="button"
                                aria-label="Delete"
                                onClick={() => remove(s)}
                                className="inline-grid h-[24px] w-[24px] place-items-center rounded-[6px] border border-[#fecaca] bg-[#fef2f2] text-[#b91c1c]"
                              >
                                <Trash2 className="h-[11px] w-[11px]" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>
          );
        })
      )}

      {/* Paste a document: read, previewed, saved */}
      {pasting && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-[16px]" onClick={closePaste}>
          <div className="max-h-[92vh] w-full max-w-[860px] overflow-y-auto rounded-[12px] bg-white shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-[#e2e8f0] px-[16px] py-[10px]">
              <p className="flex items-center gap-[6px] text-[12px] font-bold text-[#15633a]">
                <ClipboardPaste className="h-[14px] w-[14px] text-[#2f8a4c]" /> Paste a document
              </p>
              <button type="button" onClick={closePaste} aria-label="Close" className="rounded-[6px] p-[4px] text-[#64748b] hover:bg-[#f1f5f9]">
                <X className="h-[14px] w-[14px]" />
              </button>
            </div>
            <div className="space-y-[10px] p-[16px]">
              {!preview ? (
                <>
                  <p className="text-[9px] text-[#64748b]">
                    Copy the whole Word file (Ctrl+A, Ctrl+C) and paste it here. The first line is the group&apos;s name; each numbered part with “Hindi |” and
                    “English |” lines becomes a script; the rest (levels, what to avoid, the team&apos;s rules) is kept as the group&apos;s guidance.
                  </p>
                  <textarea value={text} onChange={(e) => setText(e.target.value)} rows={16} placeholder={"Emotional Support & Mental Distress Handling\n01  मैं बहुत परेशान हूँ\nHindi | {name} जी, क्या हुआ? …\nEnglish | {name} Ji, …"} className={`${field} font-mono`} />
                  <div className="flex justify-end gap-[6px]">
                    <button type="button" onClick={closePaste} className={softBtn}>
                      Cancel
                    </button>
                    <button type="button" disabled={busy || text.trim().length < 20} onClick={readIt} className={navyBtn}>
                      {busy && <Loader2 className="h-[12px] w-[12px] animate-spin" />} Read it
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <label className="block text-[9px] font-semibold text-[#475569]">
                    Group name
                    <input value={preview.group} onChange={(e) => setPreview({ ...preview, group: e.target.value })} className={`${field} mt-[3px]`} />
                  </label>
                  <p className="text-[9.5px] font-semibold text-[#15803d]">{preview.scripts.length} scripts found — check them, then save.</p>
                  <div className="max-h-[360px] space-y-[6px] overflow-y-auto">
                    {preview.scripts.map((s, i) => (
                      <div key={i} className="rounded-[8px] border border-[#e2e8f0] p-[8px]">
                        <p className="flex flex-wrap items-center gap-[6px] text-[9.5px] font-bold text-[#15633a]">
                          {s.no} · {s.title} <Level level={s.level} />
                        </p>
                        {s.hi && <p className="mt-[2px] text-[8.5px] text-[#334155]">Hindi: {s.hi}</p>}
                        {s.en && <p className="text-[8.5px] text-[#334155]">English: {s.en}</p>}
                      </div>
                    ))}
                  </div>
                  {preview.guide && (
                    <details>
                      <summary className="cursor-pointer text-[9px] font-semibold text-[#475569]">Kept as the group&apos;s guidance</summary>
                      <pre className="mt-[4px] max-h-[160px] overflow-y-auto whitespace-pre-wrap font-sans text-[8.5px] text-[#475569]">{preview.guide}</pre>
                    </details>
                  )}
                  <div className="flex justify-end gap-[6px]">
                    <button type="button" onClick={() => setPreview(null)} className={softBtn}>
                      Back
                    </button>
                    <button type="button" disabled={busy || !preview.group.trim()} onClick={saveIt} className={navyBtn}>
                      {busy && <Loader2 className="h-[12px] w-[12px] animate-spin" />} Save {preview.scripts.length} scripts
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* One script */}
      {draft && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-[16px]" onClick={() => setDraft(null)}>
          <div className="max-h-[92vh] w-full max-w-[620px] overflow-y-auto rounded-[12px] bg-white shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-[#e2e8f0] px-[16px] py-[10px]">
              <p className="text-[12px] font-bold text-[#15633a]">{draft.id ? "Edit script" : "Add a script"}</p>
              <button type="button" onClick={() => setDraft(null)} aria-label="Close" className="rounded-[6px] p-[4px] text-[#64748b] hover:bg-[#f1f5f9]">
                <X className="h-[14px] w-[14px]" />
              </button>
            </div>
            <div className="space-y-[9px] p-[16px]">
              {!draft.id && (
                <label className="block text-[9px] font-semibold text-[#475569]">
                  Group
                  <input value={draft.group} onChange={(e) => setDraft({ ...draft, group: e.target.value })} className={`${field} mt-[3px]`} />
                </label>
              )}
              <label className="block text-[9px] font-semibold text-[#475569]">
                When they say (the situation)
                <input value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} placeholder="मैं बहुत परेशान हूँ" className={`${field} mt-[3px]`} />
              </label>
              <label className="block text-[9px] font-semibold text-[#475569]">
                Other ways people say it (one per line, optional)
                <textarea
                  value={draft.phrases}
                  onChange={(e) => setDraft({ ...draft, phrases: e.target.value })}
                  rows={3}
                  placeholder={"bahut tension hai\nmann nahi lag raha"}
                  className={`${field} mt-[3px]`}
                />
              </label>
              <label className="block text-[9px] font-semibold text-[#475569]">
                Hindi ({"{name}"} becomes their name)
                <textarea value={draft.hi} onChange={(e) => setDraft({ ...draft, hi: e.target.value })} rows={3} className={`${field} mt-[3px]`} />
              </label>
              <label className="block text-[9px] font-semibold text-[#475569]">
                English
                <textarea value={draft.en} onChange={(e) => setDraft({ ...draft, en: e.target.value })} rows={3} className={`${field} mt-[3px]`} />
              </label>
              <label className="block text-[9px] font-semibold text-[#475569]">
                Level
                <select value={draft.level} onChange={(e) => setDraft({ ...draft, level: Number(e.target.value) })} className={`${field} mt-[3px]`}>
                  {[1, 2, 3, 4].map((l) => (
                    <option key={l} value={l}>
                      {l} · {LEVELS[l].label}
                    </option>
                  ))}
                </select>
              </label>
              <div className="flex justify-end gap-[6px] pt-[4px]">
                <button type="button" onClick={() => setDraft(null)} className={softBtn}>
                  Cancel
                </button>
                <button type="button" disabled={busy || !draft.title.trim() || (!draft.hi.trim() && !draft.en.trim())} onClick={saveDraft} className={navyBtn}>
                  {busy && <Loader2 className="h-[12px] w-[12px] animate-spin" />} Save
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
