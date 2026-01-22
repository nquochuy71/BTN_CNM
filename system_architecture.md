# Kiến Trúc Tổng Thể Hệ Thống (High-Level System Architecture)

Tài liệu này mô tả sơ đồ khối và mối liên kết giữa các thành phần trong hệ sinh thái P2P Lending.

## 1. Sơ đồ Kiến trúc Hệ thống

```mermaid
---
config:
  look: handDrawn
  theme: neutral
---
graph TD
    %% Layer 1: Presentation Layer
    subgraph UI ["Lớp Giao diện Người dùng"]
        Client["Ứng dụng Di động (Mobile Application)"]
        Mifos["Giao diện Quản trị Mifos (Administration UI)"]
    end

    %% Layer 2: Orchestration Layer
    subgraph Orchestration ["Lớp Điều phối và Nghiệp vụ"]
        Odoo["Hệ thống Odoo (Quản trị và Báo cáo)"]
        Server["Máy chủ Xử lý NodeJS (Backend Server)"]
    end

    %% Layer 3: P2P Data Layer
    subgraph DataP2P ["Lớp Dữ liệu P2P"]
        DB_Mongo[("Cơ sở dữ liệu MongoDB (Lưu trữ P2P)")]
    end

    %% Layer 4: Core Banking Layer
    subgraph Core ["Lõi Ngân hàng (Fineract Core)"]
        direction TB
        Fineract["Cốt lõi Ngân hàng Fineract (Core Banking)"]
        AI["Trí tuệ Nhân tạo Chấm điểm (AI Credit Scoring)"]
        DB_Maria[("Cơ sở dữ liệu MariaDB (Dữ liệu Core)")]
    end

    %% Layer 5: Security & Infrastructure Layer
    subgraph Security ["Hệ thống Bảo mật và Hạ tầng"]
        direction LR
        Keycloak["Hệ thống Keycloak (Định danh IAM)"]
        eKYC["Dịch vụ Xác thực Định danh (eKYC)"]
        Blockchain["Công nghệ Chuỗi khối (Hyperledger Fabric)"]
    end

    %% Các luồng liên kết (Connections)
    Client <-->|"Cổng giao tiếp API / Token bảo mật"| Server
    Client <-->|"Xác thực Đăng nhập một lần (SSO)"| Keycloak
    Mifos <-->|"Quản lý Tài khoản Ngân hàng"| Fineract
    Odoo -->|"API Cấu hình và Báo cáo"| Server
    
    Server <-->|"Điều phối Dịch vụ (Orchestration)"| Fineract
    Server <-->|"Lưu trữ Dữ liệu Nghiệp vụ"| DB_Mongo
    Server <-->|"Xác minh Danh tính người dùng"| eKYC
    Server <-->|"Ghi chép chứng cứ Blockchain"| Blockchain
    Server <-->|"Tương tác Xác thực IAM"| Keycloak
    
    Fineract <-->|"Chấm điểm Tín dụng Nội bộ"| AI
    Fineract <-->|"Truy vấn Dữ liệu Quan hệ"| DB_Maria
```

## 2. Mô tả vai trò các thành phần

| Thành phần                | Công nghệ                  | Vai trò chính                                                                 |
| :------------------------ | :------------------------- | :---------------------------------------------------------------------------- |
| **Ứng dụng Di động**      | React Native               | Giao diện cho người vay và nhà đầu tư trên điện thoại.                        |
| **Máy chủ Xử lý**         | NodeJS (Express)           | Trung tâm điều phối chính, xử lý logic kết nối và bảo mật Smart OTP.          |
| **Cơ sở dữ liệu MongoDB** | NoSQL                      | lưu trữ hồ sơ người dùng, trạng thái khớp lệnh và dữ liệu P2P Lending.        |
| **Keycloak**              | OpenID Connect             | Quản lý định danh tập trung, cấp quyền và xác thực người dùng.                |
| **Cốt lõi Fineract**      | Java Spring                | Hệ thống lõi ngân hàng: Quản lý ví, lịch trả nợ, sản phẩm tài chính.          |
| **Cơ sở dữ liệu MariaDB** | RDBMS                      | Lưu trữ dữ liệu quan hệ cốt lõi của hệ thống ngân hàng Fineract.              |
| **Mifos Administration**  | Angular                    | Công cụ quản trị dành cho nhân viên vận hành và quản lý văn phòng.            |
| **Dịch vụ eKYC**          | Trí tuệ Nhân tạo           | Xác thực khuôn mặt và trích xuất thông tin Căn cước công dân.                 |
| **AI Credit Scoring**     | Học máy (Machine Learning) | Chấm điểm tín dụng và hỗ trợ phê duyệt tự động dựa trên dữ liệu Fineract.     |
| **Blockchain**            | Hyperledger Fabric         | Lưu trữ chứng cứ giao dịch và hợp đồng không thể sửa đổi (Nghiệp vụ cốt lõi). |
| **Hệ thống Odoo**         | Python                     | Quản lý nghiệp vụ cho vay, thiết lập cấu hình hệ thống và báo cáo quản trị.   |

---
*Tài liệu kỹ thuật nội bộ - Kiến trúc Bảo mật Hệ thống P2P Lending*
