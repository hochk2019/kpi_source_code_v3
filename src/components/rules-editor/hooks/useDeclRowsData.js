import { useEffect, useState } from "react";
import { DECL_KEY, getData, refreshDeclRowsFromServer } from "@/lib/store.js";
import { subscribe } from "@/lib/storageClient.js";

export default function useDeclRowsData() {
  const [data, setData] = useState(() => getData());

  useEffect(() => {
    const unsubscribe = subscribe(DECL_KEY, () => {
      setData(getData());
    });
    if (!getData().length) {
      refreshDeclRowsFromServer().catch((error) => {
        console.warn("Không thể tải danh sách tờ khai cho trang quy tắc", error);
      });
    }
    return () => unsubscribe?.();
  }, []);

  return data;
}
