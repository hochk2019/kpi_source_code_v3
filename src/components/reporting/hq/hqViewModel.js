// hqViewModel — helper thuan cua tab "Theo hai quan" (spec hq-office-stats D6, design muc 5).
// Du lieu dau vao la `offices` cua read model /reporting/view (D4): da xep decls desc,
// hoa thi ma tang dan, ma rong (pseudo-office "Chua ro chi cuc") dung CUOI.
// Segment dau van tay dung chung phep gan mau cua D5 (officeFingerprint) nen mau loai hinh
// nhat quan xuyen ca tab Tong quan lan tab nay.

import {
  assignLoaiHinhColors,
  buildOfficeSegments,
} from "@/components/reporting/overview/officeFingerprint.js";

export const HQ_UNKNOWN_NAME = "Chưa rõ chi cục";

function safeOffices(offices) {
  return Array.isArray(offices) ? offices.filter((office) => office && typeof office === "object") : [];
}

// Strip 3 chi so (design 5 muc 1 — da bo o ty le loi theo quyet dinh D2 cua Lan):
// tong to khai ky + so chi cuc THAT (khong tinh pseudo), chi cuc nhieu nhat / it nhat.
// Pseudo-office canh tranh xep hang nhu chi cuc that — "it nhat" co the la "Chua ro chi cuc",
// dieu do trung thuc va dung thiet ke.
export function buildHqStrip(offices) {
  const rows = safeOffices(offices);
  let totalDecls = 0;
  let officeCount = 0;
  for (const office of rows) {
    totalDecls += Number(office.decls) || 0;
    if (typeof office.maHq === "string" && office.maHq !== "") {
      officeCount += 1;
    }
  }
  const first = rows[0] || null;
  const last = rows.length > 0 ? rows[rows.length - 1] : null;
  const pick = (office) =>
    office
      ? {
          maHq: typeof office.maHq === "string" ? office.maHq : "",
          displayName: typeof office.displayName === "string" ? office.displayName : "",
          decls: Number(office.decls) || 0,
          share: Number(office.share) || 0,
        }
      : null;
  return {
    totalDecls,
    officeCount,
    busiest: pick(first),
    leastBusy: pick(last),
  };
}

// Hang bang xep hang: passthrough thu tu read model, kem sharePct (0..100) va segments
// dau van tay tinh theo phep gan mau chung toan ky.
export function buildHqRows(offices) {
  const rows = safeOffices(offices);
  if (rows.length === 0) return [];
  const colors = assignLoaiHinhColors(rows);
  return rows.map((office) => {
    const decls = Number(office.decls) || 0;
    return {
      maHq: typeof office.maHq === "string" ? office.maHq : "",
      displayName: typeof office.displayName === "string" ? office.displayName : "",
      decls,
      share: Number(office.share) || 0,
      sharePct: (Number(office.share) || 0) * 100,
      loaiHinh: (Array.isArray(office.loaiHinh) ? office.loaiHinh : []).map((item) => ({
        ...item,
        colorIndex: colors?.[item?.code] || 5,
      })),
      topStaff: office.topStaff && typeof office.topStaff === "object" ? office.topStaff : null,
      segments: buildOfficeSegments(office.loaiHinh, decls, colors),
    };
  });
}

// R6: footnote ve do bao phu du lieu chi hien khi ky co pseudo-office (to khai chua co ma).
export function hasPseudoOffice(offices) {
  return safeOffices(offices).some((office) => office.maHq === "");
}
