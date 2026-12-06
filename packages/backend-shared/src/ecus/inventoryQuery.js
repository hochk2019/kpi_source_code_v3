// Inventory query verified on the real ECUS database on 2026-12-06
// (13 months, 36,463 rows, 0.16 s). Read-only: never add mutation keywords.
export const ECUS_INVENTORY_QUERY = `SELECT CAST(md.SOTK AS nvarchar(50)) AS so_tk,
       CONVERT(varchar(10), md.NGAY_DK, 120) AS ngay_dang_ky,
       LTRIM(RTRIM(md.MA_DV)) AS mst
FROM dbo.DTOKHAIMD AS md WITH (NOLOCK)
WHERE md.NGAY_DK >= @from AND md.NGAY_DK <= @to AND md.SOTK IS NOT NULL
ORDER BY md.NGAY_DK, md.SOTK`;
