type ReportPeriod = { from: string; to: string };

function isoDate(token: string) {
  const parts = token.split(/[-./]/);
  return parts[0].length === 4
    ? parts.join('-')
    : [parts[2], parts[1].padStart(2, '0'), parts[0].padStart(2, '0')].join('-');
}

function numberValue(token: string) {
  const separators = token.match(/[.,]/g) ?? [];
  if (!separators.length) return Number(token);
  const last = Math.max(token.lastIndexOf('.'), token.lastIndexOf(','));
  if (separators.length === 1 && token.length - last - 1 !== 3)
    return Number(token.replace(',', '.'));
  if (separators.length > 1 && separators[0] !== separators.at(-1))
    return Number(token.slice(0, last).replace(/[.,]/g, '') + '.' + token.slice(last + 1));
  return Number(token.replace(/[.,]/g, ''));
}

// Kiểm tra số và ngày xuất hiện trong nguồn. Không suy ra rằng mọi nhận định trong câu đều đúng.
export function reportAnswerCheck(
  answer: string,
  reports: readonly unknown[],
  sources: ReadonlySet<string>,
  period: ReportPeriod,
): { ok: boolean; hasNumbers: boolean } {
  const dates = new Set<string>();
  const numbers = new Set<number>();
  function gather(value: unknown) {
    if (typeof value === 'number' && Number.isFinite(value)) numbers.add(value);
    else if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) dates.add(value);
    else if (value && typeof value === 'object') Object.values(value).forEach(gather);
  }

  for (const report of reports) {
    const sourcePeriod = (report as { ky?: Partial<ReportPeriod> } | undefined)?.ky;
    if (sourcePeriod?.from !== period.from || sourcePeriod?.to !== period.to) return { ok: false, hasNumbers: false };
    gather(report);
  }

  let ok = true;
  let hasNumbers = false;
  const prose = answer
    .replace(/\[([^\]\n]+)\]\(([^)\s]+)\)/g, (_, label: string, link: string) => {
      if (!sources.has(link)) ok = false;
      return label;
    })
    .replace(/\[Mã[^\S\r\n]*\d+\]/gi, '')
    .replace(/^\s*\d+[.)]\s+/gm, '')
    .replace(/[\u2010\u2011\u2212]/g, '-')
    .replace(/\b(?:\d{4}-\d{2}-\d{2}|\d{1,2}[./-]\d{1,2}[./-]\d{4})\b/g, date => {
      if (!dates.has(isoDate(date))) ok = false;
      return ' ';
    })
    .replace(/(\d)[\u00a0\u202f ](?=\d{3}(?:\D|$))/g, '$1');

  for (const hit of prose.matchAll(/(?<!\d)-?\d+(?:[.,]\d+)*/g)) {
    hasNumbers = true;
    if (!numbers.has(numberValue(hit[0]))) ok = false;
  }
  return { ok, hasNumbers };
}
