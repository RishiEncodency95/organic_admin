import { api, getAccessToken, getApiBaseUrl } from "./api";
import type { ChatMemory } from "./chatbotApi";

/*
 * AI Calling — Organic Mitra on phone calls through Plivo (backend modules/calling). A call's conversation is a chat with
 * source "phone" (Chat Conversations / Chatbot Leads); these are the calls themselves: who, when, how long, how it
 * ended, its recording and its cost; and what the calls run on: voice agents, their knowledge files, telephony
 * accounts and numbers, bulk-calling lists and API keys.
 */

export type CallStatus = "queued" | "ringing" | "in-progress" | "completed" | "no-answer" | "busy" | "failed" | "cancelled";
export type CallDirection = "inbound" | "outbound";

export interface PhoneCallView {
  _id: string;
  callUuid?: string;
  direction: CallDirection;
  from?: string;
  to?: string;
  /** The other side of the call (the caller, or the person called): a 10-digit mobile when Indian */
  customer?: string;
  sessionId?: string;
  status: CallStatus;
  /** Outbound: why Organic Mitra called, and who placed the call */
  purpose?: string;
  placedBy?: string;
  agentId?: string;
  agentName: string | null;
  configId?: string;
  numberId?: string;
  campaignId?: string;
  answeredAt?: string;
  endedAt?: string;
  durationSec: number;
  billedSec?: number;
  hangupCause?: string;
  hangupSource?: string;
  /** Plivo's charge in USD, and in rupees at the call's day's rate (`rate` = ₹ per USD) */
  cost?: { amount?: number; currency?: string; inr?: number; rate?: number } | null;
  /** its AI cost in ₹ by service (OpenAI, Deepgram, Sarvam, her voice), from its chat — 28 Nov 2026 */
  aiCost?: { total: number; openai: number; deepgram: number; sarvam: number; elevenlabs: number; cartesia?: number; older?: number } | null;
  /** Handed to a person in the team during the call */
  transfer?: { to?: string; at?: string; status?: "connecting" | "answered" | "no-answer" | "busy" | "failed"; seconds?: number };
  /** The team member it was handed to (their name in Users & Roles, when the number is theirs) */
  transferName?: string | null;
  /** Outbound: the person's name from the form / list */
  contactName?: string;
  /** Written after the call from what was said in it */
  report?: CallReport;
  /** The WhatsApp sent after the call */
  whatsapp?: { customer?: WhatsAppSent; team?: WhatsAppSent };
  afterCallAt?: string;
  recordingDeletedAt?: string;
  createdAt: string;
  updatedAt: string;
  /** From the call's chat: the name Organic Mitra saved, the case notes, the callback */
  name: string | null;
  need: string | null;
  summary: string | null;
  callback: string | null;
  recording: { durationSec?: number; at?: string } | null;
}

export interface CallQuery {
  page?: number;
  limit?: number;
  direction?: CallDirection | "";
  status?: CallStatus | "";
  /** A mobile number, or part of it */
  q?: string;
  from?: string;
  to?: string;
  recorded?: boolean;
  agentId?: string;
  campaignId?: string;
}

export interface CallReport {
  summary?: string;
  conclusion?: string;
  need?: string;
  nextStep?: string;
  /** What the caller was told on WhatsApp, in their language */
  customerNote?: string;
  language?: string;
  at?: string;
}

export interface WhatsAppSent {
  sent?: boolean;
  /** the number(s) it went to */
  to?: string;
  at?: string;
  /** why it wasn't sent */
  note?: string;
}

/** Totals of the calls a list matches (its cards) */
export interface CallTotals {
  calls: number;
  inbound: number;
  outbound: number;
  answered: number;
  missed: number;
  seconds: number;
  recorded: number;
  recordedSeconds: number;
  transferred: number;
  transferAnswered: number;
  teamSeconds: number;
  usd: number;
  inr: number;
  /** ₹ per USD today */
  rate: number;
  whatsappCustomer: number;
  whatsappTeam: number;
  /** the calls' AI cost in ₹ by service, on the period's days (Call Details, Inbound / Outbound Calls); `older`: speech
      and voice from before 26 Nov 2026, not kept by service */
  ai?: { total: number; openai: number; deepgram: number; sarvam: number; elevenlabs: number; cartesia?: number; older: number };
}

export interface CallListResponse {
  calls: PhoneCallView[];
  total: number;
  page: number;
  pages: number;
  totals: CallTotals;
}

export interface CallLine {
  role: "user" | "assistant";
  text: string;
  at: string;
}

export interface CallDetail {
  call: PhoneCallView;
  transcript: CallLine[];
  lead: { name?: string; salutation?: string; phone?: string; email?: string } | null;
  memory: ChatMemory | null;
  callback: {
    status?: string;
    preferredTime?: string;
    language?: string;
    requestedAt?: string;
    /** the callback's own WhatsApp (to the caller, to the admin) */
    whatsappVisitor?: boolean;
    whatsappAdmin?: boolean;
  } | null;
}

export interface CallingOverview {
  calls: number;
  inbound: number;
  outbound: number;
  answered: number;
  missed: number;
  minutes: number;
  avgSeconds: number;
  cost: { amount: number; currency: string; inr: number; rate: number };
  recorded: number;
  transferred: number;
  transferAnswered: number;
  whatsappCustomer: number;
  whatsappTeam: number;
  leads: number;
  live: number;
  days: { date: string; inbound: number; outbound: number; minutes: number }[];
  outcomes: Partial<Record<CallStatus, number>>;
}

export interface CallingStatus {
  plivo: boolean;
  number: string | null;
  voicePipeline: boolean;
  available: boolean;
  recording: boolean;
  /** A transfer number is set: agents can hand calls to the team */
  transfer: boolean;
  agents: number;
  configs: number;
  publicUrl: string | null;
  urls: { answer: string; hangup: string; recording: string } | null;
}

export interface ReportRow {
  id: string | null;
  label: string;
  calls: number;
  answered: number;
  minutes: number;
  cost: number;
  costInr: number;
}

export interface CallingReports {
  byAgent: ReportRow[];
  byNumber: ReportRow[];
  byDirection: ReportRow[];
  byHour: { hour: number; calls: number; answered: number; minutes: number }[];
}

/** Phone Leads & Callbacks' cards: the period's leads and their call backs; `all` and `today` (new today) whatever the period */
export interface CallLeadStats {
  leads: number;
  callbacks: number;
  /** call back noted and sent to the team */
  sentToTeam: number;
  /** call back begun, its time or details still to come */
  pending: number;
  /** the team has picked it up (in progress, follow-up, assigned, waiting, resolved) */
  followedUp: number;
  all: number;
  today: number;
}

export interface CallLead {
  sessionId: string;
  name: string | null;
  phone: string | null;
  need: string | null;
  summary: string | null;
  nextAction: string | null;
  callback: { status: string; preferredTime: string | null; language: string | null; at: string | null } | null;
  followUp: string | null;
  calls: number;
  seconds: number;
  lastCallId: string | null;
  lastCallAt: string;
  lastDirection: CallDirection | null;
}

/** Admin → AI Calling → Calling Settings */
export interface CallingSettingsView {
  /** A person in the team the agent can hand a live call to ("" = no transfers) */
  transferNumber: string;
  recordCalls: boolean;
  /** Recorded only once the caller allows it: the agent asks after their name (Organic Mitra's manual); off by default */
  recordingConsent: boolean;
  /** Said after the greeting on recorded calls (when the agent doesn't ask) */
  announceRecording: boolean;
  recordingNotice: string;
  /** Recordings older than this are deleted (from Plivo too); 0 = kept */
  retentionDays: number;
  /** Outgoing calls only between 9 AM and 9 PM IST */
  outboundHoursOnly: boolean;
  /** Plivo's noise cancellation on the caller's audio, and how strong (60–100) */
  noiseCancellation: boolean;
  noiseLevel: number;
  /** After a transfer the agent stays on the call with the caller and the team member (a 3-way call) */
  stayOnTransfer: boolean;
  /** The senior busy or not picking up: the caller waits on hold this many minutes (0: a call back is noted at once)… */
  holdMinutes: number;
  /** …and Organic Mitra asks them to stay on the line every this many seconds */
  holdWaitSeconds: number;
  /** "Call me now" in the website chat: offered, the minutes between two calls from one chat, the calls a day to one number */
  callFromChat: boolean;
  chatCallGapMinutes: number;
  chatCallsPerDay: number;
  /** …in a day: calls from one chat, and WhatsApp OTPs from one chat (call now and call back) and to one number — 28 Nov 2026 */
  chatCallsPerChat: number;
  chatOtpsPerChat: number;
  chatOtpsPerDay: number;
  /** When "call me now" is offered: as outgoing calls (9 AM – 9 PM), 24×7, or custom hours (IST, 0–24) */
  chatCallHours: "outgoing" | "always" | "custom";
  chatCallFrom: number;
  chatCallTo: number;
  /** Transfer Settings: how long each level's phone rings (seconds), and the pause before the next ring */
  ringSeconds?: Record<"tier1" | "tier2" | "tier3" | "hod" | "super_hod" | "admin" | "super_admin", number>;
  ringGapSeconds?: number;
  /** Transfer Settings: the team member presses 1 to take a transfer (their voicemail never joins it); on by default */
  teamPressToJoin?: boolean;
  updatedAt?: string;
  updatedBy?: string;
}

/** Music while connecting: one of the five tunes, the team's own file ("custom"), or none (the ring) */
export type HoldMusicChoice = "tanpura" | "bells" | "bansuri" | "calm" | "santoor" | "custom" | "none";
export interface HoldMusicInfo {
  choice: HoldMusicChoice;
  name: string;
  /** The address Plivo fetches it from (null: none chosen) */
  url: string | null;
  version: string;
  tunes: { id: Exclude<HoldMusicChoice, "custom" | "none">; name: string }[];
  custom: { name: string; size: number; updatedAt: string } | null;
}

export interface CallingSettingsResponse {
  settings: CallingSettingsView;
  defaults: { recordingNotice: string };
  inCallingHours: boolean;
  holdMusic?: HoldMusicInfo;
}

/* ── Telephony ── */

export type TelephonyProviderId = "plivo" | "twilio" | "exotel" | "vonage" | "telnyx" | "asterisk_ari";

export interface TelephonyField {
  key: string;
  label: string;
  secret?: boolean;
  required?: boolean;
  placeholder?: string;
  help?: string;
  textarea?: boolean;
}

export interface TelephonyProviderSpec {
  id: TelephonyProviderId;
  label: string;
  /** false: can be saved, calls don't go through it yet */
  ready: boolean;
  docs?: string;
  fields: TelephonyField[];
}

export interface CallNumberView {
  _id: string;
  number: string;
  country?: string;
  label: string;
  /** The agent that answers incoming calls on this number (none: the default agent) */
  inboundAgentId: string | null;
  isDefaultCaller: boolean;
  active: boolean;
  /** Incoming calls on it come to Moksha (its Plivo application points here) */
  linked: boolean;
}

export interface TelephonyConfigView {
  _id: string;
  name: string;
  provider: TelephonyProviderId;
  providerLabel: string;
  ready: boolean;
  /** Each field's saved value; secrets masked ("********abcd") */
  fields: Record<string, string>;
  isDefault: boolean;
  active: boolean;
  urls: { answer: string; hangup: string; recording: string } | null;
  numbers: CallNumberView[];
  createdAt: string;
  updatedAt: string;
}

export interface TelephonyList {
  configs: TelephonyConfigView[];
  /** The server's own Plivo settings (.env), used while nothing is saved here */
  server: { provider: "plivo"; authId: string; number: string | null } | null;
}

export interface TelephonyInput {
  name: string;
  provider: TelephonyProviderId;
  values: Record<string, string>;
  isDefault?: boolean;
  active?: boolean;
}

export interface NumberInput {
  number?: string;
  country?: string;
  label?: string;
  inboundAgentId?: string | null;
  isDefaultCaller?: boolean;
  active?: boolean;
}

export interface NumberOption {
  _id: string;
  number: string;
  label: string;
  configId: string;
  inboundAgentId: string | null;
  isDefaultCaller: boolean;
}

/* ── Voice agents and knowledge ── */

export type AgentDirection = "inbound" | "outbound" | "both";
export type AgentVoiceProvider = "chatbot" | "elevenlabs" | "sarvam";

export interface VoiceAgentView {
  _id: string;
  name: string;
  description?: string;
  direction: AgentDirection;
  greeting?: string;
  /** An incoming call from someone whose name she knows */
  greetingAgain?: string;
  outboundGreeting?: string;
  instructions?: string;
  useAiTraining: boolean;
  documentIds: string[];
  voice: { provider: AgentVoiceProvider; voiceId?: string; voiceName?: string; speed?: number };
  active: boolean;
  isDefault: boolean;
  /** A ready-made agent: "helpline", "form-followup" */
  preset?: string;
  createdAt: string;
  updatedAt: string;
  callsThisWeek?: number;
}

export interface VoiceAgentInput {
  name: string;
  description: string;
  direction: AgentDirection;
  greeting: string;
  greetingAgain: string;
  outboundGreeting: string;
  instructions: string;
  useAiTraining: boolean;
  documentIds: string[];
  voice: { provider: AgentVoiceProvider; voiceId: string; voiceName: string; speed: number | null };
  active: boolean;
  isDefault: boolean;
}

export interface KnowledgeDoc {
  _id: string;
  title: string;
  fileName: string;
  mime?: string;
  size: number;
  chars: number;
  status: "processing" | "ready" | "failed";
  error?: string;
  chunkCount?: number;
  createdBy?: string;
  createdAt: string;
}

/* ── Bulk calling ── */

export type CampaignStatus = "draft" | "running" | "paused" | "completed" | "cancelled";
export type ContactStatus = "pending" | "calling" | "answered" | "no-answer" | "busy" | "failed";

/* ── Bulk Calling, all of it (calling.bulk) ── */
export type BulkDisposition =
  | "booked"
  | "interested"
  | "callback"
  | "follow-up"
  | "not-interested"
  | "wrong-number"
  | "informed"
  | "no-answer"
  | "busy"
  | "failed"
  | "pending";
export interface BulkSummary {
  people: number;
  called: number;
  remaining: number;
  contacts: Record<"pending" | "calling" | "answered" | "no-answer" | "busy" | "failed", number>;
  calls: number;
  answered: number;
  notAnswered: number;
  talkSeconds: number;
  averageSeconds: number;
  recordings: number;
  costInr: number;
  averageCostInr: number;
  etaMinutes: number;
}
export interface BulkOverview {
  lists: { total: number; running: number; paused: number; completed: number; draft: number };
  totals: BulkSummary;
  outcomes: { key: BulkDisposition; label: string; count: number }[];
  perList: (BulkSummary & { _id: string; name: string; status: CampaignStatus; maxParallel: number; window: string; createdAt: string })[];
  /** How many calls at once without Organic Mitra slowing down: her voice service's limit */
  capacity: { voice: string; voiceAtOnce: number | null; recommended: number; most: number };
  rate: number;
}
export interface BulkCallRow {
  _id: string;
  at: string;
  list: string;
  campaignId: string;
  name: string;
  phone: string;
  status: string;
  durationSec: number;
  costInr: number;
  disposition: BulkDisposition;
  outcome: string;
  summary: string;
  nextStep: string;
  recording: boolean;
  recordingSec: number;
}
export interface BulkCallsPage {
  calls: BulkCallRow[];
  total: number;
  page: number;
  pages: number;
  outcomes: { key: BulkDisposition; label: string }[];
}

export interface CampaignView {
  _id: string;
  name: string;
  agentId?: string;
  numberId?: string;
  purpose?: string;
  status: CampaignStatus;
  /** Calling hours, IST ("09:00" – "21:00") */
  windowStart: string;
  windowEnd: string;
  maxParallel: number;
  retries: number;
  retryGapMinutes: number;
  total: number;
  startedAt?: string;
  finishedAt?: string;
  createdBy?: string;
  createdAt: string;
  counts: Partial<Record<ContactStatus, number>>;
}

export interface CampaignContactView {
  _id: string;
  name?: string;
  phone: string;
  notes?: string;
  status: ContactStatus;
  attempts: number;
  nextAttemptAt?: string;
  lastCallId?: string;
  lastResult?: string;
  updatedAt: string;
}

export interface CampaignDetail {
  campaign: CampaignView;
  contacts: CampaignContactView[];
  total: number;
  page: number;
  pages: number;
}

export interface NewCampaign {
  name: string;
  agentId?: string;
  numberId?: string;
  purpose?: string;
  windowStart: string;
  windowEnd: string;
  maxParallel: number;
  retries: number;
  retryGapMinutes: number;
  contacts: { name?: string; phone: string; notes?: string }[];
}

/* ── API keys ── */

export interface CallingApiKeyView {
  _id: string;
  name: string;
  /** The key's first characters ("mvk_AbC123"), to tell keys apart */
  prefix: string;
  lastUsedAt?: string;
  archived: boolean;
  archivedAt?: string;
  createdBy?: string;
  createdAt: string;
}

const toQuery = (q: object) => {
  const params = new URLSearchParams();
  Object.entries(q).forEach(([k, v]) => {
    if (v !== undefined && v !== "" && v !== false) params.set(k, String(v));
  });
  const s = params.toString();
  return s ? `?${s}` : "";
};

/** A file from the backend, fetched with the admin's token (recordings are never a public link) */
const authedBlob = async (path: string, notFound: string) => {
  const token = getAccessToken();
  const res = await fetch(`${getApiBaseUrl()}${path}`, { headers: token ? { Authorization: `Bearer ${token}` } : undefined });
  if (!res.ok) throw new Error(res.status === 404 ? notFound : res.status === 403 ? "Your role can't open this (Users & Roles → AI Calling)." : "The file couldn't be loaded.");
  return res.blob();
};

const recordingBlob = (id: string, download = false) =>
  authedBlob(`/admin/calling/calls/${id}/recording${download ? "?download=true" : ""}`, "This recording isn't available yet.");

const saveBlob = (blob: Blob, fileName: string) => {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
};

/* ── Callers: everyone Organic Mitra has talked with on the phone (AI Calling → Callers) ── */
export type CallerFilter = "all" | "inbound" | "outbound" | "known" | "today";
export interface Caller {
  /** the number's digits (10 for an Indian mobile) */
  customer: string;
  name: string | null;
  calls: number;
  inbound: number;
  outbound: number;
  answered: number;
  seconds: number;
  recordings: number;
  transfers: number;
  firstAt: string;
  lastAt: string;
  lastDirection: "inbound" | "outbound";
  lastStatus: string;
  /** Organic Mitra remembers them (greets them by name on their next call) */
  known: boolean;
  summary: string;
  callback: string | null;
}
export interface CallerCounts {
  all: number;
  inbound: number;
  outbound: number;
  known: number;
  today: number;
  leads: number;
  /** in a period: callers whose first call ever was in it (28 Nov 2026) */
  newCallers?: number;
}
export interface CallerTotals {
  calls: number;
  inbound: number;
  outbound: number;
  answered: number;
  missed: number;
  seconds: number;
  averageSeconds: number;
  recordings: number;
  recordedSeconds: number;
  transfers: number;
  transfersAnswered: number;
  firstAt: string | null;
  lastAt: string | null;
  /** ₹: the phone line (Plivo), Organic Mitra's AI (reply, hearing, voice) and both */
  cost: { plivoInr: number; aiInr: number; totalInr: number; aiParts: { replyInr: number; hearingInr: number; voiceInr: number }; perMinuteInr: number; rate: number };
  usage: { tokens: number; hearingMinutes: number; voiceChars: number };
}
export interface CallerDetail {
  customer: string;
  totals: CallerTotals;
  calls: {
    _id: string;
    direction: "inbound" | "outbound";
    status: string;
    at: string;
    seconds: number;
    recorded: boolean;
    transfer: string | null;
    purpose: string;
    hangupCause: string;
    costInr: number;
  }[];
  chats: { _id: string; createdAt: string; closed: boolean; closedBy: string | null; summary: string; messages: { role: "user" | "assistant"; content: string }[] }[];
}

export const callersApi = {
  /** `from` / `to` (ISO): the callers with a call in that period, and their calls in it */
  list: (q: { search?: string; filter?: CallerFilter; from?: string; to?: string } = {}) =>
    api.get<{ callers: Caller[]; counts: CallerCounts }>(`/admin/calling/callers${toQuery(q)}`, { forceFresh: true }),
  get: (customer: string) => api.get<CallerDetail>(`/admin/calling/callers/${encodeURIComponent(customer)}`, { forceFresh: true }),
  /** Organic Mitra forgets them: on their next call she asks their name again (call details and recordings stay) */
  forget: (customer: string) => api.post<{ closed: number }>(`/admin/calling/callers/${encodeURIComponent(customer)}/forget`),
  /** Everything of theirs: calls, recordings (from Plivo too) and conversations; `withRecordings` false: the calls that
      have a recording stay, with it */
  remove: (customer: string, withRecordings = true) =>
    api.delete<{ calls: number; chats: number; recordingsKept: number }>(
      `/admin/calling/callers/${encodeURIComponent(customer)}${withRecordings ? "" : "?recordings=keep"}`
    ),
  /** The callers ticked in the list, at once (the same as remove, for each) */
  removeMany: (customers: string[], withRecordings = true) =>
    api.post<{ callers: number; calls: number; chats: number; recordingsKept: number }>(`/admin/calling/callers/delete`, {
      customers,
      recordings: withRecordings ? "delete" : "keep",
    }),
};

export const callingApi = {
  status: () => api.get<CallingStatus>("/admin/calling/status", { forceFresh: true }),
  overview: (q: Pick<CallQuery, "from" | "to"> = {}) => api.get<CallingOverview>(`/admin/calling/overview${toQuery(q)}`, { forceFresh: true }),
  reports: (q: Pick<CallQuery, "from" | "to"> = {}) => api.get<CallingReports>(`/admin/calling/reports${toQuery(q)}`, { forceFresh: true }),
  /** `from` / `to`: the leads on a call in that period */
  leads: (q: { page?: number; q?: string; callback?: boolean; from?: string; to?: string } = {}) =>
    api.get<{ leads: CallLead[]; total: number; page: number; pages: number; stats?: CallLeadStats }>(`/admin/calling/leads${toQuery(q)}`, { forceFresh: true }),
  list: (q: CallQuery = {}, fresh = false) => api.get<CallListResponse>(`/admin/calling/calls${toQuery(q)}`, { forceFresh: fresh }),
  get: (id: string) => api.get<CallDetail>(`/admin/calling/calls/${id}`, { forceFresh: true }),
  /** What was said in the call in another language, to read (nothing is changed): each line's translation by its place */
  translate: (id: string, language: string) =>
    api.post<{ language: string; texts: (string | null)[]; cached: boolean }>(`/admin/calling/calls/${id}/translate`, { language }, { timeoutMs: 180000 }),
  /** The call's report and WhatsApp again (to the caller and the team) */
  resendSummary: (id: string) => api.post<{ call: PhoneCallView }>(`/admin/calling/calls/${id}/after-call`, undefined, { timeoutMs: 60000 }),
  /** Writes the call's report from what was said (nothing is sent) */
  writeSummary: (id: string) => api.post<{ call: PhoneCallView }>(`/admin/calling/calls/${id}/after-call?send=false`, undefined, { timeoutMs: 60000 }),
  /**
   * Organic Mitra calls this number now (as this agent, from this number; none: the defaults). `name` / `context`: who they are
   * and what the agent should know (a website form they filled); `testAs: "inbound"`: a test of an incoming-calls agent
   */
  call: (o: { to: string; purpose?: string; agentId?: string; numberId?: string; name?: string; context?: string; testAs?: "inbound" }) =>
    api.post<{ call: PhoneCallView }>("/admin/calling/calls", o),
  /** An object URL for an <audio> element (revoke it when done) */
  recordingUrl: async (id: string) => URL.createObjectURL(await recordingBlob(id)),
  downloadRecording: async (id: string, fileName: string) => saveBlob(await recordingBlob(id, true), fileName),
  /** Deletes the recording (from Plivo too) */
  deleteRecording: (id: string) => api.delete<null>(`/admin/calling/calls/${id}/recording`),
  /** The call out of the logs, with its recording (what was said stays in the caller's conversation) */
  deleteCall: (id: string) => api.delete<null>(`/admin/calling/calls/${id}`),
  settings: () => api.get<CallingSettingsResponse>("/admin/calling/settings", { forceFresh: true }),
  saveSettings: (s: Omit<CallingSettingsView, "updatedAt" | "updatedBy">) => api.put<CallingSettingsResponse>("/admin/calling/settings", s),
  holdMusic: {
    choose: (choice: HoldMusicChoice) => api.put<{ holdMusic: HoldMusicInfo }>("/admin/calling/settings/hold-music/choice", { choice }),
    /** An MP3 (or WAV) up to 5 MB: chosen at once */
    upload: (file: File) => {
      const form = new FormData();
      form.append("file", file);
      return api.putForm<{ holdMusic: HoldMusicInfo }>("/admin/calling/settings/hold-music", form);
    },
    remove: () => api.delete<{ holdMusic: HoldMusicInfo }>("/admin/calling/settings/hold-music"),
    /** A tune (or "custom", the team's own file) to listen to here; phone: as the phone line carries it */
    listen: (id: string, phone: boolean, version = "") =>
      authedBlob(`/calling/hold-music/${id}?${new URLSearchParams({ ...(phone ? { phone: "1" } : {}), ...(version ? { v: version } : {}) })}`, "This music isn't available."),
  },

  telephony: {
    providers: () => api.get<{ providers: TelephonyProviderSpec[] }>("/admin/calling/telephony/providers"),
    list: () => api.get<TelephonyList>("/admin/calling/telephony", { forceFresh: true }),
    get: (id: string) => api.get<{ config: TelephonyConfigView }>(`/admin/calling/telephony/${id}`, { forceFresh: true }),
    create: (o: TelephonyInput) => api.post<{ config: TelephonyConfigView }>("/admin/calling/telephony", o, { timeoutMs: 30000 }),
    update: (id: string, o: TelephonyInput) => api.put<{ config: TelephonyConfigView }>(`/admin/calling/telephony/${id}`, o),
    remove: (id: string) => api.delete<null>(`/admin/calling/telephony/${id}`),
    setDefault: (id: string) => api.post<{ config: TelephonyConfigView }>(`/admin/calling/telephony/${id}/default`),
    addNumber: (configId: string, o: NumberInput) => api.post<{ config: TelephonyConfigView }>(`/admin/calling/telephony/${configId}/numbers`, o),
    importNumbers: (configId: string) => api.post<{ config: TelephonyConfigView }>(`/admin/calling/telephony/${configId}/numbers/import`, undefined, { timeoutMs: 30000 }),
    updateNumber: (numberId: string, o: NumberInput) => api.put<{ config: TelephonyConfigView }>(`/admin/calling/numbers/${numberId}`, o),
    removeNumber: (numberId: string) => api.delete<{ config: TelephonyConfigView }>(`/admin/calling/numbers/${numberId}`),
    /** Incoming calls on this number come to Organic Mitra (sets up its Plivo application) */
    connectNumber: (numberId: string) => api.post<{ config: TelephonyConfigView }>(`/admin/calling/numbers/${numberId}/connect`, undefined, { timeoutMs: 30000 }),
    numbers: () => api.get<{ numbers: NumberOption[] }>("/admin/calling/numbers", { forceFresh: true }),
  },

  agents: {
    list: () => api.get<{ agents: VoiceAgentView[] }>("/admin/calling/agents", { forceFresh: true }),
    get: (id: string) => api.get<{ agent: VoiceAgentView }>(`/admin/calling/agents/${id}`, { forceFresh: true }),
    create: (o: VoiceAgentInput) => api.post<{ agent: VoiceAgentView }>("/admin/calling/agents", o),
    update: (id: string, o: VoiceAgentInput) => api.put<{ agent: VoiceAgentView }>(`/admin/calling/agents/${id}`, o),
    remove: (id: string) => api.delete<null>(`/admin/calling/agents/${id}`),
    setDefault: (id: string) => api.post<null>(`/admin/calling/agents/${id}/default`),
    /** Adds the ready-made agents (helpline, website form follow-up) that aren't there */
    addPresets: () => api.post<{ added: number }>("/admin/calling/agents/presets"),
    /** The agent's test chat, with what is on the screen (saved or not); no message: its greeting */
    test: (o: { agent: VoiceAgentInput; direction: "inbound" | "outbound"; purpose?: string; context?: string; message?: string; history?: { role: "user" | "assistant"; content: string }[] }) =>
      api.post<{ text: string; greeting: boolean; looked: { files: string[]; training: number } }>("/admin/calling/agents/test", o, { timeoutMs: 60000 }),
  },

  knowledge: {
    list: () => api.get<{ documents: KnowledgeDoc[] }>("/admin/calling/knowledge", { forceFresh: true }),
    upload: (file: File, title?: string) => {
      const form = new FormData();
      form.append("file", file);
      if (title) form.append("title", title);
      return api.postForm<{ document: KnowledgeDoc }>("/admin/calling/knowledge", form, { timeoutMs: 120000 });
    },
    remove: (id: string) => api.delete<null>(`/admin/calling/knowledge/${id}`),
  },

  campaigns: {
    list: () => api.get<{ campaigns: CampaignView[] }>("/admin/calling/campaigns", { forceFresh: true }),
    create: (o: NewCampaign) => api.post<{ campaign: CampaignView; added: number; skipped: number }>("/admin/calling/campaigns", o, { timeoutMs: 60000 }),
    get: (id: string, q: { page?: number; status?: ContactStatus | "" } = {}) => api.get<CampaignDetail>(`/admin/calling/campaigns/${id}${toQuery(q)}`, { forceFresh: true }),
    action: (id: string, action: "start" | "resume" | "pause" | "cancel") => api.post<CampaignDetail>(`/admin/calling/campaigns/${id}/${action}`),
    remove: (id: string) => api.delete<null>(`/admin/calling/campaigns/${id}`),
    exportCsv: async (id: string, fileName: string) => saveBlob(await authedBlob(`/admin/calling/campaigns/${id}/export`, "This list wasn't found."), fileName),
  },

  /** Bulk Calling in one place: progress, calls, cost, outcomes, time left; every bulk call with its recording */
  bulk: {
    overview: (campaignId = "") => api.get<BulkOverview>(`/admin/calling/bulk${campaignId ? `?campaignId=${campaignId}` : ""}`, { forceFresh: true }),
    calls: (q: { campaignId?: string; outcome?: string; recorded?: boolean; page?: number } = {}) =>
      api.get<BulkCallsPage>(
        `/admin/calling/bulk/calls${toQuery({ campaignId: q.campaignId || "", outcome: q.outcome || "", recorded: q.recorded ? "1" : "", page: q.page || 1 })}`,
        { forceFresh: true }
      ),
  },

  apiKeys: {
    list: (archived = false) => api.get<{ keys: CallingApiKeyView[] }>(`/admin/calling/api-keys${archived ? "?archived=true" : ""}`, { forceFresh: true }),
    /** The full key is in the answer once; only its start is kept to show */
    create: (name: string) => api.post<{ key: string; apiKey: CallingApiKeyView }>("/admin/calling/api-keys", { name }),
    archive: (id: string) => api.post<null>(`/admin/calling/api-keys/${id}/archive`),
  },
};

/* ── Transfer Team: who calls are handed to, level by level, and their teams ── */

export type CallLevel = "tier1" | "tier2" | "tier3" | "hod" | "super_hod" | "admin" | "super_admin";
export const CALL_LEVEL_ORDER: CallLevel[] = ["tier1", "tier2", "tier3", "hod", "super_hod", "admin", "super_admin"];
export const CALL_LEVEL_LABEL: Record<CallLevel, string> = {
  tier1: "Tier 1",
  tier2: "Tier 2",
  tier3: "Tier 3",
  hod: "HOD",
  super_hod: "Super HOD",
  admin: "Admin",
  super_admin: "Super Admin",
};
/** Tier 1–3 work in a team and HOD heads one; Super HOD and Admin are above the teams */
export const inTeamLevel = (level: CallLevel) => level === "tier1" || level === "tier2" || level === "tier3" || level === "hod";

export interface CallTeamView {
  _id: string;
  name: string;
  description?: string;
  /** Words in a call's topic that send it to this team */
  handles: string[];
  color?: string;
  order?: number;
}

export interface CallTeamMemberView {
  _id: string;
  name: string;
  designation?: string;
  phone: string;
  email?: string;
  level: CallLevel;
  teamId?: string | null;
  reportsTo?: string | null;
  handles: string[];
  onDuty: boolean;
  order?: number;
  notes?: string;
}

export type CallTeamMemberInput = Omit<CallTeamMemberView, "_id">;
export type CallTeamInput = Omit<CallTeamView, "_id">;

export interface TransferTeamResponse {
  teams: CallTeamView[];
  members: CallTeamMemberView[];
  levels: { key: CallLevel; label: string }[];
  /** Calling Settings' transfer number: used when no one here is on duty */
  fallbackNumber: string;
}

/** One person on a transfer's list, in the order they are rung */
export interface RouteLink {
  id: string;
  name: string;
  designation: string;
  phone: string;
  level: CallLevel;
  levelLabel: string;
  team: string;
}

export const teamApi = {
  get: () => api.get<TransferTeamResponse>("/admin/calling/team", { forceFresh: true }),
  /** Who a call about `topic` would ring, in order */
  route: (topic: string, team = "") => api.get<{ chain: RouteLink[] }>(`/admin/calling/team/route${toQuery({ topic, team })}`, { forceFresh: true }),
  addTeam: (t: CallTeamInput) => api.post<{ team: CallTeamView }>("/admin/calling/team/teams", t),
  saveTeam: (id: string, t: CallTeamInput) => api.put<{ team: CallTeamView }>(`/admin/calling/team/teams/${id}`, t),
  removeTeam: (id: string) => api.delete<null>(`/admin/calling/team/teams/${id}`),
  addMember: (m: CallTeamMemberInput) => api.post<{ member: CallTeamMemberView }>("/admin/calling/team/members", m),
  saveMember: (id: string, m: Partial<CallTeamMemberInput>) => api.put<{ member: CallTeamMemberView }>(`/admin/calling/team/members/${id}`, m),
  removeMember: (id: string) => api.delete<null>(`/admin/calling/team/members/${id}`),
};
