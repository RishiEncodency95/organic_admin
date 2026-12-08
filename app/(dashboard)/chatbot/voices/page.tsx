"use client";

import { useEffect, useRef, useState } from "react";
import { CheckCircle2, Loader2, Mic, MicOff, RotateCcw, Square, Upload, UsersRound, VolumeX } from "lucide-react";
import { PageHeader, panel, primaryBtn, ringShadow } from "@/components/chatbot/chatbotTheme";
import { chatbotApi, type VoicesDemo } from "@/lib/chatbotApi";

/*
 * Developers: Voice Separation (30 Nov 2026). The website's voice call now hears whose voice is whose (Deepgram's
 * diarize): the visitor's voice — the first one heard — is answered, another voice in the room is left out. Record
 * yourself with someone else talking (or a TV) and see each voice's words, what Organic Mitra keeps and what she leaves out.
 */

const MAX_SECONDS = 30;
// Speaker 1 (the visitor) green; the others in muted colours
const VOICE_COLORS = ["#15803d", "#b45309", "#7c3aed", "#0e7490", "#be123c"];
const colorOf = (speaker: number, main: number) => (speaker === main ? VOICE_COLORS[0] : VOICE_COLORS[1 + ((speaker + (speaker < main ? 1 : 0)) % (VOICE_COLORS.length - 1))]);

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

export default function VoiceSeparationPage() {
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<VoicesDemo | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  // The browser's noise filter, as in the call — off: the mic as it is, the other voice whole
  const [filter, setFilter] = useState(true);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | undefined>(undefined);

  useEffect(
    () => () => {
      window.clearInterval(timerRef.current);
      recorderRef.current?.stream.getTracks().forEach((t) => t.stop());
    },
    [],
  );
  useEffect(() => () => void (audioUrl && URL.revokeObjectURL(audioUrl)), [audioUrl]);

  const analyse = async (blob: Blob) => {
    setBusy(true);
    setError(null);
    try {
      setResult(await chatbotApi.voicesDemo(blob));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't check the recording.");
    } finally {
      setBusy(false);
    }
  };

  const start = async () => {
    setError(null);
    setResult(null);
    try {
      // The same microphone settings as the website's voice call (or, filter off, the mic as it is)
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: filter, noiseSuppression: filter, autoGainControl: false } });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (e) => e.data.size && chunksRef.current.push(e.data);
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || "audio/webm" });
        setAudioUrl(URL.createObjectURL(blob));
        void analyse(blob);
      };
      recorder.start();
      recorderRef.current = recorder;
      setSeconds(0);
      setRecording(true);
      let ticks = 0;
      timerRef.current = window.setInterval(() => {
        const s = ++ticks / 5;
        setSeconds(s);
        if (s >= MAX_SECONDS) stop();
      }, 200);
    } catch {
      setError("The microphone couldn't be opened — allow it for this site and try again.");
    }
  };

  const stop = () => {
    window.clearInterval(timerRef.current);
    setRecording(false);
    if (recorderRef.current?.state === "recording") recorderRef.current.stop();
    recorderRef.current = null;
  };

  const upload = (file: File | undefined) => {
    if (!file) return;
    setResult(null);
    setAudioUrl(URL.createObjectURL(file));
    void analyse(file);
  };

  return (
    <div className="min-h-full w-full bg-white px-[18px] pt-[14px] pb-[16px] text-[#0f172a]">
      <PageHeader
        icon={UsersRound}
        title={
          <span className="flex items-center gap-[8px]">
            Voice Separation
            <span className="rounded-full bg-[#2f8a4c] px-[8px] py-[1px] text-[9px] font-bold tracking-wide text-white uppercase">Developer test</span>
          </span>
        }
        sub="Two people talking near the mic: Organic Mitra answers only the visitor — the first voice she hears — and leaves the other voice out (as in the website's voice call)."
      />

      <div className="grid gap-[12px] xl:grid-cols-[340px_1fr]">
        {/* Record */}
        <section className={panel} style={ringShadow}>
          <div className="border-b border-[#f0f0ec] px-[14px] py-[10px]">
            <p className="text-[10px] font-bold text-[#15633a] uppercase">Record a test</p>
            <p className="mt-[2px] text-[8px] text-[#68758d]">Speak first (you are the visitor), then let someone else talk, or play a TV — up to {MAX_SECONDS} seconds.</p>
          </div>
          <div className="flex flex-col items-center gap-[12px] px-[14px] py-[18px]">
            <button
              type="button"
              onClick={recording ? stop : () => void start()}
              disabled={busy}
              className={`grid h-[84px] w-[84px] place-items-center rounded-full text-white shadow-lg transition ${recording ? "animate-pulse bg-[#dc2626]" : "bg-[#15633a] hover:bg-[#166b40]"} disabled:opacity-50`}
              aria-label={recording ? "Stop recording" : "Start recording"}
            >
              {recording ? <Square className="h-[28px] w-[28px]" /> : <Mic className="h-[30px] w-[30px]" />}
            </button>
            <p className="text-[10px] font-semibold text-[#183a28]">{recording ? `Recording… ${clock(seconds)} / ${clock(MAX_SECONDS)}` : busy ? "Deepgram is listening…" : "Press to record"}</p>
            {busy && <Loader2 className="h-[18px] w-[18px] animate-spin text-[#166b40]" />}
            <label className="flex w-full cursor-pointer items-start gap-[7px] rounded-[7px] border border-[#e2e8e4] px-[10px] py-[7px]">
              <input type="checkbox" checked={filter} disabled={recording} onChange={(e) => setFilter(e.target.checked)} className="mt-[2px] accent-[#15633a]" />
              <span className="text-[8.5px] leading-[1.5] text-[#475569]">
                <b className="text-[#183a28]">Browser noise filter</b> (as in the voice call). It already turns a far voice or a TV down before Deepgram hears it — so it may not show
                in &ldquo;Left out&rdquo; at all. Untick to record the mic as it is and see Deepgram tell the other voice apart.
              </span>
            </label>
            {audioUrl && !recording && <audio controls src={audioUrl} className="h-[32px] w-full" />}
            <div className="flex w-full gap-[8px]">
              <label className={`${primaryBtn} flex-1 cursor-pointer`}>
                <Upload className="h-[12px] w-[12px]" /> Upload a recording
                <input type="file" accept="audio/*" className="sr-only" onChange={(e) => upload(e.target.files?.[0])} />
              </label>
              {result && (
                <button type="button" onClick={() => { setResult(null); setAudioUrl(null); }} className="grid h-[30px] w-[30px] place-items-center rounded-[6px] border border-[#e2e8e4] text-[#475569]" aria-label="Start over">
                  <RotateCcw className="h-[12px] w-[12px]" />
                </button>
              )}
            </div>
            <ul className="w-full space-y-[5px] rounded-[7px] bg-[#f8fafc] px-[10px] py-[8px] text-[8px] text-[#475569]">
              <li>• Uses the same microphone settings and Deepgram model as the voice call.</li>
              <li>• A turn with only another voice is not answered; in a mixed turn only the visitor&apos;s words are kept.</li>
              <li>• If &ldquo;another voice&rdquo; speaks twice in a row alone, it is taken as the visitor&apos;s (Deepgram may rename them).</li>
            </ul>
          </div>
        </section>

        {/* Result */}
        <section className={panel} style={ringShadow}>
          <div className="flex flex-wrap items-center justify-between gap-[8px] border-b border-[#f0f0ec] px-[14px] py-[10px]">
            <p className="text-[10px] font-bold text-[#15633a] uppercase">What Deepgram heard</p>
            {result && (
              <p className="text-[8px] text-[#68758d]">
                {result.speakers} voice{result.speakers === 1 ? "" : "s"} · {result.seconds.toFixed(1)} s of sound · {result.model} · {(result.tookMs / 1000).toFixed(1)} s
              </p>
            )}
          </div>
          <div className="space-y-[12px] px-[14px] py-[12px]">
            {error && <p className="rounded-[6px] border border-[#ef9a9a] bg-[#ffebee] px-[10px] py-[7px] text-[9px] font-semibold text-[#c62828]">{error}</p>}
            {!result && !error && (
              <div className="flex flex-col items-center gap-[6px] py-[40px] text-center text-[9px] text-[#68758d]">
                <MicOff className="h-[24px] w-[24px] text-[#cbd5e1]" />
                Record or upload something to see each voice.
              </div>
            )}
            {result && (
              <>
                <div className="space-y-[6px]">
                  {result.turns.length === 0 && <p className="text-[9px] text-[#68758d] italic">No words were heard.</p>}
                  {result.turns.map((t, i) => {
                    const visitor = t.speaker === result.main;
                    const color = colorOf(t.speaker, result.main);
                    return (
                      <div key={i} className={`flex gap-[8px] rounded-[8px] border px-[10px] py-[7px] ${visitor ? "border-[#a5d6a7] bg-[#e8f5e9]" : "border-[#e2e8e4] bg-[#fafafa]"}`}>
                        <span className="w-[70px] shrink-0 pt-[1px] text-[8px] font-bold" style={{ color }}>
                          {visitor ? "Visitor" : `Voice ${t.speaker + 1}`}
                          <span className="block font-medium text-[#94a3b8]">
                            {clock(t.start)}–{clock(t.end)}
                          </span>
                        </span>
                        <span className={`flex-1 text-[10px] leading-[1.55] ${visitor ? "font-semibold text-[#183a28]" : "text-[#94a3b8] line-through decoration-[#cbd5e1]"}`}>{t.text}</span>
                        {visitor ? <CheckCircle2 className="h-[13px] w-[13px] shrink-0 text-[#15803d]" /> : <VolumeX className="h-[13px] w-[13px] shrink-0 text-[#b45309]" />}
                      </div>
                    );
                  })}
                </div>
                <div className="grid gap-[10px] md:grid-cols-2">
                  <div className="rounded-[8px] border border-[#a5d6a7] bg-white px-[10px] py-[8px]">
                    <p className="mb-[3px] flex items-center gap-[5px] text-[8.5px] font-bold text-[#15803d] uppercase">
                      <CheckCircle2 className="h-[11px] w-[11px]" /> Organic Mitra hears
                    </p>
                    <p className="text-[10px] leading-[1.55] text-[#183a28]">{result.kept || "—"}</p>
                  </div>
                  <div className="rounded-[8px] border border-[#f6d27a] bg-white px-[10px] py-[8px]">
                    <p className="mb-[3px] flex items-center gap-[5px] text-[8.5px] font-bold text-[#b45309] uppercase">
                      <VolumeX className="h-[11px] w-[11px]" /> Left out (another voice)
                    </p>
                    <p className="text-[10px] leading-[1.55] text-[#475569]">{result.left || "Nothing — only one voice was heard."}</p>
                    {filter && <p className="mt-[4px] text-[8px] text-[#94a3b8]">A voice the browser&apos;s noise filter turned down never reaches Deepgram, so it isn&apos;t listed here — Organic Mitra doesn&apos;t hear it either.</p>}
                  </div>
                </div>
              </>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
