# Hướng dẫn chạy ứng dụng THPTQG

## Cách 1: Dùng PowerShell Script (Khuyến nghị)

1. Mở PowerShell **dưới quyền Administrator**
2. Chạy lệnh sau:
   ```powershell
   Set-ExecutionPolicy -ExecutionPolicy Bypass -Scope CurrentUser
   ```
3. Vào thư mục:
   ```powershell
   cd "c:\Users\HONG DAO KIET\Desktop\THPTQG_WEB"
   ```
4. Chạy server:
   ```powershell
   .\start-server.ps1
   ```
5. Mở trình duyệt đến: **http://localhost:8000**

---

## Cách 2: Dùng Python (Nếu có Python 3)

1. Mở Command Prompt hoặc PowerShell
2. Chạy:
   ```bash
   cd "c:\Users\HONG DAO KIET\Desktop\THPTQG_WEB"
   python -m http.server 8000
   ```
3. Mở trình duyệt đến: **http://localhost:8000**

---

## Cách 3: Dùng Live Server trên VS Code

1. Cài extension "Live Server" (bên trái VS Code)
2. Click chuột phải vào `index.html` → "Open with Live Server"
3. Tự động mở tại `http://127.0.0.1:5500`

---

## Lưu ý

- **KHÔNG** mở `index.html` trực tiếp (file:// protocol)
  - Sẽ gặp lỗi CORS: "Failed to fetch"
- Cần **local HTTP server** để CORS hoạt động bình thường
- Nếu máy không có Python/Node.js, dùng PowerShell script phía trên

---

## Cài đặt API Key Gemini

1. Truy cập: https://makersuite.google.com/app/apikeys
2. Tạo API Key mới (hỗ trợ Gemini 1.5 Flash/Pro)
3. Copy vào ô "GEMINI API KEY" trong ứng dụng
4. Nhấn "Tạo đề thi"

> **Lưu ý:** App sử dụng **Gemini 1.5 Flash** (nhanh, rẻ, đủ độ chính xác cho đề thi)
