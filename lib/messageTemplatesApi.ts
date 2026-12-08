import { api } from "./api";

/*
 * Email and WhatsApp templates (backend: /api/admin/message-templates). Each template's wording starts as the message the
 * system sends today; what an admin saves here is what the next message uses. In a text field: {{variable}}, **bold**, and a
 * new line for a line break.
 */

export interface TemplateVariable {
  name: string;
  label: string;
  sample: string;
}

export interface TemplateField {
  key: string;
  label: string;
  section: string;
  default: string;
  multiline?: boolean;
  max?: number;
  /** text (default); image: a picture's https URL (empty: the built-in picture); emails: comma-separated addresses */
  type?: "text" | "image" | "emails";
  /** image: the built-in picture used while the field is empty (a file the backend serves at /email-assets/visitor/) */
  builtIn?: string;
  essential?: boolean;
  /** formatted text (rich text editor); false: plain text (subject, links, emails) */
  rich?: boolean;
}

/** The details card of a sample registration, built by the backend exactly as the email builds it */
export interface SampleTable {
  /** the date and time shown in the card's header */
  received: string;
  /** in the email's order; `labelKey`: the template field holding this row's label (null: one of the form's own questions) */
  rows: { label: string; value: string; labelKey: string | null; accent: boolean }[];
}

interface TemplateBase {
  key: string;
  name: string;
  group: "Careers" | "Website" | "Chatbot" | "AI Calling";
  trigger: string;
  /** false: nothing in the system sends it yet */
  live: boolean;
  /** false: the email is sent with its built-in wording for now; saved wording is kept for when the sender uses it */
  editsLive: boolean;
  /** true: cannot be switched off */
  required: boolean;
  variables: TemplateVariable[];
  enabled: boolean;
  /** an admin has saved changes (Reset brings back the defaults) */
  edited: boolean;
  updatedAt: string | null;
  updatedBy: string | null;
}

export interface EmailTemplate extends TemplateBase {
  channel: "email";
  layout: "designed" | "simple" | "visitor";
  /** website registration emails: the form it is for */
  kind?: "service" | "contact" | "prebooking" | null;
  fields: TemplateField[];
  values: Record<string, string>;
  /** registration emails: who receives it */
  audience: "team" | "visitor" | null;
  /** created in the admin (can be renamed and deleted) */
  custom: boolean;
  servicePath: string | null;
  serviceLabel: string | null;
  /** registration emails: the form's own answers, shown in the details table (not editable) */
  sampleTable?: SampleTable | null;
}

export interface RegistrationService {
  path: string;
  label: string;
}

export interface NewTemplate {
  name: string;
  audience: "team" | "visitor";
  servicePath: string;
}

export interface WhatsAppTemplate extends TemplateBase {
  channel: "whatsapp";
  campaignName: string;
  campaignEnv: string;
  recipient: string;
  recipientEditable: boolean;
  params: string[];
  defaultParams: string[];
  /** the wording, edited here, with named values ({{Name}} …); null: the wording lives only in AiSensy */
  body?: string | null;
  bodyDefault?: string | null;
  /** the designed plain-text wording sent through Opus (null: Opus sends `body`), its default and its own values */
  opusBody?: string | null;
  opusBodyDefault?: string | null;
  opusVariables?: TemplateVariable[];
  /** which way it goes now: AiSensy (its key and campaign set), Opus (plain text), or neither is set up */
  sendsVia?: "aisensy" | "opus" | "none";
}

export type MessageTemplate = EmailTemplate | WhatsAppTemplate;

export interface EmailPreview {
  subject: string;
  html: string;
  text: string;
}

export interface WhatsAppPreview {
  campaignName: string;
  params: { slot: string; variable: string; value: string }[];
  /** the message as the recipient reads it, filled with sample values (templates whose wording is kept here) */
  text?: string;
  /** …as it goes through Opus (plain text), and which of the two goes now */
  opusText?: string;
  sendsVia?: "aisensy" | "opus" | "none";
}

export interface TemplateUpdate {
  enabled?: boolean;
  name?: string;
  values?: Record<string, string>;
  campaignName?: string;
  recipient?: string;
  params?: string[];
  /** WhatsApp: the wording (templates whose wording is kept here) */
  body?: string;
  /** WhatsApp: the designed Opus wording (templates that have one) */
  opusBody?: string;
}

const BASE = "/admin/message-templates";
const path = (key: string) => `${BASE}/${encodeURIComponent(key)}`;

export const messageTemplatesApi = {
  list: (fresh = false) => api.get<MessageTemplate[]>(BASE, { forceFresh: fresh }),
  update: (key: string, update: TemplateUpdate) => api.put<MessageTemplate>(path(key), update),
  reset: (key: string) => api.post<MessageTemplate>(`${path(key)}/reset`),
  /** services a new registration template can be for */
  services: () => api.get<RegistrationService[]>(`${BASE}/services`),
  /** a new registration email template (this format only), for one service and one audience */
  create: (input: NewTemplate) => api.post<EmailTemplate>(BASE, input),
  remove: (key: string) => api.delete<null>(path(key)),
  /** the editor's unsaved changes are previewed without saving them */
  previewEmail: (key: string, values: Record<string, string>) => api.post<EmailPreview>(`${path(key)}/preview`, { values }),
  previewWhatsApp: (key: string, draft: { campaignName: string; params: string[]; body?: string; opusBody?: string }) => api.post<WhatsAppPreview>(`${path(key)}/preview`, draft),
  /** sends the template (with the editor's unsaved changes) filled with sample data */
  sendTest: (key: string, to: string, draft: { values?: Record<string, string>; campaignName?: string; params?: string[]; body?: string; opusBody?: string }) =>
    api.post<{ sent: boolean }>(`${path(key)}/test`, { to, ...draft }, { timeoutMs: 60_000 }),
};
