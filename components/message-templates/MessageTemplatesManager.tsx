"use client";

import { useCallback, useEffect, useState } from "react";
import Swal from "sweetalert2";
import { ChevronDown, Eye, Lightbulb, Mail, MessageCircle, Plus, RotateCcw, Save, Search, Send, Settings, ShieldAlert, Trash2, Upload, User, X } from "lucide-react";
import typography from "@/app/(dashboard)/pages/PagesTypography.module.css";
import {
  BADGE,
  PanelHeader,
  badge as themeBadge,
  navyBtn,
  outlineBtn,
  panel,
  primaryBtn,
  ringShadow,
} from "@/components/chatbot/chatbotTheme";
import { uploadApi } from "@/lib/uploadApi";
import { getBackendUrl } from "@/lib/api";
import RichTextEditor from "@/components/RichTextEditor";
import { FormatBar, InlineRich, toEditorHtml, WhatsAppFormatBar, formatWhatsAppHtml } from "./InlineRich";
import {
  messageTemplatesApi,
  type EmailPreview,
  type EmailTemplate,
  type MessageTemplate,
  type SampleTable,
  type NewTemplate,
  type RegistrationService,
  type WhatsAppPreview,
  type WhatsAppTemplate,
} from "@/lib/messageTemplatesApi";

/*
 * Email / WhatsApp template editor (Career Settings → Email Templates, and the Message Templates page). Left: the templates
 * with their on/off switch, and the variables of the selected one. Right: the editor (subject + message for a simple email,
 * every text block of a designed email, campaign + values for WhatsApp), Save / Preview / Reset, and Send Test.
 * The look follows Career Settings → Email Templates.
 */

type Channel = "email" | "whatsapp";

interface Draft {
  values: Record<string, string>;
  campaignName: string;
  recipient: string;
  params: string[];
}

const draftOf = (t: MessageTemplate): Draft =>
  t.channel === "email"
    ? { values: { ...t.values }, campaignName: "", recipient: "", params: [] }
    : {
        values: {
          ...(t.bodyDefault != null ? { body: t.body ?? "" } : {}),
          ...(t.opusBodyDefault != null ? { opusBody: t.opusBody ?? "" } : {}),
        },
        campaignName: t.campaignName,
        recipient: t.recipient,
        params: [...t.params],
      };

/** WhatsApp wording kept here: its values in the order they first appear are the AiSensy template's {{1}}, {{2}} … */
const valuesInOrder = (body: string) => [...new Set([...body.matchAll(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g)].map((m) => m[1]))];

/** The wording to submit to AiSensy / Meta: each named value becomes its number */
const forAiSensy = (body: string) => {
  const order = valuesInOrder(body);
  return body.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_m, name: string) => `{{${order.indexOf(name) + 1}}}`);
};

/** what is sent for a WhatsApp template: AiSensy wording or parameter order, plus Opus wording when editable */
const whatsappDraft = (t: WhatsAppTemplate, d: Draft) => ({
  campaignName: d.campaignName,
  ...(t.bodyDefault != null ? { body: d.values.body ?? "" } : { params: d.params }),
  ...(t.opusBodyDefault != null ? { opusBody: d.values.opusBody ?? "" } : {}),
});

type WhatsAppAudience = "user" | "admin";
type WhatsAppCategory = "All" | "Callback" | "Enquiry" | "Services" | "Chat Lead" | "Packages & Alerts" | "Calling & OTP";

const whatsappAudience = (t: WhatsAppTemplate): WhatsAppAudience =>
  t.recipientEditable || /-(team|admin|alert)$/.test(t.key) ? "admin" : "user";

const whatsappCategory = (t: WhatsAppTemplate): Exclude<WhatsAppCategory, "All"> => {
  const k = t.key.toLowerCase();
  if (k.includes("callback")) return "Callback";
  if (k.includes("contact") || k.includes("prebooking") || k.includes("enquiry")) return "Enquiry";
  if (k.includes("registration") || k.includes("service") || k.includes("volunteer") || k.includes("sewa")) return "Services";
  if (k.includes("chatbot.whatsapp-visitor") || k.includes("chatbot.whatsapp-admin")) return "Chat Lead";
  if (k.includes("package") || k.includes("offtopic") || k.includes("alert")) return "Packages & Alerts";
  return "Calling & OTP";
};

const whatsappCategories: WhatsAppCategory[] = ["All", "Callback", "Enquiry", "Services", "Chat Lead", "Packages & Alerts", "Calling & OTP"];

const sameDraft = (a: Draft, b: Draft) => JSON.stringify(a) === JSON.stringify(b);

const EMPTY_DRAFT: Draft = { values: {}, campaignName: "", recipient: "", params: [] };

/** templates per page of the list */
const PAGE_SIZE = 10;

/** the DOM id of a field of the editor (used to insert variables at its cursor) */
const fieldId = (channel: Channel, key: string) => `mt-${channel}-${key}`;

const errorText = (error: unknown) => (error instanceof Error && error.message ? error.message : "Something went wrong. Please try again.");

const Toggle = ({ checked, disabled, onClick, label }: { checked: boolean; disabled?: boolean; onClick?: () => void; label: string }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    disabled={disabled}
    onClick={onClick}
    className={`w-[24px] h-[14px] flex items-center rounded-full p-[2px] transition-colors duration-200 ease-in-out ${disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer"
      } ${checked ? "bg-[#148943]" : "bg-[#E1E6EC]"}`}
  >
    <span
      className={`bg-white w-[10px] h-[10px] rounded-full shadow-sm transform transition-transform duration-200 ease-in-out ${checked ? "translate-x-[10px]" : "translate-x-0"}`}
    />
  </button>
);

const Badge = ({ tone, children }: { tone: "amber" | "blue" | "slate" | "green" | "purple"; children: React.ReactNode }) => {
  const cls =
    tone === "amber"
      ? "bg-[#FEF3C7] text-[#92400E]"
      : tone === "blue"
        ? "bg-[#E8F1FF] text-[#2563EB]"
        : tone === "green"
          ? "bg-[#E8F5E9] text-[#148943]"
          : tone === "purple"
            ? "bg-[#F3E8FF] text-[#7C3AED]"
            : "bg-[#F1F5F9] text-[#475569]";
  return <span className={`rounded-[3px] px-[4px] py-[1px] text-[7px] font-bold uppercase tracking-[0.02em] ${cls}`}>{children}</span>;
};

export default function MessageTemplatesManager({
  channel,
  groups,
  title,
  description,
  showAll = false,
  hideHeader = false,
}: {
  channel: Channel;
  /** only these groups (e.g. ["Careers"]); all when not given */
  groups?: MessageTemplate["group"][];
  title: string;
  description: string;
  /** show all templates without pagination (useful in the WhatsApp DEV page) */
  showAll?: boolean;
  /** omit the inner banner header when wrapped inside a DEV page with its own PageHeader */
  hideHeader?: boolean;
}) {
  const [templates, setTemplates] = useState<MessageTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [selectedKey, setSelectedKey] = useState("");
  // the editor's changes to the selected template; none: the template's saved values
  const [edit, setEdit] = useState<{ key: string; draft: Draft } | null>(null);
  const [saving, setSaving] = useState(false);
  const [testTo, setTestTo] = useState("");
  const [testing, setTesting] = useState(false);
  const [preview, setPreview] = useState<{ email?: EmailPreview; whatsapp?: WhatsAppPreview } | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [activeField, setActiveField] = useState("");
  // WhatsApp filters: audience (all / user / admin), category, and search query
  const [audienceFilter, setAudienceFilter] = useState<"all" | WhatsAppAudience>("all");
  const [categoryFilter, setCategoryFilter] = useState<WhatsAppCategory>("All");
  const [searchQuery, setSearchQuery] = useState("");
  // Add New Template (email: the registration format only)
  const [creating, setCreating] = useState<(NewTemplate & { services: RegistrationService[]; saving: boolean; error: string }) | null>(null);
  const [uploading, setUploading] = useState("");

  const channelTemplates = templates.filter((t) => t.channel === channel && (!groups || groups.includes(t.group)));
  const visible = channelTemplates.filter((t) => {
    if (channel !== "whatsapp" || t.channel !== "whatsapp") return true;
    if (audienceFilter !== "all" && whatsappAudience(t) !== audienceFilter) return false;
    if (categoryFilter !== "All" && whatsappCategory(t) !== categoryFilter) return false;
    const q = searchQuery.trim().toLowerCase();
    if (q) {
      const hay = `${t.name} ${t.trigger} ${t.key} ${t.group} ${t.campaignName} ${t.recipient}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
  const effectivePageSize = showAll || channel === "whatsapp" ? Math.max(visible.length, PAGE_SIZE) : PAGE_SIZE;
  const [page, setPage] = useState(0);
  const pageCount = Math.max(1, Math.ceil(visible.length / effectivePageSize));
  const currentPage = Math.min(page, pageCount - 1);
  const pageRows = visible.slice(currentPage * effectivePageSize, (currentPage + 1) * effectivePageSize);
  // the chosen template, or the first one until a template is chosen
  const selected = visible.find((t) => t.key === selectedKey) ?? visible[0] ?? null;
  const draft = selected ? (edit && edit.key === selected.key ? edit.draft : draftOf(selected)) : EMPTY_DRAFT;
  const dirty = selected ? !sameDraft(draft, draftOf(selected)) : false;
  const setDraft = (change: (d: Draft) => Draft) => {
    if (selected) setEdit({ key: selected.key, draft: change(draft) });
  };

  const load = useCallback(async (fresh = false) => {
    try {
      setLoadError("");
      const list = await messageTemplatesApi.list(fresh);
      setTemplates(list);
      return list;
    } catch (error) {
      setLoadError(errorText(error));
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let live = true;
    messageTemplatesApi
      .list()
      .then((list) => live && setTemplates(list))
      .catch((error) => live && setLoadError(errorText(error)))
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, []);

  /** a saved / reset template: shown with its new values (the editor's changes to it are done) */
  const replaceTemplate = (next: MessageTemplate) => {
    setTemplates((list) => list.map((t) => (t.key === next.key ? next : t)));
    setEdit((e) => (e && e.key === next.key ? null : e));
  };

  const selectTemplate = async (key: string) => {
    if (key === selected?.key) return;
    if (dirty) {
      const answer = await Swal.fire({
        icon: "question",
        title: "Discard your changes?",
        text: `You have unsaved changes in "${selected?.name}".`,
        showCancelButton: true,
        confirmButtonText: "Discard",
        confirmButtonColor: "#DC2626",
      });
      if (!answer.isConfirmed) return;
    }
    if (!visible.some((t) => t.key === key)) return;
    setSelectedKey(key);
    setEdit(null);
    setActiveField("");
  };

  const toggleEnabled = async (t: MessageTemplate) => {
    if (t.required) return;
    if (t.enabled && t.live && t.editsLive) {
      const answer = await Swal.fire({
        icon: "warning",
        title: `Switch off "${t.name}"?`,
        text:
          t.channel === "email"
            ? "This email will stop being sent until you switch it on again."
            : "This WhatsApp message will stop being sent until you switch it on again.",
        showCancelButton: true,
        confirmButtonText: "Switch off",
        confirmButtonColor: "#DC2626",
      });
      if (!answer.isConfirmed) return;
    }
    try {
      replaceTemplate(await messageTemplatesApi.update(t.key, { enabled: !t.enabled }));
    } catch (error) {
      Swal.fire({ icon: "error", title: "Not saved", text: errorText(error), confirmButtonColor: "#148943" });
    }
  };

  const openCreate = async () => {
    setCreating({ name: "", audience: "visitor", servicePath: "", services: [], saving: false, error: "" });
    try {
      const services = await messageTemplatesApi.services();
      setCreating((c) => (c ? { ...c, services } : c));
    } catch (error) {
      setCreating((c) => (c ? { ...c, error: errorText(error) } : c));
    }
  };

  const submitCreate = async () => {
    if (!creating) return;
    setCreating({ ...creating, saving: true, error: "" });
    try {
      const created = await messageTemplatesApi.create({ name: creating.name.trim(), audience: creating.audience, servicePath: creating.servicePath });
      setTemplates((list) => {
        // shown right after New Visitor Registration / Registration Received, like the server lists it
        const at = list.findIndex((t) => t.key === "website.contact-team");
        const next = [...list];
        next.splice(at < 0 ? next.length : at, 0, created);
        return next;
      });
      setSelectedKey(created.key);
      setPage(0);
      setEdit(null);
      setCreating(null);
    } catch (error) {
      setCreating((c) => (c ? { ...c, saving: false, error: errorText(error) } : c));
    }
  };

  const removeTemplate = async (t: MessageTemplate) => {
    const answer = await Swal.fire({
      icon: "warning",
      title: `Delete "${t.name}"?`,
      text: "Registrations for this service go back to New Visitor Registration / Registration Received.",
      showCancelButton: true,
      confirmButtonText: "Delete",
      confirmButtonColor: "#DC2626",
    });
    if (!answer.isConfirmed) return;
    try {
      await messageTemplatesApi.remove(t.key);
      setTemplates((list) => list.filter((x) => x.key !== t.key));
      if (selected?.key === t.key) {
        setSelectedKey("");
        setEdit(null);
      }
    } catch (error) {
      Swal.fire({ icon: "error", title: "Not deleted", text: errorText(error), confirmButtonColor: "#148943" });
    }
  };

  const uploadPhoto = async (key: string, file: File | undefined) => {
    if (!file) return;
    setUploading(key);
    try {
      const { url } = await uploadApi.file(file, "bharat-organic-expo/email-templates");
      setValue(key, url);
    } catch (error) {
      Swal.fire({ icon: "error", title: "Upload failed", text: errorText(error), confirmButtonColor: "#148943" });
    } finally {
      setUploading("");
    }
  };

  // ── editing ──
  const setValue = (key: string, value: string) => setDraft((d) => ({ ...d, values: { ...d.values, [key]: value } }));

  /** inserts at the cursor of the field last focused (the message / first field when none) */
  /** inserts a variable where the cursor is: in the rich text field being edited, or in the active wording textarea */
  const insertAtCursor = (insert: string) => {
    if (!selected || (selected.channel !== "email" && !selected.bodyDefault && !selected.opusBodyDefault)) return;
    const focused = document.activeElement as HTMLElement | null;
    if (focused?.isContentEditable) {
      document.execCommand("insertText", false, insert);
      return;
    }
    const defaultWaField = selected.channel === "whatsapp" && (selected.opusBodyDefault && (!selected.bodyDefault || selected.sendsVia === "opus")) ? "opusBody" : "body";
    const key = activeField || (selected.channel === "email" ? "subject" : defaultWaField);
    const el = document.getElementById(fieldId(channel, key));
    if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement)) return;
    const current = draft.values[key] ?? "";
    const start = el.selectionStart ?? current.length;
    const end = el.selectionEnd ?? current.length;
    setValue(key, current.slice(0, start) + insert + current.slice(end));
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + insert.length, start + insert.length);
    });
  };

  const save = async () => {
    if (!selected) return;
    setSaving(true);
    try {
      const update =
        selected.channel === "email"
          ? { values: draft.values }
          : { ...whatsappDraft(selected, draft), ...(selected.recipientEditable ? { recipient: draft.recipient } : {}) };
      replaceTemplate(await messageTemplatesApi.update(selected.key, update));
      Swal.fire({
        icon: "success",
        title: "Template saved",
        text: !selected.live
          ? "Saved. Nothing sends this template yet."
          : selected.editsLive
            ? "The next message uses this wording."
            : "Saved. The email is still sent with its built-in wording until the sender is connected to this template.",
        timer: 1800,
        showConfirmButton: false,
      });
    } catch (error) {
      Swal.fire({ icon: "error", title: "Not saved", text: errorText(error), confirmButtonColor: "#148943" });
    } finally {
      setSaving(false);
    }
  };

  const reset = async () => {
    if (!selected) return;
    const answer = await Swal.fire({
      icon: "warning",
      title: "Reset to the default wording?",
      text: "Your saved changes to this template are removed and it goes back to the original message.",
      showCancelButton: true,
      confirmButtonText: "Reset",
      confirmButtonColor: "#DC2626",
    });
    if (!answer.isConfirmed) return;
    try {
      replaceTemplate(await messageTemplatesApi.reset(selected.key));
    } catch (error) {
      Swal.fire({ icon: "error", title: "Not reset", text: errorText(error), confirmButtonColor: "#148943" });
    }
  };

  const openPreview = async () => {
    if (!selected) return;
    setPreviewing(true);
    try {
      setPreview(
        selected.channel === "email"
          ? { email: await messageTemplatesApi.previewEmail(selected.key, draft.values) }
          : { whatsapp: await messageTemplatesApi.previewWhatsApp(selected.key, { params: draft.params, ...whatsappDraft(selected, draft) }) },
      );
    } catch (error) {
      Swal.fire({ icon: "error", title: "Preview failed", text: errorText(error), confirmButtonColor: "#148943" });
    } finally {
      setPreviewing(false);
    }
  };

  const sendTest = async () => {
    if (!selected) return;
    const to = testTo.trim();
    const digits = to.replace(/\D/g, "").length;
    const valid = selected.channel === "email" ? /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(to) : digits >= 10 && digits <= 13;
    if (!valid) {
      Swal.fire({ icon: "warning", title: selected.channel === "email" ? "Enter an email address" : "Enter a WhatsApp number", confirmButtonColor: "#148943" });
      return;
    }
    setTesting(true);
    try {
      await messageTemplatesApi.sendTest(
        selected.key,
        to,
        selected.channel === "email" ? { values: draft.values } : whatsappDraft(selected, draft),
      );
      Swal.fire({ icon: "success", title: "Test sent", text: `"${selected.name}" was sent to ${to} with sample data.`, confirmButtonColor: "#148943" });
    } catch (error) {
      Swal.fire({ icon: "error", title: "Test not sent", text: errorText(error), confirmButtonColor: "#148943" });
    } finally {
      setTesting(false);
    }
  };

  // ── rendering ──
  const inputCls =
    "min-h-[34px] w-full rounded-[6px] border border-[#e2e8e4] bg-white px-[10px] py-[7px] text-[9px] font-medium text-[#1e293b] outline-none transition placeholder:text-[#94a3b8] focus:border-[#166b40]/40 focus:ring-2 focus:ring-[#166b40]/10";
  const areaCls =
    "w-full rounded-[6px] border border-[#e2e8e4] bg-white p-[12px] text-[9px] font-medium leading-[1.6] text-[#1e293b] outline-none transition placeholder:text-[#94a3b8] focus:border-[#166b40]/40 focus:ring-2 focus:ring-[#166b40]/10";
  const labelCls = "mb-[5px] block text-[8.5px] font-bold text-[#15633a]";
  const fieldProps = (key: string) => ({
    id: fieldId(channel, key),
    // template wording, never the admin's own details: keep browser / password-manager autofill out
    name: `mt-${channel}-${key}`,
    autoComplete: "off",
    "data-lpignore": "true",
    "data-1p-ignore": "true",
    "data-form-type": "other",
    value: draft.values[key] ?? "",
    onFocus: () => setActiveField(key),
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setValue(key, e.target.value),
  });

  const tips =
    channel === "email"
      ? [
        "Use variables like {{candidate_name}}",
        "**text** makes text bold; a new line is a line break",
        "Preview before saving; test with your own address",
        "Reset brings back the original wording",
      ]
      : [
        "Opus Plain Text sends immediately whenever Opus is active",
        "AiSensy Campaign & {{1}}, {{2}} fill Meta-approved templates",
        "To User vs To Admin shows exactly who receives each message",
        "Save or Preview, then Send Test to your own WhatsApp number",
      ];

  const editor = () => {
    if (!selected) return null;
    if (selected.channel === "whatsapp") return whatsappEditor(selected);
    return selected.layout === "simple" ? simpleEditor(selected) : designedEditor(selected);
  };

  /** a rich text field: formatting (bold, italic, underline, colour, lists, links) is kept; the original wording is plain text */
  const richField = (key: string, minHeight = "56px") => (
    <div id={fieldId(channel, key)} onFocusCapture={() => setActiveField(key)} className="[&_.border-2]:border [&_.border-2]:rounded-[4px] text-[11px]">
      <RichTextEditor
        value={toEditorHtml(draft.values[key] ?? "")}
        onChange={(html) => setValue(key, html)}
        placeholder="Leave empty to use the original text"
        minHeight={minHeight}
      />
    </div>
  );

  function simpleEditor(t: EmailTemplate) {
    return (
      <>
        <div className="flex items-center gap-[8px] mb-[8px]">
          <label htmlFor={fieldId(channel, "subject")} className="text-[9px] font-bold text-[#124f2f] w-[80px]">
            Subject <span className="text-red-500">*</span>
          </label>
          <input type="text" className={`flex-1 ${inputCls}`} {...fieldProps("subject")} />
        </div>
        <div aria-label={`${t.name} message`}>{richField("body", "240px")}</div>
      </>
    );
  }

  /** buttons, links and recipients: edited at the bottom, below the message */
  const isBottomField = (f: EmailTemplate["fields"][number]) => f.type === "emails" || /button|link/i.test(f.key);
  /** the field's original wording without formatting, shown while it is empty */
  const plainDefault = (f: EmailTemplate["fields"][number]) => f.default.replace(/\*\*/g, "").replace(/\s*\n\s*/g, " ");
  const changed = (f: EmailTemplate["fields"][number]) =>
    (draft.values[f.key] ?? "") !== f.default && <span className="ml-[4px] normal-case tracking-normal font-semibold text-[#2563EB]">• changed</span>;

  function designedEditor(t: EmailTemplate) {
    // one message, top to bottom as the email shows it (the subject has its own row above); the photo and the details table
    // where they appear; buttons, links and recipients at the bottom
    const fields = t.fields.filter((f) => f.key !== "subject");
    // the details table's labels are edited in the table (rows as the email builds them), shown where the first label is
    const isLabel = (f: EmailTemplate["fields"][number]) => Boolean(t.sampleTable) && /^label[A-Z]/.test(f.key);
    const firstLabel = fields.find(isLabel);
    const body = fields.filter((f) => !isBottomField(f) && (!isLabel(f) || f === firstLabel));
    const bottom = fields.filter(isBottomField);
    return (
      <div className="flex-1 space-y-[8px]">
        {!t.editsLive && (
          <p className="rounded-[4px] border border-[#FDE68A] bg-[#FFFBEB] px-[8px] py-[5px] text-[8px] font-semibold leading-[1.4] text-[#92400E]">
            Sent today with its built-in wording. Your saved changes are used once the sender is connected; Preview and Send Test already show them.
          </p>
        )}
        <div className="sticky top-0 z-10 bg-white pb-[2px]">
          <FormatBar />
        </div>
        <div aria-label={`${t.name} message`} className="rounded-[4px] border border-[#E1E6EC] bg-white divide-y divide-dashed divide-[#E8EDF4]">
          {body.map((f) =>
            f === firstLabel && t.sampleTable ? (
              <div key="details-table" className="px-[10px] py-[8px]">
                {detailsTable(t, t.sampleTable)}
              </div>
            ) : f.type === "image" ? (
              <div key={f.key} className="bg-[#FBFCFE] px-[10px] py-[8px]">
                {renderField(f)}
              </div>
            ) : f.rich ? (
              <div key={f.key} className="px-[10px] py-[8px] focus-within:bg-[#F8FBFF]">
                <span className="block text-[7px] font-bold uppercase tracking-[0.05em] text-[#94A3B8]">
                  {f.section} · {f.label}
                  {changed(f)}
                </span>
                <InlineRich
                  id={fieldId(channel, f.key)}
                  value={draft.values[f.key] ?? ""}
                  onChange={(html) => setValue(f.key, html)}
                  onFocus={() => setActiveField(f.key)}
                  placeholder={plainDefault(f)}
                  className={`mt-[2px] min-h-[22px] text-[#124f2f] leading-[1.5] ${/title|greeting/i.test(f.key) ? "text-[13px] font-bold" : "text-[11.5px] font-medium"}`}
                />
              </div>
            ) : (
              <div key={f.key} className="px-[8px] py-[6px]">
                {renderField(f)}
              </div>
            ),
          )}
        </div>
        {bottom.length > 0 && (
          <div className="rounded-[4px] border border-[#E1E6EC] bg-[#F8FAFC] p-[8px]">
            <span className="block text-[9px] font-bold text-[#124f2f] mb-[6px]">Buttons, links &amp; recipients</span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-[8px]">
              {bottom.map((f) =>
                f.rich ? (
                  <div key={f.key}>
                    <span className="block text-[8.5px] font-bold text-[#124f2f] mb-[3px]">
                      {f.label}
                      {changed(f)}
                    </span>
                    <InlineRich
                      id={fieldId(channel, f.key)}
                      value={draft.values[f.key] ?? ""}
                      onChange={(html) => setValue(f.key, html)}
                      onFocus={() => setActiveField(f.key)}
                      placeholder={plainDefault(f)}
                      className={`${inputCls} bg-white`}
                    />
                  </div>
                ) : (
                  <div key={f.key} className="col-span-2">
                    {renderField(f)}
                  </div>
                ),
              )}
            </div>
          </div>
        )}
        <p className="text-[7.5px] font-semibold text-[#94A3B8]">Leave a part empty to use its original wording. Preview shows the email exactly as it is sent.</p>
      </div>
    );
  }

  /** the details card as the email builds it (rows from the backend): labels that are template fields are editable */
  function detailsTable(t: EmailTemplate, table: SampleTable) {
    const title = (draft.values.detailsTitle || t.fields.find((f) => f.key === "detailsTitle")?.default || "").replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ");
    const fieldOf = (key: string | null) => (key ? t.fields.find((f) => f.key === key) : undefined);
    return (
      <div>
        <span className="block text-[8.5px] font-bold text-[#124f2f] mb-[3px]">Table labels (click a label to change it)</span>
        <div className="overflow-hidden rounded-[6px] border border-[#bcdcc4]">
          <div className="flex items-center justify-between gap-[6px] bg-[#DFE8F8] px-[8px] py-[5px]">
            <span className="text-[10.5px] font-bold text-[#124f2f] truncate">{title}</span>
            <span className="text-[8px] font-semibold text-[#124f2f] whitespace-nowrap">{table.received}</span>
          </div>
          {table.rows.map((row) => {
            const field = fieldOf(row.labelKey);
            const value = <span className={`text-[9px] leading-[1.35] break-words whitespace-pre-line ${row.accent ? "font-bold text-[#148943]" : "font-semibold text-[#334155]"}`}>{row.value}</span>;
            return field ? (
              <div key={row.label} className="grid grid-cols-[38%_10px_1fr] items-center gap-[6px] border-t border-[#DBE4F4] px-[8px] py-[4px]">
                {/* not an <input>: browsers autofill inputs that look like "Email Address" with a saved email */}
                <InlineRich
                  plain
                  id={fieldId(channel, field.key)}
                  value={draft.values[field.key] ?? ""}
                  onChange={(text) => setValue(field.key, text)}
                  onFocus={() => setActiveField(field.key)}
                  placeholder={field.default}
                  className="w-full rounded-[3px] border border-[#E1E6EC] bg-white px-[6px] py-[3px] text-[9px] font-bold text-[#124f2f] hover:border-[#bcdcc4] focus:border-[#2563EB]"
                />
                <span className="text-[9px] font-bold text-[#124f2f]">:</span>
                {value}
              </div>
            ) : (
              <div
                key={row.label}
                title="The visitor's own answer on the form"
                className="grid grid-cols-[38%_10px_1fr] items-center gap-[6px] border-t border-[#DBE4F4] bg-[#F8FAFC] px-[8px] py-[6px]"
              >
                <span className="px-[5px] text-[9px] font-bold text-[#124f2f]/70">{row.label}</span>
                <span className="text-[9px] font-bold text-[#124f2f]/70">:</span>
                <span className="opacity-70">{value}</span>
              </div>
            );
          })}
        </div>
        <p className="mt-[3px] text-[7.5px] font-semibold text-[#94A3B8]">
          Sample registration. In real emails every value, the date and the grey rows (the visitor&apos;s own answers) come from the submitted form.
        </p>
      </div>
    );
  }

  function renderField(f: EmailTemplate["fields"][number]) {
    return (
      <div key={f.key}>
        <span className="block text-[8.5px] font-bold text-[#124f2f] mb-[3px]">
          {f.label}
          {(draft.values[f.key] ?? "") !== f.default && <span className="ml-[4px] font-semibold text-[#2563EB]">• changed</span>}
        </span>
        {f.type === "image" ? (
          <span className="block space-y-[5px]">
            {/* the picture the email shows now: the upload, or the built-in picture while the field is empty */}
            {draft.values[f.key] || f.builtIn ? (
              // eslint-disable-next-line @next/next/no-img-element -- an uploaded Cloudinary picture or one served by the backend
              <img
                src={draft.values[f.key] || `${getBackendUrl()}/email-assets/visitor/${f.builtIn}`}
                alt={f.label}
                className={`block rounded-[3px] border border-[#E1E6EC] object-cover ${f.key === "pictureHeader" ? "w-full aspect-[978/176]" : "ml-auto w-full sm:w-[70%] aspect-[584/270]"}`}
              />
            ) : (
              <span className="grid h-[34px] w-[56px] place-items-center rounded-[3px] border border-dashed border-[#CBD5E1] text-[7px] font-bold text-[#94A3B8]">
                Default
              </span>
            )}
            <span className="flex flex-wrap items-center gap-[6px]">
              <input
                type="url"
                aria-label={f.label}
                placeholder={f.builtIn ? "Empty: the built-in picture (shown above)" : "Empty: the built-in photo"}
                maxLength={f.max}
                className={`min-w-[160px] flex-1 ${inputCls}`}
                {...fieldProps(f.key)}
              />
              <label className="flex cursor-pointer items-center gap-[3px] rounded-[4px] border border-[#D5E6FA] bg-white px-[6px] py-[4px] text-[8px] font-bold text-[#2563EB] hover:bg-[#EEF4FF]">
                <Upload size={10} /> {uploading === f.key ? "Uploading…" : "Upload"}
                <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => void uploadPhoto(f.key, e.target.files?.[0])} />
              </label>
              {draft.values[f.key] && (
                <button
                  type="button"
                  onClick={() => setValue(f.key, "")}
                  className="rounded-[4px] border border-[#E1E6EC] bg-white px-[6px] py-[4px] text-[8px] font-bold text-[#506083] hover:bg-[#F8FAFC]"
                >
                  Use built-in
                </button>
              )}
            </span>
            {f.builtIn && <span className="block text-[7.5px] font-semibold text-[#94A3B8]">Any size works: the email crops an uploaded picture to this shape.</span>}
          </span>
        ) : f.type === "emails" ? (
          <input
            type="text"
            aria-label={f.label}
            placeholder="team@bharatorganicexpo.com, ops@bharatorganicexpo.com"
            maxLength={f.max}
            className={inputCls}
            {...fieldProps(f.key)}
          />
        ) : f.rich ? (
          richField(f.key)
        ) : (
          <input type="text" aria-label={f.label} maxLength={f.max} className={inputCls} {...fieldProps(f.key)} />
        )}
      </div>
    );
  }

  function allVarsOf(t: WhatsAppTemplate) {
    const opus = t.opusVariables ?? [];
    return [...opus, ...t.variables.filter((v) => !opus.some((ov) => ov.name === v.name))];
  }

  function whatsappMetaBanner(t: WhatsAppTemplate) {
    const aud = whatsappAudience(t);
    const cat = whatsappCategory(t);
    const via = t.sendsVia ?? "none";
    return (
      <div className="flex flex-wrap items-center justify-between gap-[10px] rounded-[7px] border border-[#e2e8e4] bg-[#fafafa] px-[14px] py-[10px]">
        <div className="flex flex-wrap items-center gap-[8px]">
          <span className={`${themeBadge} ${aud === "admin" ? BADGE.navy : BADGE.green}`}>
            {aud === "admin" ? <ShieldAlert className="h-[11px] w-[11px]" /> : <User className="h-[11px] w-[11px]" />}
            {aud === "admin" ? `Sent to Admin / Team${t.recipient ? ` (${t.recipient})` : ""}` : "Sent to User (Visitor / Customer)"}
          </span>
          <span className={`${themeBadge} ${BADGE.blue}`}>{cat}</span>
        </div>
        <span className={`${themeBadge} ${via === "opus" ? BADGE.green : via === "aisensy" ? BADGE.blue : BADGE.amber}`}>
          {via === "opus" ? "Live route: Opus Plain Text" : via === "aisensy" ? "Live route: AiSensy" : "Route: Provider not configured (.env)"}
        </span>
      </div>
    );
  }

  function opusBodySection(t: WhatsAppTemplate) {
    if (t.opusBodyDefault == null) return null;
    const opusBody = draft.values.opusBody ?? "";
    const vars = allVarsOf(t);
    const sample = (name: string) => vars.find((v) => v.name === name)?.sample ?? `{{${name}}}`;
    const filled = opusBody.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_m, name: string) => sample(name));
    return (
      <div className="overflow-hidden rounded-[7px] border border-[#e2e8e4] bg-white">
        <div className="flex flex-wrap items-center justify-between gap-[8px] border-b border-[#e2e8e4] bg-[#fafafa] px-[14px] py-[8px]">
          <div className="flex flex-wrap items-center gap-[8px]">
            <span className="text-[9px] font-bold text-[#15633a]">Opus WhatsApp Message (Plain Text)</span>
            {opusBody !== t.opusBodyDefault && <span className={`${themeBadge} ${BADGE.blue}`}>Changed</span>}
            {t.sendsVia === "opus" && <span className={`${themeBadge} ${BADGE.green}`}>Active Sender</span>}
          </div>
          <span className="text-[8px] font-medium text-[#68758d]">{opusBody.length} chars</span>
        </div>
        <div className="space-y-[14px] p-[14px]">
          <div>
            <div className="mb-[6px] flex flex-wrap items-center justify-between gap-[6px]">
              <span className={labelCls}>Edit Wording (click a variable on the left to insert)</span>
              <span className="text-[7.5px] font-medium text-[#68758d]">
                {t.sendsVia === "opus" ? "Edits apply immediately on next message" : "Used when sending via Opus"}
              </span>
            </div>
            <div className="mb-[8px]">
              <WhatsAppFormatBar textareaId={fieldId(channel, "opusBody")} onApply={(next) => setValue("opusBody", next)} />
            </div>
            <textarea
              id={fieldId(channel, "opusBody")}
              name={`mt-${channel}-opusBody`}
              autoComplete="off"
              value={opusBody}
              onFocus={() => setActiveField("opusBody")}
              onChange={(e) => setValue("opusBody", e.target.value)}
              rows={11}
              placeholder={t.opusBodyDefault}
              className={`${areaCls} min-h-[220px] resize-y whitespace-pre-wrap`}
            />
          </div>
          <div>
            <span className={labelCls}>Live WhatsApp Preview (Opus sample)</span>
            <div className="rounded-[7px] border border-[#e2e8e4] bg-[#EFEAE2] p-[14px]">
              <div
                className="ml-auto max-w-[520px] rounded-[10px] rounded-tr-[2px] bg-[#D9FDD3] px-[14px] py-[10px] text-[9px] leading-[1.55] text-[#111B21] shadow-sm whitespace-pre-wrap break-words"
                dangerouslySetInnerHTML={{
                  __html: formatWhatsAppHtml(filled) || "Empty: default Opus wording is used.",
                }}
              />
            </div>
          </div>
        </div>
      </div>
    );
  }

  function whatsappEditor(t: WhatsAppTemplate) {
    if (t.bodyDefault) return whatsappBodyEditor(t);
    const setParam = (i: number, name: string) => setDraft((d) => ({ ...d, params: d.params.map((p, j) => (j === i ? name : p)) }));
    return (
      <div className="flex-1 flex flex-col gap-[14px]">
        {whatsappMetaBanner(t)}
        {t.recipientEditable && (
          <div>
            <label className={labelCls} htmlFor={`mt-${channel}-recipient`}>
              Send to (Admin WhatsApp number)
            </label>
            <input
              id={`mt-${channel}-recipient`}
              type="text"
              inputMode="tel"
              value={draft.recipient}
              onChange={(e) => setDraft((d) => ({ ...d, recipient: e.target.value }))}
              placeholder="e.g. 9876543210"
              className={inputCls}
            />
          </div>
        )}
        {opusBodySection(t)}
        <div className="overflow-hidden rounded-[7px] border border-[#e2e8e4] bg-white">
          <div className="border-b border-[#e2e8e4] bg-[#fafafa] px-[14px] py-[8px]">
            <span className="text-[9px] font-bold text-[#15633a]">AiSensy Campaign Settings</span>
            <p className="mt-[2px] text-[8px] font-medium text-[#68758d]">
              Used when AISENSY_API_KEY and a Meta-approved campaign are active; slots {"{{1}}"}, {"{{2}}"} … fill in order.
            </p>
          </div>
          <div className="space-y-[12px] p-[14px]">
            <div>
              <label className={labelCls} htmlFor={`mt-${channel}-campaign`}>
                AiSensy Campaign Name
              </label>
              <input
                id={`mt-${channel}-campaign`}
                type="text"
                value={draft.campaignName}
                onChange={(e) => setDraft((d) => ({ ...d, campaignName: e.target.value }))}
                placeholder={`From .env ${t.campaignEnv} when empty`}
                className={inputCls}
              />
            </div>
            <div>
              <div className="mb-[6px] flex items-center justify-between">
                <span className={labelCls}>Template Values (in AiSensy order)</span>
                <button
                  type="button"
                  disabled={draft.params.length >= 10}
                  onClick={() => setDraft((d) => ({ ...d, params: [...d.params, t.variables[0]?.name ?? ""] }))}
                  className={outlineBtn}
                >
                  + Add value
                </button>
              </div>
              <div className="space-y-[8px]">
                {draft.params.map((p, i) => (
                  <div key={i} className="flex items-center gap-[8px]">
                    <span className="w-[44px] shrink-0 text-[8.5px] font-bold text-[#15633a]">{`{{${i + 1}}}`}</span>
                    <select value={p} onChange={(e) => setParam(i, e.target.value)} aria-label={`Value ${i + 1}`} className={`${inputCls} cursor-pointer`}>
                      {t.variables.map((v) => (
                        <option key={v.name} value={v.name}>
                          {v.label} ({`{{${v.name}}}`})
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      aria-label={`Remove value ${i + 1}`}
                      onClick={() => setDraft((d) => ({ ...d, params: d.params.filter((_, j) => j !== i) }))}
                      className="rounded-[6px] p-[6px] text-[#94A3B8] hover:bg-red-50 hover:text-[#DC2626]"
                    >
                      <X size={14} />
                    </button>
                  </div>
                ))}
                {draft.params.length === 0 && <p className="text-[8px] font-medium text-[#94A3B8]">No values: the campaign is sent without parameters.</p>}
              </div>
              <p className="mt-[6px] text-[7.5px] font-medium text-[#68758d]">The number of values must match your Meta-approved AiSensy template.</p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  /** a WhatsApp message whose wording is kept here: edit it, see it as WhatsApp shows it, copy it for AiSensy */
  function whatsappBodyEditor(t: WhatsAppTemplate) {
    const body = draft.values.body ?? "";
    const order = valuesInOrder(body);
    const sample = (name: string) => t.variables.find((v) => v.name === name)?.sample ?? `{{${name}}}`;
    const filled = body.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_m, name: string) => sample(name));
    const copyForAiSensy = async () => {
      try {
        await navigator.clipboard.writeText(forAiSensy(body));
        Swal.fire({ icon: "success", title: "Copied", text: "Paste it as the template's body in AiSensy.", timer: 1600, showConfirmButton: false });
      } catch {
        Swal.fire({ icon: "error", title: "Could not copy", text: "Select the text and copy it yourself.", confirmButtonColor: "#148943" });
      }
    };
    return (
      <div className="flex-1 flex flex-col gap-[14px]">
        {whatsappMetaBanner(t)}
        {t.recipientEditable && (
          <div>
            <label className={labelCls} htmlFor={`mt-${channel}-recipient`}>
              Send to (Admin / Team WhatsApp number)
            </label>
            <input
              id={`mt-${channel}-recipient`}
              type="text"
              inputMode="tel"
              name={`mt-${channel}-recipient`}
              autoComplete="off"
              value={draft.recipient}
              onChange={(e) => setDraft((d) => ({ ...d, recipient: e.target.value }))}
              placeholder="e.g. 9876543210"
              className={inputCls}
            />
          </div>
        )}
        {opusBodySection(t)}
        <div className="overflow-hidden rounded-[7px] border border-[#e2e8e4] bg-white">
          <div className="flex flex-wrap items-center justify-between gap-[8px] border-b border-[#e2e8e4] bg-[#fafafa] px-[14px] py-[8px]">
            <div>
              <span className="text-[9px] font-bold text-[#15633a]">AiSensy Campaign & Approved Wording</span>
              <p className="mt-[2px] text-[8px] font-medium text-[#68758d]">Used when AiSensy is active; copy text into AiSensy so variables align.</p>
            </div>
            <span className={`text-[8px] font-semibold ${body.length > 1024 ? "text-[#DC2626]" : "text-[#68758d]"}`}>{body.length} / 1024</span>
          </div>
          <div className="space-y-[14px] p-[14px]">
            <div>
              <label className={labelCls} htmlFor={`mt-${channel}-campaign`}>
                AiSensy Campaign Name
              </label>
              <input
                id={`mt-${channel}-campaign`}
                type="text"
                name={`mt-${channel}-campaign`}
                autoComplete="off"
                value={draft.campaignName}
                onChange={(e) => setDraft((d) => ({ ...d, campaignName: e.target.value }))}
                placeholder={`From .env ${t.campaignEnv} when empty`}
                className={inputCls}
              />
            </div>
            <div>
              <div className="mb-[6px] flex items-center justify-between">
                <span className={labelCls}>
                  AiSensy Message Body
                  {body !== t.bodyDefault && <span className="ml-[6px] font-semibold text-[#2563EB]">• changed</span>}
                </span>
              </div>
              <div className="mb-[8px]">
                <WhatsAppFormatBar textareaId={fieldId(channel, "body")} onApply={(next) => setValue("body", next)} />
              </div>
              <textarea
                id={fieldId(channel, "body")}
                name={`mt-${channel}-body`}
                autoComplete="off"
                value={body}
                onFocus={() => setActiveField("body")}
                onChange={(e) => setValue("body", e.target.value)}
                rows={12}
                placeholder={t.bodyDefault ?? ""}
                className={`${areaCls} min-h-[220px] resize-y whitespace-pre-wrap`}
              />
            </div>
            <div>
              <span className={labelCls}>As AiSensy Sends It (sample values)</span>
              <div className="rounded-[7px] border border-[#e2e8e4] bg-[#EFEAE2] p-[14px]">
                <div
                  className="ml-auto max-w-[520px] rounded-[10px] rounded-tr-[2px] bg-[#D9FDD3] px-[14px] py-[10px] text-[9px] leading-[1.55] text-[#111B21] shadow-sm whitespace-pre-wrap break-words"
                  dangerouslySetInnerHTML={{
                    __html: formatWhatsAppHtml(filled) || "Empty: the original message is used.",
                  }}
                />
              </div>
            </div>
            <div className="rounded-[6px] border border-[#e2e8e4] bg-[#fafafa] p-[12px]">
              <div className="mb-[8px] flex flex-wrap items-center justify-between gap-[8px]">
                <span className="text-[8.5px] font-bold text-[#15633a]">Values in AiSensy order ({order.length})</span>
                <button type="button" onClick={() => void copyForAiSensy()} className={outlineBtn}>
                  Copy for AiSensy
                </button>
              </div>
              <div className="grid grid-cols-1 gap-x-[12px] gap-y-[4px] sm:grid-cols-2">
                {order.map((name, i) => (
                  <span key={name} className="text-[8px] font-medium text-[#475569]">
                    <b className="text-[#15633a]">{`{{${i + 1}}}`}</b> = {`{{${name}}}`} <span className="text-[#94A3B8]">e.g. {sample(name)}</span>
                  </span>
                ))}
                {order.length === 0 && <span className="text-[8px] font-medium text-[#94A3B8]">No values in the message.</span>}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (loading) return <div className="bg-white rounded-[6px] border border-[#E1E6EC] p-[16px] text-[10px] font-semibold text-[#506083]">Loading templates…</div>;
  if (loadError)
    return (
      <div className="bg-white rounded-[6px] border border-[#FECACA] p-[16px] text-[10px] font-semibold text-[#B91C1C]">
        Templates could not be loaded: {loadError}{" "}
        <button type="button" onClick={() => void load(true)} className="underline">
          Try again
        </button>
      </div>
    );

  const ChannelIcon = channel === "email" ? Mail : MessageCircle;
  const waTemplates = channel === "whatsapp" ? channelTemplates.filter((t): t is WhatsAppTemplate => t.channel === "whatsapp") : [];
  const waUserCount = waTemplates.filter((t) => whatsappAudience(t) === "user").length;
  const waAdminCount = waTemplates.filter((t) => whatsappAudience(t) === "admin").length;

  return (
    <div className={`${typography.pages} flex flex-col gap-[14px]`}>
      {/* Top: banner & quick tips */}
      {!hideHeader && (
        <div className="flex flex-col md:flex-row items-stretch gap-[12px] shrink-0">
          <div
            className="flex-1 min-h-[90px] bg-white rounded-[7px] border border-[#e2e8e4] overflow-hidden relative bg-no-repeat"
            style={{ backgroundImage: "url('/apli_f.png')", backgroundPosition: "right center", backgroundSize: "contain", ...ringShadow }}
          >
            <div className="flex items-center gap-[12px] relative z-10 w-full h-full py-[10px] px-[16px] bg-gradient-to-r from-white via-white/95 to-transparent">
              <div className="w-[42px] h-[42px] rounded-[8px] bg-[#E4F4E7] flex items-center justify-center text-[#148943] flex-shrink-0">
                <ChannelIcon size={20} />
              </div>
              <div className="flex-1 min-w-0 pr-[20px]">
                <h2 className="text-[12px] font-bold text-[#15633a] mb-[2px]">{title}</h2>
                <p className="text-[8.5px] font-medium text-[#68758d]">{description}</p>
              </div>
            </div>
          </div>
          <div className="w-full md:w-[320px] bg-[#fafafa] border border-[#e2e8e4] rounded-[7px] py-[10px] px-[14px] flex-shrink-0" style={ringShadow}>
            <div className="flex items-center gap-[6px] mb-[6px]">
              <div className="w-[16px] h-[16px] rounded-full bg-[#15633a] flex items-center justify-center text-white">
                <Lightbulb size={9} />
              </div>
              <h3 className="text-[9px] font-bold text-[#15633a]">Quick Tips</h3>
            </div>
            <ul className="text-[8px] font-medium text-[#68758d] space-y-[3px] list-disc list-inside">
              {tips.map((tip) => (
                <li key={tip}>{tip}</li>
              ))}
            </ul>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] gap-[14px] items-start">
        {/* Left: list + variables (stay in view while scrolling editor) */}
        <div className="flex flex-col gap-[14px] min-w-0 xl:sticky xl:top-[10px]">
          <div className={panel} style={ringShadow}>
            <PanelHeader
              icon={ChannelIcon}
              iconBg="bg-[#15633a]"
              title={channel === "email" ? "Email Template List" : "WhatsApp Template List"}
              sub="Switch on/off or Edit wording"
            >
              {channel === "email" && (
                <button type="button" onClick={() => void openCreate()} className={primaryBtn}>
                  <Plus className="h-[12px] w-[12px]" /> Add New Template
                </button>
              )}
            </PanelHeader>

            {channel === "whatsapp" && (
              <div className="space-y-[10px] border-b border-[#e2e8e4] bg-[#fafafa]/70 p-[14px]">
                <div className="flex flex-wrap items-center gap-[6px]">
                  {(
                    [
                      { id: "all", label: `All (${waTemplates.length})` },
                      { id: "user", label: `To User (${waUserCount})` },
                      { id: "admin", label: `To Admin (${waAdminCount})` },
                    ] as const
                  ).map((aud) => (
                    <button
                      key={aud.id}
                      type="button"
                      onClick={() => {
                        setAudienceFilter(aud.id);
                        setPage(0);
                      }}
                      className={`h-[30px] rounded-[6px] border px-[10px] text-[8.5px] font-semibold cursor-pointer transition-colors ${
                        audienceFilter === aud.id
                          ? "border-[#15633a] bg-[#15633a] text-white"
                          : "border-[#e2e8e4] bg-white text-[#1e293b] hover:border-[#166b40]/40 hover:bg-[#ebf6ee]"
                      }`}
                    >
                      {aud.label}
                    </button>
                  ))}
                  <div className="relative flex-1 min-w-[160px]">
                    <Search className="h-[13px] w-[13px] absolute left-[10px] top-1/2 -translate-y-1/2 text-[#94A3B8]" />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => {
                        setSearchQuery(e.target.value);
                        setPage(0);
                      }}
                      placeholder="Search template, trigger..."
                      className="h-[32px] w-full rounded-[6px] border border-[#e2e8e4] bg-white pl-[28px] pr-[10px] text-[8.5px] font-medium text-[#1e293b] outline-none transition placeholder:text-[#94a3b8] focus:border-[#166b40]/40 focus:ring-2 focus:ring-[#166b40]/10"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-[6px]">
                  {whatsappCategories.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => {
                        setCategoryFilter(cat);
                        setPage(0);
                      }}
                      className={`h-[26px] rounded-[5px] border px-[8px] text-[8px] font-semibold cursor-pointer transition-colors ${
                        categoryFilter === cat
                          ? "border-[#166b40] bg-[#166b40] text-white"
                          : "border-[#e2e8e4] bg-white text-[#68758d] hover:border-[#166b40]/40 hover:text-[#15633a]"
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="divide-y divide-[#f0f0ec]">
              {pageRows.map((t, i) => {
                const isSelected = selected?.key === t.key;
                return (
                  <div
                    key={t.key}
                    onClick={() => void selectTemplate(t.key)}
                    className={`cursor-pointer px-[14px] py-[11px] transition-colors hover:bg-[#f8fafc] ${
                      isSelected ? "bg-[#ebf6ee]/80 shadow-[inset_3px_0_0_0_#15633a]" : ""
                    }`}
                  >
                    <div className="flex items-start justify-between gap-[10px]">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-[6px]">
                          <span className="text-[8px] font-bold text-[#68758d]">#{currentPage * effectivePageSize + i + 1}</span>
                          <span className="text-[9px] font-bold text-[#15633a] leading-snug">{t.name}</span>
                        </div>
                        <p className="mt-[4px] line-clamp-1 text-[8px] font-medium text-[#68758d]" title={t.trigger}>
                          {t.trigger}
                        </p>
                        <div className="mt-[6px] flex flex-wrap items-center gap-[5px]">
                          {t.channel === "whatsapp" ? (
                            <>
                              <span className={`${themeBadge} ${whatsappAudience(t) === "admin" ? BADGE.navy : BADGE.green}`}>
                                {whatsappAudience(t) === "admin" ? "To Admin" : "To User"}
                              </span>
                              <span className={`${themeBadge} ${BADGE.blue}`}>{whatsappCategory(t)}</span>
                            </>
                          ) : (
                            <span className={`${themeBadge} ${BADGE.grey}`}>{t.group}</span>
                          )}
                          {!t.live && <span className={`${themeBadge} ${BADGE.amber}`}>Not sent yet</span>}
                          {t.live && !t.editsLive && <span className={`${themeBadge} ${BADGE.amber}`}>Not live</span>}
                          {t.edited && <span className={`${themeBadge} ${BADGE.blue}`}>Edited</span>}
                          {t.required && <span className={`${themeBadge} ${BADGE.grey}`}>Required</span>}
                          {t.channel === "email" && t.custom && (
                            <span className={`${themeBadge} ${BADGE.blue}`}>{t.audience === "team" ? "To team" : "To visitor"}</span>
                          )}
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-[8px]" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center gap-[5px]">
                          <Toggle
                            checked={t.enabled}
                            disabled={t.required || !t.editsLive}
                            onClick={() => void toggleEnabled(t)}
                            label={`${t.name} ${t.enabled ? "on" : "off"}`}
                          />
                          <span className={`text-[8px] font-semibold ${t.enabled ? "text-[#148943]" : "text-[#94A3B8]"}`}>
                            {t.enabled ? "Active" : "Off"}
                          </span>
                        </div>
                        {t.channel === "email" && t.custom && (
                          <button
                            type="button"
                            aria-label={`Delete ${t.name}`}
                            title="Delete"
                            onClick={() => void removeTemplate(t)}
                            className="rounded-[5px] p-[4px] text-[#94A3B8] hover:bg-red-50 hover:text-[#DC2626] cursor-pointer"
                          >
                            <Trash2 size={13} />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void selectTemplate(t.key)}
                          className={`h-[28px] rounded-[6px] border px-[10px] text-[8px] font-semibold transition cursor-pointer ${
                            isSelected
                              ? "border-[#15633a] bg-[#15633a] text-white"
                              : "border-[#e2e8e4] bg-white text-[#15633a] hover:border-[#2f8a4c] hover:text-[#15633a]"
                          }`}
                        >
                          {isSelected ? "Editing" : "Edit"}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
              {visible.length === 0 && <p className="py-[20px] text-center text-[8.5px] font-medium text-[#94A3B8]">No templates match your filters.</p>}
            </div>

            {visible.length > effectivePageSize && (
              <div className="flex flex-wrap items-center justify-between gap-[8px] border-t border-[#e2e8e4] bg-[#fafafa] px-[14px] py-[10px] shrink-0">
                <span className="text-[8px] font-medium text-[#68758d]">
                  Showing {currentPage * effectivePageSize + 1}–{Math.min((currentPage + 1) * effectivePageSize, visible.length)} of {visible.length}
                </span>
                <nav className="flex items-center gap-[4px]" aria-label="Template list pages">
                  <button
                    type="button"
                    disabled={currentPage === 0}
                    onClick={() => setPage(currentPage - 1)}
                    className="h-[26px] rounded-[5px] border border-[#e2e8e4] bg-white px-[8px] text-[8px] font-semibold text-[#15633a] hover:border-[#166b40] disabled:opacity-40"
                  >
                    Previous
                  </button>
                  {Array.from({ length: pageCount }, (_, n) => (
                    <button
                      key={n}
                      type="button"
                      aria-current={n === currentPage ? "page" : undefined}
                      onClick={() => setPage(n)}
                      className={`h-[26px] min-w-[26px] rounded-[5px] border px-[6px] text-[8px] font-bold ${
                        n === currentPage ? "border-[#15633a] bg-[#15633a] text-white" : "border-[#e2e8e4] bg-white text-[#15633a] hover:border-[#166b40]"
                      }`}
                    >
                      {n + 1}
                    </button>
                  ))}
                  <button
                    type="button"
                    disabled={currentPage >= pageCount - 1}
                    onClick={() => setPage(currentPage + 1)}
                    className="h-[26px] rounded-[5px] border border-[#e2e8e4] bg-white px-[8px] text-[8px] font-semibold text-[#15633a] hover:border-[#166b40] disabled:opacity-40"
                  >
                    Next
                  </button>
                </nav>
              </div>
            )}
          </div>

          {selected && (() => {
            const insertable = selected.channel === "email" || Boolean(selected.bodyDefault) || Boolean(selected.opusBodyDefault);
            const useOpusVars =
              selected.channel === "whatsapp" &&
              (activeField === "opusBody" || (!selected.bodyDefault && Boolean(selected.opusBodyDefault)));
            const activeVars =
              selected.channel === "whatsapp"
                ? useOpusVars
                  ? allVarsOf(selected)
                  : selected.variables
                : selected.variables;
            return (
              <div className={panel} style={ringShadow}>
                <PanelHeader
                  icon={Lightbulb}
                  iconBg="bg-[#166b40]"
                  title={useOpusVars ? "Available Variables (Opus)" : "Available Variables"}
                  sub={insertable ? "Click to insert at cursor" : "Used in WhatsApp"}
                />
                <div className="grid grid-cols-1 gap-[8px] p-[14px] sm:grid-cols-2">
                  {activeVars.map((v) => (
                    <button
                      type="button"
                      key={v.name}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => insertable && insertAtCursor(`{{${v.name}}}`)}
                      className={`text-left rounded-[6px] border border-[#e2e8e4] bg-white px-[10px] py-[8px] transition-colors flex flex-col justify-center ${
                        insertable ? "cursor-pointer hover:border-[#166b40]/45 hover:bg-[#ebf6ee]/50" : "cursor-default"
                      }`}
                    >
                      <span className="text-[8.5px] font-bold text-[#15633a] mb-[2px] break-all">{`{{${v.name}}}`}</span>
                      <span className="text-[8px] font-medium text-[#475569] leading-snug">{v.label}</span>
                      <span className="text-[7.5px] font-normal text-[#94A3B8] leading-snug truncate mt-[1px]">e.g. {v.sample}</span>
                    </button>
                  ))}
                </div>
              </div>
            );
          })()}
        </div>

        {/* Right: editor + test */}
        <div className="flex flex-col gap-[14px] min-w-0">
          <div className={panel} style={ringShadow}>
            <PanelHeader icon={Settings} iconBg="bg-[#15633a]" title="Template Editor" sub={selected ? selected.name : "Choose a template"} />

            <div className="space-y-[14px] p-[16px]">
              {selected && <p className="text-[8.5px] font-medium text-[#68758d] leading-relaxed">{selected.trigger}</p>}

              <div>
                <label className={labelCls} htmlFor={`select-${channel}`}>
                  Select Template
                </label>
                <div className="relative">
                  <select
                    id={`select-${channel}`}
                    value={selected?.key ?? ""}
                    onChange={(e) => void selectTemplate(e.target.value)}
                    className={`${inputCls} appearance-none cursor-pointer pr-[28px]`}
                  >
                    {visible.map((t) => (
                      <option key={t.key} value={t.key}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                  <ChevronDown size={13} className="absolute right-[10px] top-1/2 -translate-y-1/2 text-[#68758d] pointer-events-none" />
                </div>
              </div>

              {selected?.channel === "email" && selected.layout !== "simple" && (
                <div>
                  <label className={labelCls}>
                    Subject <span className="text-[#15633a]">*</span>
                  </label>
                  <input type="text" className={inputCls} {...fieldProps("subject")} />
                </div>
              )}

              {editor()}

              {selected && (
                <div className="flex flex-wrap items-center justify-between gap-[10px] border-t border-[#e2e8e4] pt-[14px]">
                  <span className="text-[8px] font-medium text-[#68758d]">
                    {dirty
                      ? "Unsaved changes"
                      : selected.updatedAt
                        ? `Saved ${new Date(selected.updatedAt).toLocaleString("en-IN")}${selected.updatedBy ? ` by ${selected.updatedBy}` : ""}`
                        : "Default wording"}
                  </span>
                  <div className="flex flex-wrap items-center gap-[8px]">
                    {selected.edited && (
                      <button type="button" onClick={() => void reset()} className={outlineBtn}>
                        <RotateCcw className="h-[12px] w-[12px]" /> Reset
                      </button>
                    )}
                    <button type="button" disabled={previewing} onClick={() => void openPreview()} className={navyBtn}>
                      <Eye className="h-[12px] w-[12px]" /> {previewing ? "Loading…" : "Preview"}
                    </button>
                    <button type="button" disabled={!dirty || saving} onClick={() => void save()} className={primaryBtn}>
                      <Save className="h-[12px] w-[12px]" /> {saving ? "Saving…" : "Save"}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {selected && (
            <div className={panel} style={ringShadow}>
              <PanelHeader
                icon={Send}
                iconBg="bg-[#148943]"
                title={channel === "email" ? "Send Test Email" : "Send Test WhatsApp"}
                sub="Sends unsaved changes filled with sample data"
              />
              <div className="p-[16px]">
                <label className={labelCls}>Send Test To</label>
                <div className="flex flex-wrap items-center gap-[8px]">
                  <input
                    type={channel === "email" ? "email" : "tel"}
                    value={testTo}
                    onChange={(e) => setTestTo(e.target.value)}
                    placeholder={channel === "email" ? "Enter email address" : "Enter WhatsApp number (e.g. 9876543210)"}
                    className={`${inputCls} min-w-[200px] flex-1`}
                  />
                  <button type="button" disabled={testing} onClick={() => void sendTest()} className={navyBtn}>
                    <Send className="h-[12px] w-[12px]" /> {testing ? "Sending…" : "Send Test"}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Add New Template: a registration email (team or visitor) for one service */}
      {creating && (
        <div
          className="fixed inset-0 z-[1000] grid place-items-center bg-[#0F172A]/50 p-[16px]"
          onMouseDown={(e) => e.target === e.currentTarget && !creating.saving && setCreating(null)}
        >
          <form
            role="dialog"
            aria-modal="true"
            aria-labelledby="mt-create-title"
            onSubmit={(e) => {
              e.preventDefault();
              void submitCreate();
            }}
            className="w-full max-w-[420px] rounded-[8px] bg-white p-[16px] shadow-2xl"
          >
            <h2 id="mt-create-title" className="text-[13px] font-bold text-[#124f2f]">
              Add New Email Template
            </h2>
            <p className="mt-[2px] text-[9px] font-semibold text-[#506083]">
              New templates use the website registration format. A service with its own template uses it instead of New Visitor Registration / Registration Received.
            </p>
            <label className="mt-[12px] block text-[9px] font-bold text-[#124f2f]">
              Template name
              <input
                autoFocus
                required
                minLength={3}
                maxLength={80}
                value={creating.name}
                onChange={(e) => setCreating({ ...creating, name: e.target.value })}
                placeholder="e.g. Stall Booking – Registration (to visitor)"
                className={`mt-[3px] ${inputCls}`}
              />
            </label>
            <label className="mt-[8px] block text-[9px] font-bold text-[#124f2f]">
              Service
              <select
                required
                value={creating.servicePath}
                onChange={(e) => setCreating({ ...creating, servicePath: e.target.value })}
                className={`mt-[3px] ${inputCls} cursor-pointer`}
              >
                <option value="">{creating.services.length ? "Choose a service" : "Loading services…"}</option>
                {creating.services.map((s) => (
                  <option key={s.path} value={s.path}>
                    {s.label}
                  </option>
                ))}
              </select>
            </label>
            <fieldset className="mt-[8px]">
              <legend className="text-[9px] font-bold text-[#124f2f]">Sent to</legend>
              <div className="mt-[3px] flex gap-[12px]">
                {(["visitor", "team"] as const).map((a) => (
                  <label key={a} className="flex items-center gap-[4px] text-[9px] font-semibold text-[#124f2f] cursor-pointer">
                    <input type="radio" name="mt-audience" checked={creating.audience === a} onChange={() => setCreating({ ...creating, audience: a })} />
                    {a === "visitor" ? "The visitor (confirmation)" : "Our team (new registration)"}
                  </label>
                ))}
              </div>
            </fieldset>
            {creating.error && <p className="mt-[8px] text-[9px] font-semibold text-[#DC2626]">{creating.error}</p>}
            <div className="mt-[14px] flex justify-end gap-[6px]">
              <button
                type="button"
                disabled={creating.saving}
                onClick={() => setCreating(null)}
                className="rounded-[4px] border border-[#E1E6EC] px-[10px] py-[4px] text-[9px] font-bold text-[#506083] hover:bg-[#F8FAFC]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={creating.saving || !creating.servicePath}
                className="rounded-[4px] bg-[#148943] px-[12px] py-[4px] text-[9px] font-bold text-white hover:bg-[#117639] disabled:opacity-50"
              >
                {creating.saving ? "Creating…" : "Create Template"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Preview */}
      {preview && selected && (
        <div className="fixed inset-0 z-[1000] grid place-items-center bg-[#0F172A]/50 p-[16px]" onMouseDown={(e) => e.target === e.currentTarget && setPreview(null)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Preview of ${selected.name}`}
            className="flex max-h-[92vh] w-full max-w-[760px] flex-col overflow-hidden rounded-[8px] bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#E1E6EC] px-[12px] py-[8px]">
              <div className="min-w-0">
                <p className="text-[11px] font-bold text-[#124f2f]">Preview · {selected.name}</p>
                <p className="text-[9px] font-semibold text-[#506083] truncate">
                  {preview.email ? `Subject: ${preview.email.subject}` : `Campaign: ${preview.whatsapp?.campaignName || "(not set)"}`}
                </p>
              </div>
              <button type="button" aria-label="Close preview" onClick={() => setPreview(null)} className="text-[#94A3B8] hover:text-[#124f2f]">
                <X size={16} />
              </button>
            </div>
            {preview.email ? (
              <iframe title="Email preview" sandbox="" srcDoc={preview.email.html} className="h-[75vh] w-full border-0 bg-white" />
            ) : (
              <div className="p-[14px] space-y-[10px] overflow-y-auto">
                {preview.whatsapp?.sendsVia && (
                  <div className="flex items-center justify-between rounded-[4px] border border-[#E1E6EC] bg-[#F8FAFC] px-[10px] py-[6px] text-[9.5px] font-bold text-[#124f2f]">
                    <span>Active live provider for this template:</span>
                    <span className={preview.whatsapp.sendsVia === "opus" ? "text-[#15803D]" : preview.whatsapp.sendsVia === "aisensy" ? "text-[#1D4ED8]" : "text-[#B45309]"}>
                      {preview.whatsapp.sendsVia === "opus" ? "Opus (Plain Text)" : preview.whatsapp.sendsVia === "aisensy" ? "AiSensy (Approved Campaign)" : "Not configured in .env"}
                    </span>
                  </div>
                )}
                {preview.whatsapp?.opusText && (
                  <div className="space-y-[4px]">
                    <p className="text-[10px] font-bold text-[#124f2f]">Opus Plain-Text Message (as delivered on WhatsApp):</p>
                    <div className="rounded-[6px] bg-[#EFEAE2] p-[10px]">
                      <div
                        className="ml-auto max-w-[90%] rounded-[8px] rounded-tr-[2px] bg-[#D9FDD3] px-[10px] py-[8px] text-[11px] leading-[1.45] text-[#111B21] shadow-sm whitespace-pre-wrap break-words"
                        dangerouslySetInnerHTML={{
                          __html: formatWhatsAppHtml(preview.whatsapp.opusText),
                        }}
                      />
                    </div>
                  </div>
                )}
                {preview.whatsapp?.text && (
                  <div className="space-y-[4px]">
                    <p className="text-[10px] font-bold text-[#124f2f]">AiSensy Template Message:</p>
                    <div className="rounded-[6px] bg-[#EFEAE2] p-[10px]">
                      <div
                        className="ml-auto max-w-[90%] rounded-[8px] rounded-tr-[2px] bg-[#D9FDD3] px-[10px] py-[8px] text-[11px] leading-[1.45] text-[#111B21] shadow-sm whitespace-pre-wrap break-words"
                        dangerouslySetInnerHTML={{
                          __html: formatWhatsAppHtml(preview.whatsapp.text),
                        }}
                      />
                    </div>
                  </div>
                )}
                <p className="text-[10px] font-semibold text-[#506083]">AiSensy fills the approved template with these values (sample data):</p>
                {preview.whatsapp?.params.map((p) => (
                  <div key={p.slot} className="flex gap-[8px] rounded-[4px] border border-[#E1E6EC] px-[8px] py-[6px] text-[10px]">
                    <span className="w-[40px] font-bold text-[#124f2f]">{p.slot}</span>
                    <span className="flex-1 text-[#124f2f]">{p.value || "—"}</span>
                    <span className="text-[#94A3B8]">{`{{${p.variable}}}`}</span>
                  </div>
                ))}
                {!preview.whatsapp?.params.length && <p className="text-[10px] text-[#94A3B8]">No values.</p>}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
