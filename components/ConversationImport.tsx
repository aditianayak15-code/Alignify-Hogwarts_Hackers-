"use client";

import { useMemo, useRef, useState } from "react";
import { buildTranscript, stamp, type Conversation } from "@/lib/conversation";
import { MAX_MESSAGE_CHARS } from "@/lib/limits";
import { conversationFromText, IMPORT_ACCEPT, ImportError, readConversationFile, type VoiceNote } from "@/lib/readers";

const KIND: Record<Conversation["kind"], string> = {
  whatsapp: "WhatsApp chat",
  email: "Email thread",
  document: "Document",
  text: "Message",
};

/**
 * Bring in a whole conversation instead of one message: a WhatsApp export (.txt, or .zip with voice
 * notes), an email thread (pasted or .eml), or a PDF / Word brief. The result is a dated transcript,
 * one message per line, so every decision can show where and when it was said.
 */
export default function ConversationImport({
  pasted,
  disabled,
  onUse,
}: {
  /** What is in the message box now, to offer converting a pasted chat or thread. */
  pasted: string;
  disabled?: boolean;
  onUse: (transcript: string, summary: string) => void;
}) {
  const [conv, setConv] = useState<Conversation | null>(null);
  const [voice, setVoice] = useState<VoiceNote[]>([]);
  const [skip, setSkip] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [voiceNote, setVoiceNote] = useState<string | null>(null);
  const [drag, setDrag] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  /* A chat or thread pasted straight into the message box. */
  const pastedConv = useMemo(() => {
    if (conv || pasted.length < 40) return null;
    const c = conversationFromText(pasted);
    return c.kind === "whatsapp" || (c.kind === "email" && c.messages.length > 1) ? c : null;
  }, [pasted, conv]);

  async function take(file: File | undefined) {
    if (!file || busy) return;
    setError(null);
    setVoiceNote(null);
    setBusy(`Reading ${file.name}…`);
    try {
      const res = await readConversationFile(file);
      if (res.conversation.messages.length === 0) {
        setError(res.conversation.notes[0] ?? `Nothing readable was found in ${file.name}.`);
      } else {
        setConv(res.conversation);
        setVoice(res.voice);
        setSkip({});
      }
    } catch (e) {
      setError(e instanceof ImportError ? e.message : `${file.name} could not be read. Try exporting it again, or paste the text.`);
    } finally {
      setBusy(null);
      if (input.current) input.current.value = "";
    }
  }

  const senders = useMemo(() => {
    const count = new Map<string, number>();
    for (const m of conv?.messages ?? []) count.set(m.sender, (count.get(m.sender) ?? 0) + 1);
    return [...count.entries()];
  }, [conv]);

  const kept = useMemo(() => (conv?.messages ?? []).filter((m) => !skip[m.sender]), [conv, skip]);
  const preview = useMemo(() => buildTranscript(kept, MAX_MESSAGE_CHARS), [kept]);
  const pendingVoice = (conv?.messages ?? []).filter((m) => m.attachment && voice.some((v) => v.name === m.attachment) && !m.text).length;

  async function transcribe() {
    if (!conv || busy) return;
    setError(null);
    let done = 0;
    let failed = 0;
    let reason = "";
    const messages = conv.messages.slice();
    for (const [i, m] of messages.entries()) {
      const note = m.attachment ? voice.find((v) => v.name === m.attachment) : undefined;
      if (!note || m.text) continue;
      setBusy(`Transcribing voice note ${done + failed + 1} of ${pendingVoice}…`);
      try {
        const res = await fetch("/api/transcribe", { method: "POST", body: note.bytes as BlobPart as Blob });
        const json = (await res.json()) as { ok: boolean; text?: string; error?: string };
        if (json.ok && json.text) {
          messages[i] = { ...m, text: json.text, voice: true };
          done += 1;
        } else {
          failed += 1;
          reason = json.error ?? reason;
        }
      } catch {
        failed += 1;
        reason = "The network request failed.";
      }
      /* One at a time keeps within the per-minute limit. */
      if (failed >= 2 && done === 0) break;
    }
    setConv({ ...conv, messages });
    setBusy(null);
    setVoiceNote(
      failed
        ? `${done} voice note(s) transcribed, ${failed} not. ${reason} Voice notes that were not transcribed are left out; nothing is guessed.`
        : `${done} voice note(s) transcribed. They are marked "voice note" in the transcript.`,
    );
  }

  function use(c: Conversation, messages = c.messages) {
    const t = buildTranscript(messages, MAX_MESSAGE_CHARS);
    if (!t.text) {
      setError("There is no text to review in this selection.");
      return;
    }
    const first = messages.find((m) => m.text.trim());
    const last = [...messages].reverse().find((m) => m.text.trim());
    const parts = [`${KIND[c.kind]} · ${t.used} message${t.used === 1 ? "" : "s"}`];
    if (first && last && first !== last && (first.at || last.at)) parts.push(`${stamp(first)} → ${stamp(last)}`);
    if (t.dropped) parts.push(`${t.dropped} older message${t.dropped === 1 ? "" : "s"} left out to fit; the latest are kept`);
    onUse(t.text, parts.join(" · "));
    setConv(null);
    setVoice([]);
  }

  return (
    <section
      className={`convimp${drag ? " convimp--drag" : ""}`}
      onDragOver={(e) => {
        e.preventDefault();
        setDrag(true);
      }}
      onDragLeave={() => setDrag(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDrag(false);
        void take(e.dataTransfer.files?.[0]);
      }}
      aria-label="Import a whole conversation"
    >
      {!conv && (
        <div className="convimp__bar">
          <p>
            <b>Have the whole conversation?</b> Import a WhatsApp chat export (.txt, or .zip with voice notes), an email (.eml or pasted
            thread), or a PDF / Word brief. Each decision then shows which message and date it came from.
          </p>
          <button type="button" className="btn btn--small btn--ghost" onClick={() => input.current?.click()} disabled={disabled || Boolean(busy)}>
            {busy ?? "Import a file"}
          </button>
          <input ref={input} type="file" accept={IMPORT_ACCEPT} hidden onChange={(e) => void take(e.target.files?.[0])} aria-label="Conversation file" />
        </div>
      )}

      {pastedConv && !conv && (
        <p className="convimp__detect" role="status">
          This looks like {pastedConv.kind === "whatsapp" ? "a WhatsApp chat" : "an email thread"} ({pastedConv.messages.length} messages).{" "}
          <button type="button" className="linkbtn" onClick={() => (setConv(pastedConv), setVoice([]), setSkip({}))} disabled={disabled}>
            Turn it into a dated conversation
          </button>
        </p>
      )}

      {error && (
        <p className="authform__error" role="alert">
          {error}
        </p>
      )}

      {conv && (
        <div className="convimp__card">
          <div className="convimp__head">
            <div>
              <p className="eyebrow eyebrow--small">{KIND[conv.kind]}</p>
              <h3>{conv.name}</h3>
              <p className="convimp__meta">
                {conv.messages.length} message{conv.messages.length === 1 ? "" : "s"}
                {conv.messages[0] && conv.messages.length > 1 ? ` · ${stamp(conv.messages[0])} → ${stamp(conv.messages[conv.messages.length - 1])}` : ""}
              </p>
            </div>
            <button type="button" className="linkbtn" onClick={() => (setConv(null), setVoiceNote(null))}>
              Cancel
            </button>
          </div>

          {senders.length > 1 && (
            <fieldset className="convimp__who">
              <legend>Whose messages to include</legend>
              {senders.map(([name, n]) => (
                <label key={name}>
                  <input type="checkbox" checked={!skip[name]} onChange={(e) => setSkip({ ...skip, [name]: !e.target.checked })} />
                  {name} <small>({n})</small>
                </label>
              ))}
              <small className="convimp__hint">Keep your own messages too if you agreed things in them (“so 5 pages, right?” “yes”).</small>
            </fieldset>
          )}

          {pendingVoice > 0 && (
            <div className="convimp__voice">
              <span>
                {pendingVoice} voice note{pendingVoice === 1 ? "" : "s"} in this chat.
              </span>
              <button type="button" className="btn btn--small btn--ink" onClick={() => void transcribe()} disabled={Boolean(busy)}>
                {busy ?? `Transcribe ${pendingVoice === 1 ? "it" : "them"}`}
              </button>
            </div>
          )}
          {voiceNote && <p className="convimp__note">{voiceNote}</p>}
          {conv.messages.some((m) => m.attachment && !m.text && !voice.some((v) => v.name === m.attachment)) && (
            <p className="convimp__note">Some media (photos, or voice notes not included in the export) can&apos;t be read and are left out.</p>
          )}
          {conv.notes.map((n) => (
            <p key={n} className="convimp__note">
              {n}
            </p>
          ))}

          <ol className="convimp__list" aria-label="Preview">
            {kept
              .filter((m) => m.text.trim())
              .slice(-6)
              .map((m, i) => (
                <li key={i}>
                  <small>
                    {stamp(m)} · {m.sender}
                    {m.voice ? " · voice note" : ""}
                  </small>
                  <span>{m.text.length > 160 ? `${m.text.slice(0, 160)}…` : m.text}</span>
                </li>
              ))}
          </ol>
          {preview.dropped > 0 && (
            <p className="convimp__note">
              The conversation is longer than {MAX_MESSAGE_CHARS.toLocaleString()} characters, so the {preview.dropped} oldest message
              {preview.dropped === 1 ? " is" : "s are"} left out. The latest answers are kept.
            </p>
          )}
          <button type="button" className="btn btn--primary" onClick={() => use(conv, kept)} disabled={disabled || Boolean(busy) || preview.used === 0}>
            Use these {preview.used} message{preview.used === 1 ? "" : "s"}
          </button>
        </div>
      )}
    </section>
  );
}
