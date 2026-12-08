using incode.MVC.Services.Contents;

namespace incode.MVC.Tests;

public class ContentExcerptTests
{
    [Fact]
    public void Strips_tags_scripts_and_decodes_entities()
    {
        var (text, image) = ContentExcerpt.FromHtml("<style>p{}</style><p>A&lt;b&gt;</p><br><div>C\n\n D</div>");
        Assert.Equal("A<b> C D", text);
        Assert.Null(image);
    }

    [Theory]
    [InlineData("<img src='/img/fromApi/x.png'>", "/img/fromApi/x.png")]
    [InlineData("<img alt=\"a\" src=\"https://cdn.example.com/a.jpg\">", "https://cdn.example.com/a.jpg")]
    [InlineData("<img src=\"data:image/png;base64,AAAA\"><img src=\"/img/fromApi/y.png\">", "/img/fromApi/y.png")]
    [InlineData("<img src=\"javascript:alert(1)\">", null)]
    [InlineData("<img src=\"//evil.example.com/x.png\">", null)]
    [InlineData("<img data-src=\"/img/fromApi/lazy.png\" src=\"/img/fromApi/real.png\">", "/img/fromApi/real.png")]
    public void Thumbnail_is_the_first_site_or_http_image(string html, string? expected)
    {
        Assert.Equal(expected, ContentExcerpt.FromHtml(html).Image);
    }

    [Fact]
    public void Cut_does_not_split_a_surrogate_pair()
    {
        var html = new string('a', ContentExcerpt.MaxLength - 1) + "😀😀";
        var (text, _) = ContentExcerpt.FromHtml(html);
        Assert.EndsWith("a…", text);
    }

    [Fact]
    public void Empty_input()
    {
        Assert.Equal(("", null), ContentExcerpt.FromHtml(null));
    }
}
