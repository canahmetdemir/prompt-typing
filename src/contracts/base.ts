export type Lang = 'tr' | 'en';
export type Topic = 'message' | 'learn' | 'plan' | 'work' | 'code';
export type InputKind = 'physical' | 'touch';
export type Localized = Readonly<Record<Lang, string>>;
