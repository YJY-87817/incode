# AGENTS.md

## Agent 工作方式

本文件是提供給 Codex 與其他程式代理的 repository 層級指示。若使用者或更高層級指示與本文件衝突，遵循較高優先級指示。

### 開始工作前
- 先閱讀 `README.md`、`CLAUDE.md`、`docs/CODE_REVIEW.md`、`SECURITY.md` 及相關模組文件。
- 本 repository 是 ASP.NET Core 10／EF Core／SQL Server + Vue 3／Vite／Pinia monorepo。跨前後端功能應追蹤 API、Service、資料模型與前端呼叫端，相關變更放在同一 PR。
- 先檢查 Git 狀態、完整呼叫流程與測試；不可覆蓋使用者未提交的修改。
- 不得自行發明 API、DB 欄位、業務規則、權限或 migration；不明確時先詢問。

### 實作原則
- 後端遵循既有 Controller → Services／模組分層；不可為方便而繞過 Service 直接在 Controller／Hub 操作 DbContext。
- EF Database-First 產生的 Models 不直接手改；擴充依既有 Partials 慣例。Schema 變更需同步文件、migration script 與測試。
- Cookie 驗證、資源擁有者檢查、角色授權、Origin／CSRF／CORS 規則必須在後端落實；前端 route guard 不是安全邊界。
- 點數帳本、訂單、庫存及付款流程須檢查交易、併發、重複請求與資料一致性。
- 上傳檔案、HTML、DTO、分頁及使用者輸入依既有驗證與 sanitization 慣例處理。
- 前端 API 契約、Pinia 狀態、錯誤與載入狀態需和後端行為一致；不要用前端假資料掩蓋 API 錯誤。

### Code Review 與驗證
- 審查完整 PR Diff 及上下游程式碼，先閱讀 `docs/CODE_REVIEW.md`。
- Critical／High findings 是合併阻擋項，必須修正後重新驗證；Medium／Low 記錄處理方式。
- 建議驗證：
  ```bash
  dotnet restore incode.sln
  dotnet build incode.sln --no-restore --configuration Release
  dotnet test incode.sln --no-build --configuration Release
  cd incode.Vue
  npm ci
  npm run lint
  npm run typecheck
  npm test
  npm run build
  ```
- SQL Server 專屬併發行為不可只用 SQLite 測試推論；依專案測試設定執行 SQL Server 測試。
- 分開回報 Code Review、Security Review、CI 與手動驗收；不得宣稱未執行的檢查通過。

### 提交規則
- PR 使用 `.github/PULL_REQUEST_TEMPLATE.md`。
- 每次 commit 前執行可用的 `/code-review`；若環境沒有此指令，明確說明並手動依 `docs/CODE_REVIEW.md` 審查。
- 不提交 OAuth／付款／AI API 金鑰、資料庫憑證、Cookie secrets、個資或正式環境設定。
