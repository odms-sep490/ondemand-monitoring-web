# P5-00 và P5-01 · Ma trận Order

FE 1bf470a2 và BE f37295c4 trên feat/customer-order-flow, gồm các thay đổi cục bộ Phase 1–4. Trước sửa, ObjectServiceOrder.test.tsx đạt 3/3.

| Route | Vai trò | API và xử lý |
| --- | --- | --- |
| #portal/customer/orders/new | CUSTOMER | POST /api/orders dùng serviceId hiện có. Wizard /api/order-drafts và nháp checklist V3 lưu riêng |
| #portal/customer/orders | CUSTOMER | GET /api/orders/mine qua customerApi và toOrderRow |
| #portal/customer/orders/{id} | CUSTOMER chủ đơn | GET /api/orders/{id} qua toOrderDetail. Đơn cũ giữ tên dịch vụ khi thiếu scope. Đơn theo đối tượng dùng ObjectServiceOrder |
| #portal/manager/orders | MANAGER | GET /api/orders/managed qua ordersApi, lọc theo review, mỗi đơn một dòng |
| #portal/manager/orders/{id} | MANAGER có quyền xem | OrderReviewPage chỉ nạp ManagerChecklistReview khi có scopeRevisionId và cờ review. Quyền ghi do BE quyết định |

- Fixture legacy thiếu serviceModel và scopeRevisionId. Không suy ra đơn nhiều dịch vụ chỉ vì thiếu dữ liệu.
- Fixture V3 có serviceId null, serviceModel OBJECT_SERVICES, serviceSummary và scopeRevisionId. Giữ chế độ chỉ xem của Customer, không gọi cập nhật checklist legacy.
- Fixture trial yêu cầu đồng thời review.trial bằng true và ID bắt đầu bằng sandbox-. Cờ bị thiếu, đơn thật hoặc cờ sai kiểu đều ẩn ChecklistReadiness. BE kiểm tra độc lập.
- Chạy npm run test -- ObjectServiceOrder ManagerChecklistReview ChecklistReadiness mapOrder ScopeHistory ChecklistHistory và npm run typecheck. Test dùng transport giả và jsdom.
