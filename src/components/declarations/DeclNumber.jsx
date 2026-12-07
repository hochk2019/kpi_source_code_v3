import React from "react";

import { NUMBER, fillCopy } from "./declarationsCopy.js";

// Số tờ khai 12 chữ số (Lan chọn 2026-12-07): 11 số chính giữ kiểu chữ của nơi dùng; chữ số 12 (số lần
// khai sửa đổi, bổ sung) nhạt màu và select-none — bôi đen sao chép vẫn ra 11 số (hải quan, thuế,
// ngân hàng chỉ dùng 11 số).
export default function DeclNumber({ number, suffix }) {
  if (!suffix) return <>{number}</>;
  const title = suffix === "0" ? NUMBER.firstFiling : fillCopy(NUMBER.amendment, { n: suffix });
  return (
    <>
      <span>{number}</span>
      <span className="ml-0.5 select-none font-normal text-ds-text-muted" title={title}>
        {suffix}
      </span>
    </>
  );
}
