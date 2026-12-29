import type { InputKind } from './base.ts';

export const EventFlag = {
  REPEAT: 1,     // basılı tutma; yalnızca delete
  BULK: 2,       // arkasında yeterli tuş basışı olmayan toplu ekleme
  UNTRACKED: 4,  // eşleşen keydown yok, zaman beforeinput'tan
  COMPOSED: 8,   // kompozisyon veya ölü tuştan geldi
} as const;

export type EngineEvent =
  | { op: 'insert'; t: number; ch: string; code: string | null; flags: number }
  | { op: 'delete'; t: number; count: number; code: string | null; flags: number }
  | { op: 'blur'; t: number };

export type CellState = 'pending' | 'correct' | 'wrong' | 'skipped';

/** extras: bu hücreden hemen önce duran fazla karakter sayısı. got: yanlış hücrede basılan karakter. */
export interface CellChange { index: number; state: CellState; extras: number; got: string | null }

export type SessionStatus = 'idle' | 'running' | 'finished';

export interface StepResult {
  accepted: boolean;
  status: SessionStatus;
  cursor: number;                     // 0..target.length
  changes: readonly CellChange[];
}

export interface TypingSession {
  readonly status: SessionStatus;
  readonly cursor: number;
  readonly typed: string;             // textarea bununla eşit olmalı
  readonly blocked: boolean;
  apply(event: EngineEvent): StepResult;
  log(): readonly EngineEvent[];      // kabul edilenler, t normalize; yalnızca bellekte
}

export interface AnalyzeInput {
  target: string;
  events: readonly EngineEvent[];
  inputKind: InputKind;
}

/** Boşlukla ayrılmış kelime, bitişik noktalama dahil; [start, end). */
export interface WordStat {
  start: number; end: number;
  /** Kelimenin herhangi bir karakterinden önceki en uzun bekleme; ölçülemediyse null. */
  waitMs: number | null;
  errorPositions: number;
}
export type SessionIssue = 'too-short' | 'too-brief' | 'blurred' | 'idle' | 'bulk-input';

export interface Analysis {
  engineVersion: number;
  durationMs: number;
  counts: {
    target: number; correct: number; residual: number;
    erasedWrong: number; erasedCorrect: number;
    inserted: number; deleteActions: number;
  };
  netWpm: number; rawWpm: number;
  accuracy: number;                                           // oranlar 0..1
  residualErrorRate: number; correctedErrorRate: number;
  rhythm: number | null;                                      // 0..100
  words: readonly WordStat[];
  coarseClock: boolean;
  issues: readonly SessionIssue[];
}
