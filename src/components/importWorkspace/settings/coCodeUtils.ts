/** Mỗi dòng một mã: trim, bỏ dòng trống, upper-case, bỏ trùng (giữ thứ tự xuất hiện). */
export function normalizeCoCodes(text: string): string[] {
  const out: string[] = [];
  for (const line of text.split(/\r?\n/)) {
    const code = line.trim().toUpperCase();
    if (code && !out.includes(code)) out.push(code);
  }
  return out;
}

export function findCoCodeConflicts(whitelist: string[], blacklist: string[]): string[] {
  return whitelist.filter((code) => blacklist.includes(code));
}
