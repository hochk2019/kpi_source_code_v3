import { beforeEach, describe, expect, it } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import useDeclRowsData from "@/components/rules-editor/hooks/useDeclRowsData.js";
import { clearStorageCache, updateCachedItem } from "@/lib/storageClient.js";
import { DECL_KEY } from "@/lib/store.js";

describe("useDeclRowsData", () => {
  beforeEach(() => {
    clearStorageCache();
  });

  it("trả về mảng rỗng khi cache chưa có tờ khai", () => {
    const { result } = renderHook(() => useDeclRowsData());
    expect(Array.isArray(result.current)).toBe(true);
    expect(result.current).toHaveLength(0);
  });

  it("cập nhật khi cache tờ khai thay đổi, không đóng băng dữ liệu lúc mount", async () => {
    const { result } = renderHook(() => useDeclRowsData());
    expect(result.current).toHaveLength(0);

    act(() => {
      updateCachedItem(DECL_KEY, JSON.stringify([{ so_tk: "30921364824", loai_hinh: "A11" }]));
    });

    await waitFor(() => expect(result.current.length).toBeGreaterThan(0));
    expect(result.current[0].so_tk).toBe("30921364824");
  });
});
