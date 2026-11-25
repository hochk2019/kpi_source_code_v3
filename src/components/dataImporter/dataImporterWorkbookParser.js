import { loadXlsx } from "@/lib/loadXlsx.js";

import { normalizeWorkbookCellText } from "./workbookCellText.js";

function normalizeWorkerResult(data) {
  return {
    sheetName: data?.sheetName || "",
    rows: Array.isArray(data?.rows) ? data.rows : [],
  };
}

export function parseDataImporterWorkbookSync(buffer, { xlsx } = {}) {
  if (!xlsx) {
    throw new Error("xlsx instance is required for sync parsing.");
  }

  const workbook = xlsx.read(buffer, { type: "array", cellNF: true });
  const sheetName = workbook?.SheetNames?.[0] || "";
  const sheet = sheetName ? workbook?.Sheets?.[sheetName] : null;
  if (sheet) normalizeWorkbookCellText(sheet, xlsx);
  const rows = sheet ? xlsx.utils.sheet_to_json(sheet, { raw: false, defval: "" }) : [];
  return {
    sheetName,
    rows: Array.isArray(rows) ? rows : [],
  };
}

function parseDataImporterWorkbookInWorker(buffer, { WorkerCtor, workerUrl }) {
  return new Promise((resolve, reject) => {
    const worker = new WorkerCtor(workerUrl, { type: "module" });
    let settled = false;

    const cleanup = () => {
      worker.onmessage = null;
      worker.onerror = null;
      worker.terminate?.();
    };

    worker.onmessage = (event) => {
      if (settled) {
        return;
      }
      settled = true;
      cleanup();

      const data = event?.data;
      if (data?.ok === false) {
        reject(new Error(data.error || "Không thể đọc workbook trong worker."));
        return;
      }

      resolve(normalizeWorkerResult(data));
    };

    worker.onerror = (error) => {
      if (settled) {
        return;
      }
      settled = true;
      cleanup();
      reject(error instanceof Error ? error : new Error("Workbook worker failed."));
    };

    try {
      worker.postMessage({ buffer });
    } catch (error) {
      if (!settled) {
        settled = true;
        cleanup();
        reject(error);
      }
    }
  });
}

export function createDataImporterWorkbookParser({
  WorkerCtor = typeof Worker === "function" ? Worker : undefined,
  workerUrl = new URL("./dataImporterWorkbook.worker.js", import.meta.url),
  xlsx = null,
  xlsxLoader = loadXlsx,
} = {}) {
  const parseSync = async (buffer) => {
    const activeXlsx = xlsx ?? (await xlsxLoader());
    return parseDataImporterWorkbookSync(buffer, { xlsx: activeXlsx });
  };

  if (typeof WorkerCtor !== "function") {
    return parseSync;
  }

  return async function parseDataImporterWorkbook(buffer) {
    try {
      return await parseDataImporterWorkbookInWorker(buffer, { WorkerCtor, workerUrl });
    } catch {
      return parseSync(buffer);
    }
  };
}

export function parseDataImporterWorkbook(buffer, options = {}) {
  return createDataImporterWorkbookParser(options)(buffer);
}
