using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Authentication.Google;
using Microsoft.AspNetCore.Authentication;
using Microsoft.EntityFrameworkCore;
using Microsoft.AspNetCore.Http.Features;
using Serilog;

var builder = WebApplication.CreateBuilder(args);

// 日誌：Serilog 取代內建的 Console 日誌，等級與輸出位置由 appsettings 的 "Serilog" 區段設定
// （正式環境可用環境變數覆寫，例如 Serilog__WriteTo__1__Args__path 指定部署資料夾以外的路徑）。
// 既有程式碼注入的 ILogger<T> 不需修改
builder.Host.UseSerilog((context, services, loggerConfiguration) => loggerConfiguration
    .ReadFrom.Configuration(context.Configuration)
    .ReadFrom.Services(services)
    .Enrich.FromLogContext());

builder.Services.AddDbContext<incodedatabaseContext>(options =>
{
  options.UseSqlServer(builder.Configuration.GetConnectionString("incodedatabase"));
});

builder.Services.AddDatabaseDeveloperPageExceptionFilter();

// 2. CORS
builder.Services.AddCors(options =>
{
  options.AddPolicy("VueApp", policy =>
  {
    // 允許來源由設定提供：App:FrontendUrl + App:CorsOrigins (見 appsettings.json)
    policy.WithOrigins(builder.Configuration.GetCorsOrigins())
      .AllowAnyMethod()
      .AllowAnyHeader()
      .AllowCredentials(); // 允許帶 Cookie (前後端分離驗證必備)
  });
});

// 2.5 請求大小上限：全站 30 MB（原本 500 MB，任何端點都能送巨大的請求）。
// 需要更大的端點個別加 [RequestSizeLimit] / [RequestFormLimits]（論壇多圖上傳 100 MB，見 ImageApiController）
const long MaxRequestBodyBytes = 30L * 1024 * 1024;
builder.Services.Configure<FormOptions>(options =>
{
  options.MultipartBodyLengthLimit = MaxRequestBodyBytes;
});
builder.WebHost.ConfigureKestrel(serverOptions =>
{
  serverOptions.Limits.MaxRequestBodySize = MaxRequestBodyBytes;
});

// Gemini服務
builder.Services.AddHttpClient<GeminiService>();
// TMDB 電影資訊（首頁近期上映；TmdbApiKey 放 v4 API Read Access Token）
builder.Services.AddSingleton(TimeProvider.System);
builder.Services.AddHttpClient<ITmdbService, TmdbService>(client =>
{
    client.BaseAddress = new Uri("https://api.themoviedb.org/3/");
    client.Timeout = TimeSpan.FromSeconds(10);
});
// SignalR服務
builder.Services.AddSignalR();

// 3. Cookie
// owen以下
const string MemberScheme = AuthSchemes.Member;
// API 與 SignalR 未登入 / 無權限時回 401 / 403，不轉址到登入頁
static bool IsApiOrHub(PathString path) => path.StartsWithSegments("/api") || path.StartsWithSegments("/chatHub");
const string AdminScheme = AuthSchemes.Admin;

var googleConfigured = !string.IsNullOrWhiteSpace(builder.Configuration["Authentication:Google:ClientId"])
    && !string.IsNullOrWhiteSpace(builder.Configuration["Authentication:Google:ClientSecret"]);

// 使用 PolicyScheme 作為預設，根據 cookie 存在情況選擇要用哪個 scheme Authenticate
var authenticationBuilder = builder.Services.AddAuthentication(options =>
{
    // 將 DefaultScheme 指向我們的「智慧轉發」方案
    options.DefaultScheme = "SmartScheme";
    options.DefaultChallengeScheme = "SmartScheme";
})
// Policy scheme 會檢查 request cookie，若有 Incode.Admin 則使用 AdminAuth，否則使用 MemberAuth
.AddPolicyScheme("SmartScheme", "Smart auth scheme", options =>
{
    options.ForwardDefaultSelector = context =>
    {
        // 先檢查是否有管理員 cookie
        if (!string.IsNullOrEmpty(context.Request.Cookies["Incode.Admin"]))
        {
            return AdminScheme;
        }
        // 再檢查前台會員 cookie
        if (!string.IsNullOrEmpty(context.Request.Cookies["Incode.Member"]))
        {
            return MemberScheme;
        }
        // 預設回傳 MemberScheme（未登入時也使用此 scheme 作為挑戰）
        return MemberScheme;
    };
})
    .AddCookie(MemberScheme, options =>
    {
        options.Cookie.Name = "Incode.Member"; // 給予不同的 Cookie 名稱
        options.LoginPath = "/Auth/Login";     // 前台登入路徑 (如果是純 API 可設為 null 或回傳 401)
        options.AccessDeniedPath = "/Auth/AccessDenied";
        options.ExpireTimeSpan = TimeSpan.FromDays(7);        
        options.Cookie.Path = "/";
        options.Cookie.HttpOnly = true;
        // SameSite=None：前後端可能部署在不同網域，API 請求才帶得到 Cookie。
        // 其他網站也因此能帶著 Cookie 送出請求，CSRF 由下方 UseApiOriginCheck 檢查 Origin 擋下
        options.Cookie.SameSite = SameSiteMode.None;
        options.Cookie.SecurePolicy = CookieSecurePolicy.Always;
        options.SlidingExpiration = true;

      // 帳號被停用 / 刪除時，已登入的人下一個請求就登出（見 MemberCookieValidator）
      options.Events.OnValidatePrincipal = MemberCookieValidator.ValidateAsync;

      options.Events.OnRedirectToLogin = context =>
      {
        // 如果是 API 請求，回傳 401 狀態碼，不要跳轉 HTML 頁面
        if (IsApiOrHub(context.Request.Path))
        {
          context.Response.StatusCode = StatusCodes.Status401Unauthorized;
          return Task.CompletedTask;
        }
        // 如果是普通網頁請求，走預設跳轉
        context.Response.Redirect(context.RedirectUri);
        return Task.CompletedTask;
      };

      options.Events.OnRedirectToAccessDenied = context =>
      {
        if (IsApiOrHub(context.Request.Path))
        {
          context.Response.StatusCode = StatusCodes.Status403Forbidden;
          return Task.CompletedTask;
        }
        context.Response.Redirect(context.RedirectUri);
        return Task.CompletedTask;
      };
    })

// 2. 後台管理員的 Cookie 設定
.AddCookie(AdminScheme, options =>
{
    options.Cookie.Name = "Incode.Admin";  // 給予不同的 Cookie 名稱
    options.LoginPath = "/Account/Login"; // 後台專用的登入頁面
    options.AccessDeniedPath = "/Account/AccessDenied";
    options.ExpireTimeSpan = TimeSpan.FromHours(10); // 後台通常時效較短，較安全

    options.Cookie.Path = "/";
    options.Cookie.HttpOnly = true;
    options.Cookie.SecurePolicy = CookieSecurePolicy.Always;
    options.Cookie.SameSite = SameSiteMode.Strict;

    // 管理員被停用或不再是管理員時，下一個請求就登出（原本 Cookie 有效的 10 小時內都能繼續使用後台）
    options.Events.OnValidatePrincipal = MemberCookieValidator.ValidateAdminAsync;
})
// Google 登入的暫存 Cookie（只在 Google 回呼 → GoogleResponse 之間使用，見 AuthSchemes.External）
.AddCookie(AuthSchemes.External, options =>
{
    options.Cookie.Name = "Incode.External";
    options.ExpireTimeSpan = TimeSpan.FromMinutes(5);
    options.Cookie.HttpOnly = true;
    options.Cookie.SecurePolicy = CookieSecurePolicy.Always;
    options.Cookie.SameSite = SameSiteMode.Lax;
});
// 只有設定了 ClientId 與 ClientSecret 才註冊：這個方案每個請求都會初始化，缺少金鑰時連不需登入的請求都會丟例外（500）
if (googleConfigured)
{
    authenticationBuilder.AddGoogle(googleOptions =>
    {
      // 不寫入預設方案（SmartScheme 有後台 Cookie 時會轉給 AdminAuth，覆蓋後台登入）
      googleOptions.SignInScheme = AuthSchemes.External;
      googleOptions.ClientId = builder.Configuration["Authentication:Google:ClientId"];
      googleOptions.ClientSecret = builder.Configuration["Authentication:Google:ClientSecret"];
      googleOptions.SaveTokens = true; // 讓 Google 登入後，將 Token 暫存，方便我們在 Controller 取出 Email
    });
}
builder.Services.AddAuthorization();
// owen以上
builder.Services.AddControllersWithViews(); // 後台 MVC + 前台 API Controller
//owen
builder.Services.AddSingleton<IPasswordService, PasswordService>();
builder.Services.AddScoped<IAuthService, AuthService>();
builder.Services.AddMemoryCache();
builder.Services.AddSingleton<LoginAttemptLimiter>(); // 同一帳號登入失敗次數限制
builder.Services.AddAuthRateLimiting();               // 登入 / 註冊 / 忘記密碼的 IP 速率限制
builder.Services.AddScoped<IUserService, UserService>();
builder.Services.AddScoped<IFollowService, FollowService>();
builder.Services.AddScoped<IEmailService, EmailService>();
//tim
builder.Services.AddScoped<IChatService, ChatService>();
builder.Services.AddScoped<IChatToolService, ChatToolService>();
builder.Services.AddSingleton<ChatConnectionRegistry>(); // SignalR 連線屬於哪位會員（聊天 API 加入群組前檢查）
builder.Services.AddScoped<ICategoryService, CategoryService>();
builder.Services.AddScoped<IPointRechargeService, PointRechargeService>();
builder.Services.AddScoped<IContentInteractionService, ContentInteractionService>();
builder.Services.AddScoped<IContentReportService, ContentReportService>();
builder.Services.AddScoped<IAdminMissionService, AdminMissionService>();
builder.Services.AddScoped<IAdminEntrustMissionService, AdminEntrustMissionService>();
builder.Services.AddScoped<IAdminPointQueryService, AdminPointQueryService>();
builder.Services.AddScoped<IAdminContentService, AdminContentService>();
builder.Services.AddScoped<IAdminCategoryService, AdminCategoryService>();
builder.Services.AddScoped<IAdminOrderService, AdminOrderService>();
builder.Services.AddScoped<IAdminShippedService, AdminShippedService>();
builder.Services.AddScoped<IAdminProductService, AdminProductService>();
builder.Services.AddScoped<IAdminChatService, AdminChatService>();
builder.Services.AddScoped<IAdminDashboardService, AdminDashboardService>();
builder.Services.AddScoped<IContentService, ContentService>();
builder.Services.AddScoped<IThreadService, ThreadService>(); // 新版討論串頁的查詢
builder.Services.AddScoped<IContentEntrustMissionService, ContentEntrustMissionService>();
//yjy
builder.Services.AddSingleton<UploadStorage>(); // 上傳檔案存放處（App:UploadRoot，網站目錄外）
builder.Services.AddSingleton<UploadQuota>();   // 每位會員每小時的寫入量上限（App:UploadQuotaMegabytesPerHour）
builder.Services.AddScoped<IImageService, ImageService>();
builder.Services.AddScoped<IOrderService, OrderService>();
builder.Services.AddScoped<IProductService, ProductService>();
//qiu
builder.Services.AddScoped<IPointLogService, PointLogService>();
builder.Services.AddScoped<IMissionService, MissionService>();
builder.Services.AddScoped<IMissionProgressService, MissionProgressService>();
builder.Services.AddScoped<IEntrustMissionService, EntrustMissionService>();
builder.Services.AddScoped<IPointReserveService, PointReserveService>();
builder.Services.AddHostedService<EntrustMissionExpiryWorker>(); // 定期結案過期委託並退款（App:EntrustExpiryIntervalMinutes）
builder.Services.AddScoped<EcpayService>();

var app = builder.Build();

// 正式環境不能用綠界公開的測試商店（任何人都能偽造付款通知替自己加點），見 EcpayService.CheckSettings
var ecpaySettingsError = EcpayService.CheckSettings(app.Configuration, app.Environment);
if (ecpaySettingsError != null)
  throw new InvalidOperationException(ecpaySettingsError);

if (!googleConfigured)
  app.Logger.LogWarning("未設定 Authentication:Google 的 ClientId / ClientSecret，Google 登入停用");

// 5. HTTP

if (app.Environment.IsDevelopment())
{
  //  Model Migration
  // AddDatabaseDeveloperPageExceptionFilte
  app.UseMigrationsEndPoint();
}
else
{
  app.UseExceptionHandler("/Home/Error");
  app.UseHsts();
}

app.UseHttpsRedirection();

// 每個請求記錄一筆摘要（方法、路徑、狀態碼、耗時）。只記路徑、不含查詢字串：
// 重設密碼與 Email 驗證的 token 會出現在網址的查詢字串中，不可寫進日誌
app.UseSerilogRequestLogging();

app.UseRouting();
// CORS 必須在 UseRouting 之後 (Controller 上的 [EnableCors] 需要)，並放在靜態檔之前：
// 前端除了呼叫 API，也會以 fetch 讀取 /contents/*.html、/img/... 等靜態檔，共用同一份允許來源設定
app.UseCors("VueApp");
// CSRF：API 的寫入請求與 SignalR 只接受自己與 CORS 允許來源的 Origin（見 Extensions/OriginCheckExtensions.cs）
app.UseApiOriginCheck(builder.Configuration.GetCorsOrigins());
// 會員上傳的檔案（論壇內文 HTML、圖片）直接開啟時不能以本站來源執行腳本（見 Extensions/UploadSecurityHeadersExtensions.cs）
app.UseUploadSecurityHeaders();
// 論壇內文檔只在公開中的文章指向它時提供：已刪除 / 已下架的文章與編輯前的舊版本回 404（見 Extensions/ContentBodyAccessExtensions.cs）
app.UseContentBodyAccess();
app.UseStaticFiles();
// 上傳檔案（App:UploadRoot）掛在網站根目錄：/img/chat/xxx、/contents/xxx.html 等網址不變。
// 改版前的上傳檔仍在 wwwroot，由上一行提供；找不到才會到這裡
app.UseStaticFiles(new StaticFileOptions
{
    FileProvider = app.Services.GetRequiredService<UploadStorage>().CreateFileProvider()
});

app.UseAuthentication(); // Cookie
app.UseAuthorization();  // Role
app.UseRateLimiter();    // 在 UseCors 之後，429 回應也帶 CORS 標頭，前端才讀得到訊息

app.MapStaticAssets();
app.MapControllerRoute(
    name: "default",
    pattern: "{controller=Home}/{action=Index}/{id?}");
app.MapControllers();

//SignalR的路由 設定聊天室的連線端點
app.MapHub<ChatHub>("/chatHub");

app.Run();
