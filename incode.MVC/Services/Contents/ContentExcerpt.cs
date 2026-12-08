using System.Net;
using System.Text.RegularExpressions;

namespace incode.MVC.Services.Contents
{
    /// <summary>
    /// 論壇列表的內文摘要與縮圖：從內文 HTML 取純文字（去標籤、解碼字元實體、合併空白，截短）與第一張圖片。
    /// 只用來顯示在列表卡片上（前端以文字與 &lt;img src&gt; 繫結，不會當成 HTML 插入）
    /// </summary>
    public static partial class ContentExcerpt
    {
        /// <summary>摘要最多幾個字元（超過時截短並加上「…」）</summary>
        public const int MaxLength = 150;

        public static (string Text, string? Image) FromHtml(string? html, int maxLength = MaxLength)
        {
            if (string.IsNullOrWhiteSpace(html)) return ("", null);

            var withoutBlocks = ScriptOrStyle().Replace(html, " ");
            var text = Tag().Replace(withoutBlocks, " ");
            text = WebUtility.HtmlDecode(text);
            text = Whitespace().Replace(text, " ").Trim();

            if (text.Length > maxLength)
            {
                var cut = maxLength;
                // 不要把 emoji 等兩個 char 組成的字切成一半
                if (char.IsHighSurrogate(text[cut - 1])) cut--;
                text = text[..cut].TrimEnd() + "…";
            }

            return (text, FirstImage(withoutBlocks));
        }

        // 只接受站內路徑（/img/...）與 http(s) 網址；內嵌的 data: 圖片太大、//開頭與其他協定略過
        private static string? FirstImage(string html)
        {
            foreach (Match match in ImageSrc().Matches(html))
            {
                var src = WebUtility.HtmlDecode(match.Groups["src"].Value).Trim();
                if ((src.StartsWith('/') && !src.StartsWith("//"))
                    || src.StartsWith("https://", StringComparison.OrdinalIgnoreCase)
                    || src.StartsWith("http://", StringComparison.OrdinalIgnoreCase))
                {
                    return src;
                }
            }
            return null;
        }

        [GeneratedRegex("<(script|style)[^>]*>.*?</\\1\\s*>", RegexOptions.IgnoreCase | RegexOptions.Singleline)]
        private static partial Regex ScriptOrStyle();

        [GeneratedRegex("<[^>]*>")]
        private static partial Regex Tag();

        [GeneratedRegex("\\s+")]
        private static partial Regex Whitespace();

        [GeneratedRegex("<img\\b[^>]*?\\ssrc\\s*=\\s*['\"](?<src>[^'\"]*)['\"]", RegexOptions.IgnoreCase)]
        private static partial Regex ImageSrc();
    }
}
