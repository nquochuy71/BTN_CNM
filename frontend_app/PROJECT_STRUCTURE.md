# Cấu Trúc Dự Án (Project Structure)

## 1. Quy tắc đặt tên (Convention)

Sử dụng quy tắc **CamelCase** cho các file logic và **Kebab Case** cho folder, để dể đọc và phân biệt.
VD:
*   **Tên thư mục**: `lowercase-kebab-case` (ví dụ: `messages`, `social`, `friend-request`)
*   **Tên file**:
    *   API: `axiosClient.ts`
    *   Service: `authService.ts`, `baseService.ts`
    *   Store: `useAuthStore.ts`

## 2. Cấu Trúc Thư Mục

### `app/` (Expo Router - Navigation)
Đây là nơi chứa các màn hình và logic điều hướng của ứng dụng.

*   `app/_layout.tsx`: Root Layout, xử lý check đăng nhập tự động.
*   `app/(auth)/`: Các màn hình khi chưa đăng nhập.
*   `app/(main)/`: Các màn hình chính sau khi đăng nhập.
    *   `messages/`: Tính năng chat.
    *   `social/`: Tính năng Nhật ký.
    *   `contact/`: Danh bạ.
    *   `profile/`: Trang cá nhân.
    *   `ai/`: Chat Bot.
    *   `call/`: Video Call.

### `src/` (Source Code - Logic & UI)
Nơi chứa logic tái sử dụng.

*   **`src/api/`**: Cấu hình HTTP Client.
    *   `axiosClient.ts`: Cấu hình Axios chung.

*   **`src/services/`**: Chứa logic gọi API (Service Pattern).
    *   `baseService.ts`: Class cha chứa logic CRUD chung.
    *   `authService.ts`: Logic đăng nhập, đăng ký.
    *   `userService.ts`: Logic users.

*   **`src/store/`**: Quản lý State toàn cục (Global State) dùng **Zustand**.
    *   (Xem chi tiết hướng dẫn Zustand ở mục 5).

*   **`src/components/`**: UI Components (Button, Card, Header...).

## 3. Quy trình làm việc (Workflow)

1.  **Chọn tính năng**: Nhận folder trong `app/(main)` và `src/components`.
2.  **Tạo Component**: Vào `src/components/[feature]`.
3.  **Ghép vào Màn hình**: Vào `app/(main)/[feature]`.
4.  **Gọi Service**: Import service từ `src/services` để lấy dữ liệu.

## 4. Lưu ý quan trọng
*   Không sửa `axiosClient.ts` tùy tiện.
*   Tuân thủ cấu trúc thư mục đã chia.

## 5. Hướng Dẫn về Zustand (State Management)
(Giữ nguyên như cũ...)
