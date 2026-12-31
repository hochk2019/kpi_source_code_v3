export type EcusEvidence = {
  id: string;
  number: string;
  mst: string;
  date: string;
  channel: string;
  status: string;
  xml: boolean;
  official: string;
  provisional: boolean;
  nextId: string;
};

type ReadinessRequest = {
  input(name: string, value: string): unknown;
  query(statement: string): Promise<{ recordset?: Array<Record<string, unknown>> }>;
};

// Tìm mọi phiên bản của cùng số gốc, kể cả khi ngày khai trước thay đổi hoặc mất.
// Chỉ lấy nhật ký của chính bản đó. Tên máy là dữ liệu phân công, không phải điều kiện khai.
function statement(parameters: string[]): string {
  return `SELECT
  md._DToKhaiMDID AS id,
  CAST(md.SOTK AS nvarchar(50)) AS [number],
  registration.originalNumber,
  md.MA_DV AS mst,
  CONVERT(varchar(10), md.NGAY_DK, 120) AS [date],
  md.PLUONG AS channel,
  md.TTTK AS [status],
  md.IsImportXML AS [xml],
  logs.official,
  logs.provisional,
  md.NextToKhaiID AS nextId
FROM dbo.DTOKHAIMD AS md
OUTER APPLY (
  SELECT MAX(CASE WHEN l.MsgType IN ('IDC', 'EDC', 'IDE', 'EDE') THEN l.MsgType END) AS official,
         MAX(CASE WHEN l.MsgType IN ('IDA', 'EDA', 'IDA01', 'EDA01') THEN 1 ELSE 0 END) AS provisional
  FROM dbo.DLogInfo AS l
  WHERE l.ToKhaiID = md._DToKhaiMDID AND l.Loai = 'TK'
) AS logs
OUTER APPLY (
  SELECT MIN(CAST(lp.So_TK AS nvarchar(50))) AS originalNumber
  FROM dbo.DTBLP AS lp
  WHERE lp._DTokhaiMDID = md._DToKhaiMDID AND lp.Ma_DN = md.MA_DV
    AND CAST(lp.Ngay_DK AS date) = CAST(md.NGAY_DK AS date)
    AND CAST(lp.So_TK AS nvarchar(50)) = LEFT(CAST(md.SOTK AS nvarchar(50)), 11) + '0'
) AS registration
WHERE LEFT(CAST(md.SOTK AS nvarchar(50)), 11) IN (${parameters.join(', ')})`;
}

const text = (value: unknown) => String(value ?? '').trim();

function toEvidence(row: Record<string, unknown>): EcusEvidence {
  const number = text(row.number);
  const official = text(row.official).toUpperCase();
  // ECUS có thể đổi đuôi SOTK sau khi sửa. Với IDC/EDC lấy số đăng ký của chính ID đó như truy vấn nhập.
  const original = text(row.originalNumber);
  const useRegistration = (official === 'IDC' || official === 'EDC') && original === number.slice(0, 11) + '0';
  return {
    id: text(row.id),
    number: useRegistration ? original : number,
    mst: text(row.mst),
    date: text(row.date),
    channel: text(row.channel),
    status: text(row.status).toUpperCase(),
    xml: Number(row.xml) === 1,
    official,
    provisional: Number(row.provisional) === 1,
    nextId: text(row.nextId),
  };
}

// Giữ từng lô dưới giới hạn tham số của SQL Server, không chèn dữ liệu vào SQL.
const BATCH_SIZE = 1000;

export async function readEcusEvidence(
  numbers: string[],
  getPool: () => Promise<{ request(): ReadinessRequest }>,
): Promise<EcusEvidence[]> {
  const keys = [...new Set(numbers.map(text).filter(n => /^\d{11,12}$/.test(n)).map(n => n.slice(0, 11)))];
  if (!keys.length) return [];
  const pool = await getPool();
  const evidence: EcusEvidence[] = [];
  for (let i = 0; i < keys.length; i += BATCH_SIZE) {
    const request = pool.request();
    const parameters = keys.slice(i, i + BATCH_SIZE).map((key, index) => {
      const name = `n${index}`;
      request.input(name, key);
      return `@${name}`;
    });
    const result = await request.query(statement(parameters));
    for (const row of result.recordset ?? []) evidence.push(toEvidence(row));
  }
  return evidence;
}
