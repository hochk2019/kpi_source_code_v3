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
};

export function buildCompanyInsights(
  rows: unknown,
  options?: {
    from?: string;
    to?: string;
    fields?: CompanyInsightFields;
    companyKpi?: Record<string, number>;
  },
): CompanyInsightsResult;
