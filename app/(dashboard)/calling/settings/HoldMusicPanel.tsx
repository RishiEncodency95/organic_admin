"use client";

import { useEffect, useRef, useState } from "react";
import Swal from "sweetalert2";
import {
  BellRing,
  CheckCircle2,
  Loader2,
  Music,
  Pause,
  Phone,
  Play,
  Trash2,
  Upload,
} from "lucide-react";
import {
  BADGE,
  PanelHeader,
  badge,
  mutedText,
  panel,
  ringShadow,
  rowText,
} from "@/components/chatbot/chatbotTheme";
import { Notice, errorText, toast } from "@/components/calling/callingUi";
import {
  callingApi,
  type HoldMusicChoice,
  type HoldMusicInfo,
} from "@/lib/callingApi";

/*
 * Music while connecting — what a caller hears while Organic Mitra connects them to a senior: the website's own music or one
 * of five calm tunes, the
 * team's own MP3, or none (the senior's ring). Each can be listened to here, as it is or as the phone line carries it.
 * A choice is saved at once (not with the Save button above).
 */

const TUNE_NOTES: Record<string, string> = {
  website: "The same music as on bharatorganicexpo.com. Plays when nothing has been chosen.",
  tanpura: "A steady, calm drone",
  bells: "Soft temple bells now and then, over a quiet drone",
  bansuri: "A slow flute phrase in Raag Bhupali",
  calm: "Gentle chords that swell and fade",
  santoor: "Light, rippling notes over a quiet drone",
};

const sizeOf = (bytes: number) =>
  bytes >= 1024 * 1024
    ? `${(bytes / 1024 / 1024).toFixed(1)} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`;

export default function HoldMusicPanel({
  initial,
  noTransfer,
}: {
  initial: HoldMusicInfo;
  noTransfer?: boolean;
}) {
  const [info, setInfo] = useState<HoldMusicInfo>(initial);
  const [busy, setBusy] = useState<string>("");
  // The tune playing (or loading) here, and the one being fetched
  const [playing, setPlaying] = useState<string>("");
  const [loading, setLoading] = useState<string>("");
  const [asPhone, setAsPhone] = useState(true);
  const player = useRef<{ audio: HTMLAudioElement; url: string } | null>(null);
  const turn = useRef(0);
  const fileInput = useRef<HTMLInputElement | null>(null);

  const stop = () => {
    turn.current++;
    if (player.current) {
      player.current.audio.pause();
      URL.revokeObjectURL(player.current.url);
      player.current = null;
    }
    setPlaying("");
    setLoading("");
  };
  // Leaving the page stops the music
  useEffect(
    () => () => {
      player.current?.audio.pause();
    },
    [],
  );

  // Fetched like a recording (a blob through the API), then played
  const listen = async (id: string) => {
    if (playing === id) {
      stop();
      return;
    }
    stop();
    const mine = ++turn.current;
    setPlaying(id);
    setLoading(id);
    try {
      const blob = await callingApi.holdMusic.listen(
        id,
        asPhone,
        id === "custom" ? info.version : "",
      );
      if (mine !== turn.current) return;
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      audio.onended = () => mine === turn.current && stop();
      player.current = { audio, url };
      await audio.play();
      setLoading("");
    } catch (e) {
      if (mine !== turn.current) return;
      stop();
      toast("error", (e as Error).message || "This music couldn't be played");
    }
  };

  const choose = async (choice: HoldMusicChoice) => {
    if (info.choice === choice || busy) return;
    setBusy(choice);
    try {
      const r = await callingApi.holdMusic.choose(choice);
      setInfo(r.holdMusic);
      toast(
        "success",
        choice === "none"
          ? "No music: callers hear the ring"
          : "Music while connecting saved",
      );
    } catch (e) {
      toast("error", errorText(e, "The music couldn't be chosen"));
    } finally {
      setBusy("");
    }
  };

  const upload = async (file: File | undefined) => {
    if (fileInput.current) fileInput.current.value = "";
    if (!file) return;
    if (!/\.(mp3|wav)$/i.test(file.name)) {
      toast("error", "Choose an MP3 (or WAV) file");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast("error", "The file must be 5 MB or smaller");
      return;
    }
    stop();
    setBusy("upload");
    try {
      const r = await callingApi.holdMusic.upload(file);
      setInfo(r.holdMusic);
      toast("success", "Your music is saved and playing on transfers");
    } catch (e) {
      toast("error", errorText(e, "The music couldn't be uploaded"));
    } finally {
      setBusy("");
    }
  };

  const remove = async () => {
    const res = await Swal.fire({
      title: "Remove your music?",
      html:
        info.choice === "custom"
          ? "Callers will hear the <b>Tanpura</b> tune instead."
          : "The file is deleted; the tune you chose keeps playing.",
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: "Remove",
      confirmButtonColor: "#c62828",
    });
    if (!res.isConfirmed) return;
    stop();
    setBusy("remove");
    try {
      const r = await callingApi.holdMusic.remove();
      setInfo(r.holdMusic);
      toast("success", "Your music is removed");
    } catch (e) {
      toast("error", errorText(e, "The music couldn't be removed"));
    } finally {
      setBusy("");
    }
  };

  const playButton = (id: string) => (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        listen(id);
      }}
      title={
        playing === id
          ? "Stop"
          : asPhone
            ? "Listen (as on the phone)"
            : "Listen"
      }
      className={`grid h-[28px] w-[28px] shrink-0 place-items-center rounded-full border transition ${
        playing === id
          ? "border-[#2f8a4c] bg-[#2f8a4c] text-white"
          : "border-[#f6d27a] bg-white text-[#15633a] hover:bg-[#fdf6e3]"
      }`}
    >
      {loading === id ? (
        <Loader2 className="h-[12px] w-[12px] animate-spin" />
      ) : playing === id ? (
        <Pause className="h-[12px] w-[12px]" />
      ) : (
        <Play className="ml-[1px] h-[12px] w-[12px]" />
      )}
    </button>
  );

  const card = (selected: boolean) =>
    `flex cursor-pointer items-center gap-[8px] rounded-[7px] border p-[9px] text-left transition ${
      selected
        ? "border-[#2f8a4c] bg-[#fdf6e3] ring-2 ring-[#2f8a4c]/40"
        : "border-[#e2e8e4] bg-[#fafafa] hover:border-[#f6d27a]"
    }`;

  const chosen = (id: HoldMusicChoice) =>
    busy === id ? (
      <Loader2 className="h-[14px] w-[14px] shrink-0 animate-spin text-[#15633a]" />
    ) : info?.choice === id ? (
      <CheckCircle2 className="h-[15px] w-[15px] shrink-0 text-[#15633a]" />
    ) : (
      <span className="h-[14px] w-[14px] shrink-0 rounded-full border-2 border-[#d6d3cd] bg-white" />
    );

  return (
    <section className={`${panel} mb-[14px]`} style={ringShadow}>
      <PanelHeader
        icon={Music}
        iconBg="bg-[#2f8a4c]"
        title="Music While Connecting"
        sub="What callers hear while Organic Mitra connects them to a senior"
      >
        <label className="flex cursor-pointer items-center gap-[6px] text-[11.2px] font-semibold text-[#15633a]">
          <input
            type="checkbox"
            checked={asPhone}
            onChange={(e) => (stop(), setAsPhone(e.target.checked))}
            className="h-[13px] w-[13px] accent-[#2f8a4c]"
          />
          <Phone className="h-[12px] w-[12px]" /> Listen as on the phone
        </label>
      </PanelHeader>
      <div className="space-y-[12px] p-[14px]">
        {noTransfer && (
          <Notice tone="amber">
            No transfer number is saved above, so no call is handed to a senior
            and this music doesn&apos;t play yet.
          </Notice>
        )}
        <div className="grid gap-[8px] sm:grid-cols-2 xl:grid-cols-4">
          {info.tunes.map((t) => (
            <div
              key={t.id}
              role="button"
              tabIndex={0}
              onClick={() => choose(t.id)}
              onKeyDown={(e) => e.key === "Enter" && choose(t.id)}
              className={card(info.choice === t.id)}
            >
              {chosen(t.id)}
              <span className="min-w-0 flex-1">
                <span className={`block ${rowText}`}>
                  {t.name.split(" — ")[0]}
                </span>
                <span className={`block ${mutedText}`}>
                  {TUNE_NOTES[t.id] || t.name}
                </span>
              </span>
              {playButton(t.id)}
            </div>
          ))}

          {/* The team's own music */}
          <div
            role="button"
            tabIndex={0}
            onClick={() =>
              info.custom ? choose("custom") : fileInput.current?.click()
            }
            onKeyDown={(e) =>
              e.key === "Enter" &&
              (info.custom ? choose("custom") : fileInput.current?.click())
            }
            className={card(info.choice === "custom")}
          >
            {info.custom ? (
              chosen("custom")
            ) : (
              <Upload className="h-[14px] w-[14px] shrink-0 text-[#15633a]" />
            )}
            <span className="min-w-0 flex-1">
              <span className={`block ${rowText}`}>Your own music</span>
              <span
                className={`block truncate ${mutedText}`}
                title={info.custom?.name}
              >
                {info.custom
                  ? `${info.custom.name} · ${sizeOf(info.custom.size)}`
                  : "Upload an MP3 (up to 5 MB)"}
              </span>
            </span>
            {info.custom && playButton("custom")}
          </div>

          {/* No music: the senior's phone rings */}
          <div
            role="button"
            tabIndex={0}
            onClick={() => choose("none")}
            onKeyDown={(e) => e.key === "Enter" && choose("none")}
            className={card(info.choice === "none")}
          >
            {chosen("none")}
            <span className="min-w-0 flex-1">
              <span className={`flex items-center gap-[4px] ${rowText}`}>
                <BellRing className="h-[12px] w-[12px] text-[#64748b]" /> No
                music
              </span>
              <span className={`block ${mutedText}`}>
                Callers hear the senior&apos;s phone ring (or caller tune)
              </span>
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-[8px]">
          <input
            ref={fileInput}
            type="file"
            accept=".mp3,audio/mpeg,.wav,audio/wav"
            className="hidden"
            onChange={(e) => upload(e.target.files?.[0])}
          />
          <button
            type="button"
            onClick={() => fileInput.current?.click()}
            disabled={Boolean(busy)}
            className="flex h-[30px] items-center gap-[6px] rounded-[6px] border border-[#f6d27a] bg-[#fdf6e3] px-[12px] text-[11.2px] font-semibold text-[#15633a] transition hover:bg-[#ffe8d5] disabled:opacity-50"
          >
            {busy === "upload" ? (
              <Loader2 className="h-[13px] w-[13px] animate-spin" />
            ) : (
              <Upload className="h-[13px] w-[13px]" />
            )}
            {info.custom ? "Replace your music" : "Upload your music (MP3)"}
          </button>
          {info.custom && (
            <button
              type="button"
              onClick={remove}
              disabled={Boolean(busy)}
              className="flex h-[30px] items-center gap-[6px] rounded-[6px] border border-[#ef9a9a] bg-white px-[12px] text-[11.2px] font-semibold text-[#c62828] transition hover:bg-[#ffebee] disabled:opacity-50"
            >
              {busy === "remove" ? (
                <Loader2 className="h-[13px] w-[13px] animate-spin" />
              ) : (
                <Trash2 className="h-[13px] w-[13px]" />
              )}{" "}
              Remove
            </button>
          )}
          <span
            className={`${badge} ${info.choice === "none" ? BADGE.amber : BADGE.green}`}
          >
            Playing on transfers:{" "}
            {info.choice === "none"
              ? "No music (ring)"
              : info.choice === "custom"
                ? "Your own music"
                : info.name.split(" — ")[0]}
          </span>
        </div>

        <div className="grid gap-[8px] lg:grid-cols-2">
          <Notice tone="navy">
            <b>Where it plays.</b> Normal transfer: instead of the ring, while
            the senior&apos;s phone rings. 3-way call (agent stays): after
            Organic Mitra&apos;s line &quot;…कृपया लाइन पर बने रहिए&quot;, until the
            senior picks up — then it stops and she introduces the case. Phone
            lines carry music at low quality, so soft, slow music sounds best.
            With &quot;Listen as on the phone&quot; ticked, you hear it as the
            caller will.
          </Notice>
          <Notice tone="amber">
            <b>Senior busy or not picking up.</b> The caller hears: &quot;हमारे
            सभी अधिकारी इस समय दूसरी कॉल पर व्यस्त हैं। कृपया लाइन पर बने रहिए…&quot;
            (no ring, busy tone or operator message) — the call isn&apos;t cut: they stay on hold with
            this music, Organic Mitra asks them to wait every few seconds and the senior is
            rung again (how long: “When the senior is busy” above). Then a call back
            is noted for the team.
          </Notice>
        </div>
      </div>
    </section>
  );
}
