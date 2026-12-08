# SECURITY.md

## 安全性政策

本文件定義 incode monorepo 的安全審查重點。系統包含 ASP.NET Core 10、EF Core／SQL Server、Vue 3 前端、Cookie Authentication、SignalR、檔案上傳及第三方服務整合。

## 安全審查重點

### 身分驗證與授權
- 每個受保護 API、MVC Action、SignalR Hub 與管理操作均須在後端驗證身分及權限。
- 檢查角色、資源擁有者、停用帳號與 Cookie 失效狀態；不可只依賴 Vue route guard、按鈕隱藏或客戶端傳入的 UserId。
- Cookie 設定需檢查 Secure、HttpOnly、SameSite、期限、登入／登出與權限變更後的失效策略。
- 寫入請求檢查 CSRF／Origin 防護；CORS 不可使用不必要的任意來源搭配 credentials。

### 輸入與輸出
- EF／SQL 使用參數化查詢；防止 SQL Injection、HTML／Stored XSS、開放重新導向及路徑穿越。
- DTO 驗證長度、範圍、列舉與關聯；分頁參數須限制上下界。
- HTML／Markdown／上傳內容依實際輸出情境 sanitization／encoding。
- 上傳檔案驗證大小、格式、檔頭與儲存路徑；不可信任副檔名或使用者檔名。

### 業務交易與併發
- 點數帳本、付款回呼、訂單、庫存、任務獎勵等操作檢查交易邊界、冪等性、重複請求及競態。
- 付款通知需驗證簽章、金額、商店識別及訂單狀態；不可只信任前端付款結果。
- SQL Server 特定鎖定或原子操作需用 SQL Server 測試驗證。

### 機密與外部整合
- OAuth、ECPay、Gemini、資料庫連線與 Cookie signing secrets 不得提交或寫入 log。
- API Key 不放 URL query string；錯誤訊息不得洩漏 token、內部路徑、SQL 或 stack trace 給一般使用者。
- 檢查第三方 API 權限、資料傳輸範圍、timeout、速率限制及失敗處理。

### 前端與部署
- 前端不保存不必要的敏感憑證；Pinia／LocalStorage 資料不能被視為可信任授權依據。
- 檢查 HTTPS、CORS、反向代理標頭、上傳目錄權限、環境變數及正式／測試設定隔離。
- 依賴更新需檢查 lockfile 與已知漏洞。

## 弱點回報

請勿在公開 Issue、PR 或討論中張貼可利用的弱點細節、真實憑證或個資。請透過 [GitHub 私密弱點回報](https://github.com/YJY-87817/incode/security/advisories/new) 提交安全性問題。若該功能尚未啟用或連結不可用，請勿改以公開貼文揭露細節；請先透過 GitHub repository 維護者頁面聯絡維護者，請其啟用 Private vulnerability reporting 或提供私密回報管道。

## 審查依據

Code Review 依 `docs/CODE_REVIEW.md`；此文件不取代滲透測試、正式環境設定檢查或第三方服務安全審核。
