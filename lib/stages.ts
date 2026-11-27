export const STAGES = [
  { id: 'new', label: 'Новые' },
  { id: 'contacted', label: 'Написали' },
  { id: 'replied', label: 'Ответили' },
  { id: 'call', label: 'Созвон' },
  { id: 'deal', label: 'Сделка' },
  { id: 'lost', label: 'Отказ' },
] as const;
export type StageId = (typeof STAGES)[number]['id'];
export const stageLabel = (id: string) => STAGES.find((s) => s.id === id)?.label || id;
export const isStage = (id: string): id is StageId => STAGES.some((s) => s.id === id);

// Что предлагает Gemini по входящему ответу → этап воронки.
export const AI_VERDICTS = {
  interest: { label: 'Интерес', stage: 'replied' as StageId },
  later: { label: 'Просит позже', stage: 'replied' as StageId },
  refuse: { label: 'Отказ', stage: 'lost' as StageId },
  meeting: { label: 'Согласен на созвон', stage: 'call' as StageId },
} as const;
export type Verdict = keyof typeof AI_VERDICTS;
