# Quy tắc đặt tên commit message

Để đảm bảo lịch sử commit rõ ràng, dễ hiểu và nhất quán, team sử dụng chuẩn Conventional Commits với các loại commit phổ biến sau:

## 1. Các loại commit

- **feat:** Thêm mới tính năng
  - Ví dụ: `feat: thêm chức năng đăng nhập bằng Google`
- **fix:** Sửa lỗi
  - Ví dụ: `fix: sửa lỗi không gửi được tin nhắn`
- **refactor:** Cải tiến code, không thay đổi chức năng
  - Ví dụ: `refactor: tối ưu hàm xử lý chat`
- **docs:** Thay đổi tài liệu (README, hướng dẫn, ...)
  - Ví dụ: `docs: cập nhật hướng dẫn cài đặt`
- **style:** Thay đổi về format, style code (không ảnh hưởng logic)
  - Ví dụ: `style: format lại code theo chuẩn ESLint`
- **test:** Thêm hoặc sửa test
  - Ví dụ: `test: thêm unit test cho login`
- **chore:** Công việc phụ trợ (cấu hình, build, update dependency, ...)
  - Ví dụ: `chore: update dependency axios`
- **perf:** Cải thiện hiệu năng
  - Ví dụ: `perf: tối ưu truy vấn database`
- **revert:** Hoàn tác một commit trước đó
  - Ví dụ: `revert: revert commit abc123 do gây lỗi`

## 2. Cấu trúc commit message

```
<type>: <Nội dung ngắn gọn>

<Phần mô tả chi tiết (nếu cần)>
```

- **type:** Một trong các loại ở trên (feat, fix, ...)
- **Nội dung:** Viết ngắn gọn, rõ ràng, có thể dùng tiếng Việt có dấu hoặc tiếng Anh
- **Không commit các file build, log, node_modules, ...**

## 3. Ví dụ

- `feat: thêm chức năng bình luận bài viết`
- `fix: sửa lỗi hiển thị avatar trên mobile`
- `refactor: tách component chat thành các file nhỏ`
- `docs: bổ sung tài liệu hướng dẫn deploy`
- `chore: cập nhật package.json`

---

**Lưu ý:**

- Luôn tạo branch mới cho mỗi task/bug/feature
- Không commit trực tiếp lên nhánh `main`/`master`
- Đảm bảo code chạy được, không lỗi lint/build trước khi commit
- Mỗi commit chỉ nên chứa một thay đổi logic chính

---

Tham khảo thêm: [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/)
