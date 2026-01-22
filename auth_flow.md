# Kiến Trúc Xác Thực & Bảo Mật Chi Tiết (AUTH Module)

Tài liệu này mô tả chi tiết hai thành phần cốt lõi: Luồng Đăng nhập (IAM) và Luồng Quản lý Khóa/Xác thực giao dịch (Smart OTP).

## 1. Luồng Đăng nhập & Định danh Chi tiết (IAM & Login)

Sơ đồ này đi sâu vào quy trình xác thực qua Keycloak, xử lý Token và đồng bộ quyền hạn (RBAC) tại Server.

```mermaid
---
config:
  look: handDrawn
  theme: neutral
---
sequenceDiagram
    autonumber
    
    actor U as "Người dùng"
    participant App as "Client"
    participant KC as "Keycloak (SSO/IAM)"
    participant Srv as "Server (Auth Gateway)"
    participant DB as "Mongo DB"

    Note over U, DB: Bước 1: Xác thực & Cấp Token (OIDC)
    U->>App: Nhập Phone/Password
    App->>KC: POST /protocol/openid-connect/token (Grant: password)
    KC->>KC: Kiểm tra Credential & Policy
    KC-->>App: Access Token (JWT) + Refresh Token
    
    Note over U, DB: Bước 2: Xác thực Token & Khởi tạo phiên
    App->>Srv: Request kèm Bearer Token (JWT)
    Srv->>KC: Lấy Public Key (JWKS) từ Certs Endpoint (Cache 1h)
    Srv->>Srv: Verify Signature (RS256) & Expiry
    
    Note over U, DB: Bước 3: Phân quyền RBAC & Đồng bộ Hệ thống
    Srv->>Srv: Trích xuất Roles (Lender, Borrower, Admin)
    Srv->>DB: Tìm User theo keycloakUserId
    alt User chưa tồn tại trong P2P DB
        Srv->>DB: Sync User mới & Map Category dựa trên Role
        Srv->>Srv: Khởi tạo Ví (P2P Wallet) nếu đủ điều kiện
    else User đã tồn tại
        Srv->>DB: Cập nhật Last Login & Sync thông tin thay đổi
    end
    
    Srv-->>App: Trả về Profile + Quyền truy cập (Category)
```

## 2. Luồng Quản lý Khóa & Smart OTP (Device Binding)

Sơ đồ này mô tả cơ chế bảo mật trên thiết bị (HSA/TEE) và cách Server quản lý khóa xác thực giao dịch.

```mermaid
---
config:
  look: handDrawn
  theme: neutral
---
sequenceDiagram
    autonumber
    
    actor U as "Người dùng"
    participant App as "Thiết bị (Secure Store)"
    participant Srv as "Server (Key Hub)"
    participant DB as "Mongo DB"

    Note over U, DB: Phần A: Binding thiết bị (Thiết lập một lần)
    App->>App: Tạo cặp khóa ECDSA (P-256) trong vùng nhớ an toàn
    App->>Srv: Đăng ký Device ID + Public Key
    Srv->>Srv: Tạo TOTP Secret (Shared Secret) theo chuẩn RFC 6238
    Srv->>DB: Lưu trữ Public Key & Secret gắn với Device
    Srv-->>App: Gửi TOTP Secret (Encrypted) để thiết bị lưu trữ

    Note over U, DB: Phần B: Xác thực giao dịch (Ký lệnh)
    U->>App: Nhấn "Xác nhận giao dịch"
    App->>App: Sinh mã TOTP (6 số) + Tạo chữ ký ECDSA
    App->>Srv: Gửi OTP + Chữ ký + Payload + Device ID
    Srv->>DB: Lấy Public Key của thiết bị từ DB
    Srv->>Srv: Kiểm tra tính hợp lệ của chữ ký & Mã OTP
    Srv-->>App: Giao dịch được phê duyệt thành công
```

## 3. Luồng Google Authenticator (2FA)

Hệ thống hỗ trợ lớp bảo mật thứ hai (2FA) thông qua Google Authenticator cho các hành động nhạy cảm hoặc tăng cường bảo mật đăng nhập.

```mermaid
---
config:
  look: handDrawn
  theme: neutral
---
sequenceDiagram
    autonumber
    
    actor U as "Người dùng"
    participant App as "Ứng dụng"
    participant Srv as "Server"
    participant DB as "Mongo DB"

    Note over U, DB: Giai đoạn 1: Kích hoạt (Setup)
    U->>App: Yêu cầu bật Google 2FA
    App->>Srv: GET /ga-secret
    Srv->>Srv: Tạo Secret Key (Base32) & QR Code
    Srv-->>App: Trả về QR Code + mã Secret
    U->>App: Nhập mã OTP từ Google Authenticator App
    App->>Srv: POST /ga-enable (kèm OTP)
    Srv->>Srv: Xác thực mã OTP mẫu
    Srv->>DB: Lưu Secret & Bật trạng thái 2FA (enabled: true)
    Srv-->>App: Kích hoạt thành công

    Note over U, DB: Giai đoạn 2: Xác thực (Sử dụng)
    U->>App: Thực hiện hành động nhạy cảm (Đổi mật khẩu/Hợp đồng)
    App->>Srv: Gửi yêu cầu + mã GA OTP
    Srv->>DB: Truy vấn 2FA Secret của User
    Srv->>Srv: Kiểm tra tính hợp lệ của mã OTP
    alt Hợp lệ
        Srv-->>App: Thực hiện thành công
    else Không hợp lệ
        Srv-->>App: Lỗi xác thực 2FA
    end
```

## 4. Các thành phần bảo mật chính
---
*Tài liệu kỹ thuật nội bộ - P2P Security Architecture*
