# Quy Trình Nghiệp Vụ Vay (Bản Vẽ Kỹ Thuật Tổng Quát)

Tài liệu này mô tả chi tiết các bước điều phối nghiệp vụ từ ứng dụng di động đến hệ thống lõi, sử dụng phong cách vẽ nháp để dễ hình dung.

## Sơ Đồ Quy Trình

### 1. Luồng Điều Phối Khoản Vay (Chi Tiết Nghiệp Vụ)

Sơ đồ này thể hiện các bước xác thực bảo mật và đồng bộ dữ liệu giữa các hệ thống.

```mermaid
---
config:
  look: handDrawn
  theme: neutral
---
sequenceDiagram
    autonumber
    
    actor B as "Người vay"
    participant App as "Client"
    participant Srv as "Server"
    
    participant DB as "Mongo DB"
    participant Bank as "Fineract"

    Note over B, Bank: Giai đoạn 1: Tham chiếu lãi suất
    B ->> App: Nhập số tiền vay
    App ->> Srv: Gửi yêu cầu lãi suất (Check Rate)
    Srv ->> Bank: GET /loanproducts (Lấy thông số sản phẩm)
    Bank -->> Srv: Thông số: Lãi suất, Phí, Chu kỳ trả nợ
    Srv ->> Srv: Tính toán lịch nợ & dự toán phí
    Srv -->> App: Hiển thị bảng dự toán (Principal/Interest/Fee) & các mức phí
    
    Note over B, Bank: Giai đoạn 2: Xác thực chữ ký số (Smart OTP)
    App->>Srv: Khởi tạo phiên bảo mật
    Srv-->>App: Trả về mã phiên (Session ID)
    B->>App: Ký xác nhận (Vân tay / PIN)
    App->>Srv: Gửi Chữ ký số + Token OTP
    Srv->>Srv: Kiểm tra tính hợp lệ (ECDSA & TOTP)
    Srv-->>App: Xác thực thành công

    Note over B, Bank: Giai đoạn 3: Thực thi & Đồng bộ
    App->>Srv: Gửi lệnh tạo khoản vay cuối cùng
    
    
    rect rgba(0, 0, 0, 0.05)
        Note right of Srv: Khớp lệnh & Lưu trữ
        Srv->>DB: Khớp lệnh tự động với Nhà đầu tư
        Srv->>Bank: Tạo hồ sơ vay trên Core Banking
        Srv->>DB: Lưu toàn bộ thông tin & Liên kết ID
    end
    
    Srv-->>App: Thông báo tạo khoản vay thành công
```

### 2. Luồng Xử Lý Khớp Lệnh (Sequence Diagram)

Sơ đồ này chi tiết trình tự các bước hệ thống thực hiện để kết nối Người vay và Nhà đầu tư.

```mermaid
---
config:
  look: handDrawn
  theme: neutral
---
sequenceDiagram
    participant Srv as "Server"
    participant DB as "Mongo DB"
    participant NLP as "Matching Service"
    autonumber

    Srv->>DB: Lọc danh sách Danh mục đầu tư (Lãi suất & Thời hạn)
    DB-->>Srv: Trả về danh sách nhà đầu tư tiềm năng
    loop Kiểm tra từng NĐT
        Srv->>NLP: So sánh mục đích vay (Tokenize)
        NLP-->>Srv: Trả về điểm tương đồng (%)
    end

    alt Điểm tốt (>= 70%)
        Srv->>DB: Thực hiện khớp từng phần (ProcessMatch)
        DB-->>Srv: Khớp thành công
        Srv->>DB: Cập nhật trạng thái Khoản vay & NĐT
        Srv->>Srv: Gửi thông báo 
        Srv->>DB: Đưa vào hàng chờ (Queue) xử lý sau
    end
```

---
*Tài liệu nghiệp vụ nội bộ - P2P Lending Platform*
