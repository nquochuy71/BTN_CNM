# Quy Trình Nghiệp Vụ Đầu Tư (Bản Vẽ Kỹ Thuật)

Tài liệu này mô tả chi tiết luồng đăng tạo danh mục đầu tư và cơ chế tự động khớp lệnh của hệ thống.

## Luồng Điều Phối Danh Mục Đầu Tư (Lender)

Sơ đồ này mô tả cách Nhà đầu tư tạo danh mục đầu tư và hệ thống tự động tìm kiếm các khoản vay phù hợp để kết nối ngay lập tức.

```mermaid
---
config:
  look: handDrawn
  theme: neutral
---
sequenceDiagram
    autonumber
    
    actor L as "Nhà đầu tư"
    participant App as "Client"
    participant Srv as "Server"
    participant DB as "Mongo DB"
    participant Bank as "Fineract"

    Note over L, Bank: Giai đoạn 1: Khởi tạo Danh mục 
    L->>App: Nhập thông tin đầu tư (Vốn, Lãi suất, Kỳ hạn, Mục đích)
    App->>Srv: Yêu cầu tạo danh mục đầu tư
    Srv->>Srv: Xác thực quyền hạn & Kiểm tra Smart OTP
    Srv->>DB: Khởi tạo bản ghi  (Trạng thái: open)
    
    Note over L, Bank: Giai đoạn 2: Tự động quét & Khớp lệnh (Auto-Matching)
    Srv->>DB: Truy vấn danh sách khoản vay đang chờ (Status: waiting)
    DB-->>Srv: Trả về các khoản vay phù hợp cơ bản
    
    loop Đối với từng khoản vay tiềm năng
        Srv->>Srv: "Phân tích NLP: So sánh Mục đích vay"
        alt Đạt điểm tương đồng (>= 70%)
            Srv->>DB: Thực hiện khớp lệnh từng phần (ProcessMatch)
            Srv->>DB: Cập nhật trạng thái Khoản vay & Danh mục đầu tư
        end
    end

    Srv-->>App: Thành công! Danh mục đã sẵn sàng & Đã khớp lệnh (nếu có)
```

## Luồng Đầu Tư Trực Tiếp (Direct Investment)

Sơ đồ này mô tả quy trình Nhà đầu tư chọn một khoản vay cụ thể để giải ngân, bao gồm xem lịch trả nợ dự kiến và xác thực thanh toán.

```mermaid
---
config:
  look: handDrawn
  theme: neutral
---
sequenceDiagram
    autonumber
    
    actor L as "Nhà đầu tư"
    participant App as "Client"
    participant Srv as "Server"
    participant Bank as "Fineract"
    participant DB as "Mongo DB"

    Note over L, DB: Giai đoạn 1: Lựa chọn & Xem trước
    L->>App: Xem danh sách khoản vay phù hợp
    App->>Srv: Lấy danh sách Matching Loans
    Srv->>DB: Truy vấn dựa trên cấu hình đầu tư của User
    Srv-->>App: Danh sách khoản vay (Loans)
    
    L ->> App: Chọn khoản vay chi tiết
    App ->> Srv: Lấy chi tiết lịch trả nợ & Lãi suất
    Srv ->> Bank: Truy vấn thông số sản phẩm (Rate, Cycle, Repayment Strategy)
    Bank -->> Srv: Thông số sản phẩm vay
    Srv ->> Srv: Tính toán Schedule Preview (Server-side precision)
    Srv -->> App: Hiện bảng dự tính thu nhập (Principal/Interest)

    Note over L, DB: Giai đoạn 2: Thực thi đầu tư
    L->>App: Nhập số tiền/chứng chỉ & Xác nhận
    App->>Srv: POST /invest/create
    
    Srv->>Srv: Xử lý thanh toán (USDT/VND Wallet/Fineract)
    alt Nếu là Fineract VND
        Srv->>Bank: Tạo & Nạp tiền vào Escrow Account
    end
    
    Srv->>DB: Tạo Hợp đồng Đầu tư (Investment Contract)
    Srv->>DB: Cập nhật tiến độ khớp lệnh (matchPercentage) của khoản vay
    
    alt Nếu khoản vay đủ 100% vốn
        Srv->>Srv: Kích hoạt tự động giải ngân (Auto-Disburse)
    end
    
    Srv-->>App: Thành công & Chuyển đến trang Quản lý
```

---
*Tài liệu nghiệp vụ nội bộ - P2P Lending Platform*
