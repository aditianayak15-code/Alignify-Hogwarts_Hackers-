export type Language = 'en' | 'hi' | 'kn';
export type Status = 'confirmed' | 'unclear' | 'missing';
export type MatchKind = 'match' | 'partial' | 'conflict' | 'none';
export type Step = 0 | 1 | 2 | 3 | 4;
export interface ProjectPoint { id: string; label: string; description: string; quote: string; status: Status; explanation: string; readings?: [string, string]; developerAnswer?: string; clientAnswer?: string; agreement?: 'client' | 'discussion'; }
export interface Question { id: string; text: string; priority: 'high' | 'medium' | 'low'; }
export interface CompareResult { kind: MatchKind; explanation: string; }
export interface BriefData { overview: string; features: string[]; deliverables: string[]; constraints: string[]; timeline?: string; budget?: string; responsibilities?: string[]; unresolved: string[]; }
export interface AppState { language: Language; step: Step; landing: boolean; request: string; sampleId: string | null; points: ProjectPoint[]; questions: Question[]; developerDraft: Record<string, string>; clientReply: string; comparison: CompareResult | null; brief: BriefData | null; checklist: Record<string, boolean>; filter: 'all' | Status; notice: { kind: 'success' | 'warning' | 'error'; text: string } | null; }
