# CLAUDE.md

本檔案提供給 Claude Code（與接手的開發者）在此專案工作時的背景、慣例與目前進度。
專案目前由個人維護。本資料夾位於前後端合一的 repo 中，後端在同層的 `../incode.MVC/`（ASP.NET Core 10），
根目錄的 `CLAUDE.md` 有整體架構、後端慣例與全專案檢查清單。

## 專案概觀

- Vue 3（`<script setup>`）+ Vite + Pinia（`pinia-plugin-persistedstate`）+ Vue Router
- UI：Bootstrap 5（CSS 只來自 Material Kit 內建的 5.2，**不要再 import `bootstrap/dist/css`**；5.3 專屬的工具類別補在 `src/assets/css/bootstrap53-utilities.css`。JS 與 bootstrap-icons 仍由 `main.js` 載入）、Vuetify、SweetAlert2、Material Kit 套版（樣式 `src/assets/scss/`、外掛 `src/material-kit.js`、版面 `src/components/layout/`）
- 後端 API：`VITE_API_BASE_URL`（開發為 `https://localhost:7190/api`），圖片等靜態檔：`VITE_BASE_URL`
  （**不要在程式中寫死後端網址**，一律讀這兩個變數；正式環境以 `.env.production` 覆寫）
- 登入：後端 Cookie 驗證，axios 必須帶 `withCredentials: true`
  - 全域 `axios`：`main.js` 設定 `axios.defaults.withCredentials` / `baseURL`
  - `src/api/request.ts` 的 `apiClient`（回應攔截器直接回傳 body，型別以 `ApiClient` 描述：`apiClient.get<T>()` 回傳 `Promise<T>`）、`src/api/pointClient.ts`：`axios.create` 建立時就複製預設值，所以自己設定了 `withCredentials: true`
  - 401 處理統一在 `src/api/authInterceptor.ts`（三個 axios 都有安裝；**新增 axios 實例時也要 `installAuthInterceptor()`**）：
    已登入狀態收到 401 → 清除登入狀態、提示「登入已逾時」並導向登入頁（`?redirect=` 回原頁）；
    未登入時全域 axios 導向登入頁，`apiClient` / `pointClient` 只把錯誤拋給呼叫端
- **色票**：`src/assets/css/theme.css` 定義 `--incode-light` / `--incode-accent` / `--incode-primary` / `--incode-dark` 與深淺色（依用途命名；半透明用 `rgba(var(--incode-xxx-rgb), 0.3)`），
  元件樣式一律用這些變數，不要寫死色碼。Vuetify 的 `color` 屬性用主題色名稱（`primary`、`accent`、`brand-dark`、`brand-light`，`src/plugins/themeColors.js`），不要傳 `var()`
  （Vuetify 無法算出對比的文字顏色）。Bootstrap / Material Kit 的 `primary` 在 `src/assets/scss/material-kit/custom/_variables.scss`。改色時三處一起改
- **Vuetify**：元件由 `vite-plugin-vuetify` 自動匯入（不要 `import * as components`）。圖示為 SVG，
  只有 `src/plugins/vuetifyIcons.js` 登記的 `mdi-xxx` 會顯示，**用新圖示要先在那裡登記**；沒有 MDI 字型 CSS，不能寫 `<i class="mdi mdi-xxx">`
- **儲值流程**：`Recharge.vue` 建立訂單後把訂單編號存到 sessionStorage（`utils/rechargeOrder.ts`）再送出綠界表單；
  綠界導回 `/recharge-result`，以 `GET PointRechargeApi/order/{orderNo}` 輪詢實際狀態（不要假設付款成功）
- **任務**：只有平台任務可以「接取」（`taskStore.claimTask`）；委託任務是到討論串回覆，由委託人選最佳解答。
  任務大廳的列表用 `taskStore.filteredMissions` / `filteredEntrusts`（篩選與排序都在 store）；「我的任務」的一筆是 `MyMission`（以 `isEntrust` 區分平台任務與委託，模板中用它縮小型別）。
  頁面上的抽屜 z-index（1090～1100）高於 SweetAlert（1060），從抽屜中跳出 SweetAlert 前要先關閉抽屜
- **論壇（重寫中，分 4 批，見根目錄修正紀錄 65～67）**：`/forum` 是新版列表頁 `views/contents/ForumHomeView.vue`（條件在網址 `?category=&sort=&page=`，狀態在 `stores/contents/topicListStore.ts`，元件在 `components/contents/forum/`）；
  發新主題（含委託）與個人頁的「編輯」用新版編輯器 `components/contents/forum/ComposeDialog.vue`（`target`：`{ mode: "post", categoryId }` 或 `{ mode: "edit", contentId, title, body }`）。
  草稿**每種內容一份**（新主題一份、每篇文章的編輯各一份），輸入時自動存在 localStorage（`utils/forumDraft.ts`，以會員 ID 區分；`composables/useDraftAutosave.ts`），
  送出成功或「捨棄草稿」時刪除；檢查與送出內容在 `utils/forumCompose.ts`（長度與後端 DTO 相同）。
  新版討論串頁 `views/contents/ThreadView.vue` 開發期間在 `/forum/t/:id`（資料來自 `api/threadApi.ts`，內文 HTML 已附在回應中，顯示前一律 `normalizeRichContent`；
  貼文卡片、留言共用的動作用 `composables/useThreadContext.ts` 注入）；`/forum/:id` 仍是舊版（`ForumView.vue`，回覆 / 留言 / 在討論串中編輯仍用舊的 `NewTopicModal` 與 `forumStore` 的草稿側欄），第 4 批切換。新程式放新的資料夾、用 TS，不要再擴充舊的 `forumStore`；
  列表用後端回傳的 `excerpt` / `thumbnailUrl` / 大頭貼，不要再逐篇下載內文
- **論壇編輯器**：`components/contents/TiptapEditor.vue`（Tiptap 3）。ProseMirror 相關 import 一律用 `@tiptap/pm/*`，
  不要直接 import `prosemirror-*`（版本不同時 `instanceof` 會失效）；StarterKit 已內含 Underline / Link，不要重複加入
- **電影（TMDB）**：首頁 `MovieCarousel.vue` 與 `/movie/:id`（`MovieDetailView.vue`）只呼叫後端 `api/MovieApi/*`（`api/movieApi.ts`），不要在前端直接打 TMDB 或放 Token。
  圖片網址由 `utils/movie.ts` 的 `tmdbImage(path, size)` 組成（後端只回相對路徑）；頁面要保留 `TmdbAttribution.vue` 的標示（TMDB 官方 logo + 聲明文字，條款要求）
- **路由**：新頁面一律 `component: () => import("@/views/...")` 延遲載入（只有首頁直接 import）
- 論壇內文以 `components/common/HtmlIframe.vue` 顯示（sandbox 固定為 `allow-same-origin allow-popups allow-popups-to-escape-sandbox`）。
  **不要加 `allow-scripts`**：與 `allow-same-origin` 同時存在時 sandbox 形同無效
- `v-html` 前一律過濾：論壇內容用 `utils/sanitizeHtml.ts`；聊天訊息用 `ChatWidget.vue` 的 `toSafeHtml`（使用者輸入跳脫為純文字，其餘以 DOMPurify 過濾）
- **帳號安全**：會員中心（`UserIndex.vue`）卡片的「修改密碼」（`components/users/ChangePasswordDialog.vue`，Google 帳號不顯示；
  錯誤訊息顯示在對話框內，SweetAlert 會被 `v-dialog` 的遮罩蓋住）與 Email 未驗證提示（重寄驗證信）；驗證信連結為 `/verify-email`（`VerifyEmailView.vue`）。
  `userProfile.emailVerified` / `isGoogleAccount` 只有看自己時才有值
- 登入狀態：`src/stores/users/auth.ts`（`App.vue` 掛載時呼叫 `checkAuth()`）。
  元件中請用 `computed(() => authStore.isAuthenticated)`，**不要**存成常數（會失去響應式）

## 目錄

依「類型分層 + 模組子資料夾」組織，模組名稱與後端一致：`chat`、`contents`（論壇）、`point`（點數 / 任務 / 儲值）、`pointshop`、`users`。
資料夾一律小寫，元件 / 頁面檔名 PascalCase，import 一律使用 `@/` 絕對路徑。

```
src/
├── main.js / App.vue / material-kit.js
├── plugins/vuetifyIcons.js  Vuetify 用到的 MDI 圖示（SVG）
├── router/index.ts
├── api/                    後端 API 呼叫
│   ├── request.ts          共用 axios (apiClient，baseURL = VITE_API_BASE_URL，回傳 body)
│   ├── authInterceptor.ts  所有 axios 共用的 401 處理
│   ├── pointClient.ts      點數模組用的 axios (baseURL = VITE_BASE_URL，呼叫路徑自帶 /api)
│   └── contentApi.ts / contentInteractionApi.ts / threadApi.ts / imageApi.ts / movieApi.ts / pointShopApi.ts
├── types/                  API 型別：api.ts（ResultDto<T>、PagedResult<T>）、chat / contents / movies / point / pointShop / users（對照後端 Dtos/）
├── stores/                 Pinia（全部為 TS）
│   ├── contents/           新版論壇：topicListStore（列表頁，不 persist）
│   ├── chatStore.ts / forumStore.ts   舊版論壇；forumStore 只放 getters，state 在 forum/state.ts，actions 與輔助函式在 forum/
│   ├── forum/              論壇 store 的輔助模組（state 型別與初始值、context（actions 的 this 型別）、caches 快取 Map、topicQuery、bestAnswerCache、contentHtml、avatars、normalizers、entrustMeta、constants、loose）
│   │   └── actions/        依功能分組的 actions（category / topic / thread / compose / interaction / ui），在 forumStore.ts 以 `...xxxActions` 展開
│   ├── point/              missionStore / pointStore / taskStore
│   ├── pointshop/          cartStore (persist)
│   └── users/              auth / user
├── views/                  路由頁面
│   ├── HomeView.vue / NotFoundView.vue
│   ├── contents/ForumHomeView.vue（新版列表）/ ThreadView.vue（新版討論串，/forum/t/:id）/ ForumView.vue（舊版，討論串頁）
│   ├── movies/MovieDetailView.vue
│   ├── point/  pointshop/  users/
├── components/
│   ├── layout/             NavbarDefault / FooterCentered (套版)
│   ├── common/             HtmlIframe
│   ├── chat/               ChatWidget (全站客服)
│   ├── movies/             MovieCarousel (首頁近期上映輪播) / TmdbAttribution
│   ├── contents/forum/     新版論壇元件：CategoryNav / TopicCard / ComposeDialog（編輯器）/ EntrustFields / CategoryCreateForm / ThreadPostCard / CommentList
│   ├── contents/           舊版論壇：TopicListView（外層卡片，量測寬度）→ ThreadDetailView（詳情）/ TopicList（列表）；其餘為 ThreadPost、InteractionButtons、NewTopicModal 等
│   ├── point/  users/
│   └── pointshop/          Cart (全站購物車側欄，掛在 App.vue) 與商城元件
├── composables/            （全部為 TS）useForumPost / useLoginGuardAlert / useDraftAutosave（新版編輯器的草稿自動儲存）/ useThreadContext（新版討論串頁的共用動作）/ useWindowsWidth / useAddToCart / useDesktopExpand；
│                           論壇列表與詳情：useForumNavigation / useTopicListLayout / useTopicSort / useTopicInteractionHandlers /
│                           useForumInteractionSync / useThreadReply / useThreadPagination / useBestAnswer
├── utils/                  （全部為 TS）contentBody / sanitizeHtml / safeChatHtml / html（escapeHtml）/ apiError / postPreview / missionDisplay（「我的任務」的標題 / 狀態文字，MyTask 與會員中心共用）/ forumCategories（分類樹）/ relativeTime / forumDraft（編輯器草稿）/ forumCompose（編輯器表單檢查）/ forumThread（討論串頁的小工具）/ pointShopUtils / pointShopSwal / avatar / pagination / movie / rechargeOrder
└── assets/                 css (含 pointshop.css) / scss (Material Kit) / js (Material Kit 外掛) / fonts / img
```

## 點數商城

| 位置 | 內容 |
|---|---|
| `views/pointshop/` | `ProductView`（商品列表 / 詳情的父頁）、`OrderView`、`CheckoutView` |
| `components/pointshop/` | `Cart`、`ProductGrid`、`ProductCard`、`ProductDetail`、`FilterPanel`、`OrderList`、`OrderItem`、`FilterOrder`、`CheckoutCart`、`CheckoutForm` |
| `api/pointShopApi.ts` | API 呼叫（型別在 `types/pointShop.ts`） |
| `stores/pointshop/cartStore.ts` | 購物車 (persist)；`addToCart` / `updateQuantity` 不超過庫存；`syncWithProducts` 以最新商品資料同步 |
| `utils/pointShopSwal.ts` | SweetAlert 共用設定與 `alertSuccess` / `alertError` / `alertWarning` / `confirmDialog` |
| `utils/pointShopUtils.ts` | `productImageUrl`、`ORDER_STATUS`、`validateShipping`、日期格式、`ensureOk` / `errorText` / `isBusinessError` |
| `composables/useAddToCart.ts`、`useDesktopExpand.ts` | 加入購物車 + 提示、篩選面板桌面版預設展開 |
| `assets/css/pointshop.css` | `.btn-custom-primary` 與篩選面板共用樣式（由商城頁面與 Cart 匯入） |

### 慣例

- **錯誤處理**：後端業務失敗回 4xx + `{ ok: false, message }`（舊 API 可能是 200 + `ok: false`）。
  成功路徑用 `ensureOk(res)`，失敗用 `errorText(error)` 顯示訊息、`isBusinessError(error)` 判斷是否要重新整理資料。
- 提示框一律用 `pointShopSwal.ts`，不要每個元件自己寫 `didOpen` 改按鈕顏色。
- 插入 SweetAlert `html` 的使用者輸入要先 `escapeHtml()`。
- 訂單狀態用 `ORDER_STATUS`，會員只能修改 / 取消「待處理」訂單（後端也會檢查）。
- 訂單明細在展開訂單時才載入（`OrderItem.vue`），列表重新整理時不要清空列表（保留展開狀態）。
- 搜尋用 debounce + 請求序號，只採用最後一次回應。

## 建置與驗證

- `npm ci`（依 `package-lock.json` 安裝；新增 / 升級套件用 `npm install <套件>` 並一併提交 lockfile）、`npm run dev`、`npm run build`
- `vite.config.js`：`incode.Vue/` 下有 `key.pem` / `cert.pem`（已 gitignore）時 dev server 使用 HTTPS，沒有時改為 HTTP；`npm run build` 不需要憑證
- CI（repo 根目錄 `.github/workflows/ci.yml`）在 Linux 執行 `npm ci` + `npm run lint` + `npm run typecheck` + `npm test` + `npm run build`，匯入路徑大小寫錯誤會讓 PR 檢查失敗
- `npm run lint`（ESLint 9 flat config `eslint.config.mjs`：`eslint:recommended` + `vue/flat/essential`，CI 會執行，有錯誤時 PR 檢查失敗）、`npm run lint:fix`；
  格式交給 Prettier（`npm run format`，ESLint 不檢查格式；既有檔案尚未整批格式化，不要順手整檔格式化造成大 diff）
- **TypeScript（逐步導入中）**：`tsconfig.json`（`@vue/tsconfig` + `allowJs`），`npm run typecheck`（`vue-tsc --noEmit`，CI 會執行）。
  只檢查 `.ts` 與 `<script setup lang="ts">` 的 `.vue`（strict），`.js` 與 JS 的 `.vue` 不檢查（`checkJs: false`），兩者可以互相 import。
  **新檔案用 TS 寫**；修改既有元件時可以順手改成 `lang="ts"`，不要一次大量轉換。ESLint 對 `.ts` 另外套用 `typescript-eslint` recommended。
  `src/api/`、`src/stores/`、`src/composables/`、`src/utils/`、`src/router/` 已全部改為 TS，元件依模組逐步改為 `lang="ts"`（論壇 `components/contents/`、`views/contents/` 之外已全部完成；論壇考慮重寫，暫不轉換），API 型別在 `src/types/`（對照後端 `Dtos/`，後端輸出 camelCase，**不要再寫大寫開頭 / snake_case 的欄位備援**）；
  改後端 DTO 時同步修改這裡。import TS 檔不要寫 `.js` 副檔名（`@/api/request`、`@/stores/forumStore`），Vite 只在 TS 檔內才會把 `.js` 對應到 `.ts`。
  - 論壇 store 的 actions 分散在 `stores/forum/actions/*.ts`，每個方法的第一個參數寫 `this: ForumStoreContext`（`stores/forum/context.ts`：state + getters + 所有 actions）並**標註回傳型別**
    （actions 互相呼叫形成型別循環，沒有標註會變成 any）；新增 getter 時同步修改 `ForumGetters`（`forumStore.ts` 會檢查兩者一致）。
    state 的型別與初始值在 `stores/forum/state.ts`，**forumStore 有 persist**，改 state 結構要考慮使用者 localStorage 中的舊資料
  - 元件：props / emits 用型別宣告（`defineProps<{ product: Product }>()`、`defineEmits<{ refresh: [] }>()`，有預設值時用 `withDefaults`）；
    模板中的 `$event.target` 型別是 `EventTarget | null`，在 script 寫小函式轉型（例：`FilterPanel.vue` 的 `inputValue`）。只在元件間傳遞的型別（例如商品篩選條件 `ProductFilters`）也放 `src/types/`
  - HTML 跳脫統一用 `utils/html.ts` 的 `escapeHtml`（`pointShopUtils`、論壇 `contentHtml`、`safeChatHtml` 共用）
  - 顯示後端錯誤訊息用 `utils/apiError.ts` 的 `apiErrorMessage(error, fallback)`（ResultDTO 的 `message` 或 ASP.NET 模型驗證錯誤的第一則），狀態碼用 `apiErrorStatus(error)`；
    不要再手寫 `error.response?.data?.message`（`catch` 的 `error` 是 `unknown`）
  - 會員中心 / 個人頁的文章卡片（第一張圖 + 摘要）用 `utils/postPreview.ts` 的 `buildPostCard`
  - **vue-tsc 的已知問題**：`<v-img>` 的 slot 裡再放 `<v-img>`（例如 `#error` 放預設圖）時，之後的模板會找不到 `v-for` 的變數（`Cannot find name 'item'`）。
    圖片載入失敗改用 `@error` 換成預設圖（`@error="item.img = DEFAULT_POST_IMAGE"`）
  - Vitest 5：`beforeEach(() => mock.mockReset())` 會把回傳的 mock 當成清理函式在測試後呼叫，一律寫成 `beforeEach(() => { mock.mockReset(); })`
  - `stores/forum/normalizers.ts` 等處讀取欄位名稱不固定的舊資料用 `stores/forum/loose.ts` 的 `pickFirst`（有測試涵蓋），新程式直接使用 DTO 型別
  `typescript` 固定在 6.0.x（`typescript-eslint` 支援到 6.0；TypeScript 7 是原生版，vue-tsc 尚未支援）
- 單元測試：`npm test`（Vitest + jsdom，測試檔與原始檔同資料夾 `*.test.js` / `*.test.ts`；涵蓋 sanitizeHtml、safeChatHtml、pointShopUtils、authInterceptor），CI 會執行。`toSafeHtml` 已從 `ChatWidget.vue` 抽到 `utils/safeChatHtml.ts`。曾以 Playwright（環境內建 Chromium）+ 攔截 API 回應的方式做瀏覽器冒煙測試

## 已知問題

- 匯入路徑請與實際檔名大小寫一致（Windows / macOS 不分大小寫，但 Linux build 會失敗）。
- 完整問題清單見根目錄 `CLAUDE.md` 的「全專案檢查結果」。

## 修正紀錄

（以下為合併進 monorepo 之前，原 `incode_Vue` repo 的修正）

1. 點數商城錯誤修正：檔名大小寫、取消 / 改寄送資料沒檢查 `ok`、購物車可超過庫存、重複結帳、搜尋未編碼與競態、HTML 注入等
2. 點數商城重構：共用模組（Swal、utils、composables、共用 CSS）、訂單明細延遲載入、購物車價格同步、Cart.vue 巢狀互動元素
3. 配合後端 HTTP 狀態碼調整錯誤處理；`request.js` 加上 `withCredentials`
4. 清理模板殘留：刪除 Vue Material Kit 範例圖片 / JS / CSS / 字型、未使用的元件與 store、Visual Studio 快取 `.vs/`、
   模板的 CHANGELOG / ISSUE_TEMPLATE / genezio.yaml，移除 17 個未使用的 npm 套件；
   修正 `Task.vue` 匯入路徑大小寫（Linux build 失敗）；`FORUM_COMMENTS_SUMMARY.md` 移到 `docs/`。
   `src/assets/scss/` 為 `material-kit.scss` 的 sass partial，雖不會出現在模組清單中但有被使用，請勿刪除；
   `LICENSE` 為模板（Creative Tim, MIT）授權聲明，需保留
5. 資料夾整理：PointShop 原本的功能資料夾（`views/PointShop/components|services|styles`）拆回 `components/`、`api/`、`stores/`、
   `utils/`、`composables/`；`examples/` 的版面元件移到 `components/layout/`；資料夾統一小寫並與後端模組同名
   （`Contents`→`contents`、`user`→`users`、`task` 併入 `point`）；檔名統一 PascalCase / camelCase
   （`forum.vue`→`ForumView.vue`、`error404.vue`→`NotFoundView.vue`、`FirstView.vue`→`HomeView.vue`、`userindex.vue`→`UserIndex.vue`、
   `Mytask.vue`→`MyTask.vue`、`chatmessagestores.js`→`chatStore.js`、`UseXxxStore.js`→`xxxStore.js`、`imageapi.js`→`imageApi.js`、
   `api/point/axios.js`→`api/pointClient.js`、`Check.vue`→`CheckoutForm.vue`、`Checkitem.vue`→`CheckoutCart.vue`）；
   import 全部改為 `@/` 絕對路徑。若在 Windows 上 pull 後資料夾大小寫沒有跟著變，重新 clone 即可
