## incode 變更摘要

### 目的
<!-- 說明為什麼需要這次變更 -->

### 變更內容
<!-- 列出主要修改與受影響模組 -->

### 規格／參考
<!-- 列出相關 Issue、文件或決策；無則填無 -->

### 驗證結果
請只勾選實際執行且成功的項目；未執行請說明原因。

- [ ] `dotnet restore incode.sln`
- [ ] `dotnet build incode.sln --no-restore --configuration Release`
- [ ] `dotnet test incode.sln --no-build --configuration Release`
- [ ] `cd incode.Vue && npm ci`
- [ ] `cd incode.Vue && npm run lint`
- [ ] `cd incode.Vue && npm run typecheck`
- [ ] `cd incode.Vue && npm test`
- [ ] `cd incode.Vue && npm run build`

手動驗收／測試資料：
<!-- 寫明環境、操作步驟、預期與實際結果；沒有請填未執行 -->

### Code Review
- [ ] 已依 `docs/CODE_REVIEW.md` 審查本次完整 Diff。
- [ ] 所有 Critical／High findings 均已修正並驗證；尚未修正的 Critical／High findings 會阻擋合併，不可僅以說明風險取代修正。
- [ ] 審查結果與測試結果分開記錄，沒有宣稱未執行的檢查通過。

### 專案專屬檢查
- [ ] 前後端契約與同功能的前後端變更已一起檢查。
- [ ] 已檢查授權、擁有者、Origin／CSRF、輸入驗證與 HTML／檔案安全。
- [ ] 點數／訂單變更已檢查交易、併發及資料庫 migration。
- [ ] 沒有提交機密；必要設定與資料遷移已說明。

### 風險與相容性
- 資料庫／資料格式／設定／部署是否變更：
- 是否有 Breaking Change：
- 安全、隱私或效能影響：
- 尚未完成或已知限制：

### 提交前確認
- [ ] 變更範圍只包含本 PR 目的所需內容。
- [ ] 未提交密碼、API Key、憑證、個資或本機產物。
- [ ] 已更新必要文件與測試。
- [ ] PR 標題與描述能清楚說明變更。
