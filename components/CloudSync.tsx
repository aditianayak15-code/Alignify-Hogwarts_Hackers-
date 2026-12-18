"use client";

import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "./AuthProvider";
import { useProject } from "./ProjectProvider";
import {
  addEvent,
  listClientAnswers,
  listConfirmations,
  publishShared,
  saveProject,
  setDevAnswers,
  watchProject,
  type SharedQuestion,
  type SharedVersion,
} from "@/lib/cloud/api";
import { sharedMilestones, sharedPayPlan } from "@/lib/cloud/sharedExtras";

/**
 * Keeps the open project in the cloud while you are signed in, publishes the part the
 * client may see, and brings the client's answers and confirmations back live.
 * Nothing here runs when cloud features are not set up or nobody is signed in.
 */

export type CloudState = "off" | "signed-out" | "idle" | "saving" | "saved" | "error";

interface CloudSyncValue {
  state: CloudState;
  savedAt: string | null;
  error: string | null;
  /** Save right now (used before creating an invite). Resolves true on success. */
  flush: () => Promise<boolean>;
}

const Ctx = createContext<CloudSyncValue>({ state: "off", savedAt: null, error: null, flush: async () => false });

export function useCloudSync() {
  return useContext(Ctx);
}

const MIRROR_KEY = (id: string) => `alignify.v1.mirrored.${id}`;

export function CloudSync({ children }: { children: React.ReactNode }) {
  const auth = useAuth();
  const p = useProject();
  const [state, setState] = useState<CloudState>(auth.cloud ? "signed-out" : "off");
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const latest = useRef(p);
  latest.current = p;
  const signedIn = Boolean(auth.user);
  const isEmpty = !p.message.trim() && !p.data;

  /* What the client may see: only the shared questions, agreement versions and milestones. */
  const shared = useMemo(() => {
    if (!p.room || !p.data) return null;
    const questions: SharedQuestion[] = p.room.questionIds
      .map((id) => p.data!.points.find((pt) => pt.id === id))
      .filter((pt): pt is NonNullable<typeof pt> => Boolean(pt))
      .map((pt) => ({ i: pt.id, n: pt.name, t: pt.question, o: pt.readings.slice(0, 2) }));
    const agreement: SharedVersion[] = p.versions.map((v) => ({
      n: v.n,
      at: v.at,
      items: v.items.map((i) => ({ name: i.name, answer: i.answer })),
      open: v.open.map((o) => ({ name: o.name, question: o.question })),
      pay: sharedPayPlan(v),
    }));
    return {
      project_id: p.projectId,
      title: p.projectName.slice(0, 200),
      developer_name: p.developerName.trim().slice(0, 80),
      questions,
      agreement,
      milestones: sharedMilestones(p),
    };
  }, [p]);

  const devAnswers = useMemo(() => {
    if (!p.room || !p.data) return [];
    return p.room.questionIds
      .map((id) => {
        const point = p.data!.points.find((pt) => pt.id === id);
        const pick = p.chosen[id];
        const answer = point && pick !== undefined ? point.readings[pick] : undefined;
        return answer ? { question_id: id, answer } : null;
      })
      .filter((x): x is { question_id: string; answer: string } => Boolean(x));
  }, [p.room, p.data, p.chosen]);

  const sharedKey = JSON.stringify([shared, devAnswers]);
  const record = p.currentRecord;
  const lastSavedJson = useRef<string>("");
  const lastSharedJson = useRef<string>("");

  async function doSave(): Promise<boolean> {
    const cur = latest.current;
    if (!signedIn || (!cur.message.trim() && !cur.data)) return false;
    const rec = cur.currentRecord(new Date().toISOString());
    const json = JSON.stringify({ ...rec, updatedAt: "" });
    setState("saving");
    if (json !== lastSavedJson.current) {
      const res = await saveProject(rec, cur.projectName);
      if (!res.ok) {
        setState("error");
        setError(
          res.error === "You don't have access to this project."
            ? "This project was saved by a different account, so it isn't saved to yours. Sign in with that account, or start a new project."
            : res.error,
        );
        return false;
      }
      lastSavedJson.current = json;
    }
    if (shared && sharedKey !== lastSharedJson.current) {
      const s1 = await publishShared(shared);
      const s2 = s1.ok ? await setDevAnswers(cur.projectId, devAnswers) : s1;
      if (!s1.ok || !s2.ok) {
        setState("error");
        setError(!s1.ok ? s1.error : !s2.ok ? s2.error : null);
        return false;
      }
      lastSharedJson.current = sharedKey;
    }
    setState("saved");
    setError(null);
    setSavedAt(new Date().toISOString());
    return true;
  }
  const saveRef = useRef(doSave);
  saveRef.current = doSave;

  /* Auto-save, a moment after the last change. */
  useEffect(() => {
    if (!auth.cloud) return setState("off");
    if (!auth.ready) return;
    if (!signedIn) return setState("signed-out");
    if (!p.hydrated || isEmpty) return setState("idle");
    const t = window.setTimeout(() => void saveRef.current(), 1500);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auth.cloud, auth.ready, signedIn, p.hydrated, isEmpty, record, sharedKey]);

  /* A different project or account: compare against the cloud again. */
  useEffect(() => {
    lastSavedJson.current = "";
    lastSharedJson.current = "";
  }, [p.projectId, auth.user?.id]);

  /* The client's answers and confirmations, live, for the open project's room. */
  const roomOn = Boolean(signedIn && p.room && p.data);
  useEffect(() => {
    if (!roomOn) return;
    const id = p.projectId;
    let busy = false;
    let again = false;
    const pull = async () => {
      if (busy) {
        again = true;
        return;
      }
      busy = true;
      try {
        const [a, c] = await Promise.all([listClientAnswers(id), listConfirmations(id)]);
        if (latest.current.projectId !== id) return;
        if (a.ok && a.value.length) await latest.current.applyRoomAnswers(a.value);
        if (c.ok && c.value.length) latest.current.applyRoomConfirmations(c.value);
      } finally {
        busy = false;
        if (again) {
          again = false;
          window.setTimeout(() => void pull(), 300);
        }
      }
    };
    void pull();
    const stop = watchProject(id, { client_answers: () => void pull(), confirmations: () => void pull() });
    /* A slow safety net, in case a live update is missed (sleeping laptop, flaky network). */
    const timer = window.setInterval(() => void pull(), 30_000);
    return () => {
      stop();
      window.clearInterval(timer);
    };
  }, [roomOn, p.projectId]);

  /* The freelancer's own history goes into the shared activity feed once the room exists. */
  useEffect(() => {
    if (!roomOn || state !== "saved") return;
    const id = p.projectId;
    let done: string[] = [];
    try {
      done = JSON.parse(window.localStorage.getItem(MIRROR_KEY(id)) ?? "[]");
    } catch {
      done = [];
    }
    const since = p.room?.sharedAt ?? "";
    const todo = p.events.filter((e) => e.who !== "client" && e.at >= since && !done.includes(e.id)).slice(-20);
    if (!todo.length) return;
    void (async () => {
      const ok: string[] = [];
      for (const e of todo) {
        const r = await addEvent(id, "freelancer", e.type, e.text);
        if (r.ok) ok.push(e.id);
      }
      try {
        window.localStorage.setItem(MIRROR_KEY(id), JSON.stringify([...done, ...ok].slice(-500)));
      } catch {
        /* ignore */
      }
    })();
  }, [roomOn, state, p.projectId, p.events, p.room]);

  const value = useMemo<CloudSyncValue>(() => ({ state, savedAt, error, flush: () => saveRef.current() }), [state, savedAt, error]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
