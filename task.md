# Handoff 27/11/2026 — ui-refresh-2026 task 2.1 xong — tiep task 2.2

- Done: menu theo design muc 2 — reports la trang mac dinh, dashboard khong con la tab (tab=dashboard alias ve reports); ten chuan "Tờ khai" / "Tổ đội" / "Điểm cộng trừ" khap menu, h1, command center, playwright utils; cong grep 5 ten cu sach trong src+tests.
- Verify: appShellNavigation 9/9 (gom bang test spec: no tab/dashboard/import/unknown); nhom shell 51/51; test:safe 2231 pass / 8 fail — 2 fail regression cua task da sua va xac nhan xanh rieng 5/5, 6 fail con lai co san (cng-flxh, cng-zoxx); typecheck xanh; lint 0 loi.
- Risk: TabsContent dashboard chet trong KPICalculator + buildDashboardWorkflowState + i18n dashboard.* — khong the toi duoc, se xoa o task 2.2 buoc 5; URL cu co section=overview roi ve reports (dung ky vong).
- Decision: khong chay lai test:safe toan bo sau khi sua 2 test — chi test file thay doi, src khong doi ke tu luc suite chay, ket qua suite van gia tri.
- Next: task 2.2 mot trang Bao cao KPI nam view (overview/teams/staff/adjustments/schedule). BUOC DAU BAT BUOC: so sanh so lieu dashboard vs report cung ky (to khai, diem KPI, diem cong tru, doanh nghiep) — dung va bao cao neu khac nhau. Doc ky tests reportViews.test.js + reportViewer.views.test.jsx trong spec truoc khi viet code.
