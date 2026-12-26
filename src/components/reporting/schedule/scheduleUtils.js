export const WEEKDAY_OPTIONS = [
  { value: 1, label: "Thứ hai" },
  { value: 2, label: "Thứ ba" },
  { value: 3, label: "Thứ tư" },
  { value: 4, label: "Thứ năm" },
  { value: 5, label: "Thứ sáu" },
  { value: 6, label: "Thứ bảy" },
  { value: 7, label: "Chủ nhật" },
];

export const SCHEDULE_FREQUENCY_OPTIONS = [
  { value: "weekly", label: "Hàng tuần" },
  { value: "monthly", label: "Hàng tháng" },
];

export const SCHEDULE_FORMAT_OPTIONS = [
  { value: "excel", label: "Excel" },
  { value: "pdf", label: "PDF" },
];

export const DELIVERY_CHANNEL_OPTIONS = [
  {
    value: "email",
    label: "Email",
    description: "Gửi file Excel/PDF tới danh sách nhận.",
  },
  {
    value: "report_center",
    label: "Trung tâm báo cáo",
    description: "Giữ bản báo cáo trong report center để mở trực tiếp.",
  },
  {
    value: "download_bundle",
    label: "Gói tải xuống",
    description: "Chuẩn bị gói file để trợ lý vận hành tải thủ công.",
  },
];

export function formatScheduleNextRunLabel(isoString) {
  if (!isoString) {
    return "Chưa lên lịch";
  }

  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return "Chưa lên lịch";
  }

  return date.toLocaleString("vi-VN", {
    hour12: false,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function describeScheduleFrequency(schedule) {
  if (!schedule) {
    return "";
  }

  const timeLabel = schedule.time || "08:00";
  if (schedule.frequency === "weekly") {
    const dayOption = WEEKDAY_OPTIONS.find((item) => item.value === Number(schedule.dayOfWeek));
    const dayLabel = dayOption ? dayOption.label : "tuần";
    return `Mỗi ${dayLabel.toLowerCase()} lúc ${timeLabel}`;
  }

  if (schedule.frequency === "monthly") {
    const day = Number.isFinite(Number(schedule.dayOfMonth)) ? Number(schedule.dayOfMonth) : 1;
    return `Ngày ${day} hàng tháng lúc ${timeLabel}`;
  }

  return "";
}

export function describeScheduleFormats(formats) {
  const normalized = Array.isArray(formats) && formats.length ? formats : ["excel"];

  return normalized
    .map((format) => {
      const option = SCHEDULE_FORMAT_OPTIONS.find((item) => item.value === format);
      return option ? option.label : String(format || "").toUpperCase();
    })
    .join(" + ");
}

export function describeScheduleRecipients(recipientsInput) {
  const recipients = String(recipientsInput || "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);

  if (!recipients.length) {
    return "Chưa thêm email nhận";
  }

  if (recipients.length === 1) {
    return recipients[0];
  }

  const visibleRecipients = recipients.slice(0, 2).join(", ");
  const extraCount = recipients.length - 2;

  return extraCount > 0
    ? `${recipients.length} email • ${visibleRecipients} +${extraCount}`
    : `${recipients.length} email • ${visibleRecipients}`;
}

export function describeScheduleChannels(channels) {
  const normalized = Array.isArray(channels) ? channels.filter(Boolean) : [];

  if (!normalized.length) {
    return "Chưa chọn kênh giao";
  }

  return normalized
    .map((channel) => {
      const option = DELIVERY_CHANNEL_OPTIONS.find((item) => item.value === channel);
      return option ? option.label : String(channel || "");
    })
    .join(" + ");
}

export function formatScheduleDateOnlyLabel(value) {
  const isoDateMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value || ""));
  if (isoDateMatch) {
    return `${isoDateMatch[3]}/${isoDateMatch[2]}/${isoDateMatch[1]}`;
  }

  return String(value || "");
}

export function describeScheduleDataSource(scheduleAggregateStatus) {
  if (!scheduleAggregateStatus?.available) {
    return "Dữ liệu tháng mặc định chưa sẵn sàng để gửi";
  }

  const rangeFrom = scheduleAggregateStatus?.range?.from;
  const rangeTo = scheduleAggregateStatus?.range?.to;

  if (rangeFrom && rangeTo) {
    return `Dữ liệu tháng mặc định ${formatScheduleDateOnlyLabel(rangeFrom)} → ${formatScheduleDateOnlyLabel(rangeTo)}`;
  }

  return "Dữ liệu tháng mặc định đã sẵn sàng để gửi";
}

export function scheduleUsesEmailChannel(scheduleLike) {
  return Array.isArray(scheduleLike?.deliveryChannels)
    ? scheduleLike.deliveryChannels.includes("email")
    : true;
}

export function resolveScheduleDeliveryState(schedule, scheduleAggregateStatus, deliveryRuntime) {
  const deliveryStatus = String(schedule?.deliveryStatus || "").trim().toLowerCase();
  const lastDeliveryError = String(schedule?.lastDeliveryError || "").trim();

  if (deliveryRuntime && deliveryRuntime.enabled !== true) {
    return {
      toneClassName: "bg-[color:var(--ds-warning-soft)] text-[color:var(--ds-warning-text)]",
      label: "Mới lưu lịch, chưa tự gửi",
      detail: "Hệ thống chưa bật gửi tự động. Lịch đã lưu nhưng chưa gửi thư.",
    };
  }

  if (deliveryRuntime && deliveryRuntime.smtpConfigured !== true) {
    return {
      toneClassName: "bg-[color:var(--ds-warning-soft)] text-[color:var(--ds-warning-text)]",
      label: "Mới lưu lịch, chưa tự gửi",
      detail: "Thiếu cấu hình email nội bộ nên lịch chưa gửi được.",
    };
  }

  if (deliveryStatus === "success") {
    return {
      toneClassName: "bg-[color:var(--ds-success-soft)] text-[color:var(--ds-success-text)]",
      label: "Đã giao thành công",
      detail: schedule?.lastDeliveryAt
        ? `Lần giao gần nhất ${formatScheduleNextRunLabel(schedule.lastDeliveryAt)}`
        : "Lịch đã có bản ghi giao thành công gần nhất.",
    };
  }

  if (deliveryStatus === "error") {
    return {
      toneClassName: "bg-[color:var(--ds-destructive-soft)] text-[color:var(--ds-destructive)]",
      label: "Lỗi giao gần nhất",
      detail: lastDeliveryError || "Chưa có chi tiết lỗi từ runtime giao báo cáo.",
    };
  }

  if (!schedule?.active) {
    return {
      toneClassName: "bg-[color:var(--ds-surface-muted)] text-[color:var(--ds-text-secondary)]",
      label: "Tạm dừng theo lịch",
      detail: "Lịch đang tắt nên chưa phát hành thêm đợt giao nào.",
    };
  }

  if (!scheduleAggregateStatus?.available) {
    return {
      toneClassName: "bg-[color:var(--ds-warning-soft)] text-[color:var(--ds-warning-text)]",
      label: "Chờ nguồn dữ liệu",
      detail: "Dữ liệu tháng mặc định chưa sẵn sàng nên chưa thể phát hành báo cáo tự động.",
    };
  }

  return {
    toneClassName: "bg-[color:var(--ds-info-soft)] text-[color:var(--ds-accent)]",
    label: "Sẵn sàng giao",
    detail: "Kênh giao đã cấu hình đủ điều kiện cho lần chạy kế tiếp.",
  };
}

export function clampScheduleDayOfMonth(year, monthIndex, requestedDay) {
  const maxDay = new Date(year, monthIndex + 1, 0).getDate();
  const normalizedDay = Number.isFinite(Number(requestedDay)) ? Number(requestedDay) : 1;

  return Math.min(Math.max(normalizedDay, 1), maxDay);
}

export function estimateScheduleNextRun(scheduleDraft, now = new Date()) {
  if (!scheduleDraft) {
    return null;
  }

  const reference = now instanceof Date && !Number.isNaN(now.getTime()) ? new Date(now) : new Date();
  const [rawHour = "08", rawMinute = "00"] = String(scheduleDraft.time || "08:00").split(":");
  const hours = Number.isFinite(Number(rawHour)) ? Number(rawHour) : 8;
  const minutes = Number.isFinite(Number(rawMinute)) ? Number(rawMinute) : 0;

  if (scheduleDraft.frequency === "monthly") {
    const requestedDay = Number.isFinite(Number(scheduleDraft.dayOfMonth))
      ? Number(scheduleDraft.dayOfMonth)
      : 1;

    const candidate = new Date(reference);
    candidate.setHours(hours, minutes, 0, 0);
    candidate.setDate(clampScheduleDayOfMonth(candidate.getFullYear(), candidate.getMonth(), requestedDay));

    if (candidate <= reference) {
      const nextMonth = new Date(reference.getFullYear(), reference.getMonth() + 1, 1, hours, minutes, 0, 0);
      nextMonth.setDate(
        clampScheduleDayOfMonth(nextMonth.getFullYear(), nextMonth.getMonth(), requestedDay)
      );
      return nextMonth;
    }

    return candidate;
  }

  const normalizedDayOfWeek = Number.isFinite(Number(scheduleDraft.dayOfWeek))
    ? Number(scheduleDraft.dayOfWeek)
    : 1;
  const targetDay = normalizedDayOfWeek === 7 ? 0 : Math.min(Math.max(normalizedDayOfWeek, 1), 6);
  const candidate = new Date(reference);
  candidate.setHours(hours, minutes, 0, 0);

  const offset = (targetDay - candidate.getDay() + 7) % 7;
  candidate.setDate(candidate.getDate() + offset);

  if (candidate <= reference) {
    candidate.setDate(candidate.getDate() + 7);
  }

  return candidate;
}
