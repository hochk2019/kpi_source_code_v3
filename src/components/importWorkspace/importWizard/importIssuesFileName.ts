const pad2 = (n: number): string => String(n).padStart(2, '0');

/** `<prefix>-yyyyMMdd-HHmm.csv` theo giờ địa phương; mặc định `loi-nhap`. */
export function buildIssuesFileName(now: Date = new Date(), prefix = 'loi-nhap'): string {
  const date = `${now.getFullYear()}${pad2(now.getMonth() + 1)}${pad2(now.getDate())}`;
  return `${prefix}-${date}-${pad2(now.getHours())}${pad2(now.getMinutes())}.csv`;
}
