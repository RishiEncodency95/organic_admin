"use client";

import { MessageCircle } from "lucide-react";
import typography from "../../pages/PagesTypography.module.css";
import { PageHeader } from "@/components/chatbot/chatbotTheme";
import MessageTemplatesManager from "@/components/message-templates/MessageTemplatesManager";

export default function ChatbotWhatsAppTemplatesPage() {
  return (
    <div className={`${typography.pages} min-h-[calc(100vh-100px)] w-full bg-white text-[#0f172a]`}>
      <div className="flex min-h-full flex-col px-[16px] pb-[20px] pt-[10px]">
        <PageHeader
          icon={MessageCircle}
          title={
            <span className="flex flex-wrap items-center gap-[8px]">
              WhatsApp Templates
              <span className="inline-flex items-center rounded-[5px] bg-[#7c3aed] px-[7px] py-[2px] text-[8px] font-bold uppercase tracking-wide text-white">
                Developers
              </span>
            </span>
          }
          sub="View and edit every WhatsApp message sent to visitors/users and admins — callbacks, enquiries, services/registrations, chat leads, packages, calling, off-topic alerts & OTP."
        />

        <MessageTemplatesManager
          channel="whatsapp"
          showAll
          hideHeader
          title="WhatsApp Templates"
          description="Edit Opus plain-text wording, AiSensy campaigns and admin numbers in one place."
        />
      </div>
    </div>
  );
}
