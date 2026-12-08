import {
  Activity,
  Award,
  BarChart3,
  BellRing,
  BookOpenText,
  Bot,
  BrainCircuit,
  Briefcase,
  BriefcaseBusiness,
  Building2,
  DatabaseBackup,
  Download,
  FileCheck2,
  FileCode,
  FileSearch,
  FileText,
  GalleryHorizontalEnd,
  Globe2,
  Gauge,
  Handshake,
  History,
  Inbox,
  LayoutDashboard,
  LayoutGrid,
  Link2,
  ListChecks,
  ListTree,
  LockKeyhole,
  Mail,
  MessageSquare,
  MessageSquareText,
  MessagesSquare,
  Route,
  SearchCheck,
  Server,
  Settings,
  Settings2,
  Store,
  ShieldCheck,
  Star,
  UserCheck,
  UserCog,
  Users,
  UsersRound,
  Video,
  type LucideIcon,
  AudioLines,
  BookOpen,
  ClipboardList,
  Coins,
  Hash,
  Headset,
  IndianRupee,
  KeyRound,
  KeySquare,
  MessageCircle,
  Mic,
  Network,
  PhoneCall,
  PhoneForwarded,
  PhoneIncoming,
  PhoneOutgoing,
  PieChart,
  Router,
  ScrollText,
  ShieldBan,
  Workflow,
} from "lucide-react";

export interface NavItem {
  label: string;
  href?: string;
  icon: LucideIcon;
  disabled?: boolean;
  badge?: string;
  // Shown as a dropdown under this item (the item itself then has no href)
  children?: NavItem[];
}

export interface NavSection {
  title: string;
  items: NavItem[];
}

export const NAV_SECTIONS: NavSection[] = [
  {
    title: "Main Navigation",
    items: [
      { label: "Dashboard", href: "/", icon: LayoutDashboard },
      { label: "Competitor Analyzer", href: "/competitor-analyzer", icon: SearchCheck },
      { label: "General Enquiries", href: "/general-enquiries", icon: Mail },
      { label: "Contact Us Messages", href: "/contact-us", icon: MessageSquareText },
      { label: "Communication / Follow-ups", href: "/communication", icon: MessageSquare, badge: "NEW" },
    ],
  },
  {
    title: "AI Chatbot",
    items: [
      // Same pages and order as the Design House admin. Inbox & Leads (team follow-up) is still at /chatbot/inbox,
      // linked from Chatbot Overview and Reports.
      { label: "Chatbot Overview", href: "/chatbot/overview", icon: Bot, badge: "NEW" },
      { label: "Chat Visitors", href: "/chatbot/visitors", icon: ShieldBan },
      { label: "Chat Conversations", href: "/chatbot/conversations", icon: MessagesSquare },
      { label: "Chatbot Leads", href: "/chatbot/leads", icon: UserCheck },
      { label: "Chatbot Manager", href: "/chatbot/manager", icon: UserCog },
      { label: "AI Training", href: "/chatbot/training", icon: BrainCircuit, badge: "NEW" },
      { label: "Reports", href: "/chatbot/reports", icon: BarChart3 },
      { label: "Chatbot Usage", href: "/chatbot/usage", icon: IndianRupee, badge: "NEW" },
      { label: "Cost Analytics", href: "/chatbot/costs", icon: Coins, badge: "NEW" },
      { label: "Chatbot Settings", href: "/chatbot/settings", icon: Settings2, badge: "NEW" },
      // Who speaks for Organic Mitra (ElevenLabs, Cartesia, Sarvam), the voice of each, and hearing it 
      { label: "Voice Studio", href: "/chatbot/voice", icon: AudioLines, badge: "NEW" },
      { label: "Service Keys & Credits", href: "/chatbot/keys", icon: KeyRound, badge: "NEW" },
      // Cartesia accounts lined up for her voice: one used up, the next speaks 
      { label: "Cartesia Keys", href: "/chatbot/cartesia-keys", icon: KeySquare, badge: "NEW" },
      { label: "Demo Bot", href: "/chatbot/demo", icon: Workflow, badge: "DEV" },
      // Developers: two voices in the room — what the voice call keeps (the visitor) and leaves out 
      { label: "Voice Separation", href: "/chatbot/voices", icon: UsersRound, badge: "DEV" },
      // Developers: a WhatsApp alert when a chat goes off-topic (coding, the chatbot's system, flirting, abuse)
      { label: "Off-topic Alerts", href: "/chatbot/alerts", icon: BellRing, badge: "DEV" },
      // Developers: inspect and edit every WhatsApp message sent to visitors and admins (Opus + AiSensy)
      { label: "WhatsApp Templates", href: "/chatbot/whatsapp-templates", icon: MessageCircle, badge: "DEV" },
    ],
  },
  {
    // Phone calls with the AI agents (Organic Mitra, Plivo): the same knowledge as the chatbot, plus each agent's own
    // greeting, instructions, files and voice
    title: "AI Calling",
    items: [
      { label: "Calling Overview", href: "/calling/overview", icon: PhoneCall, badge: "NEW" },
      { label: "Voice Agents", href: "/calling/agents", icon: Headset, badge: "NEW" },
      { label: "Knowledge Base", href: "/calling/knowledge", icon: BookOpen },
      { label: "Telephony", href: "/calling/telephony", icon: Router },
      { label: "Phone Numbers", href: "/calling/numbers", icon: Hash },
      { label: "Inbound Calls", href: "/calling/inbound", icon: PhoneIncoming },
      { label: "Outbound Calls", href: "/calling/outbound", icon: PhoneOutgoing },
      // Bulk Calling, all of it : the overview, the lists, every call's result, the recordings, and how it works
      {
        label: "Bulk Calling",
        icon: ListChecks,
        badge: "NEW",
        children: [
          { label: "Overview", href: "/calling/bulk/overview", icon: PieChart },
          { label: "Calling Lists", href: "/calling/campaigns", icon: ListChecks },
          { label: "Call Results", href: "/calling/bulk/calls", icon: ClipboardList },
          { label: "Recordings", href: "/calling/bulk/recordings", icon: Mic },
          { label: "How it works", href: "/calling/bulk/flow", icon: Workflow },
        ],
      },
      { label: "Call Details", href: "/calling/calls", icon: ScrollText },
      // What was said on each call, as a chat, with its recording
      { label: "Call Conversations", href: "/calling/conversations", icon: MessagesSquare, badge: "NEW" },
      // Everyone Organic Mitra has talked with on the phone: forget one (she asks their name again) or delete their data
      { label: "Caller History", href: "/calling/callers", icon: UsersRound, badge: "NEW" },
      { label: "Call Recordings", href: "/calling/recordings", icon: Mic },
      // People from phone calls who gave their name or need, or asked for a call back ("Call Leads" until 27 Nov 2026)
      { label: "Phone Leads & Callbacks", href: "/calling/leads", icon: UserCheck },
      { label: "API Keys", href: "/calling/api-keys", icon: KeyRound },
      { label: "Calling Reports", href: "/calling/reports", icon: BarChart3 },
      // Who calls are handed to, level by level (Tier 1 → … → Admin), and who is under whom
      { label: "Transfer Team", href: "/calling/team", icon: PhoneForwarded, badge: "NEW" },
      { label: "Team Structure", href: "/calling/structure", icon: Network, badge: "NEW" },
      { label: "Calling Settings", href: "/calling/settings", icon: Settings2 },
    ],
  },
  {
    title: "Expo Registrations & Leads",
    items: [
      { label: "Exhibitors & Stand Bookings", href: "/engagement-leads", icon: Building2, badge: "48" },
      {
        label: "Book a Stand",
        icon: Store,
        children: [
          { label: "Domestic Exhibitors", href: "/book-a-stand/domestic", icon: Building2 },
          { label: "International Exhibitors", href: "/book-a-stand/international", icon: Globe2 },
        ],
      },
      { label: "Buyer Registrations", href: "/forms-submissions", icon: BriefcaseBusiness, badge: "125" },
      { label: "Buyer Enquiries", href: "/buyer-enquiries", icon: MessageSquareText, badge: "NEW" },
      { label: "Website Feedback", href: "/website-feedback", icon: Star, badge: "NEW" },
      {
        label: "Visitor Registrations",
        icon: Users,
        children: [
          { label: "Domestic Visitors", href: "/visitor-registrations/domestic", icon: Users },
          { label: "International Visitors", href: "/visitor-registrations/international", icon: Globe2 },
          { label: "Group Registrations", href: "/visitor-registrations/group", icon: UsersRound },
        ],
      },
      { label: "Sponsorships & Partners", href: "/enquiries?category=csr", icon: Handshake, badge: "36" },
      { label: "Partnership Enquiries", href: "/partnership-enquiries", icon: Handshake },
      { label: "Newsletter Subscribers", href: "/newsletter", icon: Mail, badge: "342" },
      { label: "Award Nominations", href: "/website/award-nominations", icon: Award, badge: "NEW" },
      { label: "Advisory Nominations", href: "/website/advisory-nominations", icon: Users, badge: "NEW" },
    ],
  },
  {
    title: "Content Management",
    items: [
      { label: "Pages & CMS", href: "/pages", icon: FileText },
      { label: "Services Management", href: "/services", icon: BriefcaseBusiness },
      { label: "Blog & Insights", href: "/blogs", icon: BookOpenText },
      { label: "Media Library", href: "/gallery", icon: GalleryHorizontalEnd },
      { label: "Video Highlights", href: "/video-highlights", icon: Video, badge: "NEW" },
      { label: "Exhibitor List", href: "/exhibitor-list", icon: Building2 },
      { label: "Feedback & Reviews", href: "/feedback-reviews", icon: MessageSquareText },
      { label: "Trusted Leaders", href: "/trusted-leaders", icon: Handshake, badge: "NEW" },
      { label: "Advisory Board Members", href: "/advisory-board-members", icon: Users, badge: "NEW" },
      { label: "Exhibitor Testimonials", href: "/exhibitor-testimonials", icon: MessageSquareText, badge: "NEW" },
      { label: "Testimonials", href: "/testimonials", icon: MessageSquare },
      { label: "Testimonial Videos", href: "/testimonial-videos", icon: Video },
      { label: "FAQs", href: "/faqs", icon: MessageSquare },
      { label: "Downloads", href: "/downloads", icon: Download, badge: "NEW" },
      { label: "Navigation Menus", href: "/navigation-menus", icon: ListTree },
    ],
  },
  {
    title: "Careers & Applications",
    items: [
      { label: "Career Dashboard", href: "/career-dashboard", icon: LayoutGrid },
      { label: "Job Postings", href: "/job-postings", icon: Briefcase },
      { label: "Applications & AI Response", href: "/applications-ai-response", icon: Bot },
      { label: "↳ Submit Form", href: "/applications-ai-response?modal=submitform", icon: FileText },
      { label: "↳ Candidate Details", href: "/applications-ai-response?modal=candidatedetails", icon: FileText },
      { label: "↳ Forward to HR", href: "/applications-ai-response?modal=forwardtohr", icon: FileText },
      { label: "Career Settings", href: "/career-settings", icon: Settings2 },
      { label: "IP Block Limits", href: "/ip-block-limits", icon: LockKeyhole, badge: "NEW" },
    ],
  },
  {
    title: "MSME Management",
    items: [
      { label: "MSME Overview", href: "/msme-overview", icon: Gauge, badge: "NEW" },
      { label: "MSME Applications", href: "/msme-applications", icon: FileCheck2, badge: "NEW" },
    ],
  },
  {
    title: "SEO & Performance",
    items: [
      { label: "SEO Audit", href: "/seo", icon: SearchCheck, badge: "NEW" },
      { label: "Advanced SEO", href: "/advanced-seo", icon: FileCode, badge: "NEW" },
      { label: "AI Competitor Analyzer", href: "/competitor-analyzer", icon: BrainCircuit, badge: "NEW" },
      { label: "Audited Pages", href: "/auditpage", icon: FileSearch },
      { label: "SEO Center", href: "/reports", icon: SearchCheck },
      { label: "Google Search Console", icon: BarChart3, disabled: true },
      { label: "Analytics Dashboard", icon: Gauge, disabled: true },
      { label: "Performance Center", icon: Activity, disabled: true },
      { label: "Site Health Monitor", icon: ShieldCheck, disabled: true },
      { label: "Schema Manager", icon: FileSearch, disabled: true },
      { label: "Redirects Manager", href: "/redirects", icon: Route },
      { label: "Internal Linking", icon: Link2, disabled: true },
    ],
  },
  {
    title: "Reputation Management",
    items: [
      { label: "Google Reviews", href: "/google-reviews", icon: Star, badge: "NEW" },
      { label: "Review Analytics", icon: BarChart3, disabled: true },
      { label: "Response Templates", icon: MessageSquare, disabled: true },
      { label: "Review Alerts", icon: BellRing, disabled: true },
      { label: "Reputation Settings", icon: Settings, disabled: true },
    ],
  },
  {
    title: "System & Security",
    items: [
      { label: "Users & Roles", href: "/roles", icon: Users },
      { label: "Staff Management", href: "/staff", icon: UserCog },
      { label: "Security Center", href: "/system-services", icon: LockKeyhole },
      { label: "Servers & Domains", href: "/infrastructure", icon: Server, badge: "NEW" },
      { label: "Backups & Restore", icon: DatabaseBackup, disabled: true },
      { label: "Audit Logs", href: "/audit-log", icon: History },
      { label: "Settings", href: "/settings", icon: Settings },
    ],
  },
  {
    title: "Activity Log",
    items: [
      { label: "All Activity", href: "/activity-log", icon: History, badge: "NEW" },
    ],
  },
  {
    title: "Add by Admin",
    items: [
      { label: "Dropdown Manager", href: "/add-by-admin/dropdowns", icon: ListChecks, badge: "NEW" },
    ],
  },
];
