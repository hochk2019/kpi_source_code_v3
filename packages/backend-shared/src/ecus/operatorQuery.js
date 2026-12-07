// Read-only ECUS operator facts query (design section 4 of ecus-operator-attribution).
// Verified on the real database on 2026-12-01: 7 days, 852 rows, 11.6 seconds.
// Do not change without a new check on the real database.

export const MAX_OPERATOR_RANGE_DAYS = 7;

export const ECUS_OPERATOR_QUERY = `WITH base AS (
  SELECT lp._DTokhaiMDID AS md_id, CAST(lp.So_TK AS nvarchar(50)) AS so_tk
  FROM dbo.DTBLP AS lp WITH (NOLOCK)
  WHERE lp.Ngay_DK >= @from AND lp.Ngay_DK <= @to
  UNION ALL
  SELECT md._DToKhaiMDID AS md_id, CAST(md.SOTK AS nvarchar(50)) AS so_tk
  FROM dbo.DTOKHAIMD AS md WITH (NOLOCK)
  WHERE md.NGAY_DK >= @from AND md.NGAY_DK <= @to
    AND NOT EXISTS (SELECT 1 FROM dbo.DTBLP AS lp WITH (NOLOCK) WHERE lp._DTokhaiMDID = md._DToKhaiMDID)
)
SELECT
  src.so_tk,
  CAST(ISNULL(md.IsImportXML, 0) AS int) AS is_import_xml,
  official.pc AS official_pc,
  CONVERT(varchar(19), official.logged_at, 120) AS official_at,
  CASE WHEN official.pc IS NULL THEN NULL
       WHEN CONVERT(varchar(8), official.logged_at, 108) = '00:00:00' THEN 0 ELSE 1 END AS official_local,
  prov.pc AS provisional_pc,
  CONVERT(varchar(19), prov.logged_at, 120) AS provisional_at,
  draft.pc AS draft_pc,
  draft.field_count AS draft_fields,
  CONVERT(varchar(19), draft.last_at, 120) AS draft_last_at
FROM base AS src
LEFT JOIN dbo.DTOKHAIMD AS md WITH (NOLOCK) ON md._DToKhaiMDID = src.md_id
OUTER APPLY (
  SELECT TOP 1 UPPER(LTRIM(RTRIM(l.PCName))) AS pc, l.LogDate AS logged_at
  FROM dbo.DLogInfo AS l WITH (NOLOCK)
  WHERE l.ToKhaiID = src.md_id AND l.Loai = 'TK' AND l.MsgType IN ('IDC', 'EDC') AND l.PCName <> ''
  ORDER BY l.ID DESC
) AS official
OUTER APPLY (
  SELECT TOP 1 UPPER(LTRIM(RTRIM(l.PCName))) AS pc, l.LogDate AS logged_at
  FROM dbo.DLogInfo AS l WITH (NOLOCK)
  WHERE l.ToKhaiID = src.md_id AND l.Loai = 'TK' AND l.MsgType IN ('IDA', 'EDA') AND l.PCName <> ''
  ORDER BY l.ID ASC
) AS prov
OUTER APPLY (
  SELECT TOP 1 UPPER(LTRIM(RTRIM(e.PCName))) AS pc, COUNT(*) AS field_count, MAX(e.ThoiGian) AS last_at
  FROM dbo.SYSUSER_EDITLOG AS e WITH (NOLOCK)
  WHERE e.ChungTuID = src.md_id AND e.FormName IN ('frmVNACCS_IDA', 'frmVNACCS_EDA') AND e.PCName <> ''
  GROUP BY UPPER(LTRIM(RTRIM(e.PCName)))
  ORDER BY COUNT(*) DESC, MAX(e.ThoiGian) DESC
) AS draft
ORDER BY src.so_tk`;
