// "Khối lượng theo ngày" — logic thuần của biểu đồ cột theo ngày / theo thứ.
// Hợp đồng và bảng test: design.md mục 6.4.

const MAX_DAYS = 92;

function round1(value) {
  return Math.round(value * 10) / 10;
}

function weekdayOf(dateString) {
  // getUTCDay: 0 = Chủ nhật .. 6 = Thứ Bảy; mô hình cần 1 = Thứ Hai .. 7 = Chủ nhật.
  const day = new Date(`${dateString}T00:00:00Z`).getUTCDay();
  return day === 0 ? 7 : day;
}

function takeLast(entries) {
  if (!Array.isArray(entries)) return [];
  return entries.length > MAX_DAYS ? entries.slice(-MAX_DAYS) : entries.slice();
}

export function buildDailyVolume(daily, metric) {
  const truncated = Array.isArray(daily) && daily.length > MAX_DAYS;
  const entries = takeLast(daily);
  const bars = entries.map((entry) => {
    const weekday = weekdayOf(entry.date);
    return {
      date: entry.date,
      value: entry[metric] || 0,
      decls: entry.decls || 0,
      kpi: entry.kpi || 0,
      weekday,
      weekend: weekday >= 6,
    };
  });
  const workingDays = bars.filter((bar) => !bar.weekend);
  const average = workingDays.length
    ? round1(workingDays.reduce((sum, bar) => sum + bar.value, 0) / workingDays.length)
    : null;
  let peak = null;
  for (const bar of bars) {
    if (bar.value > 0 && (!peak || bar.value > peak.value)) {
      peak = { date: bar.date, value: bar.value };
    }
  }
  return { bars, average, peak, truncated };
}

export function buildWeekdayVolume(daily, metric) {
  const entries = takeLast(daily);
  const rows = Array.from({ length: 7 }, (_, index) => ({
    weekday: index + 1,
    days: 0,
    total: 0,
    average: 0,
  }));
  for (const entry of entries) {
    const weekday = weekdayOf(entry.date);
    const row = rows[weekday - 1];
    row.days += 1;
    row.total += entry[metric] || 0;
  }
  for (const row of rows) {
    const rawTotal = row.total;
    row.total = round1(rawTotal);
    row.average = row.days ? round1(rawTotal / row.days) : 0;
  }
  return rows;
}
