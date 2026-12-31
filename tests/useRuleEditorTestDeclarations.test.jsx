import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import useRuleEditorTestDeclarations from "@/components/rules-editor/hooks/useRuleEditorTestDeclarations.js";
import * as ruleEditorApi from "@/lib/ruleEditorApi.js";

afterEach(() => vi.restoreAllMocks());

describe("Tìm tờ khai để thử tính điểm", () => {
  it("bỏ kết quả từ khóa cũ nếu phản hồi đến sau từ khóa mới", async () => {
    let resolveOldSearch;
    const first = { so_tk_full: "108947176330", mst: "0104498189" };
    const second = { so_tk_full: "108047869200", mst: "2300782217" };
    const fetch = vi.spyOn(ruleEditorApi, "fetchRuleEditorTestDeclarations").mockImplementation((_limit, q) => {
      if (q === "0104498189") return new Promise(resolve => { resolveOldSearch = resolve; });
      return Promise.resolve(q === "sanchine" ? [second] : []);
    });
    const { result } = renderHook(() => useRuleEditorTestDeclarations(true));
    await waitFor(() => expect(fetch).toHaveBeenCalledWith(50, ""));
    act(() => result.current.setSearch("0104498189"));
    await waitFor(() => expect(fetch).toHaveBeenCalledWith(50, "0104498189"));
    expect(result.current.loading).toBe(true);
    act(() => result.current.setSearch("sanchine"));
    await waitFor(() => expect(result.current.rows).toEqual([second]));
    await act(async () => resolveOldSearch([first]));
    expect(result.current.rows).toEqual([second]);
    expect(result.current.error).toBe("");
  });
});
