"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { buildBrief, projectNameFrom } from "@/lib/brief";
import type { ClientReplyPayload } from "@/lib/share";
import type { AnalyzeResponse, CompareResponse, Point } from "@/lib/types";

/* ------------------------------------------------------------------ */
/* Types                                                               */
/* ------------------------------------------------------------------ */

export interface ClientAnswer {
  /** Index of the option the client picked, or -1 for their own words. */
  option: number;
  text: string;
  undecided: boolean;
  at: string;
}

export interface Acceptance {
  answer: string;
  source: "client" | "match";
  at: string;
}

export interface ProjectMeta {
  id: string;
  name: string;
  updatedAt: string;
  confirmed: number;
  total: number;
  stage: string;
}

interface SavedProject {
  id: string;
  createdAt: string;
  updatedAt: string;
  message: string;
  data: AnalyzeResponse | null;
  chosen: Record<string, number>;
  replies: Record<string, string>;
  results: Record<string, CompareResponse>;
  checked: Record<string, boolean>;
  clientAnswers: Record<string, ClientAnswer>;
  accepted: Record<string, Acceptance>;
  developerName: string;
  clientName: string;
  linkSentAt: string | null;
  replyAt: string | null;
}

export interface ImportResult {
  ok: boolean;
  reason?: "other-project" | "no-review";
  answered: number;
  compared: number;
  matched: number;
}

interface ProjectContextValue {
  hydrated: boolean;
  projectId: string;
  projects: ProjectMeta[];
  newProject: () => void;
  openProject: (id: string) => void;
  deleteProject: (id: string) => void;

  message: string;
  setMessage: (value: string) => void;
  data: AnalyzeResponse | null;
  setData: (value: AnalyzeResponse | null) => void;
  chosen: Record<string, number>;
  setChosen: React.Dispatch<React.SetStateAction<Record<string, number>>>;
  replies: Record<string, string>;
  setReplies: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  results: Record<string, CompareResponse>;
  setResults: React.Dispatch<React.SetStateAction<Record<string, CompareResponse>>>;
  checked: Record<string, boolean>;
  setChecked: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
  clientAnswers: Record<string, ClientAnswer>;
  accepted: Record<string, Acceptance>;
  acceptAnswer: (id: string, answer: string, source?: "client" | "match") => void;
  undoAccept: (id: string) => void;
  developerName: string;
  setDeveloperName: (value: string) => void;
  clientName: string;
  linkSentAt: string | null;
  markLinkSent: () => void;
  replyAt: string | null;
  importReply: (reply: ClientReplyPayload) => Promise<ImportResult>;
  /** Forget client answers and sign-offs, for example after a new review. */
  clearAgreement: () => void;
  compareOne: (point: Point, developerAnswer: string, reply: string) => Promise<CompareResponse | null>;

  /** Set by another page when it wants the review page to run at once. */
  pendingAnalyze: boolean;
  requestAnalyze: () => void;
  clearPending: () => void;
  points: Point[];
  agreedPoints: Point[];
  brief: ReturnType<typeof buildBrief>;
  counts: { Confirmed: number; Unclear: number; Missing: number };
  projectName: string;
  lockedCount: number;
  resetProject: () => void;
}

const ProjectContext = createContext<ProjectContextValue | null>(null);

/* ------------------------------------------------------------------ */
/* Browser storage                                                     */
/* ------------------------------------------------------------------ */

const PREFIX = "alignify.v1";
const LIST_KEY = `${PREFIX}.projects`;
const CURRENT_KEY = `${PREFIX}.current`;
const projectKey = (id: string) => `${PREFIX}.project.${id}`;

function readJson<T>(key: string): T | null {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function writeJson(key: string, value: unknown) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* Storage full or blocked: the app keeps working for this visit. */
  }
}

function newId() {
  return `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

function emptyProject(id: string): SavedProject {
  const now = new Date().toISOString();
  return {
    id,
    createdAt: now,
    updatedAt: now,
    message: "",
    data: null,
    chosen: {},
    replies: {},
    results: {},
    checked: {},
    clientAnswers: {},
    accepted: {},
    developerName: "",
    clientName: "",
    linkSentAt: null,
    replyAt: null,
  };
}

/** Does this client reply match one of the offered answers? */
function sameText(a: string, b: string) {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

/* ------------------------------------------------------------------ */
/* Provider                                                            */
/* ------------------------------------------------------------------ */

export function ProjectProvider({ children }: { children: React.ReactNode }) {
  const [hydrated, setHydrated] = useState(false);
  const [projectId, setProjectId] = useState("");
  const [projects, setProjects] = useState<ProjectMeta[]>([]);
  const [createdAt, setCreatedAt] = useState(new Date().toISOString());

  const [message, setMessage] = useState("");
  const [data, setData] = useState<AnalyzeResponse | null>(null);
  const [chosen, setChosen] = useState<Record<string, number>>({});
  const [replies, setReplies] = useState<Record<string, string>>({});
  const [results, setResults] = useState<Record<string, CompareResponse>>({});
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [clientAnswers, setClientAnswers] = useState<Record<string, ClientAnswer>>({});
  const [accepted, setAccepted] = useState<Record<string, Acceptance>>({});
  const [developerName, setDeveloperName] = useState("");
  const [clientName, setClientName] = useState("");
  const [linkSentAt, setLinkSentAt] = useState<string | null>(null);
  const [replyAt, setReplyAt] = useState<string | null>(null);
  const [pendingAnalyze, setPendingAnalyze] = useState(false);

  const loadingRef = useRef(false);

  function applyProject(project: SavedProject) {
    loadingRef.current = true;
    setProjectId(project.id);
    setCreatedAt(project.createdAt);
    setMessage(project.message ?? "");
    setData(project.data ?? null);
    setChosen(project.chosen ?? {});
    setReplies(project.replies ?? {});
    setResults(project.results ?? {});
    setChecked(project.checked ?? {});
    setClientAnswers(project.clientAnswers ?? {});
    setAccepted(project.accepted ?? {});
    setDeveloperName(project.developerName ?? "");
    setClientName(project.clientName ?? "");
    setLinkSentAt(project.linkSentAt ?? null);
    setReplyAt(project.replyAt ?? null);
  }

  /* Load the last open project once, in the browser. */
  useEffect(() => {
    const list = readJson<ProjectMeta[]>(LIST_KEY) ?? [];
    const currentId = window.localStorage.getItem(CURRENT_KEY);
    const saved = currentId ? readJson<SavedProject>(projectKey(currentId)) : null;
    // Remember the developer's name for new projects.
    const lastName = window.localStorage.getItem(`${PREFIX}.developerName`) ?? "";
    setProjects(list);
    if (saved) {
      applyProject(saved);
    } else {
      const fresh = emptyProject(newId());
      fresh.developerName = lastName;
      applyProject(fresh);
    }
    setHydrated(true);
  }, []);

  const points = useMemo(() => data?.points ?? [], [data]);

  const agreedPoints = useMemo<Point[]>(() => {
    return points.map((point) => {
      const accept = accepted[point.id];
      if (accept) {
        return {
          ...point,
          label: "Confirmed",
          readings: [accept.answer],
          reason:
            accept.source === "client"
              ? "The client gave this answer and you accepted it. Both sides signed off."
              : "The client's answer matched the one you locked, and you confirmed it. Both sides signed off.",
        };
      }
      /* A match alone is not agreement: the developer must confirm it too. */
      return point;
    });
  }, [points, accepted]);

  const projectName = data ? projectNameFrom(data.message) : message.trim() ? projectNameFrom(message) : "New project";

  const brief = useMemo(() => buildBrief(agreedPoints, projectName), [agreedPoints, projectName]);

  const counts = useMemo(() => {
    return agreedPoints.reduce(
      (acc, point) => {
        acc[point.label] += 1;
        return acc;
      },
      { Confirmed: 0, Unclear: 0, Missing: 0 },
    );
  }, [agreedPoints]);

  const lockedCount = useMemo(() => Object.keys(accepted).length, [accepted]);

  const stage = !data
    ? message.trim()
      ? "Message added"
      : "Empty"
    : replyAt
      ? "Client answered"
      : linkSentAt
        ? "Waiting for client"
        : "Reviewed";

  /* Save after every change (only once loaded, so an empty start never overwrites). */
  useEffect(() => {
    if (!hydrated || !projectId) return;
    if (loadingRef.current) {
      loadingRef.current = false;
    }
    const isEmpty = !message.trim() && !data;
    const now = new Date().toISOString();
    const record: SavedProject = {
      id: projectId,
      createdAt,
      updatedAt: now,
      message,
      data,
      chosen,
      replies,
      results,
      checked,
      clientAnswers,
      accepted,
      developerName,
      clientName,
      linkSentAt,
      replyAt,
    };
    const timer = window.setTimeout(() => {
      window.localStorage.setItem(CURRENT_KEY, projectId);
      if (isEmpty) return; // Don't list blank projects.
      writeJson(projectKey(projectId), record);
      const meta: ProjectMeta = {
        id: projectId,
        name: projectName,
        updatedAt: now,
        confirmed: data ? counts.Confirmed : 0,
        total: data ? data.points.length : 11,
        stage,
      };
      setProjects((current) => {
        const next = [meta, ...current.filter((p) => p.id !== projectId)];
        writeJson(LIST_KEY, next);
        return next;
      });
    }, 250);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, projectId, message, data, chosen, replies, results, checked, clientAnswers, accepted, developerName, clientName, linkSentAt, replyAt]);

  useEffect(() => {
    if (hydrated && developerName) window.localStorage.setItem(`${PREFIX}.developerName`, developerName);
  }, [hydrated, developerName]);

  const newProject = useCallback(() => {
    const fresh = emptyProject(newId());
    fresh.developerName = window.localStorage.getItem(`${PREFIX}.developerName`) ?? "";
    applyProject(fresh);
    window.localStorage.setItem(CURRENT_KEY, fresh.id);
    setPendingAnalyze(false);
  }, []);

  const openProject = useCallback((id: string) => {
    const saved = readJson<SavedProject>(projectKey(id));
    if (!saved) return;
    applyProject(saved);
    window.localStorage.setItem(CURRENT_KEY, id);
  }, []);

  const deleteProject = useCallback(
    (id: string) => {
      try {
        window.localStorage.removeItem(projectKey(id));
      } catch {
        /* ignore */
      }
      setProjects((current) => {
        const next = current.filter((p) => p.id !== id);
        writeJson(LIST_KEY, next);
        return next;
      });
      if (id === projectId) {
        const fresh = emptyProject(newId());
        fresh.developerName = developerName;
        applyProject(fresh);
        window.localStorage.setItem(CURRENT_KEY, fresh.id);
      }
    },
    [projectId, developerName],
  );

  const resetProject = useCallback(() => newProject(), [newProject]);

  const acceptAnswer = useCallback((id: string, answer: string, source: "client" | "match" = "client") => {
    setAccepted((current) => ({
      ...current,
      [id]: { answer: answer.trim(), source, at: new Date().toISOString() },
    }));
  }, []);

  const undoAccept = useCallback((id: string) => {
    setAccepted((current) => {
      const next = { ...current };
      delete next[id];
      return next;
    });
  }, []);

  const markLinkSent = useCallback(() => setLinkSentAt(new Date().toISOString()), []);

  const compareOne = useCallback(
    async (point: Point, developerAnswer: string, reply: string): Promise<CompareResponse | null> => {
      try {
        const response = await fetch("/api/compare", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            pointName: point.name,
            developerAnswer,
            clientReply: reply,
            readings: point.readings,
          }),
        });
        const payload = (await response.json()) as CompareResponse | { ok: false; error: string };
        if (!response.ok || !payload.ok) return null;
        return payload;
      } catch {
        return null;
      }
    },
    [],
  );

  /** Bring the client's answers into this project and compare them with the locked answers. */
  const importReply = useCallback(
    async (reply: ClientReplyPayload): Promise<ImportResult> => {
      if (reply.p !== projectId) {
        return { ok: false, reason: "other-project", answered: 0, compared: 0, matched: 0 };
      }
      if (!data) return { ok: false, reason: "no-review", answered: 0, compared: 0, matched: 0 };

      const answers: Record<string, ClientAnswer> = {};
      const replyText: Record<string, string> = {};
      for (const item of reply.a) {
        if (!data.points.some((p) => p.id === item.i)) continue;
        answers[item.i] = {
          option: item.o,
          text: (item.t ?? "").slice(0, 1000),
          undecided: Boolean(item.u),
          at: reply.at,
        };
        if (!item.u && item.t) replyText[item.i] = item.t.slice(0, 1000);
      }

      setClientAnswers((current) => ({ ...current, ...answers }));
      setReplies((current) => ({ ...current, ...replyText }));
      if (reply.c) setClientName(reply.c.slice(0, 80));
      setReplyAt(reply.at || new Date().toISOString());

      /* Compare every answered point where the developer locked an answer first. */
      let compared = 0;
      let matched = 0;
      const newResults: Record<string, CompareResponse> = {};
      await Promise.all(
        Object.entries(replyText).map(async ([id, text]) => {
          const point = data.points.find((p) => p.id === id);
          const pick = chosen[id];
          if (!point || pick === undefined || !point.readings[pick]) return;
          const developerAnswer = point.readings[pick];
          const result = sameText(developerAnswer, text)
            ? ({ ok: true, verdict: "Match", reason: "The client picked the same answer you locked.", source: "local" } as CompareResponse)
            : await compareOne(point, developerAnswer, text);
          if (result) {
            newResults[id] = result;
            compared += 1;
            if (result.verdict === "Match") matched += 1;
          }
        }),
      );
      setResults((current) => ({ ...current, ...newResults }));

      return { ok: true, answered: Object.keys(answers).length, compared, matched };
    },
    [projectId, data, chosen, compareOne],
  );

  const clearAgreement = useCallback(() => {
    setClientAnswers({});
    setAccepted({});
    setLinkSentAt(null);
    setReplyAt(null);
  }, []);

  const requestAnalyze = useCallback(() => setPendingAnalyze(true), []);
  const clearPending = useCallback(() => setPendingAnalyze(false), []);

  const value: ProjectContextValue = {
    hydrated,
    projectId,
    projects,
    newProject,
    openProject,
    deleteProject,
    message,
    setMessage,
    data,
    setData,
    chosen,
    setChosen,
    replies,
    setReplies,
    results,
    setResults,
    checked,
    setChecked,
    clientAnswers,
    accepted,
    acceptAnswer,
    undoAccept,
    developerName,
    setDeveloperName,
    clientName,
    linkSentAt,
    markLinkSent,
    replyAt,
    importReply,
    clearAgreement,
    compareOne,
    pendingAnalyze,
    requestAnalyze,
    clearPending,
    points,
    agreedPoints,
    brief,
    counts,
    projectName,
    lockedCount,
    resetProject,
  };

  return <ProjectContext.Provider value={value}>{children}</ProjectContext.Provider>;
}

export function useProject() {
  const context = useContext(ProjectContext);
  if (!context) throw new Error("useProject must be used inside ProjectProvider");
  return context;
}
