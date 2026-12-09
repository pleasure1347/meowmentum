export type Params = Record<string, string | number>;
export type Entry = string | ((params: Params) => string);
export type Locale = 'zh' | 'en';
