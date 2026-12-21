export type CompanyInsightFields = {
  mst?: string;
  name?: string;
  date?: string;
  loaiHinh?: string;
  kpi?: string;
  soTk?: string;
};

export type CompanyInsightRow = {
  mst: string;
  name: string;
  decls: number;
  isNew: boolean;
  kpi?: number;
  /** Chỉ có khi truyền comparison + previous (spec company-view-redo). */
  prevSame?: number;
  prevFull?: number;
  lastBefore?: string;
  status?: '' | 'new' | 'back';
  channels?: { xanh: number; vang: number; do: number; chua: number };
  agency?: string;
  monthly?: { key: string; decls: number }[];
  types?: { code: string; decls: number }[];
  offices?: { maHq: string; decls: number }[];
  imports?: number;
  exports?: number;
  /** Chỉ khi kỳ ≤ 62 ngày. */
  days?: { date: string; decls: number }[];
};

export type PreviousOnlyCompany = {
  mst: string;
  name: string;
  prevFull: number;
  prevSame: number;
  lastDate: string;
  agency: string;
};

export type NewCompanyInsight = {
  mst: string;
  name: string;
  firstDate: string;
  decls: number;
};

export type CompanyInsightsResult = {
  companies: CompanyInsightRow[];
  companyCount: number;
  newCompanyCount: number;
  newCompanies: NewCompanyInsight[];
  loaiHinh: { code: string; decls: number }[];
  importCount: number;
  exportCount: number;
  previousOnly: PreviousOnlyCompany[];
};

export function buildCompanyInsights(
  rows: unknown,
  options?: {
    from?: string;
    to?: string;
    fields?: CompanyInsightFields;
    companyKpi?: Record<string, number>;
    comparison?: { from: string; to: string } | null;
    previous?: { from: string; to: string } | null;
  },
): CompanyInsightsResult;
