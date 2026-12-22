using System.Net;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;

namespace incode.MVC.Tests;

/// <summary>沒有設定 Google 登入金鑰的環境（修正紀錄 73）：原本每個請求（含不需登入的）都回 500。</summary>
public class GoogleNotConfiguredTests : IClassFixture<GoogleNotConfiguredTests.Factory>
{
    public class Factory : ApiFactory
    {
        // UseSetting 在 Program.cs 建立 builder 時就生效，只影響這個網站（ApiFactory 的環境變數是整個程序共用）
        protected override void ConfigureWebHost(IWebHostBuilder builder)
        {
            base.ConfigureWebHost(builder);
            builder.UseSetting("Authentication:Google:ClientSecret", "");
        }
    }

    private readonly Factory _factory;

    public GoogleNotConfiguredTests(Factory factory) => _factory = factory;

    [Theory]
    [InlineData("/api/ContentApi")]
    [InlineData("/api/CategoryApi")]
    [InlineData("/Account/Login")]
    public async Task Anonymous_pages_still_work(string url)
        => Assert.Equal(HttpStatusCode.OK, (await _factory.CreateAnonymousClient().GetAsync(url)).StatusCode);

    [Fact]
    public async Task Members_can_still_log_in()
    {
        var client = await _factory.LoginAsync(_factory.Db.SeedUser($"{Guid.NewGuid():N}@example.com"));
        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync("/api/ContentApi/me/posts")).StatusCode);
    }

    [Fact]
    public async Task Google_login_returns_to_the_login_page_with_a_reason()
    {
        var client = _factory.CreateClient(new WebApplicationFactoryClientOptions { AllowAutoRedirect = false, BaseAddress = new Uri("https://localhost") });
        var response = await client.GetAsync("/api/AuthApi/login-google");
        Assert.Equal(HttpStatusCode.Redirect, response.StatusCode);
        Assert.EndsWith("/auth?googleError=unavailable", response.Headers.Location!.ToString());
    }
}

/// <summary>有設定金鑰時照常導向 Google。</summary>
public class GoogleConfiguredTests : IClassFixture<ApiFactory>
{
    private readonly ApiFactory _factory;

    public GoogleConfiguredTests(ApiFactory factory) => _factory = factory;

    [Fact]
    public async Task Google_login_redirects_to_google()
    {
        var client = _factory.CreateClient(new WebApplicationFactoryClientOptions { AllowAutoRedirect = false, BaseAddress = new Uri("https://localhost") });
        var response = await client.GetAsync("/api/AuthApi/login-google");
        Assert.Equal(HttpStatusCode.Redirect, response.StatusCode);
        Assert.Equal("accounts.google.com", response.Headers.Location!.Host);
    }
}
