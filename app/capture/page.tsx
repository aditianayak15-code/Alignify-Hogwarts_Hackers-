"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useProject } from "@/components/ProjectProvider";
import { Icon } from "@/components/icons";
import FlowSteps from "@/components/FlowSteps";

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
  { id: "en-IN", label: "English (India)" },
  { id: "en-US", label: "English (US)" },
  { id: "hi-IN", label: "हिन्दी (Hindi)" },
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
  const { setMessage, requestAnalyze, message } = useProject();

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
    const ok = Boolean(recognitionCtor());
    setSupported(ok);
    if (!window.isSecureContext) {
      setWarning(
        "The microphone only works on https:// or on http://localhost. Open the app at http://localhost:5300, not at a network address.",
      );
    } else if ((navigator as unknown as { brave?: unknown }).brave) {
      setWarning("Brave blocks the speech service. Open this page in Chrome or Edge to record.");
    } else if (!ok) {
      setWarning("This browser cannot turn speech into text. Use Chrome or Edge, or type the message below.");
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
        ctx.createMediaStreamSource(stream).connect(analyser);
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
    if (!Ctor) {
      setError("This browser cannot listen. Use Chrome or Edge, or type the message below.");
      return;
    }

    setError(null);
    setStarting(true);
    /* Keep what is already in the box, so a second recording adds to it. */
    committedRef.current = transcript.trim();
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
    if (clean.length > 5000) {
      setError("That is more than 5,000 characters. Please shorten it before the review.");
      return;
    }
    setMessage(clean);
    requestAnalyze();
    router.push("/workspace");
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
            Record the client call, or type the message. The words fill the same review. Your browser turns
            speech into text, and our server never receives the audio.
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
                onClick={recording ? () => stopRecording() : startRecording}
                disabled={starting || !supported}
                aria-pressed={recording}
                aria-label={recording ? "Stop recording" : "Start recording"}
              >
                <Icon name={recording ? "stop" : "mic"} />
              </button>
            </div>

            <p className="rec__status" aria-live="polite">
              {starting ? "Starting the microphone…" : recording ? "Listening…" : supported ? "Ready when you are" : "Typing only"}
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
              <span>Language</span>
              <select value={lang} onChange={(event) => setLang(event.target.value)} disabled={recording || starting}>
                {LANGS.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>
            <span className={shown.length > 5000 ? "counter counter--bad" : "counter"}>
              {shown.length.toLocaleString()} / 5,000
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
              }}
              readOnly={recording}
              rows={8}
              maxLength={6000}
              spellCheck={!recording}
              placeholder="The words appear here as you speak. Stop recording to edit them."
              aria-label="Transcript"
            />
            <p className="rec__tip">
              Check names, numbers and dates before sending. Speech-to-text can mishear them.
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
                  disabled={shown.trim().length < 10}
                >
                  Send to review
                </button>
              </div>
            </div>
          </div>
        </section>

        <aside className="capture-side">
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
              Your browser&apos;s speech service turns the audio into words. Our server and the AI never get the audio.
            </p>
            <p className="safety__line">
              <span className="safety__dot" aria-hidden="true" />
              Only the words you send leave this page.
            </p>
          </div>

          {message.length > 0 && (
            <div className="side__card capture-note">
              <p className="brief__heading">A message is already loaded</p>
              <p className="capture-note__text">
                Sending these words replaces it. It is {message.length.toLocaleString()} characters long.
              </p>
              <Link className="btn btn--small btn--ghost btn--wide" href="/workspace">
                Keep the old message
              </Link>
            </div>
          )}
        </aside>
      </div>
    </main>
  );
}
