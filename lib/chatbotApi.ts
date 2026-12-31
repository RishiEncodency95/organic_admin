import { api, getAccessToken, getApiBaseUrl } from "./api";

export interface ChatLead {
  name?: string;
  /** How the visitor confirmed they like to be addressed (Avani says "<salutation> ji") */
  salutation?: string;
  email?: string;
  phone?: string;
}

/** Avani's case notes for a chat (backend chat.memory): refreshed as the conversation goes on */
export interface ChatMemory {
  need?: string;
  urgency?: string;
  location?: string;
  preferences?: string;
  summary?: string;
  conclusion?: string;
  pending?: string;
  nextAction?: string;
  consent?: string;
  updatedAt?: string;
}

export interface ChatMessage {
  /** "agent": written by someone from the team after taking the chat over (live chat) */
  role: "user" | "assistant" | "agent";
  content: string;
  createdAt: string;
  flagged?: boolean;
  by?: string;
  event?: "joined" | "left";
  files?: ChatFile[];
}

export interface ChatFile {
  href: string;
  label: string;
  type?: string;
  size?: number;
}

export interface ChatRequest {
  type: "stall-quotation" | "sales-callback";
  stallSize?: string;
  company?: string;
  preferredTime?: string;
  createdAt?: string;
}

/**
 * A callback Avani arranged: the number (confirmed with a WhatsApp OTP, or not), when to call and in which language, and
 * what the call is about. "otp" / "details": still being arranged; "done": sent to the team; "unverified": ended without the
 * number confirmed by the OTP — not arranged, never sent to the team (26 Nov 2026).
 */
export interface ChatCallback {
  phone?: string;
  status?: "otp" | "details" | "confirm" | "done" | "unverified";
  channel?: "chat" | "call";
  requestedAt?: string;
  verifiedAt?: string;
  /** how often the visitor said they won't give the OTP (the callback waits for it) */
  otpDeclines?: number;
  /** "declined": the visitor didn't want to give the OTP; "failed": it couldn't be sent or didn't match; "off": switched off in Chatbot Settings; "urgent": an emergency, no OTP asked */
  otpSkipped?: "declined" | "failed" | "off" | "urgent";
  preferredTime?: string;
  /** the preferred time as a date, when it named one */
  callbackAt?: string;
  language?: string;
  reason?: string;
  summary?: string;
  completedAt?: string;
  whatsappVisitor?: boolean;
  whatsappAdmin?: boolean;
}

/** Admin → Chatbot Settings: what the chatbot sounds like */
export interface ChatbotVoice {
  provider: "elevenlabs" | "sarvam" | "cartesia";
  elevenVoiceId: string;
  /** the voice's name in ElevenLabs */
  elevenVoiceName: string;
  elevenSpeed: number;
  elevenStability: number;
  elevenSimilarity: number;
  sarvamSpeaker: string;
  sarvamPace: number;
  /** Sarvam's pitch (-1–1, 0 = the voice's own) and loudness (0.5–2, 1 = its own) — 28 Nov 2026 */
  sarvamPitch: number;
  sarvamLoudness: number;
  /** Cartesia's voice and its name; speed 0.6–1.5, volume 0.5–2, an emotion or "" (its own) — 27 Nov 2026 */
  cartesiaVoiceId: string;
  cartesiaVoiceName: string;
  cartesiaSpeed: number;
  cartesiaVolume: number;
  cartesiaEmotion: string;
}

/** minutes; 0 = unlimited (maxCallMinutes, dailyMinutes) */
export interface ChatbotCallLimits {
  maxCallMinutes: number;
  dailyMinutes: number;
  idleSeconds: number;
  /** seconds of silence before the call goes on hold by itself; 0 = never */
  holdAfterSeconds: number;
}

export interface ChatbotCallbackSettings {
  /** confirm the callback number with a WhatsApp OTP */
  otp: boolean;
  /** a callback left halfway goes to the team after this many minutes */
  idleMinutes: number;
}

/** Avani's Module 31: the chatbot's monthly AI and voice budget (₹; 0 = no limit), the protected reserve inside it, and
    who is emailed as it is used up */
export interface ChatbotBudget {
  monthlyInr: number;
  reserveInr: number;
  alertEmails: string[];
}

/** Module 31: a visitor's day in the typed chat (0 = no daily limit) */
export interface ChatbotFairUse {
  /** ordinary replies (not about our services or a need of theirs) */
  repliesPerDay: number;
  /** general questions (who the PM is, a recipe…) answered */
  generalPerDay: number;
}

/** off · ok · watch (50%) · alert (75%) · reduce (90%) · reserve (ordinary budget used) · stopped (whole budget used) */
export type BudgetLevel = "off" | "ok" | "watch" | "alert" | "reduce" | "reserve" | "stopped";

/** Where this month's spend stands against the budget */
export interface ChatbotBudgetStatus {
  level: BudgetLevel;
  /** YYYY-MM, India time */
  month: string;
  spentInr: number;
  monthlyInr: number;
  reserveInr: number;
  ordinaryInr: number;
  /** spent ÷ ordinary budget */
  ordinaryShare: number;
  /** thresholds crossed this month: "50" | "75" | "90" | "100" | "reserve" | "total" */
  alerts: { threshold: string; spentInr?: number; emailedTo?: string; createdAt?: string }[];
}

/** Admin → Chatbot Settings */
export interface ChatbotSiteSettings {
  name: string;
  /** the name in Devanagari, for the chat's Hindi lines */
  nameHi: string;
  /** uploaded image URL; "" = the built-in Avani picture */
  avatar: string;
  /** a call on hold ends after this many minutes */
  holdMinutes: number;
  voice: ChatbotVoice;
  /** how long the visitor is quiet before she answers in a call */
  endpointingMs: number;
  /** the website's voice call leaves out other voices in the room (off unless switched on) */
  separateVoices?: boolean;
  calls: ChatbotCallLimits;
  callback: ChatbotCallbackSettings;
  /** general questions (who the PM is, a recipe…) answered briefly per chat; then she checks whether anything about
      Bharat Organic Expo remains and closes politely (Module 31) */
  generalLimit: number;
  /** the website chat window's background: "default" (the cream ghat artwork) or "white" */
  background: ChatBackground;
  /** the chatbot on the website at all (off: the corner Avani and the chat are gone from the site) */
  chatbotOn?: boolean;
  /** off-topic messages a typed chat may have (0 = never), then the next one pauses the chat for `minutes` (a backend
      older than this page sends none) */
  offTopicBlock?: ChatbotOffTopicBlock;
  /** Module 31 (a backend older than this page sends none) */
  budget?: ChatbotBudget;
  fairUse?: ChatbotFairUse;
  /** this month's spend against the budget (null when it couldn't be read) */
  budgetStatus?: ChatbotBudgetStatus | null;
  /** each setting until it is saved (the .env, else built in) */
  defaults: {
    name: string;
    nameHi: string;
    holdMinutes: number;
    voice: ChatbotVoice;
    endpointingMs: number;
    separateVoices?: boolean;
    calls: ChatbotCallLimits;
    callback: ChatbotCallbackSettings;
    generalLimit: number;
    background?: ChatBackground;
    chatbotOn?: boolean;
    budget?: ChatbotBudget;
    fairUse?: ChatbotFairUse;
    offTopicBlock?: ChatbotOffTopicBlock;
  };
  /** which services have their API key in the backend .env */
  available: { elevenlabs: boolean; sarvam: boolean; deepgram: boolean; cartesia?: boolean };
  sarvamSpeakers: string[];
  /** the greeting the chatbot opens a call with, in Hindi and English (for "Hear this voice") */
  samples?: { hi: string; en: string };
}

export type ChatBackground = "default" | "white";

/** Off-topic messages allowed in a typed chat (0 = never paused for them), then it is paused for this many minutes */
export interface ChatbotOffTopicBlock {
  after: number;
  minutes: number;
}

export interface ElevenVoiceOption {
  id: string;
  name: string;
  category?: string;
  labels?: string;
  preview?: string;
}

export type ChatbotSettingsUpdate = Pick<
  ChatbotSiteSettings,
  "name" | "nameHi" | "avatar" | "holdMinutes" | "endpointingMs" | "separateVoices" | "calls" | "callback" | "generalLimit" | "background" | "chatbotOn"
> & { budget?: ChatbotBudget; fairUse?: ChatbotFairUse; offTopicBlock?: ChatbotOffTopicBlock };

export type InboxStatus = "New" | "In Progress" | "Follow-up" | "Assigned" | "Waiting for Visitor" | "Resolved";
export type InboxPriority = "High" | "Medium" | "Low";
export type InboxCategory = "lead" | "enquiry" | "support" | "feedback" | "complaint";
export type InboxActivity = { kind: "reply" | "note" | "event"; text: string; by?: string; at?: string };

/** The team's follow-up on a chat (Inbox & Leads) */
export interface ChatWorkflow {
  assignedTo?: string;
  team?: string;
  status?: InboxStatus;
  priority?: InboxPriority;
  followUpKind?: "date" | "review" | "assign" | "none";
  followUpAt?: string;
  resolvedAt?: string;
  spam?: boolean;
  seenAt?: string;
  updatedAt?: string;
  updatedBy?: string;
  activity?: InboxActivity[];
}

/** Saved inbox state for one record; fields left out are not changed */
export type WorkflowUpdate = Partial<Omit<ChatWorkflow, "updatedAt" | "updatedBy">> & { id: string };

export interface NewManualEnquiry {
  name: string;
  mobile?: string;
  email?: string;
  category: InboxCategory;
  type: string;
  topic: string;
  detail: string;
  priority: InboxPriority;
  assignedTo: string;
  team?: string;
  source: string;
  followUpAt?: string;
}

export interface ChatSummary {
  _id: string;
  sessionId: string;
  lead?: ChatLead;
  /** "Visitor 103.x.x.x" — the chat's name until the mobile number is verified */
  visitorName?: string;
  visitor?: { ip?: string; userAgent?: string };
  /** Blocked after three abusive messages */
  blocked?: boolean;
  /** Someone from the team has taken the chat over: Avani is not replying */
  agent?: { active: boolean; by?: string; since?: string };
  /** Closed by the team: the visitor's next message starts a new chat */
  closed?: boolean;
  /** When the mobile number in `lead` was verified with the WhatsApp OTP */
  phoneVerifiedAt?: string;
  feedback?: "yes" | "no";
  requests?: ChatRequest[];
  /** The callback Avani arranged (the latest one) */
  callback?: ChatCallback;
  /** The language the visitor wrote in */
  language?: "en" | "hi";
  /** Avani's case notes (need, location, pending, next step…) */
  memory?: ChatMemory;
  pageUrl?: string;
  enquiryId?: string;
  whatsappSentAt?: string;
  /** "manual" = added by hand in Inbox & Leads (only listed with source "all") */
  source?: "chat" | "manual" | "phone";
  manual?: { channel?: string; category?: InboxCategory; type?: string; topic?: string; detail?: string };
  workflow?: ChatWorkflow;
  /** A Book a Stand registration made with this lead's mobile number ("confirmed" once paid) */
  booking?: { status: string; paid: boolean };
  createdAt: string;
  updatedAt: string;
  messageCount: number;
  questionCount: number;
  firstQuestion?: ChatMessage;
  lastMessage?: ChatMessage;
}

export interface ChatDetail extends Omit<ChatSummary, "messageCount" | "questionCount" | "firstQuestion" | "lastMessage"> {
  messages: ChatMessage[];
}

export interface ChatListResponse {
  chats: ChatSummary[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface ChatStats {
  totals: {
    chats: number;
    leads: number;
    questions: number;
    replies: number;
    whatsappSent: number;
    engaged: number;
    verifiedLeads: number;
    handovers: number;
    feedbackYes: number;
    feedbackNo: number;
    unanswered: number;
    returningVisitors: number;
    /** chats in the period closed for abusive words (or by the team) */
    blocked?: number;
    /** visitors (IPs) blocked right now */
    blockedNow?: number;
  };
  popularQuestions: { question: string; count: number }[];
  /** Current team queue (all records, not just the date range) */
  followUp: { unassigned: number; overdue: number; dueToday: number; openComplaints: number };
  /** When the chatbot content was last published */
  contentUpdatedAt: string | null;
  daily: { date: string; chats: number; questions: number }[];
  topPages: { pageUrl: string; chats: number }[];
  latestQuestions: { _id: string; chatId: string; name?: string; content: string; createdAt: string }[];
}

export interface ChatQuery {
  from?: string;
  to?: string;
  search?: string;
  page?: number;
  limit?: number;
  /** "all": also enquiries added by hand and AI Calling phone calls (Inbox & Leads); "nophone": website chats and enquiries added by hand (Reports) */
  source?: "all" | "nophone";
}

/** Chatbot Usage: one website chat — its messages, time, voice calls and AI cost */
export interface ChatUsageRow {
  _id: string;
  sessionId: string;
  name: string | null;
  phone: string | null;
  ip: string | null;
  pageUrl: string | null;
  createdAt: string;
  lastAt: string;
  messages: number;
  visitorMessages: number;
  /** Time spent chatting (a long pause counts as five minutes) */
  chatSeconds: number;
  /** Voice calls on the website */
  calls: number;
  callSeconds: number;
  /** false: from before the cost was kept (17 Nov 2026) */
  tracked: boolean;
  cost: { usd: number; inr: number; llmUsd: number; sttUsd: number; ttsUsd: number } | null;
}

export interface ChatUsageTotals {
  chats: number;
  visitors: number;
  messages: number;
  visitorMessages: number;
  chatSeconds: number;
  calls: number;
  callSeconds: number;
  /** The period's AI and voice cost (₹), and its parts */
  cost: { usd: number; inr: number; llmInr: number; sttInr: number; ttsInr: number; unattachedInr: number; perChatInr: number };
  tokens: { in: number; out: number };
  sttMinutes: number;
  ttsChars: number;
  /** ₹ per USD today */
  rate: number;
  /** When the cost began to be kept */
  trackedSince: string | null;
}

/** ElevenLabs credits (characters) this month */
export type VoiceCredits =
  | { available: true; used: number; limit: number; left: number; resetAt: string | null; tier: string }
  | { available: false; reason: "no-key" | "permission" | "error"; message: string };

export interface ChatUsageResponse {
  totals: ChatUsageTotals;
  /** This month against the Module 31 budget (the website and AI Calling together); absent from an older backend */
  budget?: ChatbotBudgetStatus | null;
  chats: ChatUsageRow[];
  total: number;
  page: number;
  pages: number;
}

const toQuery = (q: ChatQuery) => {
  const params = new URLSearchParams();
  Object.entries(q).forEach(([k, v]) => {
    if (v !== undefined && v !== "") params.set(k, String(v));
  });
  const s = params.toString();
  return s ? `?${s}` : "";
};

export const chatbotApi = {
  /** Avani's steps since `after` (ms), for the Demo Bot page */
  demoTrace: (after: number) => api.get<{ now: number; events: DemoTraceEvent[] }>(`/admin/chatbot/demo/trace?after=${after}`, { forceFresh: true }),
  /** Demo Bot → Voice separation: a recording's voices told apart by Deepgram, as the website's voice call does */
  voicesDemo: (audio: Blob) => {
    const form = new FormData();
    form.append("audio", audio, `voices.${audio.type.includes("ogg") ? "ogg" : audio.type.includes("mp4") ? "m4a" : "webm"}`);
    return api.postForm<VoicesDemo>("/admin/chatbot/demo/voices", form, { timeoutMs: 45_000 });
  },
  list: (q: ChatQuery = {}, fresh = false) => api.get<ChatListResponse>(`/admin/chats${toQuery(q)}`, { forceFresh: fresh }),
  stats: (q: Pick<ChatQuery, "from" | "to"> = {}) => api.get<ChatStats>(`/admin/chats/stats${toQuery(q)}`),
  /** ElevenLabs credits left this month (Chatbot Overview) */
  voiceCredits: () => api.get<VoiceCredits>("/admin/chatbot/voice-credits", { forceFresh: true }),
  /** Chatbot Usage: visitors, chat time, voice calls and the AI cost, for the period and chat by chat */
  usage: (q: Pick<ChatQuery, "from" | "to" | "search" | "page"> = {}) => api.get<ChatUsageResponse>(`/admin/chats/usage${toQuery(q)}`, { forceFresh: true }),
  get: (id: string, fresh = false) => api.get<ChatDetail>(`/admin/chats/${id}`, { forceFresh: fresh }),
  /** Live chat: Avani stops replying and the team writes to the visitor */
  takeover: (id: string) => api.post<ChatDetail>(`/admin/chats/${id}/takeover`),
  /** Avani replies to the visitor again */
  release: (id: string) => api.post<ChatDetail>(`/admin/chats/${id}/release`),
  reply: (id: string, text: string) => api.post<ChatDetail>(`/admin/chats/${id}/reply`, { text }),
  /** The whole chat in another language, to read (the chat isn't changed): each message's translation by its place */
  translate: (id: string, language: string) =>
    api.post<{ language: string; texts: (string | null)[]; cached: boolean }>(`/admin/chats/${id}/translate`, { language }, { timeoutMs: 180000 }),
  /** A photo, PDF or document to the visitor, with an optional caption */
  attach: (id: string, file: File, text?: string) => {
    const form = new FormData();
    form.append("file", file);
    if (text) form.append("text", text);
    return api.postForm<ChatDetail>(`/admin/chats/${id}/attach`, form, { timeoutMs: 120000 });
  },
  /** Admin → Chatbot Settings: name, avatar and hold time (live on the website at once) */
  settings: () => api.get<ChatbotSiteSettings>("/admin/chatbot/settings", { forceFresh: true }),
  saveSettings: (s: ChatbotSettingsUpdate) => api.put<ChatbotSiteSettings>("/admin/chatbot/settings", s),
  /** Which service speaks (Service Keys & Credits' switches): only that one; the rest of the voice settings stay */
  setVoiceProvider: (provider: ChatbotVoice["provider"]) =>
    api.put<{ provider: ChatbotVoice["provider"]; voice: ChatbotVoice }>("/admin/chatbot/settings/voice-provider", { provider }),
  /** Voice Studio: the voices and how each speaks, saved on their own (which service speaks: setVoiceProvider) */
  saveVoice: (voice: Omit<ChatbotVoice, "provider">) => api.put<{ voice: ChatbotVoice }>("/admin/chatbot/settings/voice", voice),
  /** The voices of ElevenLabs (the one in use first) and Cartesia */
  voices: () =>
    api.get<{
      elevenlabs: ElevenVoiceOption[];
      error: string;
      cartesia?: ElevenVoiceOption[];
      cartesiaError?: string;
    }>("/admin/chatbot/settings/voices", { forceFresh: true }),
  /** One line in this voice (saved or not), as an MP3 */
  tryVoice: async (voice: ChatbotVoice, text?: string): Promise<Blob> => {
    const token = getAccessToken();
    // Signed in by the Bearer token, as the other API calls (with credentials: "include" the backend's CORS answer,
    // Access-Control-Allow-Headers: *, doesn't cover the Authorization header and the browser blocks the request)
    const res = await fetch(`${getApiBaseUrl()}/admin/chatbot/settings/voice-test`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify({ voice, text }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => null);
      throw new Error(data?.message || "Couldn't play this voice");
    }
    return res.blob();
  },
  saveWorkflow: (items: WorkflowUpdate[]) => api.put<{ matched: number; modified: number }>("/admin/chats/workflow", { items }),
  createManual: (enquiry: NewManualEnquiry) => api.post<{ id: string; createdAt: string }>("/admin/chats/manual", enquiry),
};

/* ── AI Training: what the team teaches Avani (instructions, notes, files) ── */

export type TrainingKind = "instruction" | "note" | "file";

export interface TrainingItem {
  _id: string;
  kind: TrainingKind;
  title: string;
  content: string;
  /** Notes and files: always in the assistant's mind, instead of found by search */
  always: boolean;
  enabled: boolean;
  file?: { name?: string; mime?: string; size?: number; pages?: number };
  chars: number;
  /** Searchable passages made from it */
  passages: number;
  createdBy?: string;
  updatedBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface TrainingOverview {
  items: TrainingItem[];
  counts: { website: number; taught: number };
  /** Size of the instructions and always-known notes in the assistant's rules, and its limit */
  rulesChars: number;
  maxRulesChars: number;
  model: string;
  voiceModel: string;
  aiReady: boolean;
}

export interface TrainingTestReply {
  text: string;
  files?: { href: string; label: string }[];
  link?: { href: string; label: string };
  searched: { query: string; results: { title: string; url: string; text: string }[] }[];
  /** The steps it took, in order: the workflow's node ids (trigger, agent, website, knowledge, contact, tools, decide, lead, reply, ending) */
  trace: string[];
  /** The tester said they were done: the reply was the ending message */
  finished: boolean;
}

/** The greeting lines; again / callAgain use {name} where the visitor's name goes */
export interface GreetingLines {
  title: string;
  chat: string;
  call: string;
  again: string;
  callAgain: string;
}

export interface ContactDetails {
  phones: string[];
  emails: string[];
  whatsapp: string;
  address: string;
  hours: string;
  website: string;
}

/** AI Training → Warning messages: the words of Avani's warnings for abusive language ({name} = the visitor's name) */
export interface WarningLines {
  first: string;
  second: string;
  third: string;
  thirdCall: string;
  blocked: string;
  blockedForever: string;
  callEnded: string;
  apology: string;
}

export interface ChatbotSettings {
  greeting: { en: GreetingLines; hi: GreetingLines };
  ending: { en: string; hi: string };
  contact: ContactDetails;
  warnings: { en: WarningLines; hi: WarningLines };
  /** The built-in lines and the Contact page's details */
  defaults: { greeting: { en: GreetingLines; hi: GreetingLines }; ending: { en: string; hi: string }; contact: ContactDetails; warnings: { en: WarningLines; hi: WarningLines } };
  /** Which parts the team has saved (the others are the defaults) */
  saved: { greeting: boolean; ending: boolean; contact: boolean; warnings: boolean };
  updatedBy?: string;
  updatedAt?: string;
}

/** What Avani already knows without being taught */
export interface KnowledgeOverview {
  basics: { title: string; url: string; text: string }[];
  services: string[];
  documents: { title: string; category?: string; fileSize?: string }[];
  pages: { url: string; title: string; passages: number; text: string; checkedAt: string }[];
  rules: { title: string; text: string }[];
}

/* ── AI Training → Emotions: the team's scripts for feelings (only the closest go with a reply) ── */
export type EmotionScript = { id: string; no: string; title: string; phrases: string[]; hi: string; en: string; level: number; enabled: boolean; updatedAt?: string };
export type EmotionGroup = { group: string; guide: string; guideId?: string; scripts: EmotionScript[] };
export type EmotionsPreview = { group: string; guide: string; scripts: { no: string; title: string; hi: string; en: string; level: number }[] };
export type EmotionDraft = { group?: string; title?: string; phrases?: string; hi?: string; en?: string; level?: number; enabled?: boolean };
export const emotionsApi = {
  list: () => api.get<{ groups: EmotionGroup[]; scripts: number }>("/admin/chats/training/emotions", { forceFresh: true }),
  /** A document pasted as it is: read (preview) or saved (a group of that name is replaced) */
  importText: (text: string, preview: boolean, group?: string) =>
    api.post<EmotionsPreview & { scripts: EmotionsPreview["scripts"] & number }>("/admin/chats/training/emotions/import", { text, preview, ...(group ? { group } : {}) }),
  create: (d: EmotionDraft) => api.post<{ id: string }>("/admin/chats/training/emotions", d),
  update: (id: string, d: EmotionDraft) => api.put<{ id: string }>(`/admin/chats/training/emotions/${encodeURIComponent(id)}`, d),
  remove: (id: string) => api.delete<null>(`/admin/chats/training/emotions/${encodeURIComponent(id)}`),
  removeGroup: (name: string) => api.delete<{ deleted: number }>(`/admin/chats/training/emotions/group?group=1&name=${encodeURIComponent(name)}`),
};

/* ── AI Chatbot → Off-topic Alerts (developers): a WhatsApp alert once a chat passes `after` off-topic messages ── */
export type OffTopicKind = "coding" | "system" | "general" | "romance" | "abuse";
export interface OffTopicAlertSettings {
  enabled: boolean;
  /** WhatsApp numbers, digits only (10, or with the country code) */
  numbers: string[];
  /** the alert goes once a chat has had more off-topic messages than this */
  after: number;
}
export interface OffTopicChat {
  id: string;
  name: string;
  ip: string;
  count: number;
  byKind: Partial<Record<OffTopicKind, number>>;
  lastAt: string | null;
  alertedAt: string | null;
  alertedTo: string[];
  /** blocked now (the team's block of the IP, or their browser's for abusive words); null: active */
  block: { until: string; permanent: boolean; wholeIp: boolean } | null;
}
export interface OffTopicAlertsView {
  settings: OffTopicAlertSettings;
  defaults: OffTopicAlertSettings;
  chats: OffTopicChat[];
  /** the WhatsApp template (Message Templates): switched on, and its AiSensy campaign ("" = sent as text) */
  template: { enabled: boolean; campaignName: string } | null;
}
export const offTopicAlertsApi = {
  get: () => api.get<OffTopicAlertsView>("/admin/chatbot/offtopic-alerts", { forceFresh: true }),
  save: (s: OffTopicAlertSettings) => api.put<OffTopicAlertsView>("/admin/chatbot/offtopic-alerts", s),
  /** A test alert with the template's sample values (the saved numbers when none are given) */
  test: (numbers?: string[]) => api.post<{ sentTo: string[]; note?: string }>("/admin/chatbot/offtopic-alerts/test", numbers?.length ? { numbers } : {}),
};

/* ── AI Chatbot → Cost Analytics: every service's cost for a period (OpenAI, Deepgram, Sarvam, ElevenLabs, Plivo) ── */
export type CostService = "openai" | "deepgram" | "sarvam" | "elevenlabs" | "cartesia" | "plivo" | "older";
/** ₹ by service; `older`: speech-to-text and voice from before 26 Nov 2026, not kept by service */
export type CostSplitInr = Record<CostService, number> & { total: number };
export interface CostingView {
  /** India days, YYYY-MM-DD */
  from: string;
  to: string;
  /** ₹ per US$ the dollar-billed services were turned into rupees at (today's rate) */
  usdInr: number;
  totals: CostSplitInr;
  days: (CostSplitInr & { day: string })[];
  /** ₹ for today, yesterday and this month, whatever the period */
  quick: { today: number; yesterday: number; month: number };
  /** the website chatbot (typed chat and its voice call) and the AI phone calls (their AI services and Plivo) */
  sources: { website: number; phone: number };
  /** …each one service by service (an older backend sends none) */
  sourceSplit?: { website: CostSplitInr; phone: CostSplitInr };
  /** what each service did in the period */
  used: {
    openai: { tokensIn: number; tokensCached: number; tokensOut: number; replies: number; sttMinutes: number; ttsChars: number };
    deepgram: { minutes: number };
    sarvam: { minutes: number; chars: number };
    elevenlabs: { chars: number };
    cartesia?: { chars: number };
    plivo: { calls: number; minutes: number; billedMinutes: number };
    /** speech heard and spoken before 26 Nov 2026, not kept by service */
    older: { minutes: number; chars: number };
    website: { calls: number; minutes: number };
  };
  /** each service's rate in ₹ */
  rates: {
    openai: { model: string; inPer1M: number; cachedPer1M: number; outPer1M: number; sttPerMin: number; ttsPer1KChars: number };
    deepgram: { perMin: number };
    sarvam: { sttPerMin: number; ttsPer1KChars: number };
    elevenlabs: { ttsPer1KChars: number };
    cartesia?: { ttsPer1KChars: number };
    /** Plivo's own charges this period, on average a minute (null: no call minutes) */
    plivo: { perMin: number | null };
  };
  /** one OpenAI reply on average (₹; null until replies are counted) */
  perReply: number | null;
  /** chats and phone calls that used the AI services in the period, and what one cost on average (₹) */
  chats: number;
  avgPerChat: number;
  top: (CostSplitInr & { sessionId: string; chatId: string | null; name: string; phone: string; ip: string; source: "website" | "phone" })[];
}
export const costingApi = {
  get: (from: string, to: string) => api.get<CostingView>(`/admin/chatbot/costs?from=${from}&to=${to}`, { forceFresh: true }),
};

/* ── AI Chatbot → Service Keys & Credits ── */
export type ServiceCredits = { state: "ok" | "low" | "empty" | "unknown" | "error"; text: string; used?: number; limit?: number; left?: number; resetAt?: string | null; short?: string };
export type ServiceView = {
  id: string;
  name: string;
  use: string;
  // (Cartesia: "list" — the account speaking from Cartesia Keys, by name)
  key: { source: "list" | "admin" | "env" | "none" | "telephony"; masked: string; account?: string };
  credits: ServiceCredits;
  editable: boolean;
  /** Cartesia: its Admin key, only to read the credits (saved and removed by its own id, "cartesiaAdmin") */
  extraKey?: { id: string; source: "list" | "admin" | "env" | "none"; masked: string; account?: string };
};
export type ServiceKeysView = { services: ServiceView[]; spend: { month: string; openai: number; listening: number; voice: number; total: number } | null };
/** Cartesia Keys (admin → AI Chatbot, 28 Nov 2026): Cartesia accounts lined up for Avani's voice */
export type CartesiaKeyStatus = "in_use" | "queued" | "used_up" | "refused";
export type CartesiaKeyRow = {
  id: string;
  name: string;
  apiKey: string;
  adminKey: string;
  planCredits: number;
  total: number;
  used: number;
  left: number;
  /** "cartesia": its balance from Cartesia (Admin key); "app": counted by this app */
  creditsFrom: "cartesia" | "app";
  spentThisMonth: number;
  status: CartesiaKeyStatus;
  usedUpAt: string | null;
  why: string;
  addedAt: string;
};
export type CartesiaKeysView = {
  accounts: CartesiaKeyRow[];
  summary: { accounts: number; total: number; used: number; left: number; inUse: string | null; queued: number; usedUp: number };
};
export type CartesiaKeyInput = { name?: string; apiKey?: string; adminKey?: string; removeAdminKey?: boolean; planCredits?: number };
export const cartesiaKeysApi = {
  list: (fresh = false) => api.get<CartesiaKeysView>(`/admin/cartesia-keys${fresh ? "?fresh=1" : ""}`, { forceFresh: true }),
  /** Its keys checked with Cartesia, then added at the end of the line */
  add: (input: CartesiaKeyInput) => api.post<{ id: string }>("/admin/cartesia-keys", input),
  /** A key left empty stays as it is */
  update: (id: string, input: CartesiaKeyInput) => api.patch<{ id: string }>(`/admin/cartesia-keys/${id}`, input),
  remove: (id: string) => api.delete<{ id: string }>(`/admin/cartesia-keys/${id}`),
};

export const serviceKeysApi = {
  get: (fresh = false) => api.get<ServiceKeysView>(`/admin/service-keys${fresh ? "?fresh=1" : ""}`, { forceFresh: true }),
  /** A new key for Deepgram, Sarvam, ElevenLabs or Cartesia: checked with the provider, then used at once */
  save: (provider: string, key: string) => api.put<{ id: string }>(`/admin/service-keys/${provider}`, { key }),
  remove: (provider: string) => api.delete<{ id: string }>(`/admin/service-keys/${provider}`),
};

/** Developers: one step Avani took (admin → AI Chatbot → Demo Bot) */
/** Demo Bot → Voice separation: each voice's turns, and what Avani keeps (the first voice) and leaves out */
export type VoicesDemo = {
  main: number;
  speakers: number;
  turns: { speaker: number; text: string; start: number; end: number }[];
  kept: string;
  left: string;
  seconds: number;
  tookMs: number;
  model: string;
};

export type DemoTraceEvent = { at: number; session: string; kind: "chat" | "voice" | "phone"; step: string; label?: string; ms?: number };

export const chatTrainingApi = {
  get: () => api.get<TrainingOverview>("/admin/chats/training", { forceFresh: true }),
  settings: () => api.get<ChatbotSettings>("/admin/chats/training/settings", { forceFresh: true }),
  /** null for a part puts it back to the built-in one */
  saveSettings: (patch: { greeting?: ChatbotSettings["greeting"] | null; ending?: ChatbotSettings["ending"] | null; contact?: ContactDetails | null; warnings?: ChatbotSettings["warnings"] | null }) =>
    api.put<ChatbotSettings>("/admin/chats/training/settings", patch),
  knowledge: () => api.get<KnowledgeOverview>("/admin/chats/training/knowledge", { forceFresh: true }),
  add: (item: { kind: "instruction" | "note"; title: string; content: string; always?: boolean }) => api.post<TrainingItem>("/admin/chats/training", item),
  upload: (file: File, title: string, always: boolean) => {
    const form = new FormData();
    form.append("file", file);
    form.append("title", title);
    form.append("always", String(always));
    return api.postForm<TrainingItem>("/admin/chats/training/file", form, { timeoutMs: 180000 });
  },
  update: (id: string, change: Partial<Pick<TrainingItem, "title" | "content" | "enabled" | "always">>) => api.put<TrainingItem>(`/admin/chats/training/${id}`, change),
  remove: (id: string) => api.delete<null>(`/admin/chats/training/${id}`),
  test: (message: string, history: { role: "user" | "assistant"; content: string }[]) =>
    api.post<TrainingTestReply>("/admin/chats/training/test", { message, history }, { timeoutMs: 90000 }),
  /** A test reply read out in Avani's own voice (MP3) */
  speak: async (text: string): Promise<Blob> => {
    const token = getAccessToken();
    const res = await fetch(`${getApiBaseUrl()}/admin/chats/training/speak?text=${encodeURIComponent(text.slice(0, 600))}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      credentials: "include",
    });
    if (!res.ok) throw new Error("Couldn't read the reply out");
    return res.blob();
  },
  /** A recording of the admin speaking, written down by OpenAI (Hindi or English, found by itself) */
  transcribe: async (audio: Blob): Promise<string> => {
    const form = new FormData();
    form.append("audio", audio, `speech.${/mp4/.test(audio.type) ? "m4a" : /ogg/.test(audio.type) ? "ogg" : "webm"}`);
    const data = await api.postForm<{ text: string }>("/chat/transcribe", form, { timeoutMs: 60000 });
    return (data?.text || "").trim();
  },
  /** Makes any missing passages of what was taught again */
  reindex: () => api.post<{ pages?: number; passages?: number; embedded?: number; skipped?: string }>("/admin/chats/reindex", undefined, { timeoutMs: 300000 }),
};

/* ── Chat Visitors: one row per visitor (by IP) with block / close / delete controls ── */

export type VisitorStatus = "active" | "blocked";
// ("named": a name saved in the chat — a real customer; "unnamed": only their IP — 28 Nov 2026)
export type VisitorFilter = "all" | VisitorStatus | "open" | "closed" | "named" | "unnamed";

/** What a visitor's (or a chat's) AI services cost, in ₹, by service: OpenAI, Deepgram, Sarvam, ElevenLabs; `older`:
    speech-to-text and voice from before 26 Nov 2026, not kept by service */
export interface VisitorCost {
  total: number;
  openai: number;
  deepgram: number;
  sarvam: number;
  elevenlabs: number;
  cartesia?: number;
  older: number;
}

export interface ChatVisitor {
  /** The visitor: their browser's id (or, for a chat from before 5 Dec 2026, that chat's session); an IP for a blocked
      IP with no chats left */
  key: string;
  ip: string;
  /** How many visitors chat from this IP (one Wi-Fi, several people) */
  sameIp?: number;
  /** Blocked: this visitor's browser only, or everyone on the IP */
  blockScope?: "visitor" | "ip";
  name: string;
  phone: string;
  email: string;
  userAgent: string;
  language?: "en" | "hi";
  pageUrl: string;
  chats: number;
  messages: number;
  firstAt: string;
  lastAt: string;
  lastChatId: string;
  lastMessage?: ChatMessage;
  chatOpen: boolean;
  closedAt?: string;
  /** Set when the latest chat's messages were cleared by the team */
  clearedAt?: string;
  status: VisitorStatus;
  blockedUntil?: string;
  blockedForever?: boolean;
  blockReason?: string;
  blockedBy?: string;
  strikes: number;
  /** their chats' AI cost (a backend older than this page sends none) */
  cost?: VisitorCost;
}

export interface ChatVisitorCounts {
  all: number;
  active: number;
  blocked: number;
  open: number;
  closed: number;
  today: number;
  /** a name saved in the chat (real customers), and only their IP known; new: their first chat was in the period */
  named?: number;
  unnamed?: number;
  newVisitors?: number;
  /** all visitors' AI cost (₹), on average per visitor who chatted, and the dollar's rate used */
  costInr?: number;
  avgCostInr?: number;
  usdInr?: number;
}

export interface VisitorChat {
  _id: string;
  sessionId: string;
  lead?: ChatLead;
  pageUrl?: string;
  language?: "en" | "hi";
  closed: boolean;
  closedAt?: string;
  closedBy?: string;
  createdAt: string;
  updatedAt: string;
  /** (`at`: the message's place in the whole chat, as the chat's translation gives each one) */
  messages: (ChatMessage & { at?: number })[];
  /** this chat's AI cost (₹) */
  costInr?: number;
}

export interface ChatVisitorDetail {
  key: string;
  ip: string;
  blockScope?: "visitor" | "ip";
  status: VisitorStatus;
  chats: VisitorChat[];
  /** all their chats' AI cost (₹) by service, and the dollar's rate used */
  cost?: VisitorCost;
  usdInr?: number;
}

const ipPath = (ip: string) => `/admin/chats/visitors/${encodeURIComponent(ip)}`;

export const chatVisitorsApi = {
  /** `from` / `to` (ISO): the visitors who chatted in that period, and what it cost then */
  list: (q: { search?: string; status?: VisitorFilter; from?: string; to?: string } = {}) =>
    api.get<{ visitors: ChatVisitor[]; counts: ChatVisitorCounts }>(
      `/admin/chats/visitors?${new URLSearchParams(Object.entries(q).filter(([, v]) => v) as [string, string][])}`,
      { forceFresh: true },
    ),
  /* `key`: a visitor (ChatVisitor.key) — or an IP, for everyone on it (Off-topic Alerts) */
  get: (key: string) => api.get<ChatVisitorDetail>(ipPath(key), { forceFresh: true }),
  /** Until the team lifts it, or for `hours` (it ends by itself) */
  /** `scope` "ip": everyone on the visitor's IP; otherwise this visitor's browser only */
  block: (key: string, reason?: string, hours?: number, scope?: "visitor" | "ip") => api.post<null>(`${ipPath(key)}/block`, { reason, ...(hours ? { hours } : {}), ...(scope ? { scope } : {}) }),
  unblock: (key: string, scope?: "visitor" | "ip") => api.post<null>(`${ipPath(key)}/unblock`, scope ? { scope } : undefined),
  close: (ip: string) => api.post<{ closed: number }>(`${ipPath(ip)}/close`),
  /** Empties the chat (the visitor stays in the list); deleteHistory removes the chats altogether */
  clear: (ip: string, scope: "last" | "all") => api.post<{ cleared: number }>(`${ipPath(ip)}/clear?scope=${scope}`),
  deleteHistory: (ip: string, scope: "last" | "all") => api.delete<{ deleted: number }>(`${ipPath(ip)}/history?scope=${scope}`),
  /** Every chat of the visitors ticked in the list, at once */
  deleteMany: (keys: string[]) => api.post<{ visitors: number; deleted: number }>(`/admin/chats/visitors/delete`, { keys }),
};
