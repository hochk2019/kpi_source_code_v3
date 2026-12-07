#!/usr/bin/env node

import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";

export function parseActiveBead(taskContent) {
  // Chi quet trong phan Active Slice — cac section lich su (Previous Active Slice)
  // giu lai dong Bead cu va se bi bat nham neu quet ca file.
  const start = taskContent.search(/^##\s+Active Slice/im);
  if (start < 0) return "";
  const rest = taskContent.slice(start);
  const endMatch = rest.slice(2).search(/^##\s+/m);
  const section = endMatch >= 0 ? rest.slice(0, endMatch + 2) : rest;
  const match = section.match(/--\s*Bead:\s*([a-z0-9.-]+)/i);
  return match ? match[1] : "";
}

export function parseReadyBeads(backlogContent) {
  const sectionMatch = backlogContent.match(
    /Current highest-priority ready items:[\s\S]*?(?:\n##\s|\n#\s|$)/i,
  );
  if (!sectionMatch) {
    return [];
  }

  const ids = new Set();
  const regex = /`([a-z0-9.-]+)`/gi;
  for (const match of sectionMatch[0].matchAll(regex)) {
    ids.add(match[1]);
  }
  return [...ids];
}

export function shouldWarnMissingActiveBead({ activeBead, inProgressIds }) {
  return !activeBead && inProgressIds.size > 0;
}

/** Khong loc theo type: Active Slice co the la epic/bug/chore, khong chi task. */
export function buildBdListArgs({ status } = {}) {
  const args = ["list"];
  if (status) {
    args.push("--status", status);
  } else {
    args.push("--all");
  }
  args.push("--limit", "0", "--json");
  return args;
}

function extractJsonArray(rawOutput) {
  const start = rawOutput.indexOf("[");
  const end = rawOutput.lastIndexOf("]");
  if (start === -1 || end === -1 || end < start) {
    return [];
  }
  const slice = rawOutput.slice(start, end + 1);
  try {
    return JSON.parse(slice);
  } catch {
    return [];
  }
}

function runBdJson(args) {
  const result = spawnSync("bd", args, {
    stdio: "pipe",
    encoding: "utf8",
    cwd: process.cwd(),
    env: process.env,
    shell: true,
  });
  if ((result.status ?? 1) !== 0) {
    return [];
  }
  return extractJsonArray(result.stdout ?? "");
}

function loadText(path) {
  return readFileSync(path, "utf8");
}

function main() {
  const taskContent = loadText("task.md");
  const backlogContent = loadText("docs/open-backlog.md");

  const activeBead = parseActiveBead(taskContent);
  const readyBeads = parseReadyBeads(backlogContent);
  const taskItems = runBdJson(buildBdListArgs());
  const inProgressItems = runBdJson(buildBdListArgs({ status: "in_progress" }));

  const statusById = new Map(taskItems.map((item) => [item.id, item.status]));
  const inProgressIds = new Set(inProgressItems.map((item) => item.id));

  const errors = [];
  const warnings = [];

  if (shouldWarnMissingActiveBead({ activeBead, inProgressIds })) {
    warnings.push("task.md chưa có `-- Bead:` trong phần Active Slice.");
  } else {
    if (!activeBead) {
      // No active bead is acceptable when the repo has no in-progress work.
    } else {
    const activeStatus = statusById.get(activeBead);
    if (!activeStatus) {
      errors.push(`Active bead \`${activeBead}\` không tồn tại trong BD.`);
    } else if (activeStatus !== "in_progress") {
      errors.push(
        `Active bead \`${activeBead}\` đang ở trạng thái \`${activeStatus}\`, cần \`in_progress\`.`,
      );
    }
    }
  }

  for (const beadId of readyBeads) {
    const status = statusById.get(beadId);
    if (!status) {
      errors.push(`Bead \`${beadId}\` trong ready list không tồn tại trong BD.`);
      continue;
    }
    if (!["open", "in_progress"].includes(status)) {
      errors.push(
        `Bead \`${beadId}\` nằm trong ready list nhưng BD đang là \`${status}\`.`,
      );
    }
  }

  for (const inProgressId of inProgressIds) {
    if (inProgressId !== activeBead) {
      warnings.push(
        `Có bead \`${inProgressId}\` đang \`in_progress\` ngoài Active Slice; cần xác nhận chủ đích.`,
      );
    }
  }

  if (warnings.length > 0) {
    console.log("[bd-check] Warnings:");
    for (const warning of warnings) {
      console.log(`- ${warning}`);
    }
  }

  if (errors.length > 0) {
    console.error("[bd-check] Errors:");
    for (const error of errors) {
      console.error(`- ${error}`);
    }
    process.exit(1);
  }

  console.log("[bd-check] OK: task.md, open-backlog, và BD đang nhất quán.");
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
