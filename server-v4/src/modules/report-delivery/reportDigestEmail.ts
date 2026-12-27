type DateRange = { from: string; to: string };

export type ReportEmailOverview = {
  decls: number;
  kpi: number;
  imports?: number;
  exports?: number;
  unassignedDecls?: number;
  previous?: { range: DateRange; decls: number; kpi: number };
};

type DigestEmailInput = {
  periodKey: string;
  range: DateRange;
  scheduleName: string;
  createdAt: string;
  test: boolean;
  filename: string;
  summaryText: string;
  overview?: ReportEmailOverview;
};

const number = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 });
const signedNumber = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2, signDisplay: 'exceptZero' });
const sentTime = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});
const entities: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, character => entities[character]!);
}

function formatRange({ from, to }: DateRange): string {
  const formatDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) ? value.split('-').reverse().join('/') : value;
  return `${formatDate(from)} đến ${formatDate(to)}`;
}

function metricCell(label: string, value: number): string {
  return `<td width="50%" valign="top" style="padding:11px 12px;background:#eef3f7;border:4px solid #fff;color:#18344a;font-size:13px">
    <strong style="display:block;font-size:24px;line-height:30px;color:#10283f">${number.format(value)}</strong>${label}
  </td>`;
}

export function buildReportDigestEmail(input: DigestEmailInput): { subject: string; text: string; html: string } {
  const isTestLabel = input.test ? '[Gửi thử] ' : '';
  const title = `Báo cáo KPI kỳ ${input.periodKey}`;
  const range = formatRange(input.range);
  const sentAt = `${sentTime.format(new Date(input.createdAt))} (giờ Việt Nam)`;
  const overview = input.overview;
  const metrics = overview ? [`Số tờ khai: ${number.format(overview.decls)}`, `Điểm KPI: ${number.format(overview.kpi)}`] : [input.summaryText];
  const hasDirection = overview?.imports != null && overview.exports != null;
  const directions = hasDirection ? `Nhập khẩu: ${number.format(overview.imports!)} | Xuất khẩu: ${number.format(overview.exports!)}` : '';
  const unassigned = overview?.unassignedDecls
    ? `Tờ khai chưa gán nhân viên: ${number.format(overview.unassignedDecls)}`
    : '';
  const previous = overview?.previous;
  const comparison = previous && overview
    ? `So với ${formatRange(previous.range)}, số tờ khai ${signedNumber.format(overview.decls - previous.decls)} và điểm KPI ${signedNumber.format(overview.kpi - previous.kpi)}.`
    : '';
  const cards = overview
    ? `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;margin:12px 0">
      <tr>${metricCell('Số tờ khai', overview.decls)}${metricCell('Điểm KPI', overview.kpi)}</tr>
      ${hasDirection ? `<tr>${metricCell('Nhập khẩu', overview.imports!)}${metricCell('Xuất khẩu', overview.exports!)}</tr>` : ''}
      </table>`
    : `<p style="margin:16px 0;color:#18344a">${escapeHtml(input.summaryText)}</p>`;

  return {
    subject: `${isTestLabel}${title} - Golden Logistics`,
    text: [
      `${isTestLabel}${title}`,
      `Số liệu từ ${range}.`,
      ...metrics, directions, unassigned, comparison,
      `Mở tệp ${input.filename} để xem các bảng chi tiết.`,
      `Lịch gửi: ${input.scheduleName}`,
      `Giờ gửi: ${sentAt}`,
    ].filter(Boolean).join('\n'),
    html: `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head>
<body style="margin:0;background:#edf2f6;color:#10283f;font-family:Arial,sans-serif">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center" style="padding:12px 4px">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:620px;text-align:left;background:#fff;border:1px solid #d5dfe7">
      <tr><td style="padding:20px 18px;background:#10283f;border-top:5px solid #e7b640;color:#fff">
        <p style="margin:0 0 8px;color:#f4cf72;font-size:13px;font-weight:bold">GOLDEN LOGISTICS${input.test ? ' &nbsp;|&nbsp; GỬI THỬ' : ''}</p>
        <h1 style="margin:0;font-size:23px;line-height:30px">${escapeHtml(title)}</h1>
        <p style="margin:6px 0 0;color:#dce8f1;font-size:14px">Số liệu từ ${escapeHtml(range)}</p>
      </td></tr>
      <tr><td style="padding:12px 14px 18px;font-size:14px;line-height:21px">
        ${cards}
        ${comparison ? `<p style="margin:10px 4px;color:#334d62">${escapeHtml(comparison)}</p>` : ''}
        ${unassigned ? `<p style="margin:12px 4px;padding:10px 12px;border-left:3px solid #ca8a04;background:#fff6dc;color:#5f4509">${escapeHtml(unassigned)}</p>` : ''}
        <p style="margin:16px 4px 2px"><strong>Tệp Excel đính kèm</strong></p>
        <p style="margin:0 4px;color:#334d62;overflow-wrap:anywhere">${escapeHtml(input.filename)}<br>Mở tệp để xem bảng nhân viên, tổ đội và khối lượng theo ngày.</p>
      </td></tr>
      <tr><td style="padding:12px 18px;border-top:1px solid #d5dfe7;color:#435d70;font-size:12px;line-height:18px;overflow-wrap:anywhere">
        Lịch gửi ${escapeHtml(input.scheduleName)}<br>Giờ gửi ${escapeHtml(sentAt)}
      </td></tr>
    </table>
  </td></tr></table>
</body></html>`,
  };
}
