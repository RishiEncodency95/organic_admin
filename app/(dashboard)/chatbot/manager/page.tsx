"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import {
  Bot,
  ChevronDown,
  CloudUpload,
  Eye,
  FileText,
  History,
  Info,
  MessageCircleMore,
  MessageSquareText,
  Minus,
  Paperclip,
  Pencil,
  Plus,
  Save,
  Send,
  Settings,
  Trash2,
  Workflow,
  X,
  type LucideIcon,
} from "lucide-react";
import { navyBtn, outlineBtn } from "@/components/chatbot/chatbotTheme";
import { CardTitle, cardHead } from "./managerUi";
import { chatbotManagerApi, type ManagerData, type ManagerVersion } from "@/lib/chatbotManagerApi";
import {
  BotAvatar,
  ConfirmDialog,
  DragHandle,
  LOGO,
  ManagerStoreContext,
  ToastBar,
  inputClass,
  reorder,
  selectClass,
  useReorder,
  type ConfirmOptions,
  type ManagerStore,
  type Notify,
  type TabHandle,
  type Toast,
} from "./managerUi";
import QuestionsAnswersTab from "./QuestionsAnswersTab";
import FormsRoutingTab from "./FormsRoutingTab";
import SettingsTab from "./SettingsTab";
import AIKnowledgeTab from "./AIKnowledgeTab";
import PublishModal, { type PublishTab, type Version } from "./PublishModal";
import DeleteButtonModal from "./DeleteButtonModal";
import PreviewChatModal from "./PreviewChatModal";

/*
 * Chatbot Manager. Every tab's edits are saved as a draft on the server (see
 * lib/chatbotManagerApi); "Publish Changes" makes the draft live on the website chatbot.
 * The sample data below is only the starting point for a section that was never saved.
 *
 * Styled like Chatbot Settings (components/chatbot/chatbotTheme: header, panels, buttons), at the
 * page's own width (no zoom). The dashboard layout's AdminContentScale remaps many text-[Npx]
 * classes with !important, and the popups render in document.body where it doesn't apply, so
 * this page sticks to sizes outside that list: 12.2px text, 11.2px small text, 15.2px popup titles.
 */

// ─── Sample data ─────────────────────────────────────────────────────────────

const ACTIONS = ["Show Options", "Show Answer", "Open Form", "Open Link", "Talk to Team"] as const;
type Action = (typeof ACTIONS)[number];

type MenuButton = {
  id: number;
  label: string;
  hindi: string;
  action: Action;
  nextStep: string;
  active: boolean;
  reply: string;
  options: string[];
  /** Link URL, form name or team — used by Open Link / Open Form / Talk to Team */
  target: string;
};

/** Where Open Form / Talk to Team buttons send the visitor: on the website Organic Mitra asks for a mobile number so the team can call back */
const FORM_TARGETS = ["Quotation Request", "Callback Request", "Visitor Registration"];
const TEAM_TARGETS = ["Sales Team", "Registration Team", "Buyer Team", "Team Lead", "Admin"];

/** What a button needs before it can be saved; returns the first problem or "" */
function problemWith(b: MenuButton) {
  if (!b.label.trim()) return "Add a button label.";
  if (!b.reply.trim()) return "Add the reply message.";
  if (b.action === "Show Options" && !b.options.some((o) => o.trim())) return "Add at least one next option, or change the action.";
  if (b.action === "Show Options" && b.options.some((o) => !o.trim())) return "Fill in or remove the empty option.";
  if (b.action === "Open Link" && !/^(https?:\/\/)?[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(b.target.trim())) return "Enter a valid link, e.g. bharatorganicexpo.com/registration/book-a-stand.";
  if ((b.action === "Open Form" || b.action === "Talk to Team") && !b.target) return `Choose a ${b.action === "Open Form" ? "form" : "team"}.`;
  return "";
}

const same = (a: MenuButton | undefined, b: MenuButton) => !!a && JSON.stringify(a) === JSON.stringify(b);

const INITIAL_BUTTONS: MenuButton[] = [
  {
    id: 1,
    label: "Book a Stall",
    hindi: "स्टॉल बुक करें",
    action: "Show Options",
    nextStep: "Stall Options",
    active: true,
    reply: "Happy to help! What would you like to explore?",
    options: ["Stall Sizes", "Stall Pricing", "Get Brochure", "Talk to Sales"],
    target: "",
  },
  {
    id: 2,
    label: "Visit the Expo",
    hindi: "एक्सपो देखने आएं",
    action: "Show Answer",
    nextStep: "Visitor Information",
    active: true,
    reply: "Visitor registration is free. Here is how to register.",
    options: [],
    target: "",
  },
  {
    id: 3,
    label: "MSME / PMS Support",
    hindi: "MSME / PMS सहायता",
    action: "Show Options",
    nextStep: "PMS Guidance",
    active: true,
    reply: "Here is the support available for eligible exhibitors.",
    options: ["Eligibility", "Documents", "Talk to Team"],
    target: "",
  },
  {
    id: 4,
    label: "More Options",
    hindi: "और विकल्प",
    action: "Show Options",
    nextStep: "Additional Topics",
    active: true,
    reply: "Here are some more topics I can help with.",
    options: ["Buyer–Seller Meet", "Conference", "Sponsorship"],
    target: "",
  },
];

/** Hindi preview text for the reply and next options of the sample buttons */
const HINDI: Record<string, string> = {
  "Happy to help! What would you like to explore?": "ज़रूर! आप क्या जानना चाहेंगे?",
  "Stall Sizes": "स्टॉल साइज़",
  "Stall Pricing": "स्टॉल की कीमत",
  "Get Brochure": "ब्रोशर पाएं",
  "Talk to Sales": "सेल्स टीम से बात करें",
};

const TABS: { label: string; icon: LucideIcon }[] = [
  { label: "Buttons & Flows", icon: Workflow },
  { label: "Questions & Answers", icon: MessageSquareText },
  { label: "AI Knowledge & Answers", icon: MessageCircleMore },
  { label: "Forms & Routing", icon: FileText },
  { label: "Settings", icon: Settings },
];

// ─── Small pieces ────────────────────────────────────────────────────────────

function ActionSelect({ value, onChange, className = "" }: { value: Action; onChange: (a: Action) => void; className?: string }) {
  return (
    <label className={`relative block ${className}`}>
      <select value={value} onChange={(e) => onChange(e.target.value as Action)} className={selectClass} aria-label="Action">
        {ACTIONS.map((a) => (
          <option key={a} value={a}>
            {a}
          </option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute right-[13px] top-1/2 h-[16px] w-[16px] -translate-y-1/2 text-[#0f172a]" />
    </label>
  );
}

function Toggle({ on, onChange, label }: { on: boolean; onChange: () => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={onChange} className="flex items-center gap-[10px]">
      <span className={`relative h-[21px] w-[36px] rounded-full transition ${on ? "bg-[#16a34a]" : "bg-[#cbd5e1]"}`}>
        <span className={`absolute top-[2.5px] h-[16px] w-[16px] rounded-full bg-white shadow transition-all ${on ? "left-[17.5px]" : "left-[2.5px]"}`} />
      </span>
      <span className={`text-[12.2px] ${on ? "text-[#15803d]" : "text-[#64748b]"}`}>{on ? "Active" : "Inactive"}</span>
    </button>
  );
}

/* Tighter fields for the "Edit Button" form */
const editLabel = "mb-[2px] block text-[12.2px] text-[#334155]";
const editInput = `${inputClass} !h-[32px] !text-[12.2px]`;

const Pill = ({ children, onClick, disabled }: { children: React.ReactNode; onClick?: () => void; disabled?: boolean }) => (
  <button
    type="button"
    onClick={onClick}
    disabled={disabled}
    className="inline-flex h-[32px] items-center rounded-[7px] px-[12px] text-[12.2px] border border-[#2f8a4c]/40 bg-[#fff6ef] font-semibold text-[#b84a08] transition hover:bg-[#ffecdf] disabled:opacity-60"
  >
    {children}
  </button>
);

/** One message in the Visitor Preview conversation */
type PreviewMessage = {
  from: "bot" | "user";
  text: string;
  at: string;
  pills?: { label: string; run: () => void }[];
  note?: string;
  link?: string;
};

const timeNow = () => new Date().toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true }).toUpperCase();

// ─── Page ────────────────────────────────────────────────────────────────────

/** "02 Oct 2026, 10:15 AM" */
const versionDate = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true }).replace(" am", " AM").replace(" pm", " PM");
const toVersion = (v: ManagerVersion): Version => ({ minor: v.minor, date: versionDate(v.date), by: v.by, note: v.note });

function ManagerEditor({ initial, onReload }: { initial: ManagerData; onReload: () => void }) {
  const [tab, setTab] = useState(TABS[0].label);
  const [initialButtons] = useState<MenuButton[]>(() => {
    const saved = initial.draft.buttons as MenuButton[] | undefined;
    return saved?.length ? saved : INITIAL_BUTTONS;
  });
  const [buttons, setButtons] = useState(initialButtons);
  const [selectedId, setSelectedId] = useState(initialButtons[0].id);
  const [draft, setDraft] = useState<MenuButton>(initialButtons[0]);
  const [lang, setLang] = useState<"en" | "hi">("en");
  const [published, setPublished] = useState({ version: initial.versions[0]?.minor ?? 0, pending: initial.pending });
  const [changes, setChanges] = useState(initial.changes);
  const [publishing, setPublishing] = useState(false);
  // Publish popup (null = closed) and the sample version list, newest (live) first
  const [publishTab, setPublishTab] = useState<PublishTab | null>(null);
  const [versions, setVersions] = useState<Version[]>(() => initial.versions.map(toVersion));

  // Toasts and confirm popups shared by every tab
  const [toast, setToast] = useState<Toast | null>(null);
  const notify: Notify = useCallback((text, options) => setToast((prev) => ({ id: (prev?.id ?? 0) + 1, text, tone: options?.tone ?? "success", undo: options?.undo })), []);
  const closeToast = useCallback(() => setToast(null), []);
  const [confirm, setConfirm] = useState<ConfirmOptions | null>(null);
  const closeConfirm = useCallback(() => setConfirm(null), []);
  const publish = (note: string) => {
    setPublishing(true);
    chatbotManagerApi
      .publish(note)
      .then((res) => {
        setVersions(res.versions.map(toVersion));
        setPublished({ version: res.versions[0]?.minor ?? 0, pending: false });
        setPublishTab(null);
        notify("Changes published to the chatbot");
      })
      .catch((e: Error) => notify(e.message || "Could not publish. Please try again.", { tone: "error" }))
      .finally(() => setPublishing(false));
  };

  // Draft saving shared by the tabs (see useSyncSection in managerUi)
  const store = useMemo<ManagerStore>(
    () => ({
      draft: initial.draft,
      liveMinor: published.version,
      save: (section, data) => {
        chatbotManagerApi
          .saveDraft(section, data)
          .then(() => setPublished((p) => ({ ...p, pending: true })))
          .catch((e: Error) => notify(e.message || "Could not save the draft. Check your connection.", { tone: "error" }));
      },
    }),
    [initial.draft, notify, published.version]
  );
  // The menu buttons are this page's own section
  const buttonsLoaded = useRef(false);
  useEffect(() => {
    if (!buttonsLoaded.current) {
      buttonsLoaded.current = true;
      return;
    }
    const id = setTimeout(() => store.save("buttons", buttons), 500);
    return () => clearTimeout(id);
  }, [buttons, store]);
  // Fresh "changes ready to publish" counts each time the Publish popup opens
  useEffect(() => {
    if (publishTab !== "publish") return;
    let alive = true;
    // Give a just-made edit time to be saved first
    const id = setTimeout(() => {
      chatbotManagerApi
        .get()
        .then((res) => {
          if (!alive) return;
          setChanges(res.changes);
          setPublished((p) => ({ ...p, pending: res.pending }));
        })
        .catch(() => undefined);
    }, 700);
    return () => {
      alive = false;
      clearTimeout(id);
    };
  }, [publishTab]);

  const [previewOpen, setPreviewOpen] = useState(false);
  const closePreview = useCallback(() => setPreviewOpen(false), []);
  // Header "Save Draft" saves whatever the open tab is editing
  const qaRef = useRef<TabHandle>(null);
  const formsRef = useRef<TabHandle>(null);
  const settingsRef = useRef<TabHandle>(null);
  // Red borders on missing fields after a failed save
  const [showErrors, setShowErrors] = useState(false);
  const [editingStep, setEditingStep] = useState<number | null>(null);

  const saved = buttons.find((b) => b.id === draft.id);
  const dirty = !same(saved, draft);
  const problem = problemWith(draft);

  /** Runs `next` now, or after asking what to do with unsaved edits */
  const guard = (next: () => void) => {
    if (!dirty) return next();
    setConfirm({
      title: "Save changes to this button?",
      body: `“${draft.label || "Untitled"}” has unsaved changes.`,
      confirmLabel: "Save & continue",
      run: () => {
        if (!saveDraft()) return;
        next();
      },
      secondary: { label: "Discard", run: next },
    });
  };

  const select = (b: MenuButton) => {
    if (b.id === draft.id) return;
    guard(() => {
      setSelectedId(b.id);
      setDraft(b);
      setShowErrors(false);
      // The preview opens on the newly selected button's reply
      setPreview(null);
    });
  };
  const update = (id: number, patch: Partial<MenuButton>) => {
    setButtons((prev) => prev.map((b) => (b.id === id ? { ...b, ...patch } : b)));
    if (id === selectedId) setDraft((d) => ({ ...d, ...patch }));
    setPublished((p) => ({ ...p, pending: true }));
  };
  /** Saves the open button; returns false (and points at the problem) if it is incomplete */
  const saveDraft = () => {
    if (problem) {
      setShowErrors(true);
      notify(problem, { tone: "error" });
      return false;
    }
    const clean = { ...draft, label: draft.label.trim(), options: draft.options.map((o) => o.trim()), target: draft.target.trim() };
    setButtons((prev) => prev.map((b) => (b.id === clean.id ? clean : b)));
    setDraft(clean);
    setShowErrors(false);
    setPublished((p) => ({ ...p, pending: true }));
    notify(`“${clean.label}” saved to draft`);
    return true;
  };
  const cancelDraft = () => {
    setDraft(buttons.find((b) => b.id === selectedId) ?? buttons[0]);
    setShowErrors(false);
  };
  const addButton = () =>
    guard(() => {
      const id = Math.max(...buttons.map((b) => b.id)) + 1;
      const b: MenuButton = { id, label: "New Button", hindi: "", action: "Show Answer", nextStep: "New Step", active: false, reply: "", options: [], target: "" };
      setButtons((prev) => [...prev, b]);
      setSelectedId(id);
      setDraft(b);
      setShowErrors(false);
      setPublished((p) => ({ ...p, pending: true }));
    });

  /** Header "Save Draft": saves the open tab's editor */
  const saveAll = () => {
    if (tab === "Buttons & Flows") {
      if (dirty) saveDraft();
      else notify("Draft saved — no new button changes");
    } else if (tab === "Questions & Answers") qaRef.current?.save();
    else if (tab === "Forms & Routing") formsRef.current?.save();
    else if (tab === "Settings") settingsRef.current?.save();
    else notify("Draft saved");
  };

  const ids = useMemo(() => buttons.map((b) => b.id), [buttons]);
  const drag = useReorder(ids, (from, to) => {
    setButtons((prev) => reorder(prev, from, to));
    setPublished((p) => ({ ...p, pending: true }));
  });

  /** Action-specific default target when the action changes */
  const withAction = (b: MenuButton, action: Action): MenuButton => ({
    ...b,
    action,
    target: action === "Open Form" ? FORM_TARGETS[0] : action === "Talk to Team" ? TEAM_TARGETS[0] : action === "Open Link" ? (b.action === "Open Link" ? b.target : "") : "",
    options: action === "Show Options" ? (b.options.length ? b.options : ["New Option"]) : b.options,
  });

  // Button waiting for delete confirmation (null = popup closed)
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const deleteTarget = buttons.find((b) => b.id === deleteId) ?? null;
  const closeDelete = useCallback(() => setDeleteId(null), []);
  const deleteButton = () => {
    const index = buttons.findIndex((b) => b.id === deleteId);
    const rest = buttons.filter((b) => b.id !== deleteId);
    setButtons(rest);
    // Deleting the open button moves the editor to its neighbour
    if (deleteId === selectedId) select(rest[Math.min(index, rest.length - 1)]);
    setPublished((p) => ({ ...p, pending: true }));
    setDeleteId(null);
    notify(`“${deleteTarget?.label}” deleted`);
  };

  const markDraft = () => setPublished((p) => ({ ...p, pending: true }));
  const panelClass = (name: string) => (tab === name ? "" : "hidden");
  const panelProps = (name: string) => ({ "aria-hidden": tab !== name, inert: tab !== name });

  const activeButtons = buttons.filter((b) => b.active);
  const t = (text: string) => (lang === "hi" ? HINDI[text] ?? text : text);
  const label = (b: MenuButton) => (lang === "hi" && b.hindi ? b.hindi : b.label);

  // ── Visitor Preview: null = the opening view (welcome, menu and the selected button's reply) ──
  const [preview, setPreview] = useState<PreviewMessage[] | null>(null);
  const [previewInput, setPreviewInput] = useState("");
  const [previewBusy, setPreviewBusy] = useState(false);
  const previewListRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    previewListRef.current?.scrollTo({ top: previewListRef.current.scrollHeight, behavior: "smooth" });
  }, [preview]);

  const welcomeText = lang === "hi" ? "नमस्ते 🙏\nमैं ऑर्गेनिक मित्र हूँ। बताइए, मैं आपकी क्या मदद कर सकती हूँ?" : "Namaste 🙏\nI’m Organic Mitra, Bharat Organic Expo’s assistant. How can I help you today?";
  const menuPills = () => activeButtons.map((b) => ({ label: label(b), run: () => pressPreview(b) }));
  const backToMenu = () => ({
    label: lang === "hi" ? "↩ मुख्य मेनू" : "↩ Main menu",
    run: () =>
      addPreview(lang === "hi" ? "मुख्य मेनू" : "Main menu", {
        from: "bot",
        text: lang === "hi" ? "और किसमें मदद करूँ?" : "What else can I help with?",
        at: timeNow(),
        pills: menuPills(),
      }),
  });

  /** Adds the visitor's message and the bot's reply; older buttons stop being clickable */
  const addPreview = (userText: string, reply: PreviewMessage) =>
    setPreview((prev) => [
      ...(prev ?? [{ from: "bot", text: welcomeText, at: timeNow() }]).map((m) => ({ ...m, pills: undefined })),
      { from: "user", text: userText, at: timeNow() },
      reply,
    ]);

  /** A menu button, as the website does it with the draft settings */
  const pressPreview = (b: MenuButton) => {
    const reply = t(b.reply) || "…";
    const base: PreviewMessage = { from: "bot", text: reply, at: timeNow() };
    if (b.action === "Show Options")
      return addPreview(label(b), { ...base, pills: [...b.options.filter((o) => o.trim()).map((o) => ({ label: t(o), run: () => askPreview(t(o)) })), backToMenu()] });
    if (b.action === "Open Link") return addPreview(label(b), { ...base, link: b.target, pills: [backToMenu()] });
    if (b.action === "Open Form") return addPreview(label(b), { ...base, note: `“${b.target || "Form"}” form opens here`, pills: [backToMenu()] });
    if (b.action === "Talk to Team") return addPreview(label(b), { ...base, note: `Hands over to ${b.target || "the team"}`, pills: [backToMenu()] });
    return addPreview(label(b), { ...base, pills: [backToMenu()] });
  };

  /** A typed question or a next option: the real bot answers with the draft knowledge */
  const askPreview = (question: string) => {
    const q = question.trim();
    if (!q || previewBusy) return;
    const history = (preview ?? [])
      .filter((m) => m.text && m.text !== "…")
      .map((m) => ({ role: m.from === "user" ? ("user" as const) : ("assistant" as const), content: m.text }))
      .slice(-10);
    setPreviewInput("");
    setPreviewBusy(true);
    addPreview(q, { from: "bot", text: "…", at: timeNow() });
    chatbotManagerApi
      .test({ question: q, mode: "draft", language: lang === "hi" ? "हिंदी" : "Auto", history })
      .then(
        (r): PreviewMessage => ({
          from: "bot",
          text: r.text,
          at: timeNow(),
          note: r.found ? undefined : lang === "hi" ? "पक्का जवाब नहीं — Review Queue में जाएगा" : "No verified answer — goes to the Review Queue",
          pills: [backToMenu()],
        })
      )
      .catch((e: Error): PreviewMessage => ({ from: "bot", text: e.message || "The AI could not reply.", at: timeNow(), note: "Error", pills: [backToMenu()] }))
      .then((reply) => setPreview((prev) => [...(prev ?? []).slice(0, -1), reply]))
      .finally(() => setPreviewBusy(false));
  };

  return (
    <ManagerStoreContext.Provider value={store}>
    <div className="min-h-[calc(100vh-100px)] w-full bg-white">
      <div className="flex min-w-0 flex-col px-[18px] pb-[16px] pt-[14px] text-[#0f172a]">
        {/* ── Header: title and subtitle over a navy rule, as in the Design House admin ── */}
        <div className="mb-[12px] flex flex-wrap items-end justify-between gap-[10px] border-b-[2px] border-[#22804b] pb-[10px]">
          <div className="flex min-w-0 items-center gap-[10px]">
            <div className="grid h-[38px] w-[38px] shrink-0 place-items-center rounded-[10px] bg-gradient-to-br from-[#15633a] to-[#166b40] text-white shadow-[0_6px_14px_-4px_rgba(21,99,58,0.45)] ring-2 ring-[#2f8a4c]/40">
              <Bot className="h-[19px] w-[19px]" />
            </div>
            <div className="min-w-0">
              <h1 className="text-[19px] font-bold leading-[1.15] tracking-[-0.018em] text-[#15633a]">Chatbot Manager</h1>
              <p className="mt-0.5 min-w-0 truncate text-[12.2px] font-medium text-[#6c7587]">
                {tab === "AI Knowledge & Answers" ? "Control Organic Mitra’s knowledge and responses" : "Control buttons, answers and the visitor journey"}
              </p>
            </div>
            <span
              title={initial.ai.configured ? `Replies come from OpenAI (${initial.ai.model}); the key is set in the backend .env` : "OPENAI_API_KEY is missing in the backend .env — the chatbot cannot reply"}
              className={`inline-flex shrink-0 items-center gap-[6px] whitespace-nowrap rounded-[5px] border px-[9px] py-[3px] text-[11.2px] font-bold shadow-xs ${
                initial.ai.configured ? "border-[#cfe9d6] bg-[#eefaf1] text-[#15803d]" : "border-[#f3c2c2] bg-[#fdf2f2] text-[#dc2626]"
              }`}
            >
              <Eye className="h-[13px] w-[13px]" /> {initial.ai.configured ? `AI connected • ${initial.ai.model}` : "AI key missing"}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-[8px]">
            {published.pending && (
              <span className="inline-flex h-[30px] items-center gap-[7px] whitespace-nowrap rounded-[6px] border border-[#fde68a] bg-[#fef3c7] px-[10px] text-[11.2px] font-bold text-[#b45309]">
                <span className="h-[8px] w-[8px] rounded-full bg-[#f59e0b]" /> Draft changes
              </span>
            )}
            <button
              type="button"
              onClick={() => setPreviewOpen(true)}
              className={outlineBtn}
            >
              <Eye className="h-[13px] w-[13px]" /> Preview
            </button>
            <button
              type="button"
              onClick={saveAll}
              className={outlineBtn}
            >
              <Save className="h-[13px] w-[13px]" /> Save Draft
            </button>
            <button
              type="button"
              onClick={() => setPublishTab("publish")}
              className={navyBtn}
            >
              <CloudUpload className="h-[13px] w-[13px]" /> Publish Changes
            </button>
          </div>
        </div>

        <DeleteButtonModal button={deleteTarget} onClose={closeDelete} onConfirm={deleteButton} />
        {previewOpen && <PreviewChatModal open buttons={buttons.map((b) => (b.id === draft.id ? draft : b))} hindi={HINDI} onClose={closePreview} />}
        <ConfirmDialog confirm={confirm} onClose={closeConfirm} />
        <ToastBar key={toast?.id} toast={toast} onDone={closeToast} />

        <PublishModal
          tab={publishTab}
          onTabChange={setPublishTab}
          onClose={() => setPublishTab(null)}
          versions={versions}
          hasDraft={published.pending}
          changes={changes}
          publishing={publishing}
          onPublish={publish}
          onRestore={(version) =>
            chatbotManagerApi
              .restore(version.minor)
              .then(() => {
                notify(`v1.${version.minor} restored as the draft`);
                // Every tab starts again from the restored draft
                onReload();
              })
              .catch((e: Error) => notify(e.message || "Could not restore this version.", { tone: "error" }))
          }
        />

        {/* ── Tabs ── */}
        <div className="flex flex-wrap items-end gap-[4px] border-b border-[#e2e8e4]">
          {TABS.map(({ label: name, icon: Icon }) => (
            <button
              key={name}
              type="button"
              onClick={() => setTab(name)}
              className={`-mb-px flex items-center gap-[7px] border-b-[2px] px-[12px] pb-[8px] pt-[4px] text-[12.2px] font-semibold transition ${
                tab === name ? "border-[#2f8a4c] text-[#15633a]" : "border-transparent text-[#68758d] hover:text-[#15633a]"
              }`}
            >
              <Icon className="h-[15px] w-[15px]" /> {name}
            </button>
          ))}
        </div>

        {/* Tab panels: only the open one is shown (the others stay mounted, keeping their edits) */}
        <div className="mt-[12px] grid">
          <div {...panelProps("Buttons & Flows")} className={`${panelClass("Buttons & Flows")} grid grid-cols-1 gap-[14px] xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]`}>
            {/* ── Left: menu + editor ── */}
            <div className="rounded-[7px] border border-[#e2e8e4] bg-white px-[16px] pb-[10px] pt-[8px] shadow-[0_1px_3px_0_rgba(0,0,0,0.02),0_0_0_1px_rgba(27,31,35,0.15)]">
              <div className={`${cardHead} -mx-[16px] -mt-[8px]`}>
                <CardTitle icon={Workflow} title="Welcome Menu" sub={`${activeButtons.length} active button${activeButtons.length === 1 ? "" : "s"}`} />
                <button
                  type="button"
                  onClick={addButton}
                  className="inline-flex h-[32px] items-center gap-[9px] rounded-[7px] border border-[#8fc9a0] bg-white px-[18px] text-[12.2px] font-medium text-[#15633a] transition hover:bg-[#f3f9f4]"
                >
                  <Plus className="h-[18px] w-[18px]" /> Add Button
                </button>
              </div>

              {/* Buttons table */}
              <div className="mt-[10px] overflow-hidden rounded-[8px] border border-[#eef0f2]">
                <div className="grid h-[34px] grid-cols-[37px_50px_180px_152px_145px_120px_1fr] items-center bg-[#15633a] px-[8px] text-[11.2px] font-bold uppercase tracking-wide text-white">
                  <span />
                  <span>Order</span>
                  <span>Button Label</span>
                  <span>Action</span>
                  <span>Next Step</span>
                  <span>Status</span>
                  <span className="text-center">Actions</span>
                </div>
                {buttons.map((b, i) => (
                  <div
                    key={b.id}
                    {...drag.row(b.id)}
                    onClick={() => select(b)}
                    className={`${drag.rowClass(b.id)} grid h-[45px] cursor-pointer grid-cols-[37px_50px_180px_152px_145px_120px_1fr] items-center border-t border-[#eef0f2] px-[8px] text-[12.2px] transition ${
                      selectedId === b.id ? "bg-[#ebf6ee]" : "hover:bg-[#f8faf9]"
                    }`}
                  >
                    <DragHandle props={drag.handle(b.id, b.label)} className="h-[28px] w-[22px]" />
                    <span className="text-[#0f172a]">{i + 1}</span>
                    <span className="truncate pr-[10px] text-[#0f172a]">{b.label}</span>
                    <span onClick={(e) => e.stopPropagation()} className="pr-[18px]">
                      <ActionSelect
                        value={b.action}
                        onChange={(action) => {
                          const next = withAction(b.id === draft.id ? draft : b, action);
                          update(b.id, { action, target: next.target, options: next.options });
                        }}
                      />
                    </span>
                    {/* Next Step: click to rename (Enter / Esc / click away to finish) */}
                    {editingStep === b.id ? (
                      <input
                        autoFocus
                        defaultValue={b.nextStep}
                        onClick={(e) => e.stopPropagation()}
                        onBlur={(e) => {
                          const v = e.target.value.trim();
                          if (v && v !== b.nextStep) update(b.id, { nextStep: v });
                          setEditingStep(null);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") e.currentTarget.blur();
                          if (e.key === "Escape") setEditingStep(null);
                        }}
                        maxLength={30}
                        aria-label={`Next step for ${b.label}`}
                        className="mr-[10px] h-[30px] min-w-0 rounded-[6px] border border-[#8fc9a0] px-[8px] text-[12.2px] outline-none"
                      />
                    ) : (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setEditingStep(b.id);
                        }}
                        title="Click to rename this step"
                        className="truncate pr-[10px] text-left text-[12.2px] text-[#0f172a] decoration-dotted underline-offset-4 hover:underline"
                      >
                        {b.nextStep}
                      </button>
                    )}
                    <span onClick={(e) => e.stopPropagation()}>
                      <Toggle on={b.active} onChange={() => update(b.id, { active: !b.active })} label={`${b.label} status`} />
                    </span>
                    <span className="flex justify-center gap-[6px]">
                      <button
                        type="button"
                        onClick={() => select(b)}
                        aria-label={`Edit ${b.label}`}
                        title="Edit"
                        className="grid h-[32px] w-[34px] place-items-center rounded-[7px] border border-[#dfe3e8] bg-white text-[#0f172a] transition hover:border-[#15633a] hover:text-[#15633a]"
                      >
                        <Pencil className="h-[16px] w-[16px]" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setDeleteId(b.id);
                        }}
                        disabled={buttons.length === 1}
                        aria-label={`Delete ${b.label}`}
                        title={buttons.length === 1 ? "The menu needs at least one button" : "Delete"}
                        className="grid h-[32px] w-[34px] place-items-center rounded-[7px] border border-[#dfe3e8] bg-white text-[#dc2626] transition hover:border-[#dc2626] hover:bg-[#fdf2f2] disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-[#dfe3e8] disabled:hover:bg-white"
                      >
                        <Trash2 className="h-[16px] w-[16px]" />
                      </button>
                    </span>
                  </div>
                ))}
              </div>

              {/* Editor */}
              <div className="mt-[8px] rounded-[10px] border border-[#eef0f2] px-[14px] pb-[6px] pt-[7px]">
                <p className="text-[13.2px] font-bold leading-tight text-[#15633a]">Edit Button: {draft.label || "Untitled"}</p>
                <div className="mt-[5px] grid grid-cols-2 gap-x-[24px] gap-y-[5px]">
                  <label>
                    <span className={editLabel}>
                      Button Label <span className="text-[#dc2626]">*</span>
                    </span>
                    <input value={draft.label} onChange={(e) => setDraft({ ...draft, label: e.target.value })} maxLength={30} aria-invalid={showErrors && !draft.label.trim()} className={`${editInput} ${showErrors && !draft.label.trim() ? "!border-[#dc2626]" : ""}`} />
                  </label>
                  <label>
                    <span className={editLabel}>Hindi Label</span>
                    <input value={draft.hindi} onChange={(e) => setDraft({ ...draft, hindi: e.target.value })} maxLength={30} className={editInput} />
                  </label>
                  <div>
                    <span className={editLabel}>
                      Action <span className="text-[#dc2626]">*</span>
                    </span>
                    <ActionSelect value={draft.action} onChange={(action) => setDraft(withAction(draft, action))} className="[&_select]:h-[32px] [&_select]:text-[12.2px]" />
                  </div>
                  <label className="row-span-1">
                    <span className={editLabel}>
                      Reply Message <span className="text-[#dc2626]">*</span>
                    </span>
                    <textarea
                      value={draft.reply}
                      onChange={(e) => setDraft({ ...draft, reply: e.target.value })}
                      rows={2}
                      maxLength={300}
                      aria-invalid={showErrors && !draft.reply.trim()}
                      className={`h-[40px] w-full resize-y rounded-[7px] border ${showErrors && !draft.reply.trim() ? "border-[#dc2626]" : "border-[#dfe3e8]"} bg-white px-[12px] py-[4px] text-[12.2px] leading-snug text-[#0f172a] outline-none transition focus:border-[#15633a] focus:ring-2 focus:ring-[#15633a]/15`}
                    />
                  </label>
                </div>

                <p className="mt-[5px] text-[12.2px] font-medium text-[#0f172a]">
                  {draft.action === "Open Link" ? "Link URL" : draft.action === "Open Form" ? "Form to Open" : draft.action === "Talk to Team" ? "Hand Over To" : "Next Options"}
                </p>
                <div className="mt-[3px] flex h-[30px] items-center gap-[16px]">
                  {draft.action === "Open Link" ? (
                    <input
                      value={draft.target}
                      onChange={(e) => setDraft({ ...draft, target: e.target.value })}
                      maxLength={200}
                      placeholder="e.g. bharatorganicexpo.com/registration/book-a-stand"
                      aria-label="Link URL"
                      aria-invalid={showErrors && !!problem && problem.includes("link")}
                      className={`${editInput} !h-[30px] ${showErrors && problem.includes("link") ? "!border-[#dc2626]" : ""}`}
                    />
                  ) : draft.action === "Open Form" || draft.action === "Talk to Team" ? (
                    <label className="relative block w-[300px]">
                      <select
                        value={draft.target}
                        onChange={(e) => setDraft({ ...draft, target: e.target.value })}
                        aria-label={draft.action === "Open Form" ? "Form to open" : "Team"}
                        className={`${selectClass} !h-[30px] !text-[12.2px]`}
                      >
                        {(draft.action === "Open Form" ? FORM_TARGETS : TEAM_TARGETS).map((o) => (
                          <option key={o} value={o}>
                            {o}
                          </option>
                        ))}
                      </select>
                      <ChevronDown className="pointer-events-none absolute right-[13px] top-1/2 h-[16px] w-[16px] -translate-y-1/2 text-[#0f172a]" />
                    </label>
                  ) : draft.action === "Show Answer" ? (
                    <span className="text-[12.2px] text-[#64748b]">No options — this button shows an answer.</span>
                  ) : draft.options.length === 0 ? (
                    <span className={`text-[12.2px] ${showErrors ? "text-[#dc2626]" : "text-[#64748b]"}`}>No options yet — add at least one for visitors to choose.</span>
                  ) : (
                    draft.options.map((o, idx) => (
                      <span
                        key={idx}
                        className={`flex h-[30px] min-w-0 flex-1 items-center rounded-[7px] border bg-white ${showErrors && !o.trim() ? "border-[#dc2626]" : "border-[#dfe3e8]"}`}
                      >
                        <input
                          value={o}
                          onChange={(e) => setDraft({ ...draft, options: draft.options.map((x, j) => (j === idx ? e.target.value : x)) })}
                          maxLength={30}
                          aria-label={`Option ${idx + 1}`}
                          className="h-full min-w-0 flex-1 rounded-l-[7px] bg-transparent px-[12px] text-[12.2px] text-[#0f172a] outline-none"
                        />
                        <button
                          type="button"
                          onClick={(e) => e.currentTarget.parentElement?.querySelector("input")?.select()}
                          aria-label={`Edit option ${idx + 1}`}
                          className="grid h-full w-[30px] shrink-0 place-items-center border-l border-[#dfe3e8] text-[#0f172a] hover:text-[#15633a]"
                        >
                          <Pencil className="h-[14px] w-[14px]" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDraft({ ...draft, options: draft.options.filter((_, j) => j !== idx) })}
                          aria-label={`Remove option ${idx + 1}`}
                          title="Remove option"
                          className="grid h-full w-[28px] shrink-0 place-items-center rounded-r-[7px] border-l border-[#dfe3e8] text-[#64748b] hover:bg-[#fdf2f2] hover:text-[#dc2626]"
                        >
                          <X className="h-[14px] w-[14px]" />
                        </button>
                      </span>
                    ))
                  )}
                </div>

                <div className="mt-[6px] flex items-end justify-between">
                  <div>
                    <button
                      type="button"
                      onClick={() => setDraft({ ...draft, options: [...draft.options, "New Option"] })}
                      disabled={draft.action !== "Show Options" || draft.options.length >= 4}
                      title={draft.action !== "Show Options" ? "Options are used with the “Show Options” action" : draft.options.length >= 4 ? "Up to 4 options" : undefined}
                      className="inline-flex h-[31px] items-center gap-[8px] rounded-[7px] border border-[#8fc9a0] bg-white px-[14px] text-[12.2px] font-medium text-[#15633a] transition hover:bg-[#f3f9f4] disabled:opacity-50"
                    >
                      <Plus className="h-[16px] w-[16px]" /> Add Option
                    </button>
                    <p className="mt-[4px] flex items-center gap-[10px] text-[11.2px] text-[#64748b]">
                      <Info className="h-[16px] w-[16px]" /> Button changes go live only after publishing.
                    </p>
                  </div>
                  <div className="flex items-center gap-[12px] pb-[4px]">
                    <button
                      type="button"
                      onClick={() => setDeleteId(draft.id)}
                      disabled={buttons.length === 1}
                      title={buttons.length === 1 ? "The menu needs at least one button" : undefined}
                      className="inline-flex h-[32px] items-center gap-[7px] rounded-[7px] border border-[#f3a5a5] bg-white px-[14px] text-[12.2px] font-medium text-[#dc2626] transition hover:bg-[#fdf2f2] disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-white"
                    >
                      <Trash2 className="h-[15px] w-[15px]" /> Delete
                    </button>
                    <button
                      type="button"
                      onClick={cancelDraft}
                      className="h-[32px] rounded-[7px] border border-[#d6dae0] bg-white px-[20px] text-[12.2px] font-medium text-[#0f172a] transition hover:border-[#15633a]"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={saveDraft}
                      className="h-[32px] rounded-[7px] bg-[#15633a] px-[26px] text-[12.2px] font-medium text-white shadow-sm transition hover:bg-[#0f3220] disabled:opacity-60"
                    >
                      Save Button
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* ── Right: visitor preview ──
                h-0 + min-h-full: as tall as the row (set by the editor on the left), never taller —
                a long conversation scrolls inside the chat instead of stretching the page */}
            <div className="flex h-0 min-h-full flex-col rounded-[7px] border border-[#e2e8e4] bg-white px-[16px] pb-[10px] pt-[10px] shadow-[0_1px_3px_0_rgba(0,0,0,0.02),0_0_0_1px_rgba(27,31,35,0.15)]">
              <div className={`${cardHead} -mx-[16px] -mt-[10px]`}>
                <CardTitle icon={Eye} title="Visitor Preview" sub="Preview of draft changes" />
                <div className="flex overflow-hidden rounded-[7px] border border-[#dfe3e8]">
                  {(["en", "hi"] as const).map((l) => (
                    <button
                      key={l}
                      type="button"
                      onClick={() => {
                        setLang(l);
                        setPreview(null);
                      }}
                      aria-pressed={lang === l}
                      className={`h-[32px] px-[16px] text-[12.2px] transition ${
                        lang === l ? "border border-[#8fc9a0] bg-[#ebf6ee] font-medium text-[#15633a]" : "text-[#334155] hover:bg-[#f8faf9]"
                      }`}
                    >
                      {l === "en" ? "English" : "हिंदी"}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-[10px] flex min-h-0 flex-1 flex-col overflow-hidden rounded-[20px] border border-[#e3eee6] bg-[#f3f9f4] shadow-[0_18px_50px_rgba(10,30,74,0.16)]">
                {/* Chat header (as on the website: navy with a gold line) */}
                <div className="flex h-[66px] shrink-0 items-center gap-[12px] bg-gradient-to-r from-[#124f2f] via-[#166b40] to-[#166b40] border-b-[3px] border-[#2f8a4c] px-[16px] text-white">
                  <span className="grid h-[46px] w-[46px] shrink-0 place-items-center rounded-full bg-white p-[6px] ring-2 ring-[#2f8a4c]/70">
                    <Image src={LOGO} alt="Organic Mitra" width={64} height={64} className="h-[32px] w-[36px] object-contain" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[15.2px] font-semibold leading-tight">Organic Mitra</p>
                    <p className="mt-[2px] text-[12.2px] text-white/90">Bharat Organic Expo Assistant</p>
                  </div>
                  <Minus className="h-[22px] w-[22px]" />
                  <button type="button" onClick={() => setPreview(null)} aria-label="Restart preview" title="Restart preview" className="ml-[16px] rounded-full transition hover:bg-white/10">
                    <X className="h-[22px] w-[22px]" />
                  </button>
                </div>

                {/* Messages: the opening view until the visitor clicks or types, then the conversation */}
                <div ref={previewListRef} className="flex min-h-0 flex-1 flex-col gap-[4px] overflow-y-auto px-[12px] pb-[8px] pt-[12px]">
                  {preview === null ? (
                  <>
                  <div className="flex items-start gap-[12px]">
                    <BotAvatar />
                    <div>
                      <div className="rounded-[16px] rounded-tl-[6px] bg-white text-[#1f3a2c] shadow-[0_1px_3px_rgba(10,30,74,0.10)] px-[13px] py-[8px] text-[12.2px] leading-snug">
                        {lang === "hi" ? "नमस्ते 🙏" : "Namaste 🙏"}
                        <br />
                        {lang === "hi" ? "मैं ऑर्गेनिक मित्र हूँ। बताइए, मैं आपकी क्या मदद कर सकती हूँ?" : "I’m Organic Mitra, Bharat Organic Expo’s assistant. How can I help you today?"}
                      </div>
                      <p className="mt-[4px] text-[11.2px] text-[#64748b]">11:30 AM</p>
                    </div>
                  </div>
                  <div className="ml-[46px] mt-[4px] flex flex-wrap gap-[6px]">
                    {activeButtons.map((b) => (
                      <Pill key={b.id} onClick={() => pressPreview(b)}>
                        {label(b)}
                      </Pill>
                    ))}
                  </div>

                  <div className="mt-[8px] flex flex-col items-end">
                    <span className="rounded-[16px] rounded-tr-[6px] bg-gradient-to-br from-[#166b40] to-[#15633a] text-white shadow-[0_2px_6px_rgba(21,99,58,0.25)] px-[16px] py-[8px] text-[12.2px]">{label(draft)}</span>
                    <span className="mt-[4px] flex items-center gap-[6px] pr-[18px] text-[11.2px] text-[#64748b]">
                      11:31 AM
                      <svg viewBox="0 0 24 24" fill="none" stroke="#15633a" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" className="h-[15px] w-[15px]" aria-hidden="true">
                        <path d="M2 12.5l4.5 4.5L15 8.5M10 16l1 1 8.5-8.5" />
                      </svg>
                    </span>
                  </div>

                  <div className="mt-[4px] flex items-start gap-[12px]">
                    <BotAvatar />
                    <div className="max-w-[290px]">
                      <div className="rounded-[16px] rounded-tl-[6px] bg-white text-[#1f3a2c] shadow-[0_1px_3px_rgba(10,30,74,0.10)] px-[13px] py-[8px] text-[12.2px] leading-snug">{t(draft.reply) || "…"}</div>
                      <p className="mt-[4px] text-[11.2px] text-[#64748b]">11:31 AM</p>
                    </div>
                  </div>
                  {draft.options.length > 0 && (
                    <div className="ml-[46px] mt-[4px] flex flex-wrap gap-[6px]">
                      {draft.options.map((o, idx) => (
                        <Pill
                          key={idx}
                          disabled={previewBusy}
                          onClick={() => {
                            // Continue from the shown exchange, then ask the bot
                            setPreview([
                              { from: "bot", text: welcomeText, at: timeNow() },
                              { from: "user", text: label(draft), at: timeNow() },
                              { from: "bot", text: t(draft.reply) || "…", at: timeNow() },
                            ]);
                            askPreview(t(o));
                          }}
                        >
                          {t(o)}
                        </Pill>
                      ))}
                    </div>
                  )}
                  </>
                  ) : (
                    preview.map((m, idx) =>
                      m.from === "user" ? (
                        <div key={idx} className="mt-[8px] flex flex-col items-end">
                          <span className="max-w-[85%] rounded-[16px] rounded-tr-[6px] bg-gradient-to-br from-[#166b40] to-[#15633a] text-white shadow-[0_2px_6px_rgba(21,99,58,0.25)] px-[16px] py-[8px] text-[12.2px]">{m.text}</span>
                          <span className="mt-[4px] pr-[18px] text-[11.2px] text-[#64748b]">{m.at}</span>
                        </div>
                      ) : (
                        <div key={idx} className="mt-[4px]">
                          <div className="flex items-start gap-[12px]">
                            <BotAvatar />
                            <div className="max-w-[290px]">
                              <div className="whitespace-pre-line rounded-[16px] rounded-tl-[6px] bg-white text-[#1f3a2c] shadow-[0_1px_3px_rgba(10,30,74,0.10)] px-[13px] py-[8px] text-[12.2px] leading-snug">
                                {m.text === "…" ? <span className="animate-pulse">{lang === "hi" ? "लिख रहा है…" : "Typing…"}</span> : m.text}
                              </div>
                              {m.link && (
                                <a
                                  href={/^https?:\/\//.test(m.link) ? m.link : `https://${m.link}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="mt-[6px] inline-flex max-w-full items-center rounded-[7px] px-[10px] py-[4px] text-[12.2px] border border-[#2f8a4c]/40 bg-[#fff6ef] font-semibold text-[#b84a08] transition hover:bg-[#ffecdf]"
                                >
                                  <span className="truncate">{m.link}</span>
                                </a>
                              )}
                              {m.note && <p className="mt-[4px] text-[11.2px] italic text-[#64748b]">{m.note}</p>}
                              <p className="mt-[4px] text-[11.2px] text-[#64748b]">{m.at}</p>
                            </div>
                          </div>
                          {m.pills && m.pills.length > 0 && (
                            <div className="ml-[46px] mt-[4px] flex flex-wrap gap-[6px]">
                              {m.pills.map((pill) => (
                                <Pill key={pill.label} onClick={pill.run} disabled={previewBusy}>
                                  {pill.label}
                                </Pill>
                              ))}
                            </div>
                          )}
                        </div>
                      )
                    )
                  )}
                </div>

                {/* Input: typed questions go to the real bot (draft knowledge) */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    askPreview(previewInput);
                  }}
                  className="flex shrink-0 items-center gap-[12px] border-t border-[#e3eee6] bg-white px-[14px] py-[8px]"
                >
                  <Paperclip className="h-[19px] w-[19px] text-[#64748b]" />
                  <input
                    value={previewInput}
                    onChange={(e) => setPreviewInput(e.target.value)}
                    maxLength={500}
                    placeholder={lang === "hi" ? "अपना सवाल लिखें..." : "Type your question..."}
                    aria-label="Preview question"
                    className="h-[32px] min-w-0 flex-1 rounded-full border border-[#d6e8da] px-[16px] text-[12.2px] text-[#1f3a2c] shadow-[0_1px_3px_0_rgba(0,0,0,0.02),0_0_0_1px_rgba(27,31,35,0.15)] outline-none placeholder:text-[#8a97ad] focus:border-[#166b40]"
                  />
                  <button
                    type="submit"
                    disabled={!previewInput.trim() || previewBusy}
                    aria-label="Send"
                    className="grid h-[32px] w-[36px] place-items-center rounded-full bg-gradient-to-br from-[#2f8a4c] to-[#15633a] text-white transition hover:brightness-110 disabled:opacity-50"
                  >
                    <Send className="h-[18px] w-[18px]" />
                  </button>
                </form>
              </div>

              <div className="mt-[10px] flex items-center justify-between text-[12.2px]">
                <div className="flex items-center gap-[12px]">
                  <span className="text-[#64748b]">Published version: v1.{published.version}</span>
                  <span className="h-[14px] w-px bg-[#cbd5e1]" />
                  {published.pending ? (
                    <span className="flex items-center gap-[7px] text-[#d97706]">
                      <span className="h-[9px] w-[9px] rounded-full bg-[#f59e0b]" /> Draft not published
                    </span>
                  ) : (
                    <span className="flex items-center gap-[7px] text-[#15803d]">
                      <span className="h-[9px] w-[9px] rounded-full bg-[#16a34a]" /> All changes published
                    </span>
                  )}
                </div>
                <button type="button" onClick={() => setPublishTab("history")} className="flex items-center gap-[7px] text-[#1d4ed8] hover:underline">
                  <History className="h-[17px] w-[17px]" /> Version History
                </button>
              </div>
            </div>
          </div>

          <div {...panelProps("Questions & Answers")} className={panelClass("Questions & Answers")}>
            <QuestionsAnswersTab ref={qaRef} onChange={markDraft} onOpenHistory={() => setPublishTab("history")} notify={notify} />
          </div>

          <div {...panelProps("AI Knowledge & Answers")} className={panelClass("AI Knowledge & Answers")}>
            <AIKnowledgeTab onChange={markDraft} onGoToTab={setTab} notify={notify} />
          </div>

          <div {...panelProps("Forms & Routing")} className={panelClass("Forms & Routing")}>
            <FormsRoutingTab ref={formsRef} onChange={markDraft} onOpenHistory={() => setPublishTab("history")} notify={notify} />
          </div>

          <div {...panelProps("Settings")} className={panelClass("Settings")}>
            <SettingsTab ref={settingsRef} onChange={markDraft} onOpenHistory={() => setPublishTab("history")} notify={notify} />
          </div>
        </div>
      </div>
    </div>
    </ManagerStoreContext.Provider>
  );
}

/** Loads the saved draft first, so every tab starts from what was saved */
export default function ChatbotManagerPage() {
  const [data, setData] = useState<ManagerData | null>(null);
  const [error, setError] = useState("");
  // Bumped to load again (Retry, or after "Restore to Draft")
  const [loadKey, setLoadKey] = useState(0);

  useEffect(() => {
    let alive = true;
    chatbotManagerApi
      .get()
      .then((res) => {
        if (!alive) return;
        // No settings in the answer (the backend was down or restarting): show Retry instead of breaking the page
        if (!res?.draft) {
          setError("Could not load the chatbot settings. Check that the backend is running, then retry.");
          return;
        }
        setData(res);
        setError("");
      })
      .catch((e: Error) => alive && setError(e.message || "Could not load the chatbot settings."));
    return () => {
      alive = false;
    };
  }, [loadKey]);

  if (!data) {
    return (
      <div className="flex min-h-[60vh] w-full flex-col items-center justify-center gap-[10px] bg-white text-[12.2px] text-[#475569]">
        {error ? (
          <>
            <p className="text-[#dc2626]">{error}</p>
            <button
              type="button"
              onClick={() => {
                setError("");
                setLoadKey((k) => k + 1);
              }}
              className="h-[34px] rounded-[7px] border border-[#d6dae0] bg-white px-[18px] font-medium text-[#0f172a] transition hover:border-[#15633a]"
            >
              Retry
            </button>
          </>
        ) : (
          <>
            <span className="h-[26px] w-[26px] animate-spin rounded-full border-[3px] border-[#cfe9d6] border-t-[#15633a]" aria-hidden="true" />
            Loading chatbot settings…
          </>
        )}
      </div>
    );
  }

  return (
    <ManagerEditor
      key={loadKey}
      initial={data}
      onReload={() => {
        setData(null);
        setLoadKey((k) => k + 1);
      }}
    />
  );
}
