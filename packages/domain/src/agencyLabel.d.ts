export function normalizeAgencyLabel(text: unknown): string;
export function shortenAgencyName(fullName: unknown): string;
export function computeAgencyLabel(input: { shortName?: unknown; fullName?: unknown }): string;
export function agencyLabelProblem(label: unknown): 'empty' | 'separator' | null;
export function splitAgencyList(text: unknown): string[];
