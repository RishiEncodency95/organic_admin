"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Download, FileSpreadsheet, Loader2, Rocket, Save, Upload } from "lucide-react";
import Modal from "@/components/ui/Modal";
import { BADGE, badge, mutedText, outlineBtn, primaryBtn, rowText } from "@/components/chatbot/chatbotTheme";
import { AgentSelect, FormField, Notice, NumberSelect, errorText, inputCls, phone, selectCls, textareaCls, toast, useCallChoices } from "@/components/calling/callingUi";
import { callingApi, type BulkOverview, type CampaignView } from "@/lib/callingApi";
import { etaFor, minutesText } from "@/components/calling/bulkUi";
import { readSheet, type Sheet } from "@/lib/sheetReader";

/*
 * Bulk Calling → New list: upload an Excel / CSV of people → choose its columns → the agent, number and calling hours →
 * review and create (start now, or later).
 */

const STEPS = ["Upload contacts", "Columns", "Agent & schedule", "Review"];
const MAX = 5000;

/** An Indian mobile as its 10 digits, or "" */
const tenDigits = (raw: string) =>
  String(raw || "")
    .replace(/\D/g, "")
    .match(/^(?:91|0)?([6-9]\d{9})$/)?.[1] || "";

const guess = (header: string[], test: RegExp) => header.findIndex((h) => test.test(h));

const SAMPLE = "Name,Mobile,Notes\nRahul Sharma,9876543210,Asked about a stall for organic spices\nPriya Verma,+91 98765 43211,Buyer registration enquiry\n";

export default function NewCampaignModal({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (c: CampaignView) => void }) {
  const [step, setStep] = useState(0);
  const [fileName, setFileName] = useState("");
  const [rows, setRows] = useState<Sheet>([]);
  const [hasHeader, setHasHeader] = useState(true);
  const [cols, setCols] = useState<{ phone: number; name: number; notes: number }>({ phone: 0, name: -1, notes: -1 });
  const [name, setName] = useState("");
  const [agentId, setAgentId] = useState("");
  const [numberId, setNumberId] = useState("");
  const [purpose, setPurpose] = useState("");
  const [windowStart, setWindowStart] = useState("10:00");
  const [windowEnd, setWindowEnd] = useState("19:00");
  const [maxParallel, setMaxParallel] = useState(2);
  // How many at once without Organic Mitra slowing down, and how long a call takes so far (for the estimate)
  const [capacity, setCapacity] = useState<Pick<BulkOverview, "capacity" | "totals"> | null>(null);
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    callingApi.bulk
      .overview()
      .then((d) => !cancelled && setCapacity({ capacity: d.capacity, totals: d.totals }))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [open]);
  const [retries, setRetries] = useState(1);
  const [retryGapMinutes, setRetryGapMinutes] = useState(60);
  const [consent, setConsent] = useState(false);
  const [reading, setReading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const fileInput = useRef<HTMLInputElement | null>(null);
  const choices = useCallChoices(open);

  const reset = () => {
    setStep(0);
    setFileName("");
    setRows([]);
    setHasHeader(true);
    setCols({ phone: 0, name: -1, notes: -1 });
    setName("");
    setPurpose("");
    setConsent(false);
    setError("");
  };
  const close = () => {
    reset();
    onClose();
  };

  const header = hasHeader ? rows[0] || [] : [];
  const body = hasHeader ? rows.slice(1) : rows;
  const width = Math.max(0, ...rows.map((r) => r.length));
  const columnName = (i: number) => (hasHeader && header[i] ? header[i] : `Column ${String.fromCharCode(65 + (i % 26))}`);

  // The people in the list as they will be sent: valid 10-digit mobiles, each once
  const seen = new Set<string>();
  let invalid = 0;
  let duplicates = 0;
  const contacts: { name: string; phone: string; notes: string }[] = [];
  for (const r of body) {
    const p = tenDigits(r[cols.phone] || "");
    if (!p) {
      invalid++;
      continue;
    }
    if (seen.has(p)) {
      duplicates++;
      continue;
    }
    seen.add(p);
    contacts.push({ name: cols.name >= 0 ? r[cols.name] || "" : "", phone: p, notes: cols.notes >= 0 ? r[cols.notes] || "" : "" });
  }
  const tooMany = contacts.length > MAX;

  const pick = async (file: File | undefined) => {
    if (!file) return;
    setReading(true);
    setError("");
    try {
      const sheet = await readSheet(file);
      if (!sheet.length) throw new Error("The file has no rows");
      const first = sheet[0].map((c) => c.toLowerCase());
      const looksLikeHeader = !first.some((c) => tenDigits(c));
      const phoneCol = looksLikeHeader ? guess(first, /mobile|phone|number|contact|whatsapp|मोबाइल|फ़ोन|फोन|नंबर/) : -1;
      // No header naming it: the column whose cells are mostly mobile numbers
      const byValues = (() => {
        const sample = sheet.slice(looksLikeHeader ? 1 : 0, 50);
        let best = 0;
        let bestCount = -1;
        for (let i = 0; i < Math.max(...sheet.map((r) => r.length)); i++) {
          const count = sample.filter((r) => tenDigits(r[i] || "")).length;
          if (count > bestCount) {
            best = i;
            bestCount = count;
          }
        }
        return best;
      })();
      setRows(sheet);
      setHasHeader(looksLikeHeader);
      setCols({
        phone: phoneCol >= 0 ? phoneCol : byValues,
        name: looksLikeHeader ? guess(first, /name|नाम/) : -1,
        notes: looksLikeHeader ? guess(first, /note|remark|comment|need|city|enquiry|purpose|टिप्पणी/) : -1,
      });
      setFileName(file.name);
      if (!name) setName(file.name.replace(/\.[^.]+$/, "").slice(0, 80));
      setStep(1);
    } catch (e) {
      setError(errorText(e, "The file couldn't be read"));
    } finally {
      setReading(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  };

  const sample = () => {
    const url = URL.createObjectURL(new Blob([`﻿${SAMPLE}`], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "bulk-calling-sample.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 3000);
  };

  const create = async (start: boolean) => {
    setBusy(true);
    setError("");
    try {
      const res = await callingApi.campaigns.create({
        name: name.trim(),
        agentId: agentId || undefined,
        numberId: numberId || undefined,
        purpose: purpose.trim() || undefined,
        windowStart,
        windowEnd,
        maxParallel,
        retries,
        retryGapMinutes,
        contacts,
      });
      let campaign = res.campaign;
      if (start) campaign = (await callingApi.campaigns.action(res.campaign._id, "start")).campaign;
      toast("success", `${res.added} number${res.added === 1 ? "" : "s"} added${start ? " — calling starts within its hours" : ""}`);
      onCreated(campaign);
      close();
    } catch (e) {
      setError(errorText(e, "The list couldn't be created"));
    } finally {
      setBusy(false);
    }
  };

  const fromNumber = (choices?.numbers || []).find((n) => n._id === numberId);
  const windowOk = windowStart < windowEnd;
  const outsideTrai = windowStart < "09:00" || windowEnd > "21:00";
  const canNext = step === 0 ? rows.length > 0 : step === 1 ? contacts.length > 0 && !tooMany : step === 2 ? Boolean(name.trim()) && windowOk && !outsideTrai : consent;

  return (
    <Modal
      isOpen={open}
      onClose={close}
      title="New calling list"
      size="lg"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-[8px]">
          <button type="button" onClick={step ? () => setStep(step - 1) : close} className={outlineBtn}>
            {step ? <ArrowLeft className="h-[12px] w-[12px]" /> : null} {step ? "Back" : "Cancel"}
          </button>
          {step < 3 ? (
            <button type="button" onClick={() => setStep(step + 1)} disabled={!canNext} className={primaryBtn}>
              Next <ArrowRight className="h-[12px] w-[12px]" />
            </button>
          ) : (
            <div className="flex gap-[8px]">
              <button type="button" onClick={() => create(false)} disabled={!canNext || busy} className={outlineBtn}>
                <Save className="h-[12px] w-[12px]" /> Save, start later
              </button>
              <button type="button" onClick={() => create(true)} disabled={!canNext || busy} className={primaryBtn}>
                {busy ? <Loader2 className="h-[12px] w-[12px] animate-spin" /> : <Rocket className="h-[12px] w-[12px]" />} Create &amp; start
              </button>
            </div>
          )}
        </div>
      }
    >
      <div className="space-y-[12px]">
        <ol className="flex flex-wrap items-center gap-[6px]">
          {STEPS.map((s, i) => (
            <li key={s} className={`${badge} ${i === step ? BADGE.navy : i < step ? BADGE.green : BADGE.grey}`}>
              {i + 1}. {s}
            </li>
          ))}
        </ol>

        {step === 0 && (
          <div className="space-y-[10px]">
            <input ref={fileInput} type="file" accept=".xlsx,.csv,.txt" className="hidden" onChange={(e) => void pick(e.target.files?.[0])} />
            <button
              type="button"
              onClick={() => fileInput.current?.click()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                void pick(e.dataTransfer.files?.[0]);
              }}
              className="flex w-full flex-col items-center justify-center gap-[4px] rounded-[9px] border-2 border-dashed border-[#d7dde8] bg-[#fafbfd] px-[12px] py-[22px] text-center transition hover:border-[#166b40]/40"
            >
              {reading ? <Loader2 className="h-[22px] w-[22px] animate-spin text-[#166b40]" /> : <FileSpreadsheet className="h-[22px] w-[22px] text-[#23714a]" />}
              <span className={rowText}>{reading ? "Reading the file…" : fileName ? `${fileName} — choose another` : "Choose an Excel (.xlsx) or CSV file, or drop it here"}</span>
              <span className={mutedText}>One person per row: a mobile number column, and optionally name and notes. Up to {MAX.toLocaleString("en-IN")} numbers.</span>
            </button>
            <div className="flex flex-wrap items-center gap-[8px]">
              <button type="button" onClick={sample} className={outlineBtn}>
                <Download className="h-[12px] w-[12px]" /> Sample file
              </button>
              <span className={mutedText}>Excel: the first sheet is read. Old .xls files: save them as .xlsx first.</span>
            </div>
            <Notice tone="amber">
              Only call people who asked Bharat Organic Expo for help or are customers (TRAI rules) — never bought lists. Calls go out only within the list&apos;s calling hours (9 AM – 9 PM).
            </Notice>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-[10px]">
            <div className="grid gap-[10px] sm:grid-cols-3">
              {(
                [
                  ["phone", "Mobile number column", true],
                  ["name", "Name column", false],
                  ["notes", "Notes column (the agent reads it)", false],
                ] as const
              ).map(([key, label, required]) => (
                <FormField key={key} label={label} required={required}>
                  <select value={cols[key]} onChange={(e) => setCols((c) => ({ ...c, [key]: Number(e.target.value) }))} className={`${selectCls} h-[34px] w-full`}>
                    {!required && <option value={-1}>None</option>}
                    {Array.from({ length: width }, (_, i) => (
                      <option key={i} value={i}>
                        {columnName(i)}
                      </option>
                    ))}
                  </select>
                </FormField>
              ))}
            </div>
            <label className={`flex items-center gap-[6px] ${rowText}`}>
              <input type="checkbox" checked={hasHeader} onChange={(e) => setHasHeader(e.target.checked)} className="h-[13px] w-[13px] accent-[#15633a]" />
              The first row is a header (column names)
            </label>
            <div className="flex flex-wrap gap-[6px]">
              <span className={`${badge} ${BADGE.green}`}>{contacts.length} to call</span>
              {invalid > 0 && <span className={`${badge} ${BADGE.red}`}>{invalid} without a valid mobile (skipped)</span>}
              {duplicates > 0 && <span className={`${badge} ${BADGE.amber}`}>{duplicates} repeated (skipped)</span>}
            </div>
            {tooMany && <Notice tone="red">At most {MAX.toLocaleString("en-IN")} numbers in one list — split the file.</Notice>}
            <div className="max-h-[260px] overflow-auto rounded-[7px] border border-[#e2e8e4]">
              <table className="w-full text-left">
                <thead className="sticky top-0 bg-[#f8fafc]">
                  <tr>
                    <th className={`px-[8px] py-[5px] ${mutedText}`}>Mobile</th>
                    <th className={`px-[8px] py-[5px] ${mutedText}`}>Name</th>
                    <th className={`px-[8px] py-[5px] ${mutedText}`}>Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#f0f0ec]">
                  {contacts.slice(0, 12).map((c) => (
                    <tr key={c.phone}>
                      <td className={`whitespace-nowrap px-[8px] py-[4px] font-mono ${rowText}`}>{phone(c.phone)}</td>
                      <td className={`px-[8px] py-[4px] ${rowText}`}>{c.name || "—"}</td>
                      <td className={`max-w-[260px] truncate px-[8px] py-[4px] ${mutedText}`}>{c.notes || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {contacts.length > 12 && <p className={mutedText}>…and {contacts.length - 12} more.</p>}
          </div>
        )}

        {step === 2 && (
          <div className="space-y-[10px]">
            <FormField label="List name" required>
              <input value={name} onChange={(e) => setName(e.target.value)} placeholder="November website enquiries" className={inputCls} />
            </FormField>
            <div className="grid gap-[10px] sm:grid-cols-2">
              <FormField label="Agent">
                <AgentSelect agents={choices?.agents || []} value={agentId} onChange={setAgentId} />
              </FormField>
              <FormField label="Call from">
                <NumberSelect numbers={choices?.numbers || []} value={numberId} onChange={setNumberId} />
              </FormField>
            </div>
            <FormField label="Why the agent is calling (said after the greeting, in Hindi)" hint="Leave empty when the agent's own outgoing greeting already says it.">
              <textarea value={purpose} onChange={(e) => setPurpose(e.target.value)} rows={2} placeholder="आपने हमारी वेबसाइट पर जानकारी माँगी थी, उसी के लिए कॉल किया है।" className={textareaCls} />
            </FormField>
            <div className="grid gap-[10px] sm:grid-cols-4">
              <FormField label="Calls from (IST)">
                <input type="time" value={windowStart} min="09:00" max="21:00" onChange={(e) => setWindowStart(e.target.value)} className={inputCls} />
              </FormField>
              <FormField label="Until (IST)">
                <input type="time" value={windowEnd} min="09:00" max="21:00" onChange={(e) => setWindowEnd(e.target.value)} className={inputCls} />
              </FormField>
              <FormField
                label="Calls at a time"
                hint={
                  capacity
                    ? `Best: ${capacity.capacity.recommended} (${capacity.capacity.voice} speaks ${capacity.capacity.voiceAtOnce ?? capacity.capacity.recommended} at once) · ${contacts.length} people ≈ ${minutesText(
                        etaFor(contacts.length, maxParallel, capacity.totals.averageSeconds || 120, capacity.totals.calls ? capacity.totals.answered / capacity.totals.calls : 0.7)
                      )}${maxParallel > capacity.capacity.recommended ? " — more than the best: Organic Mitra may reply late" : ""}`
                    : undefined
                }
              >
                <select value={maxParallel} onChange={(e) => setMaxParallel(Number(e.target.value))} className={`${selectCls} h-[34px] w-full`}>
                  {[1, 2, 3, 4, 5, 6, 8, 10].map((n) => (
                    <option key={n} value={n}>
                      {n}
                      {capacity && n === capacity.capacity.recommended ? " (best)" : capacity && n > capacity.capacity.recommended ? " (may be slow)" : ""}
                    </option>
                  ))}
                </select>
              </FormField>
              <FormField label="Tries when unanswered">
                <select value={retries} onChange={(e) => setRetries(Number(e.target.value))} className={`${selectCls} h-[34px] w-full`}>
                  <option value={0}>Once only</option>
                  <option value={1}>1 more try</option>
                  <option value={2}>2 more tries</option>
                  <option value={3}>3 more tries</option>
                </select>
              </FormField>
            </div>
            {retries > 0 && (
              <FormField label="Try again after">
                <select value={retryGapMinutes} onChange={(e) => setRetryGapMinutes(Number(e.target.value))} className={`${selectCls} h-[34px] w-full sm:w-[220px]`}>
                  {[
                    [30, "30 minutes"],
                    [60, "1 hour"],
                    [120, "2 hours"],
                    [240, "4 hours"],
                    [1440, "Next day"],
                  ].map(([v, l]) => (
                    <option key={v} value={v}>
                      {l}
                    </option>
                  ))}
                </select>
              </FormField>
            )}
            {!windowOk && <Notice tone="red">The calling hours must start before they end.</Notice>}
            {outsideTrai && <Notice tone="red">Calls are allowed only between 9 AM and 9 PM.</Notice>}
          </div>
        )}

        {step === 3 && (
          <div className="space-y-[10px]">
            <div className="grid grid-cols-2 gap-[10px] rounded-[7px] border border-[#e2e8e4] bg-[#fafafa] p-[10px] sm:grid-cols-3">
              {[
                ["List", name],
                ["People to call", String(contacts.length)],
                ["File", fileName],
                ["Agent", (choices?.agents || []).find((a) => a._id === agentId)?.name || "Default agent"],
                ["Call from", fromNumber ? phone(fromNumber.number) : "Default caller number"],
                ["Calling hours", `${windowStart} – ${windowEnd} IST`],
                ["Calls at a time", String(maxParallel)],
                ["When unanswered", retries ? `${retries} more ${retries === 1 ? "try" : "tries"}, ${retryGapMinutes >= 60 ? `${retryGapMinutes / 60} h` : `${retryGapMinutes} min`} apart` : "Not tried again"],
              ].map(([l, v]) => (
                <div key={l} className="min-w-0">
                  <p className={mutedText}>{l}</p>
                  <p className={`truncate ${rowText}`}>{v}</p>
                </div>
              ))}
            </div>
            {purpose.trim() && (
              <div>
                <p className={mutedText}>Why the agent is calling</p>
                <p className={rowText}>{purpose}</p>
              </div>
            )}
            <label className={`flex items-start gap-[6px] ${rowText}`}>
              <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-[1px] h-[13px] w-[13px] accent-[#15633a]" />
              <span>These people asked Bharat Organic Expo for help or are our customers, and agreed to be called.</span>
            </label>
            <p className={mutedText}>
              Each call costs Plivo minutes and AI usage (speech, OpenAI, voice). Results — answered, no answer, busy, Organic Mitra&apos;s summary — are on the list&apos;s page and in its export.
            </p>
          </div>
        )}

        {error && <p className="text-[8.5px] font-semibold text-[#c62828]">{error}</p>}
        {step === 0 && rows.length > 0 && (
          <button type="button" onClick={() => setStep(1)} className={`${outlineBtn} w-fit`}>
            <Upload className="h-[12px] w-[12px]" /> Use {fileName}
          </button>
        )}
      </div>
    </Modal>
  );
}
