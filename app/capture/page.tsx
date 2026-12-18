"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useProject } from "@/components/ProjectProvider";
import { Icon } from "@/components/icons";
import FlowSteps from "@/components/FlowSteps";
import MembraneUpload from "@/components/capture/MembraneUpload";
import { joinChunks, peakLevel, resample, wavPieces } from "@/lib/wav";
import { MAX_MESSAGE_CHARS } from "@/lib/limits";

/* ---- the browser speech API, typed just enough ---- */

type SpeechAlternative = { transcript: string; confidence: number };

type SpeechResultEvent = {
  resultIndex: number;
  results: ArrayLike<{ isFinal: boolean; length: number } & ArrayLike<SpeechAlternative>>;
};

type SpeechErrorEvent = { error: string; message?: string };

interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((event: SpeechResultEvent) => void) | null;
  onerror: ((event: SpeechErrorEvent) => void) | null;
  onend: (() => void) | null;
  onstart: (() => void) | null;
}

type RecognitionCtor = new () => Recognition;

function recognitionCtor(): RecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const scope = window as unknown as {
    SpeechRecognition?: RecognitionCtor;
    webkitSpeechRecognition?: RecognitionCtor;
  };
  return scope.SpeechRecognition ?? scope.webkitSpeechRecognition ?? null;
}

/** Languages Chrome and Edge can transcribe. */
const LANGS = [
  { id: "en-IN", label: "English or Hinglish (recommended)" },
  { id: "hi-IN", label: "Mostly Hindi (हिन्दी)" },
  { id: "en-US", label: "English (US accent)" },
  { id: "bn-IN", label: "বাংলা (Bengali)" },
  { id: "ta-IN", label: "தமிழ் (Tamil)" },
  { id: "te-IN", label: "తెలుగు (Telugu)" },
  { id: "kn-IN", label: "ಕನ್ನಡ (Kannada)" },
  { id: "ml-IN", label: "മലയാളം (Malayalam)" },
  { id: "mr-IN", label: "मराठी (Marathi)" },
  { id: "gu-IN", label: "ગુજરાતી (Gujarati)" },
  { id: "pa-IN", label: "ਪੰਜਾਬੀ (Punjabi)" },
  { id: "ur-IN", label: "اردو (Urdu)" },
];

/** Errors that will not fix themselves, so recording must stop. */
const FATAL: Record<string, string> = {
  "not-allowed":
    "The microphone is blocked. Click the lock or mic icon in the address bar, allow the microphone, then press record again.",
  "service-not-allowed":
    "This browser does not allow speech-to-text here. Use Google Chrome or Microsoft Edge, or type the message below.",
  "audio-capture":
    "No microphone was found. Plug one in, or choose it in your computer's sound settings, then try again.",
  network:
    "Speech-to-text needs the internet: Chrome and Edge send the audio to their speech service to turn it into words. Check your connection. Brave and some other browsers block this, so use Chrome or Edge.",
  "language-not-supported": "This browser cannot transcribe that language. Pick English (India) or Hindi.",
  "bad-grammar": "The browser's speech service failed. Please press record again.",
};

function clock(seconds: number) {
  const mm = String(Math.floor(seconds / 60)).padStart(2, "0");
  const ss = String(seconds % 60).padStart(2, "0");
  return `${mm}:${ss}`;
}

/** Tidy one spoken phrase: trim, capital first letter, end with a full stop. */
function sentenceCase(text: string, lang: string): string {
  let clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return "";
  if (lang.startsWith("en")) clean = clean[0].toUpperCase() + clean.slice(1);
  const stop = lang.startsWith("hi") || lang.startsWith("mr") ? "।" : lang.startsWith("ur") ? "۔" : ".";
  if (!/[.!?।۔,]$/.test(clean)) clean += stop;
  return clean;
}

function joinText(a: string, b: string): string {
  if (!a) return b;
  if (!b) return a;
  return `${a.trimEnd()} ${b.trimStart()}`;
}

/** The alternative the browser is most sure about. */
function bestAlternative(result: ArrayLike<SpeechAlternative> & { length: number }): string {
  let best = result[0];
  for (let i = 1; i < result.length; i += 1) {
    if ((result[i]?.confidence ?? 0) > (best?.confidence ?? 0)) best = result[i];
  }
  return best?.transcript ?? "";
}

export default function CapturePage() {
  const router = useRouter();
  const { setMessage, requestAnalyze, message, data, newProject } = useProject();

  const [supported, setSupported] = useState(true);
  const [recording, setRecording] = useState(false);
  const [starting, setStarting] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [level, setLevel] = useState(0);
  const [transcript, setTranscript] = useState("");
  const [interim, setInterim] = useState("");
  const [lang, setLang] = useState("en-IN");
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  /* AI transcript: Gemini listens to the real audio and detects English, Hindi and Hinglish itself. */
  const [aiTranscript, setAiTranscript] = useState(true);
  /* How Hindi words are written: Roman letters (Hinglish) or Devanagari. */
  const [script, setScript] = useState<"roman" | "native">("roman");
  const [tidying, setTidying] = useState(false);
  const [processing, setProcessing] = useState<string | null>(null);
  const [tidyNote, setTidyNote] = useState<{ ok: boolean; text: string } | null>(null);
  /* The other version of the text, so the user can switch back. */
  const [otherVersion, setOtherVersion] = useState<{ text: string; label: string } | null>(null);
  const transcriptRef = useRef("");
  const processAfterStop = useRef(false);
  /* Raw microphone samples of the current recording, for the AI transcript. */
  const samplesRef = useRef<Float32Array[]>([]);
  const sampleRateRef = useRef(48_000);
  /* The text that was in the box before this recording started. */
  const baseTextRef = useRef("");

  /* Text saved before this recording, plus finished phrases from this recording. */
  const committedRef = useRef("");
  const sessionFinalRef = useRef<string[]>([]);
  const recRef = useRef<Recognition | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioRef = useRef<AudioContext | null>(null);
  const frameRef = useRef(0);
  const keepAlive = useRef(false);
  const lastPaint = useRef(0);
  const restarts = useRef<number[]>([]);
  const heardRef = useRef(false);
  const langRef = useRef(lang);

  useEffect(() => {
    langRef.current = lang;
  }, [lang]);

  useEffect(() => {
    transcriptRef.current = transcript;
  }, [transcript]);

  /** Only when asked: translate the words into English, keeping the original to switch back. */
  async function translateToEnglish() {
    const raw = transcriptRef.current.trim();
    if (raw.length < 3) return;
    setTidying(true);
    setTidyNote(null);
    try {
      const response = await fetch("/api/tidy", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ text: raw.slice(0, 6000), lang: langRef.current }),
      });
      const payload = (await response.json()) as { ok: boolean; text?: string; error?: string };
      if (!payload.ok || !payload.text) {
        setTidyNote({ ok: false, text: `Not translated. ${payload.error ?? "The AI could not translate it right now."}` });
        return;
      }
      if (payload.text.trim() === raw) {
        setTidyNote({ ok: true, text: "It is already in clear English." });
        return;
      }
      setOtherVersion({ text: raw, label: "Show what I said" });
      committedRef.current = payload.text;
      sessionFinalRef.current = [];
      setTranscript(payload.text);
      setTidyNote({ ok: true, text: "Translated to English, as you asked. Numbers, names and vague words are kept." });
    } catch {
      setTidyNote({ ok: false, text: "Not translated. The server could not be reached." });
    } finally {
      setTidying(false);
    }
  }

  function switchVersion() {
    if (!otherVersion) return;
    const current = transcriptRef.current;
    const label = otherVersion.label;
    const back =
      label === "Show what I said"
        ? "Show English translation"
        : label === "Show English translation"
          ? "Show what I said"
          : label === "Show quick browser version"
            ? "Show AI transcript"
            : "Show quick browser version";
    committedRef.current = otherVersion.text;
    sessionFinalRef.current = [];
    setTranscript(otherVersion.text);
    setOtherVersion({ text: current, label: back });
  }

  /** Send the recorded audio to Gemini, which detects the languages and writes them as spoken. */
  async function transcribeRecording() {
    const chunks = samplesRef.current;
    samplesRef.current = [];
    if (chunks.length === 0) return;
    const all = joinChunks(chunks);
    if (all.length < sampleRateRef.current * 0.6) return;
    if (peakLevel(all) < 0.01) {
      setTidyNote({ ok: false, text: "The microphone did not pick up any speech. Check it is not muted and try again." });
      return;
    }
    const pieces = wavPieces(resample(all, sampleRateRef.current));
    const browserText = transcriptRef.current;
    const texts: string[] = [];
    const languages = new Set<string>();
    try {
      for (let i = 0; i < pieces.length; i += 1) {
        setProcessing(
          pieces.length > 1 ? `Writing the transcript, part ${i + 1} of ${pieces.length}…` : "Writing an accurate transcript…",
        );
        const response = await fetch(`/api/transcribe?script=${script}`, {
          method: "POST",
          headers: { "content-type": "audio/wav" },
          body: pieces[i] as BodyInit,
        });
        const payload = (await response.json()) as { ok: boolean; text?: string; languages?: string[]; error?: string };
        if (!payload.ok) {
          setTidyNote({
            ok: false,
            text: `Kept the browser's live transcript. AI transcript not available: ${payload.error ?? "unknown error"}`,
          });
          return;
        }
        if (payload.text) texts.push(payload.text);
        payload.languages?.forEach((l) => languages.add(l));
      }
      const aiText = texts.join(" ").trim();
      if (!aiText) {
        setTidyNote({ ok: false, text: "The AI heard no clear speech, so the browser's live transcript is kept." });
        return;
      }
      const full = baseTextRef.current ? `${baseTextRef.current.trimEnd()} ${aiText}` : aiText;
      committedRef.current = full;
      sessionFinalRef.current = [];
      setInterim("");
      setTranscript(full);
      if (browserText.trim() && browserText.trim() !== full.trim()) {
        setOtherVersion({ text: browserText, label: "Show quick browser version" });
      }
      const heard = [...languages];
      setTidyNote({
        ok: true,
        text: `AI transcript written as you spoke${heard.length ? ` (heard: ${heard.join(", ")})` : ""}. Nothing was translated.`,
      });
    } catch {
      setTidyNote({ ok: false, text: "Kept the browser's live transcript. The AI transcript could not reach the server." });
    } finally {
      setProcessing(null);
    }
  }

  /* After stop, wait for the browser's last words, then make the AI transcript. */
  useEffect(() => {
    if (recording || starting || !processAfterStop.current) return;
    processAfterStop.current = false;
    const timer = window.setTimeout(() => {
      if (aiTranscript) void transcribeRecording();
    }, 400);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recording, starting]);

  useEffect(() => {
    const ok = Boolean(recognitionCtor());
    setSupported(ok);
    if (!window.isSecureContext) {
      setWarning(
        "The microphone only works on https:// or on http://localhost. Open the app at http://localhost:5300, not at a network address.",
      );
    } else if ((navigator as unknown as { brave?: unknown }).brave) {
      setWarning("Brave blocks the speech service. Open this page in Chrome or Edge to record.");
    } else if (!ok) {
      setWarning(
        "This browser has no live speech preview. You can still record: the AI writes the transcript when you stop. Chrome or Edge also show the words live.",
      );
    }
  }, []);

  useEffect(() => {
    if (!recording) return;
    const timer = setInterval(() => setSeconds((value) => value + 1), 1000);
    return () => clearInterval(timer);
  }, [recording]);

  function stopMeter() {
    cancelAnimationFrame(frameRef.current);
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    void audioRef.current?.close().catch(() => undefined);
    audioRef.current = null;
    setLevel(0);
  }

  /** Move this recording's finished phrases into the saved text. */
  function commitSession() {
    const spoken = sessionFinalRef.current.join(" ").trim();
    if (spoken) committedRef.current = joinText(committedRef.current, spoken);
    sessionFinalRef.current = [];
    setInterim("");
    setTranscript(committedRef.current);
  }

  function stopRecording(reason?: string) {
    keepAlive.current = false;
    try {
      recRef.current?.stop();
    } catch {
      /* already stopped */
    }
    stopMeter();
    setRecording(false);
    setStarting(false);
    if (reason) setError(reason);
  }

  useEffect(() => {
    return () => {
      keepAlive.current = false;
      try {
        recRef.current?.abort();
      } catch {
        /* nothing to stop */
      }
      stopMeter();
    };
  }, []);

  /** Ask for the microphone first, so permission problems show a clear message. */
  async function openMicrophone(): Promise<boolean> {
    if (!navigator.mediaDevices?.getUserMedia) {
      setError("This page cannot use the microphone. Open it at http://localhost:5300 in Chrome or Edge.");
      return false;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      streamRef.current = stream;
      try {
        const ctx = new AudioContext();
        audioRef.current = ctx;
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        const source = ctx.createMediaStreamSource(stream);
        source.connect(analyser);
        /* Keep a copy of the sound for the AI transcript. */
        sampleRateRef.current = ctx.sampleRate;
        samplesRef.current = [];
        const recorder = ctx.createScriptProcessor(4096, 1, 1);
        const mute = ctx.createGain();
        mute.gain.value = 0;
        recorder.onaudioprocess = (event) => {
          samplesRef.current.push(new Float32Array(event.inputBuffer.getChannelData(0)));
        };
        source.connect(recorder);
        recorder.connect(mute);
        mute.connect(ctx.destination);
        if (ctx.state === "suspended") void ctx.resume();
        const data = new Uint8Array(analyser.fftSize);
        const paint = (now: number) => {
          analyser.getByteTimeDomainData(data);
          let sum = 0;
          for (let i = 0; i < data.length; i += 1) {
            const v = (data[i] - 128) / 128;
            sum += v * v;
          }
          if (now - lastPaint.current > 66) {
            lastPaint.current = now;
            setLevel(Math.min(1, Math.sqrt(sum / data.length) * 4));
          }
          frameRef.current = requestAnimationFrame(paint);
        };
        frameRef.current = requestAnimationFrame(paint);
      } catch {
        /* The meter is only decoration. Recording still works without it. */
      }
      return true;
    } catch (err) {
      const name = err instanceof DOMException ? err.name : "";
      if (name === "NotAllowedError" || name === "SecurityError") {
        setError(FATAL["not-allowed"]);
        return false;
      }
      /* Other mic problems: let the speech engine try anyway; it reports its own error. */
      if (name === "NotReadableError")
        setError("Another app may be using the microphone (Zoom, Meet, Teams). If no words appear, close it and try again.");
      return true;
    }
  }

  function startEngine(Ctor: RecognitionCtor) {
    const recognition = new Ctor();
    recRef.current = recognition;
    recognition.lang = langRef.current;
    /* Chrome on Android repeats words in continuous mode, so it records phrase by phrase. */
    recognition.continuous = !/Android/i.test(navigator.userAgent);
    recognition.interimResults = true;
    recognition.maxAlternatives = 3;

    recognition.onstart = () => {
      setStarting(false);
      setRecording(true);
    };

    recognition.onresult = (event) => {
      /* Rebuild this session's text from all results, so nothing is counted twice. */
      const finals: string[] = [];
      let live = "";
      for (let i = 0; i < event.results.length; i += 1) {
        const result = event.results[i];
        const text = bestAlternative(result);
        if (result.isFinal) {
          const tidy = sentenceCase(text, langRef.current);
          if (tidy) finals.push(tidy);
        } else {
          live += text;
        }
      }
      sessionFinalRef.current = finals;
      if (finals.length > 0 || live.trim()) heardRef.current = true;
      const spoken = finals.join(" ");
      setTranscript(joinText(committedRef.current, spoken));
      setInterim(live.trim());
    };

    recognition.onerror = (event) => {
      if (event.error === "no-speech" || event.error === "aborted") return;
      const fatal = FATAL[event.error];
      if (fatal) {
        commitSession();
        stopRecording(fatal);
        return;
      }
      setError("The browser missed some words. Keep speaking, or stop and check the text.");
    };

    recognition.onend = () => {
      commitSession();
      if (!keepAlive.current) {
        setRecording(false);
        setStarting(false);
        return;
      }
      /* Chrome ends after a silence. Restart, but stop if it keeps ending without hearing anything. */
      const now = Date.now();
      restarts.current = [...restarts.current.filter((t) => now - t < 10_000), now];
      if (restarts.current.length > 6 && !heardRef.current) {
        stopRecording(
          "The browser keeps stopping without hearing you. Check the microphone is not muted and is the one selected in Chrome (address bar → mic icon), then try again.",
        );
        return;
      }
      heardRef.current = false;
      window.setTimeout(() => {
        if (!keepAlive.current) return;
        try {
          startEngine(Ctor);
        } catch {
          stopRecording("Recording stopped. Press record to continue.");
        }
      }, 250);
    };

    recognition.start();
  }

  async function startRecording() {
    const Ctor = recognitionCtor();
    if (!Ctor && !aiTranscript) {
      setError("This browser cannot listen live. Turn on the AI transcript, use Chrome or Edge, or type the message below.");
      return;
    }

    setError(null);
    setTidyNote(null);
    setOtherVersion(null);
    setStarting(true);
    /* Keep what is already in the box, so a second recording adds to it. */
    committedRef.current = transcript.trim();
    baseTextRef.current = transcript.trim();
    sessionFinalRef.current = [];
    restarts.current = [];
    heardRef.current = false;
    setSeconds(0);

    const micOk = await openMicrophone();
    if (!micOk) {
      setStarting(false);
      return;
    }

    keepAlive.current = true;
    if (!Ctor) {
      /* No live preview in this browser: record the sound only. */
      setStarting(false);
      setRecording(true);
      return;
    }
    try {
      startEngine(Ctor);
      setRecording(true);
    } catch {
      stopRecording("The browser did not start listening. Please try again.");
    }
  }

  function sendToReview() {
    const clean = joinText(transcript, interim).trim();
    if (recording) stopRecording();
    if (clean.length < 10) {
      setError("There are not enough words yet. Record a little more, or type the message below.");
      return;
    }
    if (clean.length > MAX_MESSAGE_CHARS) {
      setError(`That is more than ${MAX_MESSAGE_CHARS.toLocaleString()} characters. Please shorten it before the review.`);
      return;
    }
    /* Keep the current project safe: a new recording becomes its own project. */
    if (data || message.trim()) newProject();
    setMessage(clean);
    requestAnalyze();
    router.push("/workspace");
  }

  /** Words from an uploaded audio file. It becomes the message, ready to send. */
  function applyUploadedText(text: string) {
    const clean = text.trim();
    if (!clean) return;
    committedRef.current = clean;
    baseTextRef.current = clean;
    sessionFinalRef.current = [];
    setInterim("");
    setTranscript(clean);
    setOtherVersion(null);
    setTidyNote({ ok: true, text: "Written from the uploaded recording. Nothing was translated." });
  }

  async function copyTranscript() {
    try {
      await navigator.clipboard.writeText(joinText(transcript, interim));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setError("The clipboard is blocked. Select the words and copy them by hand.");
    }
  }

  const shown = joinText(transcript, interim);
  const bars = 28;

  return (
    <main className="capture">
      <FlowSteps />
      <div className="page-head">
        <div>
          <p className="eyebrow eyebrow--small">01 / Capture the message</p>
          <h1 className="section-title">Say it once. We keep the words.</h1>
          <p className="page-head__sub">
            Record the client call in English, Hindi or Hinglish, or type the message. The words are written the way
            you said them, and fill the same review.
          </p>
        </div>
        <div className="page-head__actions">
          <Link className="btn btn--ghost" href="/workspace">
            Type instead
          </Link>
        </div>
      </div>

      <div className="capture-grid">
        <section className="rec" aria-label="Voice recorder">
          <div className={recording ? "rec__stage rec__stage--live" : "rec__stage"}>
            <div className="rec__orb-wrap">
              {recording && (
                <>
                  <span className="rec__ring" />
                  <span className="rec__ring rec__ring--late" />
                </>
              )}
              <button
                type="button"
                className={recording ? "rec__orb rec__orb--live" : "rec__orb"}
                onClick={
                  recording
                    ? () => {
                        processAfterStop.current = true;
                        stopRecording();
                      }
                    : startRecording
                }
                disabled={starting || Boolean(processing) || (!supported && !aiTranscript)}
                aria-pressed={recording}
                aria-label={recording ? "Stop recording" : "Start recording"}
              >
                <Icon name={recording ? "stop" : "mic"} />
              </button>
            </div>

            <p className="rec__status" aria-live="polite">
              {starting
                ? "Starting the microphone…"
                : recording
                  ? "Listening…"
                  : processing
                    ? "Writing the transcript…"
                    : supported || aiTranscript
                      ? "Ready when you are"
                      : "Typing only"}
            </p>
            <p className="rec__timer">{clock(seconds)}</p>

            <div className="rec__meter" aria-hidden="true">
              {Array.from({ length: bars }).map((_, index) => {
                const wave = 0.35 + 0.65 * Math.abs(Math.sin(index * 0.7 + 1));
                const height = recording ? 6 + Math.round(level * 44 * wave) : 5;
                return <i key={index} style={{ height: `${height}px` }} />;
              })}
            </div>

            <p className="rec__hint">
              {recording
                ? "Speak clearly, in short sentences. Pause briefly between points."
                : "Use a quiet room and Chrome or Edge. Pressing record again adds to the text."}
            </p>
          </div>

          <div className="rec__bar">
            <label className="rec__lang">
              <span>{aiTranscript ? "Live words in" : "Language"}</span>
              <select value={lang} onChange={(event) => setLang(event.target.value)} disabled={recording || starting}>
                {LANGS.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="rec__toggle">
              <input
                type="checkbox"
                checked={aiTranscript}
                onChange={(event) => setAiTranscript(event.target.checked)}
                disabled={recording || starting}
              />
              <span>
                <b>Accurate AI transcript</b>
                <small>Detects English, Hindi and Hinglish by itself. Never translates.</small>
              </span>
            </label>
            {aiTranscript && (
              <label className="rec__lang">
                <span>Hindi words in</span>
                <select
                  value={script}
                  onChange={(event) => setScript(event.target.value === "native" ? "native" : "roman")}
                  disabled={recording || starting}
                >
                  <option value="roman">English letters (Hinglish)</option>
                  <option value="native">Devanagari (हिन्दी)</option>
                </select>
              </label>
            )}
            <span className={shown.length > MAX_MESSAGE_CHARS ? "counter counter--bad" : "counter"}>
              {shown.length.toLocaleString()} / {MAX_MESSAGE_CHARS.toLocaleString()}
            </span>
          </div>

          {warning && <p className="alert">{warning}</p>}
          {error && (
            <p className="alert" role="alert">
              {error}
            </p>
          )}

          <div className="rec__transcript">
            <div className="composer__bar">
              <span className="composer__step">
                <b>Live</b> transcript
              </span>
              <button type="button" className="link-btn" onClick={copyTranscript}>
                {copied ? "Copied" : "Copy words"}
              </button>
            </div>
            <textarea
              className="composer__input"
              value={shown}
              onChange={(event) => {
                setTranscript(event.target.value);
                setInterim("");
                committedRef.current = event.target.value;
                sessionFinalRef.current = [];
                setOtherVersion(null);
              }}
              readOnly={recording}
              rows={8}
              maxLength={6000}
              spellCheck={!recording}
              placeholder={supported ? "The words appear here as you speak. Stop recording to edit them." : "Your words appear here when you stop recording."}
              aria-label="Transcript"
            />
            {(tidying || processing || tidyNote || otherVersion) && (
              <div className={tidyNote && !tidyNote.ok && !processing ? "tidy tidy--warn" : "tidy"} role="status">
                <span>{processing ?? (tidying ? "Translating to English…" : tidyNote?.text)}</span>
                {!tidying && !processing && otherVersion && (
                  <button type="button" className="link-btn" onClick={switchVersion}>
                    {otherVersion.label}
                  </button>
                )}
              </div>
            )}
            <p className="rec__tip">
              Check names, numbers and dates before sending. Speech-to-text can mishear them.
              {!recording && !tidying && !processing && shown.trim().length >= 3 && !otherVersion && (
                <>
                  {" "}
                  <button type="button" className="link-btn" onClick={() => void translateToEnglish()}>
                    Translate to English
                  </button>
                </>
              )}
            </p>
            <div className="composer__foot">
              <button
                type="button"
                className="link-btn"
                onClick={() => {
                  setTranscript("");
                  setInterim("");
                  committedRef.current = "";
                  sessionFinalRef.current = [];
                  setOtherVersion(null);
                  setTidyNote(null);
                }}
                disabled={recording}
              >
                Clear
              </button>
              <div className="composer__actions">
                <button
                  type="button"
                  className="btn btn--primary"
                  onClick={sendToReview}
                  disabled={shown.trim().length < 10 || tidying || Boolean(processing)}
                >
                  Send to review
                </button>
              </div>
            </div>
          </div>
        </section>

        <aside className="capture-side">
          <MembraneUpload
            script={script}
            onText={applyUploadedText}
            disabled={recording || starting || Boolean(processing) || tidying}
          />

          <div className="side__card side__card--questions">
            <div className="side__head">
              <h3>What makes a good recording</h3>
              <span className="side__tag">3 tips</span>
            </div>
            <ol className="questions">
              {[
                {
                  name: "One project per note",
                  text: "The review checks one project message at a time.",
                  why: "Mixed projects make every label weak.",
                },
                {
                  name: "Ask for numbers, dates and names",
                  text: "“Five pages”, “by 15 March”, “₹40,000” settle a point on the spot.",
                  why: "A number beats any adjective.",
                },
                {
                  name: "Let the client speak",
                  text: "Their words are the evidence. Keep the doubts in the message.",
                  why: "A doubt you hear is a question you can ask.",
                },
              ].map((tip, index) => (
                <li key={tip.name} className="question">
                  <span className="question__num">{String(index + 1).padStart(2, "0")}</span>
                  <div>
                    <p className="question__name">{tip.name}</p>
                    <p className="question__text">{tip.text}</p>
                    <p className="question__why">{tip.why}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>

          <div className="side__card side__card--safety">
            <p className="safety__line">
              <span className="safety__dot" aria-hidden="true" />
              The microphone is used only while the button says stop.
            </p>
            <p className="safety__line">
              <span className="safety__dot" aria-hidden="true" />
              {aiTranscript
                ? "With the AI transcript on, the recording is sent once to our server and Google Gemini to be written down. It is never saved."
                : "With the AI transcript off, only your browser's speech service hears the audio. Our server never gets it."}
            </p>
            <p className="safety__line">
              <span className="safety__dot" aria-hidden="true" />
              Nothing is stored on our server. Your projects stay in this browser.
            </p>
          </div>

          {(data || message.trim().length > 0) && (
            <div className="side__card capture-note">
              <p className="brief__heading">Your current project is safe</p>
              <p className="capture-note__text">
                Sending this recording starts a new project. The one you have open stays in My projects.
              </p>
            </div>
          )}
        </aside>
      </div>
    </main>
  );
}
