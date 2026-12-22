# CLAUDE.md

本檔案提供給 Claude Code（與接手的開發者）在此專案工作時的背景、慣例與目前進度。
專案目前由個人維護（原為多人分組專案，程式中的 `//owen`、`//tim`、`//yjy`、`//qiu` 註解為原分工標記）。

本 repo 為前後端合一的 monorepo（2026-11 將原 `YJY-87817/incode_Vue` 連同 commit 歷史併入，現為 `incode.Vue/`）：

| 資料夾 | 內容 | 專屬說明 |
|---|---|---|
| `incode.MVC/` | 後端 ASP.NET Core 10 | 本檔案 |
| `incode.Vue/` | 前端 Vue 3 + Vite | `incode.Vue/CLAUDE.md`（在該資料夾工作時會自動載入） |
| `docs/` | 資料表設計、Content API 導覽 | |

- 同一個功能牽涉前後端時，在同一個分支 / PR 一起修改。
- 前端合併前的歷史：`git log dd7e8d8^2`（合併 commit 的第二個 parent）。

## 專案概觀

- **後端**：`incode.MVC/`，ASP.NET Core 10 (`net10.0`，LTS，支援至 2028-11) 單一專案，解決方案 `incode.sln`
  - 同時提供 **前台 REST API**（`ApiControllers/`，給 Vue 前台）與 **後台管理 MVC**（`Controllers/` + `Views/`，Razor）
  - EF Core 10 + SQL Server（Database-First，`Models/` 為產生的實體，擴充放 `Models/Partials/`）
  - SignalR 聊天室 `/chatHub`（`Hubs/ChatHub.cs`），Gemini AI 客服（`Services/Chat/GeminiService.cs`）
  - 綠界 ECPay 點數儲值（`Services/Point/EcpayService.cs`）
- **前端**：`incode.Vue/`（Vue 3 + Vite + Pinia + Bootstrap），開發時另外啟動 Vite，透過 CORS 帶 Cookie 呼叫 API

### 目錄分層

```
incode/
├── incode.sln
├── docs/                       專案文件（資料表設計 dbdiagram、Content API 導覽）
└── incode.MVC/
    ├── Program.cs              DI 註冊、驗證、CORS、Middleware
    ├── GlobalUsings.cs         專案內所有命名空間的 global using（新增資料夾時記得補上）
    ├── ApiControllers/<模組>/  前台 REST API（api/[controller]）；Common/ 放共用的圖片 API
    ├── Controllers/<模組>/     後台 MVC（HomeController 在根目錄）
    ├── Views/                  後台 Razor View（依 Controller 名稱，_ViewImports 已引入 ViewModels.*）
    ├── Hubs/                   SignalR
    ├── Services/<模組>/        商業邏輯（IXxxService + 實作）；Common/ 放圖片上傳與檢查
    ├── Models/                 EF 產生的實體（勿手改）
    │   ├── Partials/           實體 / DbContext 的 partial 擴充（命名空間必須是 incode.MVC.Models）
    │   └── Metadata/           [ModelMetadataType] 用的驗證 / 顯示設定
    ├── Dtos/<模組>/            API 傳輸物件（ResultDTO、PagedResultDto 在根目錄）
    ├── ViewModels/<模組>/      後台頁面模型
    ├── Constants/              常數與列舉（OrderStatus、PointType、RoleType）
    ├── Extensions/             擴充方法（ClaimsExtensions、ResultDTOExtensions）
    ├── Prompts/Prompts.md      AI 客服系統提示詞（執行時讀取，路徑不可改）
    ├── App_Data/uploads/       上傳檔案預設位置（App:UploadRoot，已 gitignore），網址 /img/...、/contents/... 不變
    └── wwwroot/                靜態檔（`img/product/NoImage.png` 是商品預設圖，不是上傳檔）；上傳檔一律在 App:UploadRoot
```

- 模組名稱統一：`Chat`、`Contents`、`Movies`、`Point`、`PointShop`、`Users`，**命名空間 = `incode.MVC.<資料夾路徑>`**
  （例：`Services/Users/AuthService.cs` → `incode.MVC.Services.Users`）。
- 專案內命名空間由 `GlobalUsings.cs` 統一引入，檔案內不需再寫 `using incode.MVC.*`。
- 原始碼一律 UTF-8（部分舊檔原為 Big5，已轉換；Big5 在非 Windows 環境編譯時中文字串會變亂碼）。

### 模組

| 模組 | API | 後台 | Service |
|---|---|---|---|
| 會員 | `ApiControllers/Users/*` | `Account`、`Member` | `Services/Users/*` |
| 論壇內容 | `ApiControllers/Contents/*` | `Content*`（含檢舉清單 `ContentReport`） | `Services/Contents/*` |
| 點數 / 任務 / 儲值 | `ApiControllers/Point/*` | `Mission*`、`EntrustMission`、`PointLog`、`PointRecharge` | `Services/Point/*` |
| 點數商城 | `ApiControllers/PointShop/*` | `Product`、`Order`、`Shipped` | `Services/PointShop/*` |
| 客服聊天 | `ApiControllers/Chat/*` + `ChatHub` | `ChatSessions`、`ChatMessages` | `Services/Chat/*` |
| 電影（TMDB） | `ApiControllers/Movies/*` | 無 | `Services/Movies/*` |

## 驗證機制（`Program.cs`）

- 預設 `SmartScheme`：有 `Incode.Admin` Cookie → `AdminAuth`，否則 → `MemberAuth`（`Incode.Member`）
- 前台 API 未登入回 401 / 403（不轉址）
- **CSRF**：`/api` 寫入請求與 `/chatHub` 會檢查 `Origin`（`UseApiOriginCheck`），新的前端網址要加到 `App:CorsOrigins`，否則會被 403；
  伺服器對伺服器的回呼（如綠界）要加進 `OriginCheckExtensions.ExemptPaths`
- **停用帳號**：用 `UserService.SetActiveAsync`（不刪除會員；已登入的人由 `MemberCookieValidator` 在下個請求登出）
- **角色變更**：後台 Cookie 與帶 Admin 角色的會員 Cookie 每個請求都會確認帳號仍是管理員（`MemberCookieValidator`，快取 60 秒），降級後下個請求登出
- **登入限制**：登入 / 註冊 / 密碼重設端點加 `[EnableRateLimiting(RateLimitPolicies.Xxx)]`；部署在反向代理後面時需設定
  ForwardedHeaders，否則所有人共用代理 IP 的額度
- 後台 Controller 一律加：`[Authorize(AuthenticationSchemes = "AdminAuth", Roles = "Admin")]`
  （後台登入 `AccountController` 只允許 `RoleId == Admin`，Claim 角色固定為 `"Admin"`）
- 取得登入者 ID：`User.GetId()`（`Extensions/ClaimsExtensions.cs`）

## 開發慣例（新程式請遵守）

- **擁有者檢查**：前台 API 讀寫資料時必須確認屬於 `User.GetId()`，找不到或非本人一律回 404。
- **分層**：前台 API Controller 與 SignalR Hub 不直接使用 `incodedatabaseContext`：資料存取、擁有者判斷與業務規則放在 `Services/<模組>/`
  （例如 `ChatService.IsOwnerAsync`、`OrderService.GetOwnOrderAsync`），Controller 只處理 HTTP、授權屬性、狀態碼與 SignalR 推播。
  後台 MVC（`Controllers/`）也一樣只呼叫服務（後台專用的放 `Services/<模組>/Admin*Service`），進行中：
  所有模組已完成（修正紀錄 42～45），後台 Controller 不再使用 DbContext
- **API 回應**：使用 `ResultDTO<T>`，並以 `this.ToActionResult(result)`（`Extensions/ResultDTOExtensions.cs`）回傳。
  成功一律 HTTP 200（`Code` 為 204 時也是 200，避免前端拿不到 body）；失敗使用 `Code` 作為 HTTP 狀態碼（400 / 404 / 409 / 500）。
  前端以 `error.response.data.message` 顯示錯誤。
- **不外洩例外**：catch 後用 `ILogger` 記錄，回傳通用訊息，不要把 `ex.Message` 回給前端。
  要讓使用者看到的業務錯誤丟 `BusinessException`（`Services/Common/`），只有它的 `Message` 可以直接回傳。
- **點數紀錄是帳本**：`point_log` 只能經由服務新增（每筆的 `balance_after` 接續上一筆），後台不提供新增 / 修改 / 刪除；
  後台調整用 `AdminAdjustPointsAsync`，儲值補單用 `AdminCompleteRechargeAsync`
- **點數異動**：透過 `IPointLogService.ChangePointsAsync`，必須在交易內呼叫（沒有交易會丟例外），不會自己 SaveChanges。
  它會以 `sp_getapplock`（`point-user-{userId}`）鎖定該會員到交易結束。**讀取會決定能不能異動的資料之前**
  （餘額、任務是否已領獎、委託狀態…）先呼叫 `LockUsersAsync(userId, ...)`，同一會員的請求才會排隊、不會讀到舊狀態；
  多位會員一次傳入（內部依 ID 排序避免死結）。
- **金額 / 價格**：一律以資料庫為準由後端計算，不信任前端或表單傳入的總額、單價；前端可輸入的金額 / 數量要在 DTO 加 `[Range]`。
- **任務進度**：只由伺服器端觸發。一次性任務（`MissionResetTypes.IsOneTime`）每位會員只有一筆進度、只能領一次獎勵。可以被會員反覆切換的動作（例如按讚）不要用 `TriggerMissionAsync` 每次 +1，
  改用 `SyncMissionCountAsync` 依實際資料計算。任務觸發是附帶效果：在交易外呼叫時（發文、登入、按讚、購買）以 try/catch 記錄失敗，不要讓已完成的主要操作回 500。論壇互動分類 ID 用 `Constants/InteractionCategoryIds`，系統分類不可讓會員自行寫入。
- **網址**：不要寫死前後端網址。後端用 `IConfiguration.GetFrontendUrl()`（`App:FrontendUrl`），CORS 來源加在 `App:CorsOrigins`；
  前端用 `import.meta.env.VITE_API_BASE_URL` / `VITE_BASE_URL`。
- **訂單狀態**：使用 `Constants/OrderStatus.cs`（待處理、已出貨、已完成、已取消、其他），不要寫死字串。
- **圖片上傳**：先用 `Services/Common/ImageFileValidator.Validate()` 檢查（僅 jpg/png/gif/webp + 檔頭比對，單檔 20 MB）；
  刪除檔案時檔名以資料庫為準並 `Path.GetFileName()`，不可使用表單傳入的路徑。
- **請求大小 / 長度**：全站請求上限 30 MB（`Program.cs`），需要更大的端點個別加 `[RequestSizeLimit]`；前台 DTO 的字串欄位加 `[StringLength]`
  （對照資料庫欄位長度，長度常數放 `ContentLimits` / `ChatLimits` 這類類別，前端輸入框用同樣的 `maxlength`）。允許匿名寫入或會呼叫付費 API 的端點要加速率限制。會寫入檔案的會員端點寫檔前要呼叫 `UploadQuota.TryConsume`（每位會員每小時的寫入量，超過回 429）
- **檔案存放**：上傳檔一律透過 `UploadStorage`（`Services/Common/UploadStorage.cs`）寫入 / 刪除，資料夾用 `UploadFolders` 常數，
  檔名由伺服器產生（Guid）。**不要寫進 `wwwroot`**（會被提交進 git、重新部署會被覆蓋）。
  位置由 `App:UploadRoot` 設定（預設 `App_Data/uploads`），正式環境設成部署資料夾以外的絕對路徑。
  論壇內文檔（`/contents/`）只在公開中的文章指向它時提供（`ContentBodyAccess`）：改變文章狀態或內文的程式要呼叫 `ContentBodyAccess.Evict`
- **顯示使用者內容**：Razor 不要對會員 / AI 產生的內容用 `@Html.Raw`；需要保留格式時先經 DOMPurify（`~/lib/dompurify`）。
  前端 `v-html` 前一律過濾（論壇用 `utils/sanitizeHtml.ts`，聊天用 `ChatWidget.vue` 的 `toSafeHtml`）。
- **色票**（前後台共用，https://colorhunt.co/palette/131b2b2f4a635b91a3cfeae0）：light `#CFEAE0`（淺色底）、accent `#5B91A3`（點綴 / 標題列底色，白字只適合大字）、
  primary `#2F4A63`（主色）、dark `#131B2B`（文字 / 深色區塊）。變數依用途命名（`--incode-light` / `accent` / `primary` / `dark` 與深淺色），換色票只改色碼。
  後台用 `wwwroot/css/theme.css` 的 `var(--incode-*)`（`_Layout` 與登入頁在 sb-admin-2 之後載入），`sb-admin-2.css` 的 primary 系列已換色；
  前台見 `incode.Vue/CLAUDE.md`。新樣式不要再寫死色碼
- **後台訊息**：Controller 用 `TempData["SuccessMessage"] / TempData["ErrorMessage"]`，View 放 `<partial name="_TempDataAlert" />`。
- **表單**：POST 表單要有 `method="post"`，Action 加 `[ValidateAntiForgeryToken]`。
- 檔案編碼：保持原檔的 BOM / 換行格式，避免整檔 diff。
- **靜態檔**：沒有打包 / 壓縮流程，`wwwroot/css`、`wwwroot/js` 只保留原始檔（不要另放 `.min` 副本）；
  後台的前端套件（jQuery、Bootstrap、DataTables、select2、SignalR、marked、DOMPurify、Font Awesome、Nunito 字型等）
  **由 npm 管理**（`incode.MVC/package.json`，版本固定），`dotnet build` 前自動執行 `npm ci` + `npm run lib`
  （`scripts/copy-lib.mjs`）把用到的檔案複製到 `wwwroot/lib`，**`wwwroot/lib` 不提交進 git**。新增套件：`npm install --save-exact <套件>@<版本>`
  （選發布兩週以上的版本），再把要用的檔案加進 `copy-lib.mjs` 的清單；後台頁面不要再引用外部 CDN。CORS 由 `app.UseCors("VueApp")`（在 `UseRouting` 之後、`UseStaticFiles` 之前）
  統一套用到 API 與靜態檔，允許來源只在 `Program.cs` 的 `AddCors` 設定一處。

### 點數商城訂單（`Services/PointShop/OrderService.cs`）

前台 `OrderApiController` 與後台（`AdminOrderService` → `OrderService`）共用。`CreateOrderAsync` / `UpdateOrderItemsAsync` / `CancelOrderAsync`：

- 整筆在交易內（`RunInTransactionAsync`），業務失敗丟 `OrderFailure` → rollback + 回傳訊息
- 庫存用 `ExecuteUpdateAsync` 原子更新（`WHERE Stock >= 數量`），商品讀取用 `AsNoTracking`，**不要**改 tracked 實體的 `Stock` 再 SaveChanges
- 交易開始先 `IPointLogService.LockUsersAsync(userId)`，同一會員的點數異動排隊；非 SQL Server（測試用 SQLite）時略過
- 明細同商品會合併；數量必須 > 0；新加入的商品必須上架中
- 權限 / 狀態檢查由呼叫端負責：會員只能操作自己的「待處理」訂單；已取消訂單不可改回其他狀態
- 後台修改訂單狀態要和明細修改在同一個交易（`UpdateOrderItemsAsync(newStatus: …)`），**不要**在服務之外另外 `ExecuteUpdate` 狀態（會讓同時被取消的訂單復活）；
  商品庫存不能用表單數字覆蓋，後台用「調整庫存 ±」（`AdminProductService.UpdateProductAsync` 的 `stockDelta`，原子更新）

## 建置與驗證

- 需要 .NET 10 SDK（Visual Studio 2026）、**Node.js 22 以上**（建置後端時產生後台的 `wwwroot/lib`；只跑測試、環境沒有 Node 時可加 `-p:SkipNpmLib=true`）、SQL Server（`appsettings.json` 的 `ConnectionStrings:incodedatabase`，預設 LocalDB）；
  新環境用 `docs/database/schema.sql` + `seed.sql` 建立資料庫，資料表變動後用 `dotnet ef dbcontext script` 重新產生。
  **改資料表（例如新增索引）**：模型設定放 `Models/Partials/incodedatabaseContext.cs` 的 `OnModelCreatingPartial`、更新 `schema.sql`，
  並在 `docs/database/migrations/` 加一支可重複執行的腳本給已上線的資料庫（`MigrationScriptTests` 在 SQL Server 上測試）
- 機密設定（Google OAuth、ECPay、Gemini 等）放 user-secrets 或環境變數，不要提交到 repo
- **測試資料庫**：`docker compose up -d` 啟動 SQL Server 並自動建表與寫入基本資料，後端用 launch profile `https (Docker DB)`；
  `docker compose down -v` 可重建全新資料庫。註冊帳號後 `UPDATE [user] SET role_id = 1 ...` 即可登入後台
- **CI**：`.github/workflows/ci.yml`：後端 `dotnet build` + `dotnet test`，前端 `npm test` + `npm run build`。PR 合併前請確認兩個 job 都通過
- **測試**：後端 `incode.MVC.Tests/`（xUnit，SQLite 記憶體資料庫，涵蓋 `PointLogService`、`PointRechargeService`、`OrderService`、`MissionService`、`MissionProgressService`（領獎）、`EntrustMissionService`（含過期處理）、`ChatToolService`（AI 客服查詢）、Google 帳號建立、帳號安全（`AccountSecurityTests`：登入戳記、修改密碼、Email 驗證、Google 接管）、`LoginAttemptLimiter`、`ImageFileValidator`、發文驗證（`ContentValidationTests`）、後台點數調整 / 人工補單 / 檢舉處理（`AdminModerationTests`）、Origin 檢查，以及用 `WebApplicationFactory` 啟動整個網站的 API 權限測試 `ApiAuthorizationTests`（未登入 401、非管理員 403、非本人 404、停用帳號登出、Origin 檢查；`ApiFactory` 提供 `/__test/login`）；`dotnet test incode.sln`），前端 `npm test`（Vitest）。
  SQLite 不支援 `sp_getapplock`，併發行為由 `ConcurrencyTests`（`[SqlServerFact]`，需環境變數 `INCODE_TEST_SQLSERVER`，沒設定就略過；CI 的 `backend-concurrency` job 以 SQL Server service container 執行）驗證；`TestDb` 會移除模型中 SQL Server 專用的 `getdate()` 預設值。環境沒有 .NET 10 SDK 時可用 Docker 映像 `mcr.microsoft.com/dotnet/sdk:10.0` 建置 / 執行（映像沒有 Node：掛載主機的 Node 並加進 `PATH`，或加 `-p:SkipNpmLib=true`）
  （需 `--network host` 才能走主機的 proxy 與連到 Docker 資料庫）；搭配 Docker 資料庫可實際啟動後端，
  用 API（註冊 / 登入取得 Cookie）做端對端測試
- 上傳檔只放在 `App:UploadRoot`（已 gitignore）。改版前的上傳檔已從 git 移除，**新環境 / pull 之後**要先執行
  `scripts/copy-legacy-uploads.sh <UploadRoot> <備份資料夾>`（Windows 用 Git Bash）從備份（例如舊環境的 UploadRoot）複製到 `UploadRoot`，否則舊文章的圖片與內文會 404
  （git 歷史已經沒有這些檔案，見修正紀錄 39）

## 修正紀錄

（1～4 為合併成 monorepo 之前，前後端各自 repo 的 PR）

1. 點數商城訂單 API：擁有者檢查、修改訂單補扣 / 退點、數量驗證、只有「待處理」可修改 / 取消
2. 點數商城後端重構：交易一致性、原子扣庫存、點數鎖、重複商品合併、後台建單 / 修改改用 OrderService、
   修正後台修改訂單點數類型相反與可改會員、已取消訂單不可恢復、HTTP 狀態碼、圖片上傳驗證與權限、
   後台商品圖片路徑穿越刪檔、寄送資料刪除表單缺 `method="post"`
3. 前端點數商城（`incode.Vue`）：錯誤修正與重構（見 `incode.Vue/CLAUDE.md`）
4. 後端整理：
   - 資料夾與命名空間統一（見「目錄分層」），新增 `GlobalUsings.cs`；Big5 原始檔轉 UTF-8
   - 刪除未使用的類別（`StringExtensions`、命名空間錯誤的重複 `Partials/User`、`Follow`、`AddRewardRequest`、`NewOrderDTO` 等）、
     沒有對應 Action 的 View（Content 的 Create / Edit / Delete、ChatMessages/Details、ContentCategory/Index_Old）與連到它們的按鈕
   - 刪除未使用的 JS（qr、qrcode、site1、site2）、與原始檔內容相同的 `.min` 副本、`bundleconfig.json`、
     `wwwroot/lib` 中未引用的檔案（datatables 整包：版面原本的本地 fallback 路徑錯誤、從未生效）
   - 修正版面引用不存在的檔案（`site.min.js`、`jquery-easing`），登入頁改用與後台相同的 `sb-admin-2.js`
   - csproj 移除未使用的套件（Identity、EF Sqlite、SchemaCompare、Google.GenAI）與指向 repo 外部的 ECPay DLL 參考；
     移除誤加的 using（`Google.GenAI.Types`、`Microsoft.Build.*`、`NuGet.*`、`Identity.Data`）
   - `Program.cs`：移除重複的 `UseRouting` / `UseCors` / `UseStaticFiles` / `MapControllers` 與未使用的 Razor Pages，
     靜態檔 CORS 改由 `UseCors` 統一處理（原本手寫的允許來源清單少了 ngrok 網址）
   - 文件移到 repo 根目錄 `docs/`（`CONTENT_API_ONBOARDING` 由 Big5 轉 UTF-8 並改為 .md）
5. 合併前後端為 monorepo：`incode_Vue` 以 `git subtree` 併入（保留歷史），新增根目錄 `README.md`；`appsettings.json` 的 `EmailSettings` 原本誤放在 `Authentication` 底下（`EmailService` 讀取根層級），已移到根層級
6. 權限漏洞修正（全專案檢查 🔴 1～5）：
   - 刪除 `POST api/PointLogApi/add-reward`（會員可自訂點數）、`GET api/PointLogApi`、`POST api/MissionProgressApi/{id}/increment`
   - 後台 `PointLog`、`PointRecharge`、`Mission`、`MissionProgress`、`EntrustMission`、`Community` 加上管理員驗證
   - `UserApiController` 恢復 `[Authorize]`：列出全部會員 / 刪除會員限管理員；公開個人頁、統計、大頭貼上傳為 `[AllowAnonymous]`
     （註冊流程在登入前上傳大頭貼）；上傳改用 `ImageFileValidator`（單檔 5 MB、最多 5 張）；`PUT profile` 不再回傳密碼雜湊
   - `ChatHub` 需登入，只能加入自己的對話群組，客服群組限管理員，移除可冒充發送者的 `SendMessage`；
     `GetActiveSupportSessions`、`AdminReply` 限管理員；`GetHistory` 與 `ChatSessionsApiController` 檢查對話擁有者，
     `AutoTitle` 改為只通知該對話群組
   - 刪除無驗證的 `PointRechargeApi` GET / PUT / DELETE、`ContentNotificationApiController`（前後端皆未使用）、
     `EntrustMissionApi` DELETE（直接刪除不會退預扣點數）、`GET api/EntrustMissionProgressApi`；`POST api/CategoryApi` 需登入
   - `/chatHub` 未登入回 401（原本轉址到登入頁）
7. 部署設定與資料庫腳本（全專案檢查 18、19）：
   - 後端新增 `App:FrontendUrl`、`App:CorsOrigins` 設定（`Extensions/ConfigurationExtensions.cs`），Google 登入導回、
     重設密碼連結、綠界 `ClientBackURL`、AI 回覆連結、CORS 允許來源全部改讀設定；正式環境以環境變數覆寫
   - 前端寫死的 `https://localhost:7190` 全部改用 `.env` 的 `VITE_API_BASE_URL` / `VITE_BASE_URL`
   - 新增 `docs/database/`：由 EF 模型產生的 `schema.sql`、基本資料 `seed.sql`（角色、點數類型、互動分類＋範例分類與任務）與說明
8. Docker 測試資料庫：根目錄 `docker-compose.yml`（SQL Server 2022 + 自動執行 `docs/database` 腳本的 `db-init`）、
   `docker/db/init.sh`、後端 launch profile `https (Docker DB)`；`schema.sql` 補上 `SET QUOTED_IDENTIFIER ON`（sqlcmd 預設 OFF，
   條件式索引會建立失敗）。以 Docker 資料庫實測時另外修正兩個原有錯誤：新增論壇分類時 `description` 為必填（前端送 null，
   功能一直失敗）→ 改為選填；後台 `CommunityController` 從未有對應 View（必定 500）→ 刪除

9. CI（全專案檢查 20）：`.github/workflows/ci.yml` 在每個 PR 與推送到 main 時於 Linux 執行後端 `dotnet build`（Release）
   與前端 `npm install` + `npm run build`，可擋下檔名大小寫錯誤；`vite.config.js` 改為 `key.pem` / `cert.pem` 存在時才啟用 HTTPS
   （原本沒有憑證時連 `npm run build` 都會失敗）
10. 升級 .NET 10（.NET 9 為 STS，2026-11-10 結束支援）：`net10.0`、Microsoft 套件升到 10.x、CI 改用 .NET 10 SDK；
    直接參考 `System.Security.Cryptography.Pkcs` 10.x 取代 `Microsoft.Data.SqlClient` 帶入的 9.0.11（高風險漏洞 GHSA-846f-f764-76mx）。
    `Microsoft.VisualStudio.Web.CodeGeneration.Design`（VS scaffolding）帶入有低風險漏洞的 `NuGet.*` 6.12.1，已於修正紀錄 38 移除
11. 專案更名：後端 `incode2/` → `incode.MVC/`（`incode.MVC.csproj`，命名空間 `incode2.*` → `incode.MVC.*`，組件名稱 `incode.MVC.dll`）、
    前端 `incode_Vue/` → `incode.Vue/`、`incode2.sln` → `incode.sln`。`UserSecretsId` 保持不變（沿用既有的 user-secrets）。
    舊的 commit / 文件中出現的 `incode2`、`incode_Vue` 即為這兩個資料夾
12. 點數併發（全專案檢查 8、9）：`PointLogService.LockUsersAsync`（原 `OrderService` 的 `sp_getapplock`）供所有點數流程共用，
    `ChangePointsAsync` 強制在交易內並自動鎖定、餘額會計入同一交易中尚未儲存的異動；打賞先依 ID 順序鎖定雙方；
    任務領獎、選擇最佳解答、取消委託在讀取狀態前先鎖定會員；綠界付款成功改為 `CompleteRechargeAsync`：
    同一交易內以條件更新 `Status <> 'success'` 搶下訂單，影響 1 筆才加點（失敗通知也不會覆蓋已成功的訂單）。
    以同時送出 10 個請求實測：修正前打賞 10 筆全成功（餘額 100 扣 300）、任務獎勵 / 綠界加點 / 最佳解答獎勵各重複 10 次，
    修正後皆只成立一次、帳本連續
13. 聊天室 XSS 與圖片上傳（全專案檢查 10、11）：
    - 前端 `ChatWidget.vue` 顯示訊息前經 `toSafeHtml`：使用者輸入一律跳脫為純文字，AI / 客服 / 系統訊息以 DOMPurify 過濾
    - **後台客服頁面 `Views/ChatMessages/Index.cshtml` 原本以 `@Html.Raw` 顯示會員訊息**（會員可在管理員的後台執行腳本）：
      改為輸出到 `data-body` 後以 DOMPurify 過濾再顯示，SignalR 即時訊息（`appendMessage`）也一樣；
      DOMPurify 放在 `wwwroot/lib/dompurify/`（現由 npm 管理，見修正紀錄 41）
    - `UploadImage` 改用 `ImageFileValidator`（單檔 10 MB）與 Guid 檔名，不再使用原始檔名；圖片附帶文字存入前 HTML 編碼
14. CSRF 與登入次數限制（全專案檢查 12、15）：
    - `Extensions/OriginCheckExtensions.cs`（`app.UseApiOriginCheck`）：`/api` 的寫入請求與 `/chatHub` 只接受自己與 CORS 允許來源的
      `Origin`（沒有 Origin 時看 `Referer`，都沒有視為非瀏覽器請求放行）；綠界回呼列為例外。會員 Cookie 維持 `SameSite=None`
      （前後端可能不同網域），CSRF 由 Origin 檢查負責。實測修正前，其他網站的頁面能以會員身分上傳聊天圖片
    - `Extensions/RateLimitExtensions.cs`：依 IP 限制登入 / 註冊（每分鐘 20 次）、忘記密碼 / 重設密碼（每 15 分鐘 5 次），超過回 429
    - `Services/Users/LoginAttemptLimiter.cs`：同一帳號 15 分鐘內失敗 5 次即暫停登入 15 分鐘（會員 API 回 429，後台顯示訊息），
      記憶體計數，重啟清除
15. 前端效能與 401 處理（全專案檢查 22 的一部分）：
    - Vuetify 改用 `vite-plugin-vuetify` 只打包用到的元件（原本 `import * as components`）；移除完全沒用到的 `bootstrap-vue-next`
    - 路由除了首頁之外全部改為 `() => import()` 延遲載入
    - Vuetify 圖示由 `@mdi/font`（CSS 418 KB + 字型 403 KB）改為 SVG，只打包用到的圖示（`src/plugins/vuetifyIcons.js`，新圖示要登記）
    - logo `okapi.svg`（1.8 MB 的點陣描圖 SVG，每頁導覽列都會載入）改為 18 KB 的 WebP，favicon 改為 64px PNG
    - 首頁載入的主程式 JS 1,199 KB → 578 KB、CSS 1,687 KB → 1,049 KB
    - `src/api/authInterceptor.js`：全域 axios、`apiClient`、`pointClient` 共用 401 處理。原本 `apiClient` 只印 console、`pointClient` 沒處理，
      登入逾時後畫面仍顯示已登入。已登入狀態收到 401 → 清除 Pinia 狀態、提示並導向登入頁（登入後回原頁）；
      未登入時 `apiClient` / `pointClient` 交給呼叫端（論壇頁訪客的背景查詢會 401，不能把訪客踢去登入頁）
16. 論壇互動、儲值金額、道具（全專案檢查 13、16、17）：
    - `POST api/ContentInteractionApi` 只接受會員可設定的分類（`Constants/InteractionCategoryIds.MemberToggleable`：按讚、隱藏、收藏、檢舉），
      其他（最佳解答、打賞、不存在的分類）回 400；內容不存在回 404，不再回傳例外訊息
    - 刪除 `DELETE api/ContentInteractionApi/{contentId}/{userId}/{categoryId}`：沒有登入檢查且 userId 由網址指定，
      任何人都能刪除別人的互動（含最佳解答紀錄）；前端沒有使用
    - 按讚任務改用 `IMissionService.SyncMissionCountAsync`：進度 = 本週期內目前仍按讚中的不同內容數（不含自己的內容），只增不減。
      原本每按一次 +1，對同一篇反覆取消 / 重按 5 次就能完成任務；任務進度已領獎（`rewarded`）時不再被改回 `completed`
    - 儲值 `PointRechargeDTO` 不再繼承實體，`CashAmount` 限 10～50,000 元（原本 0、負數都能建立訂單，3 億元時點數溢位成負數）；前端同步檢查
    - 刪除 `POST api/Inventory/add`（測試用，會員可替自己加任意道具與數量，前端沒有使用）
17. 前端呼叫不存在的端點（全專案檢查 23）：
    - 儲值完成頁 `RechargeResult.vue` 原本沒有查詢訂單（API 呼叫被註解掉），**一律顯示「儲值成功」**（付款失敗也一樣）。
      後端新增 `GET api/PointRechargeApi/order/{orderNo}`（只能查自己的訂單，否則 404）；`Recharge.vue` 送出前把訂單編號存到
      sessionStorage（綠界導回時不帶訂單編號，`utils/rechargeOrder.js`），結果頁輪詢約 20 秒，依 success / failed / 尚未收到通知分別顯示
    - `taskStore.claimTask` 刪除委託任務分支（呼叫不存在的 `EntrustMissionApi/{id}/entrustMissionClaim`）。委託任務沒有「接取」：
      列表與詳細抽屜本來就只導向討論區，會員回覆後由委託人選最佳解答；`claimTask` 只處理平台任務
18. 委託任務取消（全專案檢查 14）：新增 `POST api/EntrustMissionApi/{id}/cancel`（原本 `CancelEntrustMissionAsync` 已存在但沒有 API）。
    - 只有自己發起（否則 404）、徵求中、且討論串中**還沒有其他會員回覆**的委託可以取消（避免拿到解答後取消、拿回賞金）；
      自己的補充回覆不影響。已取消 / 已結案 / 已有回覆回 409
    - 狀態改為 `cancelled` 並以 `IPointReserveService.ReleaseAsync` 退回預扣點數（同一交易、鎖定委託人）；
      `ReleaseAsync` 改為回傳退點結果（原本忽略失敗）；例外不再回傳 `ex.Message`
    - 前端「我的任務」（`MyTask.vue`）：自己發起且徵求中的委託顯示「取消委託」，已取消的委託列在「已完結」並在歷程顯示退款
19. 前端套件（全專案檢查 24）：
    - Tiptap 2.27 → 3.33（修正 `mergeAttributes()` 原型污染 GHSA-cp6q-959q-f8rh），`npm audit` 0 個漏洞。
      `@tiptap/extension-underline` 移除（StarterKit 3 已內含），新增 `@tiptap/pm`；`TiptapEditor.vue` 的 ProseMirror 改從
      `@tiptap/pm/state` 匯入；StarterKit 3 新增的 Link、TrailingNode 關閉，產生的 HTML 與升級前相同
      （以同一組瀏覽器操作實測升級前後 13 個步驟的輸出完全一致）
    - 前端提交 `package-lock.json`（原本被 `.gitignore` 排除），CI 改用 `npm ci`
20. 發文登入檢查與錯誤訊息外洩（低優先清單）：
    - `POST api/ContentApi` 恢復 `[Authorize]`：原本未登入發文以 UserId 0 寫入而 500，回應中是完整的 `DbUpdateException`；現在回 401
    - 不再把例外細節回給前端（論壇分類、註冊、打賞、聊天 7 處、AI 命名、任務領獎、建立委託）：改為 `ILogger` 記錄 + 通用訊息。
      `GeminiService` 原本把錯誤（含「API Key 未設定」、API 回應內容、連線例外）當成 AI 回覆存進聊天紀錄並顯示給會員，
      改為固定回覆「AI 客服暫時無法回覆…」
    - 新增 `Services/Common/BusinessException`：給使用者看的業務錯誤（例如打賞「點數不足」）丟這個，Controller 才回傳 `Message`；
      其他例外一律回通用訊息
21. 上傳檔案移出網站目錄（全專案檢查 21 的一部分）：新增 `UploadStorage`，論壇圖片、大頭貼、論壇內文 HTML、聊天圖片、
    後台商品圖片改存到 `App:UploadRoot`（預設 `App_Data/uploads`，已 gitignore；正式環境以 `App__UploadRoot` 設成部署資料夾外的絕對路徑）。
    `Program.cs` 以第二個 `UseStaticFiles` 把該資料夾掛在網站根目錄，**網址與資料庫內容都不變**；改版前留在 `wwwroot` 的檔案仍由
    wwwroot 提供，刪除（商品換圖、後台刪圖）時兩處都會找
22. 一次性任務可每天重複領獎：`reset_type` 為 `once` / `none`（例如「首次兌換」）的任務，週期起點原本是「今天」，
    每天會建立新的進度、可以每天再領一次獎勵（實測隔天再兌換，50 點發了第 2 次）。
    - 一次性任務改用固定週期起點 `MissionResetTypes.OneTimeCycleStart`（`Constants/MissionResetTypes.cs`），每位會員只有一筆進度
    - 改版前的舊資料可能已有多筆：查詢進度時一次性任務不看週期起點（優先取已領獎的那筆）；領獎時任何一筆領過就拒絕，
      「我的任務」也不再顯示可領
23. 委託與任務的小問題（低優先清單）：
    - 建立委託（`CreateEntrustMissionAsync`）只能掛在自己的主題文章：別人的文章 404、回覆 400、同一篇已有委託 409。
      原本可以把委託掛在別人的文章上並扣自己的點數；`POST api/EntrustMissionApi` 失敗時改以 `Code` 作為 HTTP 狀態碼（原本 409 變 500）
    - 後台 `EntrustMission/Edit` 只能改標題、詳情、類別、截止日期、緊急；狀態、賞金、最佳解答、關聯內容、啟用不能再直接改
      （原本改成「已取消」不會退點）。新增「取消委託並退款」（`POST EntrustMission/Cancel/{id}` → `CancelEntrustMissionByAdminAsync`，
      不限發起人、已有回覆也可取消）；徵求中的委託不能直接刪除
    - 任務大廳（`MissionList.vue`）改為等後端回應才顯示「領取成功」，失敗只顯示失敗訊息（原本兩個提示都會跳出）；領取中按鈕停用
    - 論壇編輯器工具列的粗體 / 斜體 / 底線「啟用中」狀態可以正常顯示（模板原本寫成 `editor?.value?.isActive`）
24. 重設密碼與論壇內容 sandbox（低優先清單）：
    - `ResetPasswordAsync`：沒有申請過重設（`ResetToken` / 期限為 null）一律失敗，token 以固定時間比對；新密碼與註冊同規則
      （`PasswordRules`，6～100 碼，DTO 與 Service 都檢查；原本 5 碼也能重設成功）；重設成功後解除登入失敗暫停
    - 重設 token 改為 32 bytes 密碼學亂數；信件連結的 email / token 做 URL 編碼並 HTML 編碼；`ForgotPasswordRequest` 檢查 email 格式
    - 寄信失敗（SMTP）改為記錄 log 並回通用訊息（原本回傳完整的 `SmtpException`）
    - `HtmlIframe.vue`：原本傳入 `allow-scripts` 時會直接移除 sandbox（論壇內文等於沒有 sandbox，漏網的腳本可以存取整個網站）。
      改為一律保留 `sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"`、不允許腳本；
      內容在顯示前已經過 DOMPurify（會移除 script / iframe），所以原本的 `allow-scripts` 沒有實際用途
25. 儲值方案點數：`Recharge.vue` 的方案原本寫「1000 點 + 贈 50」等，但後端一律以金額 × 10 給點（95 元 = 950 點）。
    前端改為依後端規則由金額計算點數，方案價格改為整數（50 元 = 500、100 元 = 1000、300 元 = 3000），移除不存在的贈點顯示
26. 前端重複的 Bootstrap CSS（全專案檢查 22 的一部分）：`main.js` 原本在 Material Kit（內含自己編譯的 Bootstrap 5.2）之外又載入一整份
    Bootstrap 5.3 CSS。移除後主 CSS 1,049 KB → 876 KB；5.3 才有、專案有用到的 22 個工具類別（`bg-*-subtle`、`fw-semibold`、`rounded-4`、
    `object-fit-cover` 等）收進 `src/assets/css/bootstrap53-utilities.css`。以改前 / 改後兩份建置、12 個頁面與表單驗證狀態截圖逐像素比對，
    結果完全一致（一開始 `rounded-4` 寫死 1rem 差了 4px：Material Kit 的 `:root` 把 `--bs-border-radius-xl` 設成 .75rem，改為引用變數後一致）。
    Bootstrap JS（offcanvas 等 `data-bs-*`）與 `bootstrap-icons` 仍使用
27. 後端分層（全專案檢查 25）：前台 API Controller 與 `ChatHub` 全部改為只呼叫服務，不再使用 `incodedatabaseContext`
    （後台 MVC 的 15 個 CRUD 頁面維持原樣，後來已逐模組改走服務層）。
    - 新增 `ChatService`（聊天：對話擁有者判斷、取得 / 建立對話、訊息存檔、客服列表、歷史、命名、刪除）、`CategoryService`（分類與統計）、
      `PointRechargeService`（儲值訂單建立、失敗標記、會員查詢；金額換點數的比率 `PointsPerCash` 只定義在這裡）
    - 補強既有服務：`UserService`（管理員列表、依暱稱查詢、更新個人資料、刪除）、`FollowService`（粉絲 / 追蹤名單、追蹤結果 `FollowResult`）、
      `OrderService`（`GetOwnOrderAsync` 等擁有者查詢）；`NotificationController`、`StatusController`、`EntrustMissionApiController` 改用原本
      寫好卻沒人使用的服務
    - 行為變動：他人對話上傳圖片原本因空值例外回 500（回應帶出 `NullReferenceException`）→ 401；追蹤不存在的會員 500 → 404；
      標記別人的通知 403 → 404（與「非本人一律 404」一致）；`GET api/EntrustMissionApi/{id}` 不再回傳已下架的委託
    - 刪除 `EntrustMissionProgressApiController` 與 `IEntrustMissionProgressService`、`EntrustMissionProgressDTO`：服務從來沒有實作也沒有註冊，
      API 一律 500，前端沒有使用
    - 驗證：聊天 25 項、其餘前台 API 52 項（User / Follow / Notification / Status / Category / 儲值含綠界回呼 / 委託）在 main 與分支各跑一次，
      結果相同（上述行為變動除外）；併發 18、互動 16、委託取消 17、後台委託 14、例外訊息 8、權限與訂單 35 項回歸測試通過；
      SignalR `JoinSessionGroup` 以 Hub 連線實測
28. 停用帳號與 AI 命名（低優先清單）：
    - 管理員停用會員：原本 `DELETE api/User/{id}` 因外鍵（註冊就有任務進度等資料）一律 500，已移除；改為 `POST api/User/{id}/deactivate`
      與 `/activate`（不能停用自己、找不到 404），只改 `IsActive`，資料保留。停用後無法登入（原有檢查），
      **已登入的人也會立刻被登出**：`Extensions/MemberCookieValidator` 在會員 Cookie 驗證時檢查帳號是否仍啟用（查無會員視為無效），
      結果快取 60 秒，`UserService.SetActiveAsync` / `UpdateUserAsync`（後台會員編輯）會清除快取，直接改資料庫最慢 60 秒後生效。
      原本停用只擋登入，已登入的 Cookie 效期 7 天且自動延長，停用形同無效
    - `ChatSessionsApi/AutoTitle`：Gemini 無法回覆時不再把「AI 客服暫時無法回覆…」存成對話標題，改回 503、標題不變
29. 舊上傳檔移出 git（全專案檢查 21 的其餘部分）：
    - `wwwroot/img/fromApi|chat|user|product`、`wwwroot/contents` 共 276 個會員上傳的檔案（約 90 MB）從 git 移除，並加進 `.gitignore`；
      `img/product/NoImage.png` 是商品預設圖（前端 `pointShopUtils.js`、後台 `ProductController` 會用到），保留在 repo
    - `scripts/copy-legacy-uploads.sh [UploadRoot] [來源]`：把這些檔案複製到 `UploadRoot`（網址不變），預設從 git 歷史（commit `a1199c9`）
      取出，也可以指定備份資料夾；已存在的檔案不覆蓋，可重複執行。**每個環境都要先執行一次**，否則 pull 後舊文章圖片與內文會 404
    - 實測：腳本還原的 277 個檔案（含 `NoImage.png`）與 git 內容逐檔相同；以還原的資料夾當 `UploadRoot` 啟動後端，
      277 個舊網址全部回 200 且內容一致（含中文與空白檔名）
    - 2026-11-18 已改寫 git 歷史（見修正紀錄 39）：預設來源 `git:a1199c9` 已移除，腳本只能從備份資料夾還原
    - 後台商品列表的預設圖寫成小寫 `noimage.png`，實際檔名是 `NoImage.png`（Linux 大小寫敏感會 404），已修正
30. 第二次全專案檢查 26～28（三項都先寫測試重現，修正後通過）：
    - **26 上傳檔案的儲存型 XSS**：`Extensions/UploadSecurityHeadersExtensions.cs`（`app.UseUploadSecurityHeaders()`，在 `UseStaticFiles` 之前）
      對 `/contents`、`/img/fromApi|chat|user|product`（`UploadFolders`）的回應加上 `Content-Security-Policy: sandbox` 與
      `X-Content-Type-Options: nosniff`：直接開啟會員上傳的內文 HTML 時，瀏覽器放在獨立來源（`null`）並禁止腳本。依網址判斷，
      `UploadRoot` 與還沒搬檔的 wwwroot 舊檔都涵蓋；前端以 fetch 讀內文、以 `<img>` 顯示圖片，不受影響。
      實測：含 `<script>` 的內文檔直接開啟，修正前以 `text/html` 原樣提供、沒有任何標頭；修正後腳本不執行、頁面來源為 `null`
    - **27 後台首頁暱稱注入**：`Views/Home/Index.cshtml` 序列化進 `<script>` 的資料改用 `StringEscapeHandling.EscapeHtml`
      （`<` `>` `&` 引號轉成 `\u003c` 等），屬性名稱不變。測試：暱稱含 `</script><script>…` 的會員，修正前原樣出現在管理員首頁的 HTML 中
    - **28 並行取消 / 修改訂單**：`OrderService.CancelOrderAsync` / `UpdateOrderItemsAsync` 先只查出訂單的會員，
      **取得點數鎖之後才在交易內讀取訂單**、判斷狀態並計算差額；新增 `requiredStatus` 參數，會員 API 傳入「待處理」由服務在鎖內判斷
      （避免檢查後才被管理員出貨仍被取消）。以 SQL Server 實測修正前：同一筆訂單同時取消 10 次全部成功（退點 10 次），
      同時把數量 1 改成 2 共 10 次多扣 270 點；修正後只成立一次。`ConcurrencyTests` 新增 3 項
31. 第二次全專案檢查 29～31（都先寫測試重現）：
    - **29 打賞洩漏 Email**：`PointLogService.TipAsync` 的點數紀錄副標改用暱稱（原本「給 / 來自 {對方 Email}」）。
      **已上線的資料庫要執行一次** `docs/database/migrations/2026-11-12-tip-log-remove-email.sql`（把舊紀錄換成暱稱，可重複執行；
      `MigrationScriptTests` 在 CI 的 SQL Server 上執行這支腳本）
    - **30「我的收藏」用錯分類**：`GetMyBookmarkedContents` 原本以分類 2（隱藏）查詢，改用 `InteractionCategoryIds.Bookmark`；
      我的按讚、`ContentService` 排除隱藏文章也改用常數
    - **31 互動紀錄可匿名查詢**：`GET api/ContentInteractionApi` 只能查自己的互動（`userId` 為本人）、公開的分類（最佳解答，
      前端詳情頁的備援查詢會用到）或由管理員查詢，其餘 403；`GET api/ContentInteractionApi/content/{id}` 限管理員（前端沒有使用）
32. 第二次全專案檢查 33、34、37、38（都先寫測試重現）：
    - **37 綠界測試金鑰**：`appsettings.json` 的 ECPay 設定改為空字串，公開測試帳號只放 `appsettings.Development.json`；
      非 Development 環境使用測試商店（`3002607`）時拒絕啟動（`EcpayService.CheckSettings`），展示環境需明確設 `ECPay__AllowTestMerchant=true`；
      回呼的 `SimulatePaid=1`（綠界後台模擬付款）只在測試商店接受，正式商店回 `1|OK` 但不加點。
      **正式環境要以環境變數設定** `ECPay__MerchantID`、`ECPay__HashKey`、`ECPay__HashIV`、`ECPay__ReturnUrl`
    - **38 分頁參數**：`Services/Common/Paging.Normalize`（page 最小 1、pageSize ≤ 0 用預設值、最大 100），`ContentService` 的 4 個分頁查詢使用。
      修正前 SQL Server 上 `page=0` / `pageSize=0` 會 500（`SqlServerPagingTests` 在 CI 重現），`pageSize=1000000` 一次撈全部；
      前端新增主題時選擇主題原本以 `pageSize=9999` 取全部，改為每頁 100 逐頁取
    - **34 聊天速率限制**：`RateLimitPolicies.AiChat`（每位會員每分鐘 10 次，未登入依 IP），套用在 `SendMessage`、`UploadImage`、`AutoTitle`；
      前端收到 429 顯示「訊息送出太頻繁」
    - **33 請求大小與長度**：全站請求上限 500 MB → 30 MB（論壇多圖上傳 100 MB）；文章標題 200 字、內文 500 萬字元（`ContentLimits`，
      編輯器上傳失敗時會內嵌 base64 圖片，不能太小）、聊天訊息 2000 字（`ChatLimits`），超過回 400（原本標題過長在 SQL Server 會 500）；
      匿名可用的大頭貼上傳加上 `RateLimitPolicies.Upload`（每 10 分鐘 10 次）；前端標題 / 聊天輸入框加 `maxlength`

33. 第二次全專案檢查 32、35、36、39（32、35、36 先寫測試重現）：
    - **35 Google 登入同名**：`UserService.CreateGoogleUserAsync` 的 username 已被使用（同名、都沒有名稱、或與一般會員同名）時改用
      「名稱_2」「名稱_3」…（超過欄位長度 150 時截短），同時建立撞名時重試。修正前第二位同名的使用者建立帳號失敗（唯一索引）→ 500
    - **32 AI 客服查詢**：新增 `Services/Chat/ChatToolService`：商品（上架中，比對名稱 / 說明 / 類型 / 系列，不提供庫存數量）、
      文章（公開的主題文章，比對標題）、點數（**登入者本人**的餘額與最近 5 筆紀錄）改為查資料庫，原本是寫死的假資料（餘額一律 1500）。
      工具呼叫改由 `ChatToolService.ParseToolCall` 解析，AI 回覆沒有「|」或工具名稱不符時當成一般回覆（原本 `Split('|')[1]` 會 500）
    - **36 委託過期**：`EntrustMissionService.ExpireOverdueMissionsAsync`，由背景服務 `EntrustMissionExpiryWorker` 每小時執行
      （`App:EntrustExpiryIntervalMinutes`，0 = 停用）。徵求中、已過截止日期的委託：討論串沒有其他會員回覆 → 立即結案；
      有回覆 → 截止後再等 7 天（`ExpiryGracePeriod`，期間委託人仍可選最佳解答）。結案時狀態改為 **`expired`** 並退還預扣點數
      （點數紀錄「委託過期退款」），同樣鎖定委託人後在交易內重新讀取，與同時選最佳解答只會成立一個（`ConcurrencyTests`）。
      **沒有截止日期的委託不會過期**。過期的委託可以重新在同一篇文章建立委託；「我的任務」列在「已完結」並顯示「已過期」
    - **39 前端測試套件**：vitest 3 → 5.1（`npm audit` 0 個漏洞，需 Node 22.12 以上）。`authInterceptor.test.js` 改為在 `afterEach`
      執行計時器重置去重旗標（vitest 5 重複呼叫 `useFakeTimers` 會丟棄尚未執行的計時器）

34. 第二次全專案檢查 40～44 中不需要改資料表的項目（都先寫測試重現，`LowPriorityFixesTests`、`SqlServerLowPriorityTests`）：
    - **40 帳號**：Google 帳號用密碼登入回 400「此帳號使用 Google 登入」（原本 BCrypt 驗證 `GOOGLE_AUTH` 丟例外 → 500；
      `PasswordService.Verify` 遇到非 BCrypt 值也回 false）。後台 Cookie 加上 `MemberCookieValidator.ValidateAdminAsync`：
      帳號停用或不再是管理員時下一個請求就登出（導向後台登入頁）。Google 登入改寫入暫存 Cookie `AuthSchemes.External`
      （`Incode.External`，5 分鐘），`GoogleResponse` 讀出 Email 後清除：原本寫入預設方案，有後台 Cookie 時會覆蓋後台登入
    - **41 發文**：分類統計只算公開中的文章（原本排除的是不存在的狀態 3）；已刪除的文章不能編輯（404）；
      「發文 + 委託」（`ContentEntrustMissionService`）在同一個交易，委託失敗（例如點數不足）時文章 rollback 並刪除內文檔
      （`EntrustMissionService.CreateEntrustMissionAsync` 在已有交易時加入該交易）；委託標題 / 詳情 HTML 編碼後才接進內文
    - **43 後台**：`Account/Logout` 加防偽 token；會員列表的登入紀錄改為一次查詢（`GetRecentLoginLogsForAllUsersAsync`，原本每位會員各查一次）；
      編輯會員時 Email / 暱稱與其他會員重複顯示錯誤（原本撞唯一索引 500）
    - **44 其他**：`GET api/User/{id}/stats` 的 `points` 只回給本人（其他人為 null，個人頁卡片不顯示；前端原本讀錯欄位，一律顯示 0）；
      大頭貼網址只接受站內上傳的 `/img/user/{檔名}`、Google 預設圖或原本的值（`AvatarUrls`），註冊與修改個人資料都檢查；
      道具使用改為條件更新原子扣減（同時使用 10 次、數量 3 → 只成功 3 次）；`SelectBestAnswerAsync` 失敗時記錄 log
    - 測試：`ApiFactory.LoginAsync(admin: true)` 會把該會員設為管理員（後台 Cookie 每個請求都會檢查角色）

35. 第二次全專案檢查 42（論壇互動 / 追蹤重複寫入，都先寫測試重現）：
    - `content_interaction` 新增唯一索引 `UX_content_interaction_content_user_category`（content_id, user_id, category_id），
      定義在 `Models/Partials/incodedatabaseContext.cs` 的 `OnModelCreatingPartial`（重新產生模型不會覆蓋），`schema.sql` 已更新。
      **已上線的資料庫要執行一次** `docs/database/migrations/2026-11-17-content-interaction-unique.sql`：先刪除重複的互動
      （同一會員對同一內容的同一種互動保留 ID 最小的一筆，會印出刪除筆數），再建立索引；可重複執行（`MigrationScriptTests`）
    - 互動切換（`AddOrUpdateInteraction`）連點兩下：第二個新增撞到唯一索引時視為已新增，回傳資料庫目前的狀態（200）；
      同時取消也不會 500。判斷唯一索引衝突用 `Services/Common/DbErrors.IsUniqueViolation`
    - `follow` 原本就有主鍵（follower_id + followee_id），清單上「沒有唯一索引」有誤；但同時追蹤時第二個請求撞主鍵 → 500，
      改為回「已經追蹤過了」（與原本重複追蹤相同，400）；同時取消追蹤回「尚未追蹤」
    - 修正前在 SQL Server 同時送出 10 個請求：互動會寫入多筆、追蹤有 9 個 500；修正後只有一筆、沒有 500（`SqlServerInteractionUniqueTests`）

36. 第二次全專案檢查 40（帳號，都先寫測試重現，`AccountSecurityTests`）：
    - **登入戳記**：`[user]` 新增 `security_stamp`，登入時寫進 Cookie（`AuthSchemes.SecurityStampClaim`，會員與後台都有），
      `MemberCookieValidator` 比對不符就登出。**重設密碼**（原本舊的登入 Cookie 仍然有效）、**修改密碼**、Google 接管時換新。
      戳記從未換過（NULL）的帳號，改版前沒有戳記的 Cookie 仍有效，上線不會把所有人登出
    - **修改密碼**：`POST api/AuthApi/change-password`（會員 Cookie、需目前的密碼、與登入共用失敗次數限制）；成功後其他裝置登出，
      目前的裝置重新簽發 Cookie（保留「記住我」）。Google 帳號不能修改，「忘記密碼」也不再替 Google 帳號產生重設連結（改寄提醒信，API 回應不變）。
      前端：會員中心卡片的「修改密碼」按鈕（`components/users/ChangePasswordDialog.vue`，Google 帳號不顯示）
    - **Email 驗證**：新增 `email_verified`、`email_verify_token(_expiry)`。註冊後寄驗證信（不擋登入，24 小時有效；寄信失敗只記 log），
      `POST api/AuthApi/verify-email`（前端 `/verify-email` 頁）、`POST api/AuthApi/resend-verification`（會員中心未驗證提示的「重寄驗證信」）；
      重設密碼成功也視為已驗證。`GET api/User/profile` 看自己時回傳 `emailVerified`、`isGoogleAccount`
    - **Google 登入接管**（`AuthService.GetOrCreateGoogleUserAsync`）：同一個 Email 已有「密碼註冊、尚未驗證」的帳號時，
      清除密碼（之後只能用 Google 登入）、換新登入戳記（登出所有裝置）、標記為已驗證並記錄 log；已驗證的密碼帳號維持兩種登入方式。
      避免先用別人的 Email 註冊、等對方用 Google 登入後共用帳號
    - **已上線的資料庫要執行一次** `docs/database/migrations/2026-11-17-user-email-verify-security-stamp.sql`（新增 4 個欄位，可重複執行）：
      **既有的密碼會員一律為未驗證**（之後被同 Email 的 Google 登入會被接管，想保留密碼登入的人從會員中心重寄驗證信），既有 Google 帳號標記為已驗證
    - 測試：`ApiFactory` 以 `RecordingEmailService` 取代寄信；`CreateAnonymousClient(ownIp: true)` 讓用戶端有自己的來源 IP（依 IP 的速率限制不共用額度）

37. 第二次全專案檢查 41（發文驗證，都先寫測試重現，`ContentValidationTests`）：
    - `ContentService.CreateContent` 寫入前檢查（`POST api/ContentApi` 與「發文 + 委託」共用），不合法回 400（`BusinessException`）：
      類型只能是 1～4（`Constants/ContentTypes`）；主題不能有父文章、必須有存在且未停用的分類（`ContentCategoryStatus.Disabled` = 3）；
      回覆類必須有父文章，父文章與所屬主題都存在且未刪除，父文章類型依前端用法限制（`ContentTypes.AllowedParentTypes`：
      回文 → 主題、留言 → 回文或主題（簡易留言）、留言回覆 → 留言）；回覆的分類一律沿用父文章。
      修正前：類型 0 / 5、沒有分類的主題、掛在已刪除文章或主題下的回覆都能建立，不存在的父文章撞外鍵 → 500
    - 關鍵字搜尋只比對標題（內文存成檔案，資料庫沒有內文；移除永遠不成立的內文比對）。
      **注意**：前端導覽列的搜尋框沒有接到任何功能（`forumStore.setSearchKeyword` 沒有被呼叫），目前前台沒有搜尋入口（修正紀錄 38 先註解，修正紀錄 70 已接上）
38. 部分修正項目的收尾：
    - **27 暱稱規則**（`Services/Users/UsernameRules`）：2～30 字（以字計算，emoji 算一字），不可前後空白、不可包含 `<` `>`、控制字元與看不見的格式字元
      （換行、零寬空白、文字方向控制等）。註冊、修改個人資料（`PUT api/User/profile`，400）、後台會員新增 / 編輯都檢查；
      **只檢查新設定的暱稱**，改版前不符合規則的暱稱沒改就不擋其他欄位的修改。Google 顯示名稱與註冊時由 Email 前綴產生的暱稱
      會移除禁用字元並截短到 30 字（原本 150）。前端與後台的暱稱輸入框 `maxlength="30"`。測試 `UsernameRulesTests`
    - **導覽列搜尋框**（`NavbarDefault.vue`）先註解，保留同寬的空白區塊讓版面不變；接上搜尋功能後再恢復（修正紀錄 70 已接上）
    - **22 論壇頁 JS**：Tiptap 編輯器改為開啟發文 / 回覆編輯器時才載入（`components/contents/lazyTiptapEditor.js`，`defineAsyncComponent`），
      論壇頁 JS 615 KB → 153 KB，編輯器另成 463 KB 的 chunk。以瀏覽器實測：進入論壇不下載編輯器，按「發佈新主題」後載入並可輸入
    - **移除 `Microsoft.VisualStudio.Web.CodeGeneration.Design`**：`dotnet list package --vulnerable` 已無漏洞。
      之後要用 Visual Studio「新增 Controller / View」自動產生時，VS 會提示安裝。原本經由它間接引用的 Newtonsoft.Json 不再存在：
      後台首頁的圖表資料改用 `System.Text.Json`（預設編碼器同樣把 `<` `>` 等轉成 `\u003c`，`AdminViewXssTests` 通過）
39. **改寫 git 歷史**（2026-11-18，強制推送 main）：以 `git filter-repo` 從整個歷史刪除會員上傳檔
    （`incode2/` 與 `incode.MVC/` 的 `wwwroot/img/fromApi|chat|user|product`、`wwwroot/contents`，保留 `img/product/NoImage.png`），
    `.git` 115 MB → 32 MB。1555 個 commit 全部保留（只動到上傳檔的 55 個變成空 commit），作者、時間、訊息與合併結構不變，
    main 最新的檔案內容與改寫前完全相同。
    - **所有 commit 的 SHA 都變了**：舊的 clone 不能再 pull，要重新 clone；文件中的 `edfd961` → `dd7e8d8`、`a1199c9` → `97630cd`（已沒有上傳檔）
    - 舊上傳檔只剩各環境的 `UploadRoot`（改寫前確認所有環境都已執行過搬檔腳本）；`scripts/copy-legacy-uploads.sh` 改為必須指定備份資料夾
    - GitHub 上已合併 PR 的 `refs/pull/*` 仍保留舊 commit（clone 不會下載）；舊分支 `claude/intelligent-lovelace-k9v90l` 需要在 GitHub 手動刪除，
      否則一般 clone（抓所有分支）仍會下載舊歷史
40. 第二次全專案檢查 43 的其餘項目（後台，都先寫測試重現，`AdminModerationTests`；併發在 `SqlServerLowPriorityTests`）：
    - **點數紀錄 / 儲值單改為唯讀**：刪除後台 `PointLog`、`PointRecharge` 的 Create / Edit / Delete（Action 與 View）。
      修正前在 main 上重現：後台可以新增一筆手填餘額 999999 的點數紀錄（帳本斷掉）、把儲值單改成 success 但會員沒有加點
    - **手動調整點數**（`PointLog/Adjust`，點數紀錄頁與每列的按鈕）：`IPointLogService.AdminAdjustPointsAsync` 在交易內走 `ChangePointsAsync`
      （類型「系統調整」、`source_type = system`），餘額由系統接續計算、不能扣到負數，單次 ±100,000 點，原因必填（最多 100 字，
      顯示在會員點數紀錄的副標），管理員與原因記在 log。同時 10 筆調整，帳本仍連續
    - **儲值人工補單**（儲值紀錄頁「待付款 / 失敗」那幾列）：`AdminCompleteRechargeAsync` 與綠界回呼共用 `CompleteRechargeAsync`
      （條件更新搶下訂單才加點），需填綠界交易編號或補單備註（寫入 `payment_trade_no`）。已成功 / 已取消的不能補；
      補單與綠界通知同時進來只加一次點
    - **檢舉清單**（後台「討論區 → 檢舉清單」，`ContentReportController` + `ContentReportService`）：列出待處理的檢舉
      （內容、類型、所屬主題、作者、檢舉數、最近檢舉時間），可以**駁回**（內容維持公開）或**下架**（`content.is_active = 3` 官方移除，
      常數 `Constants/ContentStatus`）；已下架的內容可以**恢復上架**（只限官方移除，會員自己刪除的不行）。每次處理寫一筆
      `content_report_review`（管理員、動作、備註、時間），**最後一次處理之後的檢舉才算待處理**；頁面下方列出最近 50 筆處理紀錄。
      下架 / 恢復以條件更新判斷狀態，同時操作只會成立一次
    - **已上線的資料庫要執行一次** `docs/database/migrations/2026-11-18-content-report-review.sql`（新增 `content_report_review`，可重複執行）；
      資料表設定在 `Models/Partials/ContentReportReview.cs` 與 `OnModelCreatingPartial`，`schema.sql` 已更新。既有的檢舉執行後全部列為待處理
41. 後台前端套件改由 npm 管理：
    - `incode.MVC/package.json`（版本固定，`package-lock.json` 提交）取代 `libman.json` 與外部 CDN；`incode.MVC.csproj` 的 `NpmLib` target
      在建置前執行 `npm ci` + `npm run lib`（`scripts/copy-lib.mjs`，複製清單外的檔案不會進 `wwwroot/lib`），套件與腳本沒變動時略過；
      `wwwroot/lib` 加進 `.gitignore`，第一次建置時產生的檔案也會進 publish 與靜態檔清單（以全新 clone `dotnet publish` 驗證）
    - 原本從 CDN 載入的 DataTables 1.13.7（+ FixedHeader、中文語系檔）、select2 4.1.0-rc.0、SignalR 7.0.5、marked（未指定版本）、
      Google Fonts（Nunito，登入頁）全部改為本機檔案：DataTables 1.13.11、`datatables.net-plugins` 1.13.6 的 `zh-HANT.json`、
      select2 4.1.0-rc.0、**SignalR 10.0.11（與後端相同主版本）**、marked 18.1.3、`@fontsource/nunito`（只用 woff2）。
      其餘維持主版本、升到發布兩週以上的最新修正版（jQuery 3.7.1、Bootstrap 5.3.8、Font Awesome 7.3.1、Chart.js 4.6.1、DOMPurify 3.4.17 等）。
      `npm audit` 0 個漏洞
    - 以瀏覽器實測 13 個後台頁面：沒有任何外部請求、沒有 404 與 JS 錯誤；DataTables（分頁、搜尋、中文介面）、select2、SignalR、marked 都有載入。
      原本在 CDN 連不到的環境，後台表格沒有分頁與搜尋
    - 順便修正：`ContentCategory/Index` 的資料網址寫死 `https://localhost:7190`（其他網址的環境載不到分類），改用 `Url.Action`
    - CI 的兩個後端 job 加上 `setup-node`（Node 22）
42. 後台改走服務層（一）點數 / 任務模組（`PointLog`、`PointRecharge`、`Mission`、`MissionProgress`、`EntrustMission`），
    Controller 不再使用 `incodedatabaseContext`；新增 `AdminPointQueryService`（點數紀錄 / 儲值單查詢、會員下拉選單、會員點數明細）、
    `AdminMissionService`（平台任務、任務進度查詢）、`AdminEntrustMissionService`。搬移時修正（都先在 main 重現，`AdminPointMissionTests`）：
    - **任務進度改為唯讀**：刪除後台 `MissionProgress` 的 Create / Edit / Delete。原本可以把進度改成 completed 讓會員領獎、
      或刪除已領獎的一次性任務進度讓會員再領一次；任務進度只由伺服器端觸發，要補點數用「手動調整點數」
    - **後台建立委託改走預扣流程**：原本直接寫入委託（可自填狀態、最佳解答），不扣點，之後選最佳解答或退款會憑空發點
      （在 main 重現：作者 0 點，後台建立了 500 點賞金的委託）。現在選擇公開中、沒有委託的主題文章，委託人為文章作者，
      走 `EntrustMissionService.CreateEntrustMissionAsync` 從作者點數預扣，點數不足顯示錯誤
    - **有會員進度的平台任務不能刪除**：原本撞外鍵 → 500；改為提示「請改為停用」（進度是一次性任務只能領一次的依據）
    - **平台任務表單只能設定可編輯的欄位**：建立時間、參與人數、上次重置時間由系統維護（原本整個實體由表單綁定）；
      新增時寫入建立時間（原本為 null）、預設啟用；獎勵點數 / 經驗值不能是負數（領獎時會變成扣點）、目標次數至少 1；
      新增頁補上難度、重置類型、啟用、精選欄位，重置類型改為下拉選單（舊資料的其他值保留）
43. 後台改走服務層（二）論壇模組（`Content`、`ContentEdit`、`ContentHistory`、`ContentCategory`）：新增 `AdminContentService`（文章列表 / 詳情、
    修改前後對照、修改紀錄）、`AdminCategoryService`。搬移時修正（都先在 main 重現 5/5，`AdminForumTests`）：
    - **文章詳情頁一律 500**：View 的 model 型別（`Content`）與 Controller 傳入的（`ContentDetailViewModel`）不同，檢舉清單的連結也連到這頁。
      重寫頁面：標題、作者、分類、狀態（公開 / 作者已刪除 / 已下架）、父內容、直接回覆；沒有分類的舊資料也能顯示
    - **文章修改紀錄改為唯讀**：刪除 `ContentHistory` 的 Create / Edit / Delete（可以偽造或清除會員的修改歷程；新增 / 修改頁引用不存在的欄位，一律 500）。
      紀錄只由會員編輯文章時寫入（`ContentService`）
    - **分類狀態**：編輯分類原本會把 `is_active` 蓋成 0（停用的分類被重新啟用），後台也無法停用分類。表單加上「狀態」下拉選單
      （官方 / 會員新增 / 停用，`ContentCategoryStatus.Selectable`），後台新增預設為「官方」；改版前不在選單內的狀態（例如舊後台建立的 0）
      會加進選單並選取，只改名稱時狀態不變。名稱 2～50 字、說明最多 200 字（`ContentCategoryStatus.NameMaxLength` 等，原本超過欄位長度會 500）
    - **分類列表的 XSS**：DataTables 預設把資料當 HTML 插入，會員在前台新增的分類名稱（`POST api/CategoryApi`）會在管理員的後台執行；
      所有欄位預設 `render.text()`（`columnDefs` 的 `_all`），只有「操作」欄自己產生連結；資料端點 `IndexJson` 改為 GET。
      以瀏覽器實測名稱為 `<img src=x onerror=…>` 的分類：以文字顯示、腳本沒有執行
    - 分類列表原本沒有新增 / 編輯 / 刪除的入口，補上；父分類可以選「（無）」，不能設成自己或自己的子孫（原本可以形成循環）
    - 還有文章或子分類的分類不能刪除（原本撞外鍵 → 500），提示改為停用；`ContentEdit` 的「查看」連到不存在的 Action（404），改連文章詳情
    - 內容類型 / 狀態的顯示名稱集中在 `ContentTypes.DisplayName`、`ContentStatus.DisplayName`（文章詳情與檢舉清單共用）；
      沒有建立時間的舊內容顯示空白（原本 0001-01-01）
44. 後台改走服務層（三）商城模組（`Order`、`Shipped`、`Product`）：新增 `AdminOrderService`（訂單查詢、表單規則；建立 / 修改 / 取消仍走 `OrderService`）、
    `AdminShippedService`（寄送紀錄）、`AdminProductService`（商品與圖片）。搬移時修正（都先在 main 重現 5/6，`AdminShopTests`；併發在 `ConcurrencyTests`）：
    - **商品庫存被蓋掉**：編輯商品原本以表單庫存覆蓋資料庫，打開編輯頁到儲存之間會員下單扣掉的庫存會被蓋回去（可超賣；main 上重現：庫存 3 被蓋回 10）。
      編輯頁的庫存改為唯讀顯示，加「調整庫存（增加填正數、減少填負數）」：條件更新、不會扣到負數、單次 ±100,000、上限 1,000,000，
      與其他欄位在同一個交易（庫存不足時其他欄位也不儲存）。同時 5 筆訂單 + 5 次補貨，庫存正確（SQL Server）
    - **訂單頁的儲存型 XSS**：「寄送管理」分頁用 JS 把收件人 / 地址 / 電話 / 備註（會員在前台填的）直接串成 HTML，會在管理員的後台執行；
      改為伺服器端以 Razor 輸出表格列（`Order/ShippedRows` → `_ShippedRows.cshtml`，自動 HTML 編碼，取代原本的 `GetShippedData` JSON），
      JS 只負責放進表格並初始化 DataTables。測試直接檢查輸出已編碼。以瀏覽器實測收件人為 `<img src=x onerror=…>` 的寄送資料：以文字顯示、腳本沒有執行
    - **後台改訂單狀態可讓已取消的訂單復活**：明細修改完成之後才另外更新狀態，期間被取消的訂單會被改回「已出貨」，庫存與點數卻已退還。
      `UpdateOrderItemsAsync` 新增 `newStatus`，狀態與明細在同一個交易（鎖內）設定；同時修改與取消 10 筆（SQL Server），最終狀態與庫存 / 點數一致
    - **寄送資料**：新增時指定不存在的訂單 → 500（main 重現）、已取消的訂單不能新增、姓名 / 地址 / 電話各 50 字與備註 300 字（原本超過欄位長度 500，
      只有 SQL Server 會發生）、不能同時「失敗」又「完成」；編輯時所屬訂單不可變更（原本整個實體由表單綁定，可以把紀錄改掛到別的訂單；main 重現）；
      **已出貨 / 已完成訂單的寄送紀錄不能刪除**（出貨證明；main 重現）。訂單狀態在同一個語句判斷：刪除用條件刪除（`ExecuteDelete` 的 WHERE 含訂單狀態），
      新增先對訂單做「不改內容」的條件更新鎖住該筆訂單，檢查與寫入之間狀態不會被同時進行的出貨 / 取消改掉；刪除不存在的紀錄顯示錯誤（原本顯示成功）。
      訂單頁的寄送列表同步隱藏刪除鈕
    - **商品**：欄位綁定改為只收可編輯的欄位（原本圖片檔名、建立時間可由表單指定）；名稱必填且 100 字內、描述 500 字、類別 / 系列 100 字、點數 0～1,000,000；
      圖片先存檔再寫資料庫，資料庫失敗會刪掉新圖；換圖時資料庫更新成功才刪舊圖（原本先刪舊圖，存檔失敗會留下指向已刪除檔案的商品）；
      圖片檔名改為時間戳記 + 8 碼隨機（原本 `yyyyMMddHHss` 少了分鐘、只有 4 碼）；格式錯誤的圖片不會建立商品
    - 新增訂單 / 修改訂單的會員檢查、狀態檢查移到服務；訂單 / 商品 / 寄送資料的失敗訊息在表單上方顯示
    - 商品新增 / 編輯保留模型繫結檢查：數字欄位填 `abc` 等無法轉換的值時顯示「欄位格式不正確」（避免變成 0 就存起來；調整庫存填 `abc` 也不會默默忽略）；
      調整庫存直接比較範圍（`Math.Abs(int.MinValue)` 會 500）；訂單編輯時明細的商品不存在（「無此商品」）回到表單顯示訊息，只有訂單本身不存在才是 404

45. 後台改走服務層（四）聊天與首頁（`ChatMessages`、`ChatSessions`、`Home`）：新增 `AdminChatService`、`AdminDashboardService`（`Services/Common`），
    至此後台所有 Controller 都不再使用 `incodedatabaseContext`。搬移時修正（都先在 main 重現 7/8，`AdminChatTests`）：
    - **聊天訊息與對話改為唯讀**：刪除 `ChatMessages` 的 Create / Edit / Delete 與 `ChatSessions` 的 Create / Edit / Delete。原本可以偽造或竄改會員與 AI 的對話紀錄；
      編輯對話的表單沒有「真人模式」欄位，儲存會把它重設為 false；刪除有訊息的對話撞外鍵 → 500。客服只用客服頁的即時回覆（SignalR）；
      對話列表加「查看訊息」連結
    - **客服頁開啟時顯示對話目前的模式**：View 的 `isHumanMode` 原本固定為 false（Controller 設的 `ViewBag` 沒人讀），開啟真人模式的對話仍顯示「AI自動回覆」，
      要等 SignalR 事件才更新；改由 `ChatIndexViewModel.IsHumanMode` 提供
    - 首頁待處理訂單數改用 `OrderStatus.Pending`
46. 刪除前端沒有使用的 API：`NotificationController`、`StatusController`、`InventoryController`、`ChatSessionsApiController`
    （含 `INotificationService`、`IStatusService` 與其實作及註冊，以及只測這些端點的測試）。`IInventoryService` 當時保留，之後確認沒有任何流程使用而刪除（連同 `InventoryItemDto` 與兩個測試；`UserInventory` 實體 / 資料表保留）。
    `IFollowService` 移除沒有呼叫端的 `SearchUsersAsync`、`GetMyFollowingListAsync`（連同 `FollowingUserDto`）。
    其他沒有呼叫端 / 引用的項目：`IMissionProgressService.GetAllProgressAsync`、`IncrementProgressAsync`（連同 `MissionProgressDTO`）、`IPointLogService.GetDetailedLogsAsync`（連同私有的 `GetOrderDisplayText`）、`IUserService.SearchUsersAsync`、`NewOrderDTO`、`ClaimMissionRequest`、`ContactViewModel` 與 `RequireEmailOrPhoneAttribute`。
    `IChatService` 移除沒有呼叫端的 `GetUserSessionsAsync`、`GetFirstUserMessageAsync`、`SetTitleAsync`、`DeleteSessionAsync`（`CreateSessionAsync` 改為內部私有方法，連同 `ChatSessionDto`）。
    要重新開放前端使用時從 git 歷史取回。`RateLimitPolicies.AiChat` 仍套用在 `SendMessage`、`UploadImage`
47. 日誌改用 Serilog（`Serilog.AspNetCore`）：`Program.cs` 以 `UseSerilog` 讀取 `appsettings` 的 `Serilog` 區段（取代 `Logging`），輸出到 Console 與每日滾動檔案
    `logs/incode-.log`（保留 30 天，`logs/` 已 gitignore；正式環境以 `Serilog__WriteTo__1__Args__path` 設成部署資料夾以外的路徑）。
    `Microsoft`、`Microsoft.EntityFrameworkCore`、`System` 只記 Warning 以上（避免 SQL 內容與會員資料進日誌）；`UseSerilogRequestLogging` 每個請求一筆摘要，
    只含路徑、不含查詢字串（重設密碼 / 驗證信的 token 在查詢字串）。既有的 `ILogger<T>` 不需修改；日誌內容不可寫入密碼、token、Email
    日誌補強：原本吞掉例外卻沒記錄的地方（`MissionService.ClaimMissionAsync`、AI 系統提示詞讀取）改為記錄；
    登入被暫停 / 失敗記錄來源 IP（不記 Email 與密碼）。`MissionService` 的 logger 為選用參數（測試可直接 `new MissionService(context)`）

48. 第三次全專案檢查 45（任務獎勵重複領取，先寫測試重現）：`MissionProgressService.ClaimRewardAsync` 原本只在「領獎時間在本週期」時拒絕，
    但每筆進度只屬於一個週期，昨天已領過的每日任務進度今天再領會成功（每週 / 每月 / 每年任務相同），每天都能把所有舊進度再領一遍。
    改為**進度已領過（`RewardedAt` 有值或狀態為 rewarded）一律拒絕**；新週期的進度照常可領。「我的任務」的可領判斷使用同樣的規則，
    移除不再需要的同週期比對（`IsSameWeek`）。測試：`MissionProgressServiceTests`（四種重置類型的舊週期進度不能再領、新週期仍可領）

49. 第三次全專案檢查 46（會員 Cookie 的 Admin 角色，先寫測試重現，`AccountSecurityTests`）：管理員從前台（`AuthApi/login`）登入時，
    會員 Cookie 帶 `Role=Admin`（7 天、自動延長），但 `MemberCookieValidator.ValidateAsync` 只檢查帳號啟用與登入戳記。
    修正前在 main 重現：降為一般會員後 `GET api/User`（所有會員 Email）、`POST api/User/{id}/deactivate` 仍回 200。
    改為**會員 Cookie 帶 Admin 角色時，帳號也必須仍是管理員**，否則下一個請求就登出（與後台 Cookie 相同；狀態快取 60 秒，
    直接改資料庫最慢 60 秒後生效）；重新登入後是一般會員。沒有 Admin 角色的會員 Cookie 不受影響。
    已建立的 SignalR 連線（客服群組）不會因此中斷，重新連線時才會重新驗證

50. 第三次全專案檢查 47（任務進度同時觸發回 500，先寫測試重現）：同一會員本週期第一次觸發任務時同時送出多個請求
    （同時兩則回覆、登入 + 發文），兩邊都查不到進度而新增，後寫入的撞唯一索引 `UX_User_Mission_Cycle`，例外一路丟到 API：
    文章 / 按讚已經存好卻回 500，使用者重試就重複發文。以 SQL Server 同時觸發 10 次重現（修正前多數請求丟出重複索引例外）。
    - `MissionService.UpdateMissionProgressAsync`：撞到唯一索引時只撤銷這次對任務進度的變更（新增的進度、既有進度的次數 / 狀態），
      重新查詢後以對方建立的進度重算（最多 3 次）；呼叫端其他尚未儲存的異動（例如領獎的點數紀錄）保留，重試時一起寫入。
      `ClaimMissionAsync` 改用 `DbErrors.IsUniqueViolation` 判斷（原本比對錯誤訊息字串）
    - 發文 / 回覆（`ContentService`）、登入（`AuthService`）、按讚（`ContentInteractionService`）的任務觸發改為附帶效果：
      主要操作已經存好，任務更新失敗只記錄 log、不回 500（與購買任務相同）。領獎（`ClaimRewardAsync`）的觸發在交易內，失敗仍整筆 rollback
    - 限制：同時對**已存在**的進度 +1 可能少算（沒有 rowversion），只影響每日任務的計數，不會多發獎勵
    - 測試：`MissionServiceTests`（以同步回呼模擬另一個請求先寫入，含保留呼叫端異動）、`ConcurrencyTests`（SQL Server 同時觸發 10 次）

51. 第三次全專案檢查 48（停用的論壇分類，先寫測試重現，`ContentValidationTests`）：`GET api/CategoryApi` 原本列出所有分類（含停用），
    `CategoryDto` 也沒有狀態欄位，管理員停用後前台照樣顯示、選了卻不能發文；停用分類底下的子分類仍可發新主題、會員也能在停用分類底下新增子分類。
    - `CategoryService.GetUnavailableCategoryIdsAsync`：停用的分類，以及上層任何一層被停用的子分類，視為不能使用（父分類循環的舊資料不會無限迴圈）
    - 前台分類清單不列出；發新主題（`ContentService` 發文檢查）與新增子分類（`POST api/CategoryApi`，400「父分類不存在或已停用」）都拒絕
    - **停用分類裡既有的文章不受影響**：仍然公開、可以回覆（回覆沿用父文章的分類），只是不能再發新主題；後台仍可看到並恢復停用的分類

52. 第三次全專案檢查 49（已刪除 / 已下架的文章仍可讀取，先寫測試重現，`ContentBodyAccessTests`）：內文檔 `/contents/*.html` 原本一直以靜態檔提供，
    作者刪除、後台下架後直接開網址仍讀得到，每次編輯留下的舊版本也都公開；後台下架違規內容實際上沒有移除內容。
    - `Extensions/ContentBodyAccessExtensions.cs`（`app.UseContentBodyAccess()`，在 `UseStaticFiles` 之前）：`/contents/...` 只在
      **有公開中的文章（`is_active = 1`）目前的內文指向它**時提供，其他（已刪除、已下架、編輯前的舊版本、沒有文章的檔案）一律 404。
      後台管理員（後台 Cookie，同樣經過 `MemberCookieValidator`）不受限制，可以開啟後台文章詳情 / 修改紀錄顯示的路徑
    - 規則在 `Services/Contents/ContentBodyAccess`：`content.body` 為 nvarchar(max) 沒有索引，「可以提供」的結果快取 60 秒；
      刪除（`ContentService.DeleteContent`）、編輯（舊內文）、後台下架（`ContentReportService`）時清除快取，下一個請求就生效；恢復上架後立即可讀
    - 檔案本身不刪除（後台修改紀錄與恢復上架需要）；前端只讀取 API 回傳的公開文章內文，不受影響
    - 回覆的主題被刪除時，回覆本身仍公開（與 `GET api/ContentApi/{id}` 一致）

53. 第三次全專案檢查 50（已登入會員可以塞滿磁碟，先寫測試重現，`UploadQuotaTests`）：論壇圖片上傳（每次最多 100 MB）、發文 / 編輯
    （每次寫一個最多 500 萬字元的內文檔，編輯後舊檔留給修改紀錄）、聊天圖片原本都沒有寫入量與次數限制。
    - `Services/Common/UploadQuota`：**每位會員每小時的寫入量上限**，論壇圖片、文章內文（UTF-8 位元組數）、聊天圖片共用同一個額度，
      超過回 429「上傳量已達上限（每小時 N MB），請稍後再試」，在寫檔之前檢查（超過時不會寫入任何檔案、也不會呼叫 AI）。
      `App:UploadQuotaMegabytesPerHour`（預設 200，0 = 不限制）；記憶體計數，重啟清除、多台伺服器各自計算
    - `RateLimitPolicies.ContentWrite`：發文 / 回覆 / 編輯（含「發文 + 委託」）與論壇圖片上傳，每位會員每分鐘 30 次（未登入依 IP）
    - 大頭貼上傳：已登入的會員（會員中心換大頭貼）也計入額度；註冊前的匿名上傳維持原本依 IP 的 `RateLimitPolicies.Upload`
    - 前端發文 / 編輯失敗時改為顯示後端回傳的訊息（`useForumPost.js`，原本一律「發佈失敗，請稍後再試」，連「分類不存在或已停用」等訊息也看不到）

54. 第三次全專案檢查 51～56（低優先，都先寫測試重現，`ThirdAuditLowPriorityTests`、`ShopLimitTests`；SQL Server 上的在 `SqlServerPagingTests`、`ConcurrencyTests`）：
    - **51 商城**：同一商品數量最多 `OrderLimits.MaxQuantityPerItem`（1000，同商品多筆明細合併後計算）；訂單總點數改以 long 計算，
      超過 int 回 400（原本 3 × 1000 × 1,000,000 溢位成負數，不扣點就成立訂單）；修改訂單時上限只限制「增加」，改版前已超過的舊訂單仍可改狀態 / 減少數量；備註 300 字、收件人姓名 / 電話 / 地址各 50 字，
      DTO（`[Range]` / `[StringLength]`）與 `OrderService`（建立、修改明細、修改寄送資料）都檢查（原本在 SQL Server 上 500）
    - **52 後台會員編輯**：「重設密碼」真的會寫入（`AuthService.AdminSetPasswordAsync`：6～100 碼、換新登入戳記讓該會員所有裝置登出；
      原本寫入雜湊的那行被註解，畫面顯示成功但密碼沒變）；Google 帳號不能設定密碼；修改 Email 時改為未驗證；不能在這頁停用自己或改自己的密碼
      （會換新登入戳記，目前的後台登入會失效；請到前台會員中心修改）
    - **53 點數紀錄顯示文字**：`ChangePointsAsync` 把 `display_source`（200）/ `display_source_sub_title`（100）超過欄位長度的文字截短並以「…」結尾，
      所有點數流程共用。原本 195 字以上的標題打賞失敗、150 字的委託標題建立委託時預扣紀錄的副標超過 100 字（SQL Server 上 500）
    - **54 分頁**：`Paging.MaxPage`（100 萬頁），極大的頁碼回空頁（原本 offset 溢位成負數，SQL Server 500）；
      刪除沒有使用、且被分頁上限默默截在 100 筆的 `GET api/ContentApi/{id}/comments`（請用 `/{id}/children` 分頁）
    - **55 登入**：帳號不存在、Google 帳號、密碼錯誤一律回 `AuthService.LoginFailedMessage`（含「以 Google 註冊請用 Google 登入」的提示）並計入失敗次數；
      停用帳號只在密碼正確時才告知；沒有密碼可比對時也做一次 BCrypt 比對，回應時間不透露帳號是否存在
    - **56 其他**：
      - 建立委託先鎖定委託人再檢查「同一篇文章是否已有委託」（原本在交易外，SQL Server 同時 10 個請求可以成立多個並各預扣點數）
      - 綠界付款通知另外核對商店代號與金額（`TradeAmt` 必須等於儲值單金額），不符不加點、回 `0|Fail` 並記錄 log
      - Gemini API Key 改放 `x-goog-api-key` 標頭（原本在網址查詢字串）；所有 Gemini 呼叫都檢查 Key 是否設定
      - 聊天 API 只把**登入者自己的** SignalR 連線加入對話群組（`Services/Chat/ChatConnectionRegistry`，`ChatHub` 連線 / 斷線時登記；
        原本任何 `ConnectionId` 都會被加入）。單一伺服器的記憶體登記，多台伺服器（SignalR backplane）時要改成共用的儲存。
        前端 `ChatWidget.vue` 在自動重新連線後更新 ConnectionId 並重新加入對話群組（原本沿用舊的 ID，重新連線後收不到即時回覆）
      - 後台登入寫入登入紀錄；會員新增分類的名稱改為 2～50 字、說明 200 字（與後台表單相同，原本 100 字的名稱後台無法編輯），
        前端輸入框加 `maxlength`，新增失敗時顯示後端的訊息

55. 首頁「近期上映」電影輪播（TMDB）：
    - 後端 `Services/Movies/TmdbService`（`ITmdbService`）轉呼叫 TMDB，**前端不直接呼叫、Token 不外露**。`TmdbApiKey` 放 v4「API Read Access Token」
      （user-secrets / 環境變數 `TmdbApiKey`），以 `Authorization: Bearer` 傳送；未設定時回 503（記 log、不呼叫 TMDB），前端不顯示該區塊
    - `GET api/MovieApi/recent`：`discover/movie`，`region=TW`、`language=zh-TW`，台灣上映日在**上個月 1 日～下個月月底**（以台灣時區的今天計算），
      依熱門度取前 2 頁（最多 40 部）、去重、略過沒有海報的片。discover 結果的 `release_date` 是全球首映日，所以再逐部查 `movie/{id}/release_dates`
      （同時 5 個、各自快取 24 小時）換成**台灣上映日**，只保留落在區間內的片、依台灣上映日由新到舊（查不到台灣日期時沿用首映日）；快取 6 小時。`GET api/MovieApi/{id}`：一次 `append_to_response=credits,videos,release_dates`，
      回傳台灣院線上映日（沒有則用 `release_date`）、片長、類型、導演、前 10 位演員、預告片（YouTube，Trailer 優先、中文優先）；快取 24 小時，找不到 404
    - 兩支都是匿名 API。`{id}` 套用 `RateLimitPolicies.Movie`（每 IP 每分鐘 60 次，避免以任意 ID 繞過快取打 TMDB）；`recent` 不限制
      （沒有輸入、由快取提供，每次進首頁都會呼叫，代理 / 共用網路下依 IP 限制會讓輪播消失）。
      同一快取鍵同時只有一個請求向 TMDB 取資料；找不到（404）快取 1 小時、TMDB 失敗（503）快取 1 分鐘。TMDB 失敗一律回通用的 503 訊息（細節只寫 log）。
      圖片只回 TMDB 相對路徑（格式不符的略過），YouTube 影片代碼驗證格式後才回傳
    - 前端：首頁標題下方 `components/movies/MovieCarousel.vue`（自動輪播；滑鼠移入 / 聚焦時暫停，觸控、滾輪操作後暫停 8 秒；失敗不顯示；
      「即將上映」以台灣時區的今天判斷，`utils/movie.js` 的 `taipeiToday`）→ `/movie/:id`（`views/movies/MovieDetailView.vue`）。
      電影頁只在路由仍是 `movie-detail` 時重新載入，較慢的舊回應會被丟掉。依 TMDB 條款頁面標示 `TmdbAttribution.vue`（官方 logo `assets/img/tmdb-logo.svg` + 聲明文字）
    - 測試：`TmdbServiceTests`（日期區間、查詢參數與 Bearer、台灣上映日排序 / 去重 / 排除區間外、詳細欄位轉換、快取與失敗快取、同時請求只取一次、
      Token 未設定、TMDB 錯誤與網路失敗）、`MovieApiTests`（匿名、`recent` 不限流、`{id}` 限流）、前端 `utils/movie.test.js`
56. 前後台改用新色票（light / accent / primary / dark，見「開發慣例」的色票；先試過一組橄欖綠色票，後來改為目前的藍色系，變數改依用途命名）：
    - 後台：新增 `wwwroot/css/theme.css`（色票變數、Bootstrap 5.3 的 primary 變數與按鈕 / 分頁 / 表單覆寫、頂欄、內容區與卡片標題列底色）；
      `sb-admin-2.css` 的 primary（`#4e73df` 與其深淺色）換成 primary 系列，側欄改為 primary → dark 漸層（原本手改成 `#5e8a96`）；
      頂欄原本是 `#86b0bd` 底配淺灰字（對比不足），改為 light 底配 dark 字；客服頁、點數明細、首頁圖表的藍色一併替換
    - 前台：新增 `src/assets/css/theme.css`（CSS 變數）與 `src/plugins/themeColors.js`（Vuetify 主題色 `primary` / `accent` / `brand-dark` / `brand-light`），
      Material Kit 的 `$primary`、標題顏色設定在 `src/assets/scss/material-kit/custom/_variables.scss`；
      元件中寫死的藍綠色系（`#145369`、`#86b0bd`、`#fff0dd`、聊天的藍色等）全部改為 `var(--incode-*)`

57. 前端 ESLint 修復與 TypeScript 導入（第一階段）：
    - **ESLint**：ESLint 9 不讀 `.eslintrc.cjs`，`npm run lint` 一直無法執行。改為 flat config `incode.Vue/eslint.config.mjs`
      （規則同原本：`eslint:recommended` + `vue/flat/essential`；格式交給 Prettier，`npm run format`），CI 前端 job 加上 lint。
      修正 lint 找到的問題：`UserPost.vue` 下載內文失敗時 catch 引用 try 內的 `targetUrl`（ReferenceError，整個「我的文章」列表載入失敗）、
      `InteractionButtons.vue` 重複宣告 5 個 props、`QuickReplyBox.vue` 沒有作用的 `<transition>`、未使用的變數 / import 與空的 `chatStore.sendUserMessage` / `uploadImage`
    - **TypeScript 基礎設定**：`typescript` 6.0、`vue-tsc`、`@vue/tsconfig`、`typescript-eslint`；`jsconfig.json` → `tsconfig.json`
      （`allowJs`、`checkJs: false`：只檢查 `.ts` 與 `lang="ts"` 的 `.vue`，以 strict 檢查），`npm run typecheck`，CI 加上 Type check。
      之後新檔案用 TS 寫，既有元件修改時再逐步轉換
    - **API 層改為 TS**：`src/api/*` 全部改為 `.ts`，回應 / 請求型別放 `src/types/`（`ResultDto<T>`、`PagedResult<T>`、論壇 / 互動 / 電影 / 商城 DTO，對照後端 `Dtos/`）；
      `apiClient` 以 `ApiClient` 介面描述「攔截器回傳 body」。依後端實際回應簡化 `contentInteractionApi`：
      原本猜測 8 種陣列包裝、大寫 / snake_case 欄位，最佳解答查詢依序試 3 個其實是同一支的端點、失敗再查互動分類與互動紀錄比對
      （後端的互動紀錄沒有委託 ID，比對永遠不成立）→ 改為只查 `best-answer/{id}`，失敗時回傳 fallback（行為不變）。
      刪除沒有呼叫端的 `getCategories`、`getInteractions`、`like` / `bookmark` / `block` / `hide`、`getBestAnswerContentId`，
      以及打錯端點、從未生效的 `imageApi.deleteImage` / `deleteMultipleImages` / `uploadMultipleImages`。新增 `contentInteractionApi.test.ts`、`imageApi.test.ts`
    - 選最佳解答成功的回應是 `data.bestContentId` / `bestUserId`（型別 `SelectBestAnswerData`），`InteractionButtons.vue` 讀的 `rewardedUserId` 不存在，
      目前沒有元件使用該值，暫不修改

58. 前端 TypeScript 第二階段：`incode.Vue/src/stores/**` 與 `src/composables/**` 全部改為 TS（新增 `types/users.ts`、`types/point.ts`）：
    - 論壇 store：state 的型別與初始值移到 `stores/forum/state.ts`（欄位與初始值不變，`forumStore` 的 persist 資料相容，snapshot 測試相同）；
      actions 以 `this: ForumStoreContext`（`stores/forum/context.ts`）取得 store 型別。舊資料的欄位備援集中到 `stores/forum/loose.ts` 的 `pickFirst`；
      已確認後端不會回傳的備援（`ContentDto` 的 snake_case 欄位、`data` 包裝、`viewCount`、互動回應的 `is_removed` 等）刪除
    - 順便修正：
      - 點數紀錄頁（`pointStore`）載入失敗時原本顯示寫死的假紀錄與假餘額，改為清空並在表格顯示錯誤；排序原本以顯示用的日期字串（含「上午 / 下午」）排序，實際上沒有排序，改以時間排序
      - 委託資訊（`entrustMeta`）讀取最佳解答的欄位名稱錯誤（`bestAnswerContentId`，後端是 `bestContentId`），一律為 null
      - 互動按鈕連點時 `handleInteraction` 回傳 undefined，`InteractionButtons.vue` 讀取 `result.success` 會丟例外；改為回傳 null 並略過
      - 個人頁以暱稱查詢時暱稱沒有 URL 編碼（含 `&` `#` 的暱稱查不到），改用 axios `params`
    - `useThreadReply` 的詳細留言 / 詳細回文兩段幾乎相同的草稿流程合併；`useForumPost` 的 modal z-index 調整集中成一個函式
    - 刪除沒有使用的 `normalizers.extractUserInteractions`、任務大廳委託的 `maxParticipants`（後端沒有此欄位）。
      已知但未修改：委託的「參與人數」固定為 0（後端沒有提供）；註冊表單的生日不會儲存（後端 `RegisterAsync` 沒有生日參數）

59. 前端 TypeScript 第三階段（元件逐模組轉換，第一批）：
    - `incode.Vue/src/utils/**` 與 `router/index.ts` 改為 TS。HTML 跳脫原本有三份（`pointShopUtils`、論壇 `contentHtml`、`safeChatHtml`），合併為 `utils/html.ts` 的 `escapeHtml`；
      刪除 `contentBody` 中沒有呼叫端的 `calculateReplyStats`、`formatTimeAgo`、`appendUrls`、`calculateDisplayPages`，以及路由檔中被註解掉的舊 `createRouter`。路由 `meta.requiresAuth` 有型別
    - 點數商城的 10 個元件與 3 個頁面改為 `<script setup lang="ts">`：props / emits 改用型別宣告，商品篩選條件的型別 `ProductFilters` / `FilterOption` 放 `types/pointShop.ts`。
      修改寄送資料送出的欄位名稱改為 camelCase（原本是 PascalCase，後端不分大小寫，行為不變）；商品詳情在商品還沒載入時按「加入購物車」不再送出 undefined
    - 以 Playwright 攔截 API 實測：商品列表、有庫存篩選、商品詳情加入購物車、結帳頁、訂單列表、展開訂單與修改寄送資料（送出內容正確）都正常，沒有 JS 錯誤

60. 前端 TypeScript 第三階段（元件逐模組轉換，第二批：點數 / 任務 / 儲值）：`incode.Vue/src/components/point/` 7 個元件與 `views/point/` 5 個頁面改為 `<script setup lang="ts">`；
    新增型別 `RechargeOrderStatus`（儲值單狀態）、`EcpayFormFields`（送往綠界的表單欄位）。
    - 任務大廳：平台任務列表原本把 store 排好的結果再依 ID 由小到大重排，側欄的「獎勵最高 / 熱門程度」排序沒有作用；改為直接使用 `taskStore.filteredMissions`
      （預設排序因此變成 store 原本的規則：精選優先、其次 ID 由新到舊）。委託列表改用 `filteredEntrusts`，刪除兩者共用、只為了相容兩種資料的 `filteredList`
    - 「我的任務」：任務詳情抽屜中按「立即領取獎勵」時，確認視窗被抽屜的遮罩蓋住（遮罩 z-index 1090 高於 SweetAlert 的 1060）、無法按下確認，獎勵領不到；改為先關閉抽屜再跳出確認視窗。
      平台任務與委託改以 `isEntrust` 區分（原本看 `entrustMissionId`）；刪除後端沒有的欄位（`submittedAt`「提交作品」、`approvedAt`、`entrustMissionProgressId`、`icon`、`rewardPoints` 備援）
    - 以 Playwright 攔截 API 實測：任務大廳（平台任務、獎勵排序、委託列表與詳情抽屜）、我的任務（進行中 / 待領取、抽屜領獎、取消委託）、點數紀錄、儲值送出（綠界表單欄位與 sessionStorage 訂單編號）、儲值結果頁都正常，沒有 JS 錯誤

61. 前端 TypeScript 第三階段（元件逐模組轉換，第三批：會員、電影、客服聊天、版面）：論壇（`components/contents/`、`views/contents/`）之外的元件全部改為 `<script setup lang="ts">`
    （會員 4 個元件 + 11 個頁面、電影 3 個、`ChatWidget`、`NavbarDefault` / `FooterCentered`、`HtmlIframe`、`App`、首頁、404 頁）。論壇考慮重寫，暫不轉換。
    - 新增 `utils/apiError.ts`（取出後端錯誤訊息 / 狀態碼，取代各頁手寫的 `error.response?.data?.message`）、`utils/postPreview.ts`
      （我的文章 / 按讚 / 收藏 / 個人頁原本各有一份幾乎相同的「下載內文、取第一張圖與摘要」）、`types/chat.ts`；`chatStore` 的訊息型別去掉任意欄位
    - 順便修正：
      - 追蹤名單對話框（`FollowListDialog`）：只在第一次建立時套用父層指定的分頁，從「粉絲」關閉後再點「關注」仍停在粉絲；載入中讀取不存在的 `loading`，轉圈從不顯示；
        父頁面與對話框各載入一次名單（重複請求）。改為每次打開切到指定分頁、對話框自己載入並顯示轉圈
      - 登入後的 `?redirect=` 只接受站內路徑（`/` 開頭、不是 `//`）
      - 聊天訊息時間的選項寫成 `hour1`（應為 `hour12: false`），改正後顯示 24 小時制
      - 會員中心修改個人資料失敗時不再提示「請按 F12 查看 Console」，改顯示後端訊息；移除送出前的 `console.log`
    - 已知但未修改（要另外處理）：
      - ~~**別人的個人頁（`/profile/:username`）只顯示全站最新一頁（10 篇）裡剛好是他寫的文章**~~（已修正，見修正紀錄 62）
      - ~~會員中心「我的任務」分頁（`/userindex/usermission`，`UserMission.vue`）是寫死的假資料；`/usersettings`（`UserSettings.vue`）只有標題的空頁面~~（已修正，見修正紀錄 64）
      - ~~頁尾的 About Us / FAQ / Contact Us 連到套版作者（Creative Tim）的網站~~（已修正，見修正紀錄 64）
    - 以 Playwright 攔截 API 實測：會員中心（文章、點數、未驗證提示、追蹤 / 粉絲名單切換各只載入一次）、按讚、收藏（內文下載失敗顯示「無法預覽內容」）、他人個人頁、
      文章圖片載入失敗時換成預設圖、首頁電影輪播、電影詳情與找不到的電影、404 頁、客服聊天（歷史訊息：會員輸入跳脫、AI 回覆轉 Markdown）、論壇內文 iframe（`onerror` 已移除），沒有新的 JS 錯誤

62. 個人頁的文章列表：別人的個人頁（`/profile/:username`）原本取 `GET api/ContentApi` 第 1 頁（全站最新 10 篇）再在前端依作者過濾，
    只會顯示剛好在那一頁裡的文章（發文不頻繁的人幾乎都是「此使用者尚未發佈文章」）。
    - 後端新增 `GET api/ContentApi/user/{userId}/posts?page=&pageSize=`（不需登入，預設每頁 12 筆）：該會員**公開中**的主題、依建立時間由新到舊，
      不含回覆、作者已刪除與後台下架的文章；不存在的會員回空清單。沿用 `ContentService.GetUserContents`（與「我的文章」相同）。測試 `UserPostsApiTests`（先寫測試，修正前 404）
    - 前端 `contentApi.getUserPosts`，個人頁改用這支 API，每頁 12 篇、「載入更多文章」逐頁載入（每篇要下載內文取圖與摘要，所以不一次全抓）；換人時較慢的舊回應不會蓋掉新的
    - ~~已知但未修改：個人頁卡片上的編輯 / 刪除（看自己時）、收藏 / 分享（看別人時）按鈕沒有任何功能~~（已修正，見修正紀錄 63）

63. 個人頁文章卡片的按鈕（原本四個按鈕都沒有綁定任何動作）：
    - 看自己時：**編輯**（下載內文 HTML、前往 `/forum/{id}`，等論壇頁掛載後才以 `forumStore.openEditMode` 開啟編輯視窗：
      `NewTopicModal` 只在「打開」這個變化發生時同步分類等欄位，先開啟再掛載會漏掉）、
      **刪除**（確認後 `DELETE api/ContentApi/{id}`，移除卡片並把文章數減 1；列表以頁碼分頁，刪除後重新讀取目前最後一頁補上往前移的文章，「載入更多」才不會漏掉）
    - 看別人時：**收藏 / 取消收藏**（`POST api/ContentInteractionApi` 分類 3，未登入時提示登入；圖示依狀態切換）、
      **分享**（支援 `navigator.share` 時用系統分享，否則複製文章連結，無法存取剪貼簿時直接顯示連結）
    - 後端：`GET api/ContentApi/user/{userId}/posts` 在登入時回傳**登入者自己**對每篇文章的互動（`myInteractions`，用來顯示是否已收藏；未登入一律 false）。
      `ContentService.GetUserContents` 新增選用的 `viewerId`。測試 `UserPostsApiTests`（先寫測試，修正前收藏狀態一律 false）
    - **有徵求中委託的主題不能刪除**（原有問題，個人頁的刪除鈕讓它更容易發生）：`ContentService.DeleteContent` 原本只改狀態，委託仍是徵求中、預扣點數卡住
      （沒有截止日期的委託永遠不會過期退款）。改為回 409「請先到我的任務取消委託後再刪除」；不自動退款，因為已有其他會員回覆的委託不能取消，刪除文章不能成為繞過的方式。
      測試 `UserPostsApiTests`（修正前 200）
    - 以 Playwright 攔截 API 實測：收藏 / 取消收藏、分享（剪貼簿內容為文章網址）、刪除（送出 DELETE、卡片移除；13 篇刪除 1 篇後補上第 13 篇、不再出現「載入更多」）、
      編輯（前往論壇且編輯視窗帶入標題與內文），沒有 JS 錯誤

64. 會員中心的假資料與套版殘留（修正紀錄 61 列出的已知問題）：
    - 會員中心「我的任務」分頁（`views/users/UserMission.vue`）原本是寫死的 5 筆假任務（「完成新手引導教學」等），改為與「我的任務」頁相同的資料
      （`missionStore.fetchMyMissions`：平台任務進度 + 自己發起的委託），顯示狀態（平台任務用後端的 `displayStatus`）、接取 / 發布時間與說明，可搜尋標題與說明；
      「查看詳情」前往 `/mytask`（領獎、取消委託在那裡）。這次進入頁面的資料載入完成前顯示轉圈（不閃過「目前沒有任務」、也不顯示登出前另一個帳號留在 store 的資料）
    - 標題 / 說明 / 狀態文字抽成 `utils/missionDisplay.ts`，`MyTask.vue` 也改用；後端欄位為 null 的舊資料回傳空字串（搜尋不會因 `null.toLowerCase()` 失敗）
    - `/usersettings`（`UserSettings.vue`，只有標題的空頁面，沒有任何連結指向它）刪除，舊網址導向會員中心（修改密碼、個人資料都在會員中心）
    - 頁尾（`FooterCentered.vue`）預設的 About Us / FAQ / Contact Us 連到套版作者網站，改為預設不顯示（保留 `links` 參數）
    - 測試：`utils/missionDisplay.test.ts`；以 Playwright 攔截 API 實測任務分頁（真實資料、搜尋、沒有符合 / 沒有任務的訊息、查看詳情）、`/usersettings` 導向、頁尾，沒有 JS 錯誤

65. 論壇重寫（第 1 批：列表頁）。論壇分 4 批以新版取代（同一個 `/forum` 網址，每批都可以使用）：① 列表頁 ② 發文 / 回覆 / 編輯（含委託）的新編輯器
    ③ 討論串頁（回覆、留言、按讚 / 收藏） ④ 打賞、最佳解答、檢舉，之後 `/forum/:id` 換成新版並刪除舊論壇程式。這一批：
    - `/forum` 改為新版列表頁 `views/contents/ForumHomeView.vue`（重新設計，`lang="ts"`）：分類（桌面版側欄的樹狀清單、手機版一排標籤）、排序（最新發佈 / 最新回覆 / 最多回覆 / 最多按讚）、分頁，
      **條件放在網址**（`?category=&sort=&page=`，可分享、上一頁會回到原本的條件；不合法的值用預設值，頁碼超過最後一頁時回到最後一頁）。
      狀態在 `stores/contents/topicListStore.ts`（不 persist，請求序號只採用最後一次回應）；卡片 `components/contents/forum/TopicCard.vue`（分類、熱門、委託、回文標示、摘要、縮圖、作者大頭貼、相對時間、回覆數、按讚）、
      分類 `CategoryNav.vue`；工具 `utils/forumCategories.ts`（父子分類樹，父分類不存在或循環的舊資料也能顯示）、`utils/relativeTime.ts`
    - 過渡期：`/forum/:id` 仍是舊版 `ForumView.vue`；「發佈新主題」沿用舊版編輯視窗 `NewTopicModal`（帶入目前的分類）與草稿側欄（顯示判斷抽到 `composables/useForumDraftSidebar.ts`，新舊頁面共用），
      發文成功後新版列表重新載入；舊版詳情頁的分類按鈕改為帶 `?category=` 回到新版列表，「返回列表」從列表進來時回到上一頁（保留分類 / 排序 / 頁碼）。
      網址的分類不存在或已停用時顯示「找不到這個分類」
    - 後端 `GET api/ContentApi` 的每一筆新增 `excerpt`（內文純文字前 150 字）、`thumbnailUrl`（內文第一張圖，只接受站內路徑或 http(s)）、`authorAvatarUrl`、`lastReplyUserAvatarUrl`，
      並填入登入者自己的 `myInteractions`（原本一律 false）。舊版列表原本對每一篇另外下載內文 HTML 與作者個人資料（每頁 20 個以上的請求），新版只要一個。
      摘要由 `ContentExcerpt.FromHtml` 產生（移除 script / style 與標籤、解碼 HTML 實體、不切斷 emoji），內文檔只寫一次（編輯會寫新檔），所以依檔案路徑快取 6 小時（`IMemoryCache`）；
      讀檔用 `UploadStorage.ReadTextAsync`（UploadRoot → 舊的 wwwroot），檔案不存在時摘要為空。欄位只有新增，舊版前端不受影響
    - 測試：後端 `ContentExcerptTests`、`ForumListApiTests`（摘要 / 縮圖 / 大頭貼、截斷、`myInteractions` 登入與匿名）；前端 `forumCategories.test.ts`、`relativeTime.test.ts`；
      以 Playwright 攔截 API 實測列表、分頁、分類（空分類訊息）、上一頁、排序、不合法的網址參數、連到舊版討論串與返回列表、不存在的分類、手機版、按讚 / 取消按讚、發佈新主題（帶入分類），沒有 JS 錯誤

66. 論壇重寫（第 2 批：新版編輯器）：
    - `components/contents/forum/ComposeDialog.vue`（`lang="ts"`）取代列表頁的舊版 `NewTopicModal`：分類（第 1 批的分類樹，可直接「新增分類」）、標題、內文（沿用延遲載入的 `TiptapEditor`）、
      同時發佈委託（`EntrustFields.vue`，說明賞金會預扣、沒有其他會員回覆前可以取消退點）。發文成功後前往該主題；錯誤（含後端的「點數不足」等）顯示在對話框內
    - **草稿改為每種內容一份並自動保存**（原本是可以有多份、要手動最小化的草稿側欄）：新主題一份、每篇文章的編輯各一份，停止輸入 0.8 秒後存到 localStorage
      （`utils/forumDraft.ts`，key 含會員 ID，換帳號不會看到別人的草稿），關閉對話框 / 關閉頁面時立即儲存，下次開啟自動還原並顯示保存時間；
      送出成功或「捨棄草稿」（兩段確認）時刪除。編輯時與原文相同不保留草稿；內嵌 base64 圖片超過 localStorage 容量時顯示「草稿太大，無法自動儲存」
      編輯的草稿記下以哪一版文章為基礎（文章的更新時間，修正紀錄 67 之前是內文檔路徑），文章之後在別處被修改過時，還原時警告「儲存會覆蓋那些修改」；還原的分類已不存在 / 停用時清空讓使用者重選。
      登出時刪除這個瀏覽器裡所有的論壇草稿（修正紀錄 68）
    - 個人頁的「編輯」改為在個人頁直接開啟新版編輯器，儲存後重新讀取該篇更新卡片（原本要跳到論壇頁、等頁面掛載後才開啟舊的編輯視窗）
    - 委託的截止日期改為送出「那一天 23:59:59」：後端以時間比對，原本只送日期（當天 00:00），選今天一律被判定為「截止時間不能是過去時間」
    - `TiptapEditor.vue`：外部把內容設成空字串時編輯器也會清空（原本只同步非空的值，捨棄草稿後編輯器仍顯示舊內容）
    - 過渡期：舊版討論串頁（`/forum/:id`）的回覆、留言、在討論串中編輯仍用舊的 `NewTopicModal` 與 `forumStore` 的草稿側欄；舊版留下的草稿只在舊版討論串頁顯示（不搬移）。
      舊版列表編輯視窗的「回覆至（可選）」（從發文視窗選一篇主題回覆）沒有搬到新版，回覆一律在討論串頁進行
    - 測試：`utils/forumDraft.test.ts`、`utils/forumCompose.test.ts`、`composables/useDraftAutosave.test.ts`；以 Playwright 攔截 API 實測：帶入目前分類、空白送出的錯誤、
      自動儲存與重新整理後還原、還原的分類已不存在時清空、新增分類並選取、委託欄位檢查、後端錯誤（點數不足）顯示且草稿保留、委託發文成功前往主題並刪除草稿；
      個人頁編輯：載入原文、未修改不存草稿、修改後關閉再開啟還原、文章在別處被修改後還原時的警告、捨棄草稿回到最新內容、儲存送出 PUT 並更新卡片，沒有 JS 錯誤

67. 論壇重寫（第 3 批：新版討論串頁，開發期間在 `/forum/t/:id`，第 4 批已切換為 `/forum/:id`）：
    - 後端新增 `GET api/ThreadApi/{id}`（主題 + 分類 + 最新一筆委託的摘要）與 `GET api/ThreadApi/{id}/posts?type=&page=&pageSize=&order=oldest|newest`
      （主題 → 回文 2 / 留言 3、回文 → 留言 3、留言 → 留言回覆 4，類型依 `ContentTypes.AllowedParentTypes` 檢查），不需登入（`Services/Contents/ThreadService`），回應為 `ResultDTO`。
      每一篇一次回傳**內文 HTML**（讀內文檔）、作者大頭貼、讚數、登入者自己的互動、下一層的數量；只回傳公開中的內容（父內容 / 主題不是公開中回 404）。
      舊版討論串頁先取清單、再逐篇下載內文檔、逐篇以 `pageSize=1` 查留言數。`ContentService.BuildMyInteractions` 改為 internal 共用
    - 前端 `views/contents/ThreadView.vue`：主題（分類、委託摘要、內文、按讚、收藏、留言）、回文（分頁與排序在網址 `?page=&order=`、樓層、最佳解答標示）、
      `components/contents/forum/ThreadPostCard.vue`（內文經 `normalizeRichContent` 過濾後放進 sandbox 的 `HtmlIframe`）、`CommentList.vue`（留言與留言回覆，「載入更多」，
      純文字輸入跳脫後存成 HTML 並保留換行，Enter 送出、注音 / 拼音選字的 Enter 不送出；留言預設收合，展開時才載入）。按讚 / 收藏 / 刪除 / 開啟編輯器由 `composables/useThreadContext.ts` 以 provide / inject 共用
    - 回覆主題用新版編輯器（`ComposeDialog` 的 `reply` 模式，不需要標題，送出「Re: 主題標題」；每個主題一份草稿 `reply-{主題 ID}`），送出後前往新回文所在的頁並捲動過去；
      編輯回文 / 留言用編輯器的 `hideTitle`（送出原本的標題）。編輯器只在內文是 `/contents/*.html`（含空白的舊檔名也算）時下載，其他（舊的純文字留言）直接編輯；編輯草稿改以文章的更新時間（`version`）判斷是否過期
    - 工具 `utils/forumThread.ts`（回覆標題、留言轉 HTML、是否編輯過、委託狀態文字）；`validateCompose` 新增 `requireTitle`
    - 尚未包含（第 4 批）：打賞、選最佳解答（目前只標示）、檢舉、隱藏；列表與其他頁面的連結仍指向舊版 `/forum/:id`
    - 測試：後端 `ThreadApiTests`（內文 / 大頭貼 / 數量、分頁與排序、登入者的互動、留言下一層是留言回覆、刪除的內容與錯誤的類型 404）；前端 `utils/forumThread.test.ts`；
      以 Playwright 攔截 API 實測：主題與委託摘要、最佳解答標示、樓層、留言（預設收合、`<script>` 被過濾、輸入法選字的 Enter 不送出、新留言跳脫與換行、數量更新）、按讚、分頁與排序、回覆主題後前往新回文、刪除回文、找不到的主題，沒有 JS 錯誤

68. 論壇重寫（第 4 批：其餘互動與切換，重寫完成）：
    - `/forum/:id` 改為新版討論串頁 `ThreadView.vue`（`/forum/t/:id` 轉址過去）。**id 是回文 / 留言時**（我的按讚 / 收藏、任務頁等連結）以新增的
      `GET api/ThreadApi/locate/{contentId}?pageSize=`（所屬主題、回文、回文在「由舊到新」排序的頁碼；內容或任一層上層不是公開中時 404）導向主題的那一頁並捲動到該回文；
      是留言時以 `?open={回文或主題 ID}` 展開所屬的留言並捲動到留言本身（留言回覆原本只捲動到所屬回文，修正紀錄 72 已改為捲動到留言回覆本身）
    - 補上互動：**打賞**（`TipDialog.vue`，預設 10 / 50 / 100 點或自訂，`POST api/ContentApi/{id}/tip`，點數不足等錯誤顯示在對話框內；舊版沒有打賞的畫面）、
      **選最佳解答**（委託人在委託徵求中、還沒選過時，對別人的回文 / 留言顯示「選為最佳解答」，確認後呼叫既有的 `best-answer`，賞金發給對方）、
      **隱藏**（只影響自己看到的畫面：收合並可以「顯示」，主題隱藏後不出現在列表）、**檢舉**（確認後送出，管理員在後台檢舉清單審核）；隱藏 / 檢舉在別人內容的「更多」選單（`PostMoreMenu.vue`），再按一次取消
    - **刪除舊版論壇**：`ForumView`、`TopicListView`、`ThreadDetailView`、`TopicList`、`ThreadPost`、`InteractionButtons`、`QuickReplyBox`、`CategoryFilter`、`NewTopicModal`、`NewTopicSidebar`、`NewTopicBanners`、
      `ForumPaginationCard`、`forumStore` 與 `stores/forum/`、論壇的 10 個 composable，以及只有它們使用的 `contentApi.getChildren`、`contentInteractionApi.getUserInteraction` / `getBestAnswerResolution`、
      `contentBody` 的 `fetchBodyHtml` / `parseBodyContent` / `formatDate` 與相關型別、測試。保留 `TiptapEditor` / `lazyTiptapEditor`（新版編輯器使用）
    - 舊版論壇 store 存在瀏覽器的資料（localStorage 的 `forum`，含舊版的多份草稿）在啟動時刪除（`utils/legacyStorage.ts`）；**舊版的草稿不會搬到新版**（尚未上線，沒有使用者的草稿）
    - **主動登出時刪除這個瀏覽器裡所有的論壇草稿**（`forumDraft.clearAllDrafts`，在 `authStore.logout`），共用電腦上不留下內容；登入逾時（401）不刪，重新登入後可以繼續編輯
    - 討論串頁的成功訊息改用 `notify()`：前一則還沒消失時，原本的計時器會把新訊息提早關掉（例如檢舉後馬上打賞，看不到「已打賞」）
    - 後端仍保留舊版使用的 API（`GET api/ContentApi/{id}/children`、`GET api/ContentInteractionApi/best-answer/{id}` 等），前端已不再使用（修正紀錄 69 已刪除）
    - 測試：後端 `ThreadApiTests`（`locate`：回文 / 留言回覆 / 主題底下的留言的主題與頁碼、刪除的主題 404）；前端 `utils/legacyStorage.test.ts`；
      以 Playwright 攔截 API 實測：回文連結導向第 2 頁並捲動、留言連結展開留言並捲動到留言、`/forum/t/1` 轉址、隱藏的回文收合與顯示、檢舉、隱藏、打賞（點數不足顯示在對話框、成功訊息）、
      選最佳解答（標示、按鈕消失、委託改為已結案）、找不到的主題；第 1～3 批的冒煙測試重跑通過，沒有 JS 錯誤
69. 刪除舊版論壇使用、前端已不再呼叫的後端 API（論壇重寫之後）：
    - `GET api/ContentApi/{id}/children`（新版討論串用 `GET api/ThreadApi/{id}/posts`）與 `ContentService.GetChildrenByContentId`
    - `ContentInteractionApi` 的所有查詢端點：`GET`（依條件查詢互動）、`GET content/{id}`、`GET user/{id}`、`GET category`、`GET stats/{id}`、`GET best-answer/{id}`、`GET best-answer?entrustMissionId=`，
      以及只有它們使用的服務方法（`GetContentInteractions`、`GetUserInteraction`、`GetInteractionCategory`、`GetInteractionStats`、`GetBestAnswerContentId`、`IsPublicInteractionCategoryAsync`、`GetInteractions`）。
      Controller 只剩 `POST`（互動切換）與 `POST best-answer`；互動紀錄不再能從前台 API 查詢（修正紀錄 31 的權限檢查隨端點一起移除），管理員看檢舉用後台的檢舉清單
    - 保留 `me/replies`、`me/comments`：不是舊版論壇使用的，前端目前也沒有呼叫（修正紀錄 71 已刪除）
    - 測試：分頁測試（`PagingTests`、`SqlServerPagingTests`）改測 `ThreadApi` / `ThreadService` 的回文分頁；`SecondAuditMediumTests` 的 4 個互動查詢權限測試改為確認這些端點對匿名、會員、管理員都回 404 / 405
70. 論壇標題搜尋（導覽列的搜尋框原本註解掉，見修正紀錄 38）：
    - 導覽列搜尋框（桌面版）恢復，送出時前往 `/forum?q=關鍵字`（在論壇列表頁時保留目前的分類，從第 1 頁開始；空白送出回到 `/forum`）；在論壇列表頁時顯示目前的關鍵字，其他頁面為空
    - 論壇列表頁（`ForumHomeView.vue`）排序旁加上搜尋框（手機版也能用），關鍵字和分類 / 排序 / 頁碼一樣放在網址（`?q=`），可以和分類一起使用、上一頁會回到原本的搜尋；
      副標題顯示「標題包含「…」」，沒有結果時顯示「找不到標題包含「…」的文章」與「清除搜尋」
    - 使用既有的 `GET api/ContentApi?keyword=`（後端沒有改動）：**只比對標題**（內文存成檔案，見檢查清單 41），列表同時列出主題與回文（回文的標題是「Re: 主題標題」，所以也會被搜到）
    - 關鍵字前後空白去掉、最長 200 字（與標題上限相同，`utils/forumSearch.ts`）；後端的 `keyword` 原本沒有長度限制（修正紀錄 72 已加上）
    - 測試：`utils/forumSearch.test.ts`；以 Playwright 攔截 API 實測：首頁導覽列搜尋、列表頁改關鍵字、搭配分類、沒有結果、清除搜尋（保留分類）、上一頁同步兩個輸入框、輸入法選字的 Enter 不送出、空白送出，沒有 JS 錯誤
71. 刪除前端沒有呼叫的 `GET api/ContentApi/me/replies`（我的回文）、`GET api/ContentApi/me/comments`（我的留言）：會員中心只有「我的文章」（`me/posts`）、按讚、收藏，
    沒有列出自己的回文 / 留言的頁面。`ContentService.GetUserContents` 仍由 `me/posts` 與個人頁（`user/{userId}/posts`）使用。要做「我的回覆」頁面時從 git 歷史取回
72. 論壇重寫後的三個小問題：
    - **搜尋關鍵字長度**：`GET api/ContentApi?keyword=` 超過標題上限（`ContentLimits.MaxTitleLength`，200 字）回 400（原本只有前端限制）。測試 `ForumListApiTests`
    - **留言回覆的連結**：`GET api/ThreadApi/locate/{id}` 多回傳 `commentId`（所屬的留言），網址加上 `?comment={留言 ID}`，展開該留言的回覆並捲動到留言回覆本身。
      留言 / 留言回覆不在第一頁時會繼續載入到找到為止（原本只找第一頁）；只有連結指向的那個列表會這樣，手動展開的留言仍只載入一頁。測試 `ThreadApiTests`
    - **多分頁登出**：`composables/useLogoutSync.ts`（`App.vue`）監聽其他分頁移除 localStorage 的 `auth`（只有 `authStore.logout` 會移除，登入逾時是改寫），
      這個分頁也改為未登入、再刪一次草稿，在需要登入的頁面導向登入頁。開著的編輯器顯示「你已登出…」並停止自動儲存，輸入的內容留在畫面上。
      通知較晚收到、其他分頁已重新登入時不改成未登入（會覆寫新的登入紀錄）：同一位會員維持原狀，別的會員則改用目前登入的會員。測試 `useLogoutSync.test.ts`
    - 以 Playwright 攔截 API 實測：第 2 頁的留言與留言回覆連結、回文連結、手動展開只載入一頁；兩個分頁登出後草稿不再出現（繼續輸入、關閉分頁都不會存回去）、會員中心導向登入頁
73. 沒有設定 Google 登入金鑰（`Authentication:Google:ClientSecret`）時，後端每個請求都回 500（以 Docker 資料庫實測新版論壇時發現，先寫測試重現，`GoogleNotConfiguredTests`）：
    Google 方案會在每個請求初始化，缺少金鑰時丟例外，連不需登入的頁面也打不開。
    - `Program.cs` 只在 ClientId 與 ClientSecret 都有值時註冊 Google 方案，否則啟動時記錄一次警告，其他功能照常
    - `GET api/AuthApi/login-google` 在停用時導回前端 `/auth?googleError=unavailable`，登入頁提示「目前無法使用 Google 登入」

## 全專案檢查結果（2026-11）

點數商城以外的前後端模組已全部檢查過。🔴 1～5、6（金鑰已撤銷）、7～25 已修正（見修正紀錄 6～9、12～29、38）。
程度：🔴 嚴重（可直接被利用，影響點數 / 帳號 / 資料）、🟠 高、🟡 中、⚪ 低。
第二次全專案檢查 26～44 已全部修正（見修正紀錄 30～40）。

### 🔴 嚴重（1～5 已修正）

1. ~~`add-reward` 會員可自訂點數~~ 2. ~~後台點數頁面沒有登入檢查~~ 3. ~~會員 API `[Authorize]` 被註解掉~~
4. ~~客服聊天沒有權限與擁有者檢查~~ 5. ~~其他沒有登入檢查的 API~~

### 🟠 高

6. ~~API 金鑰提交進 git 歷史~~（`GeminiApiKey`、`TmdbApiKey` 已於 2026-11 撤銷並重新產生；舊值仍在 git 歷史但已失效。
   金鑰只放 user-secrets 或環境變數，`appsettings*.json` 保持空字串）。
   ECPay 目前放的是綠界公開的測試帳號（`3002607`），正式上線時正式金鑰不可放進 repo。
7. ~~任務進度可以自己增加~~（`increment` API 已刪除，見修正紀錄 6）
8. ~~點數併發問題~~（見修正紀錄 12）
9. ~~ECPay 回呼冪等性~~（見修正紀錄 12）
10. ~~聊天室 XSS~~（含後台客服頁面，見修正紀錄 13）
11. ~~聊天圖片上傳~~（見修正紀錄 13）

### 🟡 中

12. ~~CSRF~~（見修正紀錄 14）
13. ~~論壇互動可以送出任意分類、按讚任務可重複觸發~~（見修正紀錄 16）
14. ~~委託任務沒有取消流程~~（見修正紀錄 18）
15. ~~沒有登入嘗試次數限制~~（見修正紀錄 14）
16. ~~儲值金額沒有驗證~~（見修正紀錄 16）
17. ~~會員可以替自己加道具~~（`POST api/Inventory/add` 已刪除，見修正紀錄 16）

### 🟠 部署 / 維運（2026-11-04 檢查）

18. ~~網址寫死~~（已修正，見修正紀錄 7）
19. ~~資料庫無法重建~~（已補 `docs/database/schema.sql`、`seed.sql` 與 Docker 資料庫，見修正紀錄 7、8）
20. ~~沒有 CI~~（已加 build 檢查，見修正紀錄 9；自動化測試仍未建立）
21. ~~上傳檔案在 git 與 wwwroot~~（見修正紀錄 21、29：新的上傳檔寫到 `App:UploadRoot`，舊檔已從 git 移除，以 `scripts/copy-legacy-uploads.sh` 搬到 `UploadRoot`）。
    git 歷史已改寫，clone 115 MB → 32 MB（見修正紀錄 39）。
22. ~~**前端效能 / 結構**~~（見修正紀錄 15、26、38）：~~Vuetify 全量匯入~~、~~頁面沒有延遲載入~~、~~只有全域 axios 處理 401~~、~~重複載入 Bootstrap 5.3 CSS~~。
    `forumStore.js` 已拆分（2,744 行 → 約 230 行的 state / getters + `stores/forum/` 底下的輔助模組與 6 組 actions），
    `TopicListView.vue` 已拆分（2,755 行 → 外層 82 行 + `ThreadDetailView.vue`、`TopicList.vue` 兩個視圖元件與 8 個 composable，見 `incode.Vue/CLAUDE.md`）。
    論壇頁 JS 615 KB → 153 KB（Tiptap 編輯器改為開啟時才載入，見修正紀錄 38）。
23. ~~前端呼叫不存在的後端端點~~（見修正紀錄 17）
24. ~~套件：Tiptap 漏洞、前端沒有 lockfile~~（見修正紀錄 19）
25. ~~後端分層~~（前台 API 與 Hub 已完成，見修正紀錄 27；後台 MVC 的 15 個 CRUD 頁面逐模組改走服務層，見修正紀錄 42～45；已全部完成）

## 第二次全專案檢查（2026-11-11）

重讀整個專案（後端 API、服務、後台、設定，前端的路由、API 層與 HTML 顯示路徑）後新發現的問題。26～39 已修正（見修正紀錄 30～33）；40～44 已修正（見修正紀錄 34～37、40）。
編號接續上一份清單。都是讀程式碼得出的，尚未實際重現（檢查環境沒有 .NET SDK / Docker）；修正時請先寫出重現步驟或測試。
前端當時 `npm test` 76 項通過、`npm run build` 成功。

### 🔴 高（一般會員可直接利用，已修正，見修正紀錄 30）

26. ~~**論壇內文 HTML 檔可在後端網域執行腳本（儲存型 XSS）**~~：`ContentService.SaveContentBodyAsync` 把會員送來的 HTML 原樣寫成
    `/contents/content-xxx.html`，由後端以靜態檔提供。前端顯示有經 DOMPurify，但直接開啟該檔案網址不會過濾，腳本在後端網域執行：
    同源請求會帶後台 Cookie、Origin 檢查也視為自己，誘導管理員點連結即可操作後台（對會員同樣有效）。
    方向：存檔前在伺服器端過濾，或對 `/contents/` 回應加 `Content-Security-Policy: sandbox` 與 `X-Content-Type-Options: nosniff`
    （改版前的舊檔已搬到 `App:UploadRoot`，見修正紀錄 29；尚未執行搬檔腳本的環境，wwwroot 可能還有舊檔）。
27. ~~**後台首頁可被會員暱稱注入腳本**~~（暱稱規則見修正紀錄 38）：`Views/Home/Index.cshtml` 以 `@Html.Raw(JsonConvert.SerializeObject(...))` 把發文數前 10 名的暱稱
    輸出到 `<script>` 內；暱稱沒有格式限制（`RegisterDto` / `UpdateUserDto`，最長 150 字），Newtonsoft 預設不跳脫 `<`，
    暱稱含 `</script><script>…` 會在管理員登入後的首頁執行。方向：改用 `Json.Serialize` 或跳脫 HTML，並限制暱稱字元與長度。
28. ~~**並行取消 / 修改訂單會重複退點**~~：`OrderService.CancelOrderAsync`、`UpdateOrderItemsAsync` 在交易與點數鎖之前就讀取訂單狀態與明細
    （`OrderApiController` 的狀態檢查也在鎖之前）。兩個並行的取消請求都讀到「待處理」，第二個拿到鎖後用舊資料再退一次點、再加一次庫存；
    並行修改數量同理。`Orders` 沒有 rowversion，`ConcurrencyTests` 沒有涵蓋這條路徑。方向：拿到鎖後在交易內重新讀取訂單再判斷，並補併發測試。

### 🟡 中

29. ~~**打賞紀錄洩漏 Email**~~（見修正紀錄 31）：`PointLogService.TipAsync` 把對方的 Email 寫進點數紀錄副標（「給 xxx@…」「來自 xxx@…」），
    打賞 1 點就能取得任何發文者的 Email。改用暱稱；已寫入的舊紀錄也要處理。
30. ~~**「我的收藏」顯示的是隱藏的文章**~~（見修正紀錄 31）：`ContentApiController.GetMyBookmarkedContents` 以分類 ID 2（隱藏）查詢，收藏是 3。
    改用 `InteractionCategoryIds.Bookmark`（`ContentService.GetContents` 裡寫死的 `hideCategoryId = 2` 等也一併改用常數）。
31. ~~**互動紀錄可匿名查詢**~~（見修正紀錄 31）：`GET api/ContentInteractionApi?userId=`、`GET api/ContentInteractionApi/content/{id}` 不需登入，
    回傳每筆互動的 UserId，可查出誰檢舉、隱藏、收藏了什麼。
32. ~~**AI 客服的「查詢」是寫死的假資料**~~（見修正紀錄 33）：`ChatMessagesApiController` 的 `GetProductInfo` / `SearchContents` / `PointLogs` 回固定內容
    （例如餘額 1500、userId 1），會員問點數會得到錯的答案。另外 `firstResponse.Split('|')[1]` 沒有檢查長度（AI 回覆格式不符時 500）。
33. ~~**請求大小沒有限制**~~（見修正紀錄 32）：全站上限 500 MB（`Program.cs` 的 Kestrel / FormOptions），文章標題、內文、聊天訊息沒有長度限制；
    `POST api/User/images`（大頭貼）允許匿名且沒有速率限制，可塞滿磁碟。
34. ~~**聊天沒有速率限制**~~（見修正紀錄 32）：每則訊息最多呼叫 2 次 Gemini，「生圖」另呼叫付費 API（`GeminiService.GenerateImageAsync`），可被刷費用。
35. ~~**Google 登入同名會 500**~~（見修正紀錄 33）：`username` 有唯一索引，`UserService.CreateGoogleUserAsync` 直接用 Google 顯示名稱，
    第二位同名（或都沒有名稱）的使用者建立帳號失敗。
36. ~~**委託過期沒有處理**~~（見修正紀錄 33）：有人回覆後不能取消，委託人不選最佳解答時預扣點數永遠卡住；截止日期過後也不會退款或結案。
37. ~~**綠界測試金鑰是公開的**~~（見修正紀錄 32）：以 `appsettings.json` 的測試 HashKey / HashIV，任何人都能偽造付款成功通知替自己加點；
    對外公開的環境不可使用這組（回呼也沒有檢查 `SimulatePaid`）。
38. ~~**分頁參數沒有檢查**~~（見修正紀錄 32）：`ContentService.GetContents` / `GetChildrenByContentId` 等，`pageSize=0`、`page=0` 會 500，極大的 `pageSize` 會一次撈全部。
39. ~~**前端測試套件漏洞**~~（見修正紀錄 33）：`npm audit` 回報 3 個（2 個 critical：`tinypool`；1 個 moderate：`@vitest/mocker`），只影響開發與 CI、不進正式建置；
    修正需升級 vitest 5（破壞性更新）。

### ⚪ 低 / 功能缺口

40. ~~帳號：註冊不驗證 Email；重設密碼後舊的登入 Cookie 仍有效；後台 Cookie 沒有停用檢查；會員沒有「修改密碼」功能；
    Google 帳號用密碼登入會 500；瀏覽器同時有後台 Cookie 時使用 Google 登入會覆蓋後台登入~~（見修正紀錄 34、36）。
41. ~~發文：`Type`、父文章、分類都不驗證；「發文 + 委託」不是同一個交易、委託標題 / 詳情未編碼；分類統計算進已刪除的文章；
    可以編輯已刪除的文章~~（見修正紀錄 34、37）。關鍵字搜尋只搜標題（內文存成檔案，決定維持）；前端導覽列的搜尋框原本沒有接到功能（先註解，見修正紀錄 38；修正紀錄 70 已接上論壇標題搜尋）。
42. ~~`content_interaction`、`follow` 沒有唯一索引，連點兩下可能寫入兩筆（按讚數虛增）~~（見修正紀錄 35；`follow` 原本就有主鍵，問題是同時追蹤時 500）。
43. ~~後台：`PointLog`、`PointRecharge` 可以直接新增 / 修改 / 刪除（餘額手填，會破壞帳本連續性；把儲值改成 success 不會加點）；
    沒有檢舉清單、不能下架文章；`Account/Logout` 沒有防偽 token；會員列表每位會員各查一次登入紀錄；後台改 Email 不檢查重複~~（見修正紀錄 34、40）。
44. ~~其他：公開個人頁顯示點數餘額；大頭貼網址可填任意外部網址；`SelectBestAnswerAsync` catch 後沒有記錄 log；道具使用不是原子扣減~~（見修正紀錄 34）。

## 第三次全專案檢查（2026-11-24）

重讀整個專案（後端 API、服務、後台 Controller / View，前端顯示內容的方式）後新發現的問題，編號接續上一份清單。45～56 已全部修正（見修正紀錄 48～54）。
45、46 已用暫時的測試重現（測試未提交），其餘是讀程式碼得出的；修正時請先寫出重現測試。

### 🔴 嚴重

45. ~~**任務獎勵可以重複領取**~~（已修正，見修正紀錄 48）：`MissionProgressService.ClaimRewardAsync` 只在 `RewardedAt` 落在本週期時拒絕，
    但每個週期本來就有各自的進度列，昨天已領過的每日任務進度今天再領會通過（測試：`Ok=True`，多拿 50 點）。
    連續登入 N 天後，每天可以對每筆舊進度各呼叫一次 `POST api/MissionProgressApi/claim-reward`；畫面不顯示按鈕但 API 照收。
    每週 / 每月 / 每年任務相同。方向：`RewardedAt` 已有值就拒絕，補跨日測試。

### 🟠 高

46. ~~**會員 Cookie 的 Admin 角色不會重新檢查**~~（已修正，見修正紀錄 49）：管理員從前台（`AuthApi/login`）登入時，會員 Cookie 帶 `Role=Admin`
    （7 天、自動延長）；`MemberCookieValidator.ValidateAsync` 只檢查啟用與登入戳記，不檢查角色。降為一般會員後
    `GET api/User`（所有會員 Email）、`POST api/User/{id}/deactivate` 仍回 200；讀任何人的聊天紀錄（`GetHistory`）、
    加入客服群組、限管理員的互動查詢也一樣。方向：會員 Cookie 驗證時一併比對角色，或會員 Cookie 不放 Admin 角色。

### 🟡 中

47. ~~**任務進度同時觸發回 500，主要操作卻已完成**~~（已修正，見修正紀錄 50）：兩個「本週期第一次」的觸發同時進來（同時兩則回覆、登入 + 發文），
    `UpdateMissionProgressAsync` 撞唯一索引 `UX_User_Mission_Cycle`，例外沒有攔下；`CreateContent` 已存好文章卻回 500，
    使用者重試就重複發文。按讚、登入同一路徑。`ClaimMissionAsync` 以錯誤訊息字串判斷，應改用 `DbErrors.IsUniqueViolation`。
    尚未重現（需要 SQL Server）。
48. ~~**停用的論壇分類在前台仍顯示**~~（已修正，見修正紀錄 51）：`CategoryService.GetCategoriesAsync` 不依狀態過濾，`CategoryDto` 沒有狀態欄位；
    停用後仍列出，但在該分類發文失敗（「分類不存在或已停用」）。會員也能在停用的分類底下新增子分類。
49. ~~**已刪除 / 已下架的文章仍可讀取**~~（已修正，見修正紀錄 52）：內文檔 `/contents/*.html` 在作者刪除或後台下架後仍可直接用網址開啟，
    每次編輯留下的舊版本也都是公開的；後台下架違規內容實際上沒有移除內容。
50. ~~**已登入會員可以塞滿磁碟**~~（已修正，見修正紀錄 53）：`POST api/images/upload` 每個請求最多 100 MB、沒有速率限制；
    每次發文 / 編輯都寫一個新的內文檔（最多 500 萬字元）、沒有速率限制，編輯後舊檔不刪除。

### ⚪ 低

51. ~~商城：`OrderItemRequest.Quantity` 沒有 `[Range]`，`TotalPoint += qty * point` 是沒有溢位檢查的 int 運算，
    庫存 × 單價超過約 21 億時總點數變負數、不扣點；會員端 `NewShippedRequest` 收件資料與備註沒有 `[StringLength]`（太長在 SQL Server 500，後台已有限制）。~~（已修正，見修正紀錄 54）
52. ~~後台會員編輯的「重設密碼」欄位沒有作用（`MemberController.Edit` 寫入雜湊的那行被註解，仍顯示成功）；
    修改 Email 時 `EmailVerified` 維持原值；可以在這頁停用自己（API 有擋）。~~（已修正，見修正紀錄 54）
53. ~~標題很長的文章打賞失敗：`display_source` 為 `nvarchar(200)`，「收到打賞〈標題〉」最長 206 字，標題 195 字以上 500。~~（已修正，見修正紀錄 54）
54. ~~分頁：`Paging.Normalize` 沒有限制 `page` 上限，`page=2147483647` 使 offset 溢位為負數，SQL Server 500；
    `GET api/ContentApi/{id}/comments` 默默限制 100 筆（前端沒有使用，可以刪除）。~~（已修正，見修正紀錄 54）
55. ~~登入回應透露帳號狀態：停用帳號與 Google 帳號在比對密碼前就回傳專屬訊息，可以查出哪些 Email 是這兩種帳號。~~（已修正，見修正紀錄 54）
56. ~~其他：同時送出可在同一篇文章建立兩個委託（只影響發文者自己的點數）；綠界回呼沒有檢查金額與商店代號（多一層保護）；
    Gemini API Key 放在網址查詢字串（改用 `x-goog-api-key` 標頭）；聊天 API 接受任意 SignalR `ConnectionId`；
    後台登入不寫登入紀錄；會員可建立 100 字的分類名稱，後台表單只允許 50 字，無法編輯這些分類。~~（已修正，見修正紀錄 54）

## PR 與 Commit 審查流程（新增規則）

- 開始修改前先查看 `git status`，閱讀 `docs/CODE_REVIEW.md`、`docs/TESTING.md` 與相關模組文件；前端另遵循 `incode.Vue/CLAUDE.md`。
- 先追蹤 API、Service、資料模型與前端呼叫流程，避免只修單一端而破壞契約；同一功能的前後端變更應在同一分支／PR。
- 不可自行發明業務規則、DB 欄位、API 或權限；資料結構變更需同步 schema、migration script 與測試。
- 每次 commit 前執行 `/code-review`；若目前環境沒有此指令，明確說明並逐項手動套用 `docs/CODE_REVIEW.md`，不可聲稱已執行。
- Critical／High findings 必須先處理；Medium／Low findings 應在 PR 中記錄處理方式及風險。
- 執行後端 build／test 與前端 lint／typecheck／test／build；涉及 SQL Server 併發行為時另跑專屬測試。
- PR 使用 `.github/PULL_REQUEST_TEMPLATE.md`；CI 尚未完成或失敗時不得宣稱檢查通過。
- 測試結果只描述實際執行內容；本機未執行、環境不支援或 CI 尚未完成者明確標示。
