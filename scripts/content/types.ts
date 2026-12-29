export interface SourceFile {
  /** Depo köküne göre yol, ör. content/tasks/plan/x.md */
  path: string;
  text: string;
}

export interface Problem { file: string; line: number; rule: string; message: string }

export type Report = (line: number, rule: string, message: string) => void;

export type Status = 'draft' | 'approved';

export function formatProblem(p: Problem): string {
  return `${p.file}:${p.line}: [${p.rule}] ${p.message}`;
}
