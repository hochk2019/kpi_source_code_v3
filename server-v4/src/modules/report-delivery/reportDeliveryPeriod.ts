export type ReportDeliverySchedule = {
  id: string;
  name?: string;
  frequency: 'weekly' | 'monthly';
  time: string;
  dayOfWeek: number | null;
  dayOfMonth: number | null;
  recipients: string[];
  formats?: string[];
  deliveryChannels?: string[];
  active: boolean;
};

export type ReportPeriodSlot = {
  periodKey: string;
  reportPeriodKey: string;
  dueAt: Date;
  range: { from: string; to: string };
};

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

function parseTime(value: string): { hour: number; minute: number } {
  const matched = /^(\d{1,2}):(\d{2})$/.exec(String(value || '').trim());
  if (!matched) {
    return { hour: 8, minute: 0 };
  }
  return {
    hour: Math.min(23, Math.max(0, Number.parseInt(matched[1]!, 10))),
    minute: Math.min(59, Math.max(0, Number.parseInt(matched[2]!, 10))),
  };
}

function isoDate(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

function isoWeekKey(date: Date): string {
  const utc = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const day = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((utc.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${utc.getUTCFullYear()}-W${pad2(week)}`;
}

function startOfIsoWeek(date: Date): Date {
  const copy = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const day = copy.getDay() === 0 ? 7 : copy.getDay();
  copy.setDate(copy.getDate() - (day - 1));
  return copy;
}

export function resolveScheduleSlot(schedule: ReportDeliverySchedule, now: Date): ReportPeriodSlot | null {
  if (!schedule?.active) {
    return null;
  }

  const time = parseTime(schedule.time);
  if (schedule.frequency === 'weekly') {
    const weekStart = startOfIsoWeek(now);
    const targetDay = Math.min(7, Math.max(1, Number(schedule.dayOfWeek) || 1));
    const dueAt = new Date(weekStart);
    dueAt.setDate(weekStart.getDate() + (targetDay - 1));
    dueAt.setHours(time.hour, time.minute, 0, 0);

    const previousWeekStart = new Date(weekStart);
    previousWeekStart.setDate(weekStart.getDate() - 7);
    const previousWeekEnd = new Date(weekStart);
    previousWeekEnd.setDate(weekStart.getDate() - 1);

    return {
      periodKey: isoWeekKey(dueAt),
      reportPeriodKey: isoWeekKey(previousWeekStart),
      dueAt,
      range: { from: isoDate(previousWeekStart), to: isoDate(previousWeekEnd) },
    };
  }

  const targetDay = Math.min(31, Math.max(1, Number(schedule.dayOfMonth) || 1));
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const dueAt = new Date(now.getFullYear(), now.getMonth(), Math.min(targetDay, daysInMonth), time.hour, time.minute, 0, 0);
  const previousMonthEnd = new Date(now.getFullYear(), now.getMonth(), 0);
  const previousMonthStart = new Date(previousMonthEnd.getFullYear(), previousMonthEnd.getMonth(), 1);

  return {
    periodKey: `${now.getFullYear()}-${pad2(now.getMonth() + 1)}`,
    reportPeriodKey: isoDate(previousMonthStart).slice(0, 7),
    dueAt,
    range: { from: isoDate(previousMonthStart), to: isoDate(previousMonthEnd) },
  };
}

export function isScheduleDue(schedule: ReportDeliverySchedule, now: Date): ReportPeriodSlot | null {
  const slot = resolveScheduleSlot(schedule, now);
  if (!slot) {
    return null;
  }
  return now.getTime() >= slot.dueAt.getTime() ? slot : null;
}

export function scheduleUsesEmail(schedule: ReportDeliverySchedule): boolean {
  const channels = Array.isArray(schedule.deliveryChannels) ? schedule.deliveryChannels : ['email'];
  return channels.includes('email');
}
