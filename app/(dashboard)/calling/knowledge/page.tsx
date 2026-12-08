"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type DragEvent } from "react";
import { BookOpen, FileText, Loader2, RefreshCw, Trash2, Upload } from "lucide-react";
import { BADGE, PageHeader, PanelHeader, actionBtn, badge, iconBtn, mutedText, panel, primaryBtn, ringShadow, rowText, tbody, th, theadRow, tr } from "@/components/chatbot/chatbotTheme";
import { Notice, confirmAction, dateTime, errorText, toast } from "@/components/calling/callingUi";
import { callingApi, type KnowledgeDoc, type VoiceAgentView } from "@/lib/callingApi";

/*
 * Knowledge Base — files the voice agents look things up in during a call (price lists, call scripts, FAQs). Each
 * agent chooses its files on its page; AI Training (the chatbot's knowledge) is separate and used by agents too.
 */

const ACCEPT = ".pdf,.docx,.txt,.md";
const size = (bytes: number) => (bytes > 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

export default function KnowledgeBasePage() {
  const [docs, setDocs] = useState<KnowledgeDoc[] | null>(null);
  const [agents, setAgents] = useState<VoiceAgentView[]>([]);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [loadedKey, setLoadedKey] = useState(-1);
  const [uploading, setUploading] = useState("");
  const [dragging, setDragging] = useState(false);
  const fileInput = useRef<HTMLInputElement | null>(null);
  const loading = loadedKey !== reloadKey;

  useEffect(() => {
    let cancelled = false;
    Promise.all([callingApi.knowledge.list(), callingApi.agents.list().catch(() => ({ agents: [] as VoiceAgentView[] }))])
      .then(([d, a]) => {
        if (cancelled) return;
        setDocs(d.documents);
        setAgents(a.agents);
        setError("");
      })
      .catch((e) => !cancelled && setError(errorText(e, "Couldn't load the files.")))
      .finally(() => !cancelled && setLoadedKey(reloadKey));
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  // Files still being read: checked again until they are ready
  const processing = (docs || []).some((d) => d.status === "processing");
  useEffect(() => {
    if (!processing) return;
    const timer = setInterval(() => setReloadKey((k) => k + 1), 4000);
    return () => clearInterval(timer);
  }, [processing]);

  const refresh = () => setReloadKey((k) => k + 1);

  const upload = async (files: FileList | File[] | null | undefined) => {
    const list = Array.from(files || []);
    if (!list.length) return;
    for (const file of list) {
      if (!/\.(pdf|docx|txt|md)$/i.test(file.name)) {
        toast("error", `${file.name}: upload a PDF, Word (.docx), .txt or .md file`);
        continue;
      }
      if (file.size > 15 * 1024 * 1024) {
        toast("error", `${file.name}: the file must be 15 MB or smaller`);
        continue;
      }
      setUploading(file.name);
      try {
        await callingApi.knowledge.upload(file);
        toast("success", `${file.name} uploaded — it is being read`);
      } catch (e) {
        toast("error", errorText(e, `${file.name} couldn't be uploaded`));
      }
    }
    setUploading("");
    if (fileInput.current) fileInput.current.value = "";
    refresh();
  };

  const remove = async (d: KnowledgeDoc) => {
    const users = agents.filter((a) => a.documentIds.includes(d._id));
    const ok = await confirmAction({
      title: `Delete ${d.title}?`,
      text: users.length ? `${users.map((a) => a.name).join(", ")} use${users.length === 1 ? "s" : ""} this file; they stop finding what is in it.` : "No agent uses it.",
      confirm: "Delete",
      danger: true,
    });
    if (!ok) return;
    try {
      await callingApi.knowledge.remove(d._id);
      toast("success", "File deleted");
      refresh();
    } catch (e) {
      toast("error", errorText(e, "Couldn't delete it"));
    }
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    void upload(e.dataTransfer.files);
  };

  return (
    <div className="flex min-h-full w-full flex-col bg-white px-[16px] pt-[10px] text-[#0f172a]">
      <PageHeader icon={BookOpen} title="Knowledge Base" sub="Files the voice agents look things up in during a call">
        <button type="button" onClick={refresh} aria-label="Refresh" className={iconBtn}>
          <RefreshCw className={`h-[13px] w-[13px] ${loading ? "animate-spin" : ""}`} />
        </button>
        <input ref={fileInput} type="file" accept={ACCEPT} multiple className="hidden" onChange={(e) => void upload(e.target.files)} />
        <button type="button" onClick={() => fileInput.current?.click()} disabled={Boolean(uploading)} className={primaryBtn}>
          {uploading ? <Loader2 className="h-[12px] w-[12px] animate-spin" /> : <Upload className="h-[12px] w-[12px]" />} Upload files
        </button>
      </PageHeader>

      {error && (
        <div className="mb-[10px]">
          <Notice tone="red">{error}</Notice>
        </div>
      )}

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        onClick={() => fileInput.current?.click()}
        className={`mb-[12px] flex cursor-pointer flex-col items-center justify-center gap-[4px] rounded-[9px] border-2 border-dashed px-[12px] py-[18px] text-center transition ${
          dragging ? "border-[#2f8a4c] bg-[#fff8f1]" : "border-[#d7dde8] bg-[#fafbfd] hover:border-[#166b40]/40"
        }`}
      >
        {uploading ? <Loader2 className="h-[20px] w-[20px] animate-spin text-[#166b40]" /> : <Upload className="h-[20px] w-[20px] text-[#166b40]" />}
        <p className={rowText}>{uploading ? `Uploading ${uploading}…` : "Drop files here, or click to choose"}</p>
        <p className={mutedText}>PDF, Word (.docx), .txt or .md — up to 15 MB each. Price lists, package details, call scripts, FAQs.</p>
      </div>

      <section className={`${panel} mb-[12px]`} style={ringShadow}>
        <PanelHeader icon={FileText} title="Knowledge Base Files" sub={`${docs?.length || 0} file${docs?.length === 1 ? "" : "s"}`} />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-left">
            <thead>
              <tr className={theadRow}>
                <th className={th}>File</th>
                <th className={th}>Size</th>
                <th className={th}>Text read</th>
                <th className={th}>Used by</th>
                <th className={th}>Status</th>
                <th className={th}>Uploaded</th>
                <th className={`${th} text-right`}>Actions</th>
              </tr>
            </thead>
            <tbody className={tbody}>
              {(docs || []).length === 0 && (
                <tr>
                  <td colSpan={7} className={`px-[12px] py-[18px] text-center ${mutedText}`}>
                    {loading ? "Loading…" : "No files yet — upload the first one above."}
                  </td>
                </tr>
              )}
              {(docs || []).map((d) => {
                const users = agents.filter((a) => a.documentIds.includes(d._id));
                return (
                  <tr key={d._id} className={tr}>
                    <td className="max-w-[280px] px-[12px] py-[7px]">
                      <p className={`truncate ${rowText}`}>{d.title}</p>
                      <p className={`truncate ${mutedText}`}>{d.fileName}</p>
                    </td>
                    <td className={`whitespace-nowrap px-[12px] py-[7px] ${rowText}`}>{size(d.size)}</td>
                    <td className="px-[12px] py-[7px]">
                      <p className={rowText}>{d.chars.toLocaleString("en-IN")} characters</p>
                      {d.status === "ready" && <p className={mutedText}>{d.chunkCount || 0} passages</p>}
                    </td>
                    <td className="max-w-[200px] px-[12px] py-[7px]">
                      {users.length ? (
                        <p className={`truncate ${rowText}`} title={users.map((a) => a.name).join(", ")}>
                          {users.map((a) => a.name).join(", ")}
                        </p>
                      ) : (
                        <p className={mutedText}>No agent yet</p>
                      )}
                    </td>
                    <td className="px-[12px] py-[7px]">
                      <span className={`${badge} ${d.status === "ready" ? BADGE.green : d.status === "failed" ? BADGE.red : BADGE.amber}`} title={d.error || undefined}>
                        {d.status === "processing" && <Loader2 className="h-[10px] w-[10px] animate-spin" />}
                        {d.status === "ready" ? "Ready" : d.status === "failed" ? "Failed" : "Reading…"}
                      </span>
                      {d.status === "failed" && d.error && <p className={`mt-[2px] max-w-[180px] truncate text-[7.5px] font-semibold text-[#c62828]`}>{d.error}</p>}
                    </td>
                    <td className="whitespace-nowrap px-[12px] py-[7px]">
                      <p className={rowText}>{dateTime(d.createdAt)}</p>
                      {d.createdBy && <p className={mutedText}>{d.createdBy}</p>}
                    </td>
                    <td className="px-[12px] py-[7px] text-right">
                      <button type="button" onClick={() => remove(d)} className={actionBtn("red")} aria-label="Delete">
                        <Trash2 className="h-[12px] w-[12px]" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <p className={`mb-[16px] ${mutedText}`}>
        Choose an agent&apos;s files on its page in{" "}
        <Link href="/calling/agents" className="font-bold text-[#166b40] hover:underline">
          Voice Agents
        </Link>
        . Agents with &quot;Use AI Training&quot; on also know everything in{" "}
        <Link href="/chatbot/training" className="font-bold text-[#166b40] hover:underline">
          AI Training
        </Link>{" "}
        (the website chatbot&apos;s knowledge).
      </p>
    </div>
  );
}
