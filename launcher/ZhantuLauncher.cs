using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Text;
using System.Threading;
using System.Windows.Forms;

namespace ZhantuLauncher
{
    internal static class Program
    {
        private static readonly Dictionary<string, string> MimeTypes = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase)
        {
            { ".html", "text/html; charset=utf-8" },
            { ".htm",  "text/html; charset=utf-8" },
            { ".js",   "text/javascript; charset=utf-8" },
            { ".cjs",  "text/javascript; charset=utf-8" },
            { ".css",  "text/css; charset=utf-8" },
            { ".json", "application/json; charset=utf-8" },
            { ".png",  "image/png" },
            { ".jpg",  "image/jpeg" },
            { ".jpeg", "image/jpeg" },
            { ".gif",  "image/gif" },
            { ".svg",  "image/svg+xml; charset=utf-8" },
            { ".ico",  "image/x-icon" },
            { ".woff2","font/woff2" },
            { ".wasm", "application/wasm" }
        };

        [STAThread]
        private static int Main(string[] args)
        {
            bool selfCheck = args != null && args.Length > 0 && string.Equals(args[0], "--check", StringComparison.OrdinalIgnoreCase);

            string rootDir = FindGameRoot();
            if (rootDir == null)
            {
                if (!selfCheck)
                {
                    MessageBox.Show(
                        "未找到游戏资源目录（legacy-web\\index.html）。\n请将“战图.exe”放在游戏根目录下运行。",
                        "战图 · 启动失败",
                        MessageBoxButtons.OK,
                        MessageBoxIcon.Error);
                }
                return 2;
            }

            int port = AllocateFreePort();
            string baseUrl = "http://127.0.0.1:" + port + "/";
            string entryUrl = baseUrl + "legacy-web/index.html";

            using (var cts = new CancellationTokenSource())
            using (var listener = new HttpListener())
            {
                listener.Prefixes.Add(baseUrl);
                listener.Start();

                Thread serverThread = new Thread(() => ServeLoop(listener, rootDir, cts.Token))
                {
                    IsBackground = true,
                    Name = "ZhantuStaticServer"
                };
                serverThread.Start();

                if (selfCheck)
                {
                    int code = RunSelfCheck(entryUrl);
                    cts.Cancel();
                    listener.Stop();
                    return code;
                }

                LaunchDesktopWindow(entryUrl, cts, listener);
            }
            return 0;
        }

        private static string FindGameRoot()
        {
            string dir = AppDomain.CurrentDomain.BaseDirectory;
            for (int i = 0; i < 4 && !string.IsNullOrEmpty(dir); i++)
            {
                string candidate = Path.Combine(dir, "legacy-web", "index.html");
                if (File.Exists(candidate))
                {
                    return Path.GetFullPath(dir);
                }
                DirectoryInfo parent = Directory.GetParent(dir);
                dir = parent != null ? parent.FullName : null;
            }
            return null;
        }

        private static int AllocateFreePort()
        {
            var tcp = new TcpListener(IPAddress.Loopback, 0);
            tcp.Start();
            int port = ((IPEndPoint)tcp.LocalEndpoint).Port;
            tcp.Stop();
            return port;
        }

        private static void ServeLoop(HttpListener listener, string rootDir, CancellationToken token)
        {
            string normalizedRoot = Path.GetFullPath(rootDir).TrimEnd(Path.DirectorySeparatorChar, Path.AltDirectorySeparatorChar)
                + Path.DirectorySeparatorChar;

            while (!token.IsCancellationRequested && listener.IsListening)
            {
                HttpListenerContext ctx;
                try
                {
                    ctx = listener.GetContext();
                }
                catch
                {
                    break;
                }

                ThreadPool.QueueUserWorkItem(_ => HandleRequest(ctx, normalizedRoot));
            }
        }

        private static void HandleRequest(HttpListenerContext ctx, string normalizedRoot)
        {
            try
            {
                string rawPath = ctx.Request.Url != null ? ctx.Request.Url.AbsolutePath : "/";
                string rel = Uri.UnescapeDataString(rawPath).TrimStart('/');
                if (string.IsNullOrEmpty(rel))
                {
                    rel = "legacy-web/index.html";
                }
                rel = rel.Replace('/', Path.DirectorySeparatorChar);

                string fullPath = Path.GetFullPath(Path.Combine(normalizedRoot, rel));
                if (!fullPath.StartsWith(normalizedRoot, StringComparison.OrdinalIgnoreCase))
                {
                    ctx.Response.StatusCode = 403;
                    ctx.Response.Close();
                    return;
                }

                if (!File.Exists(fullPath))
                {
                    ctx.Response.StatusCode = 404;
                    ctx.Response.Close();
                    return;
                }

                string ext = Path.GetExtension(fullPath);
                string mime;
                if (!MimeTypes.TryGetValue(ext, out mime))
                {
                    mime = "application/octet-stream";
                }

                byte[] bytes = File.ReadAllBytes(fullPath);
                ctx.Response.StatusCode = 200;
                ctx.Response.ContentType = mime;
                ctx.Response.ContentLength64 = bytes.Length;
                ctx.Response.Headers["Cache-Control"] = "no-store";
                ctx.Response.OutputStream.Write(bytes, 0, bytes.Length);
                ctx.Response.Close();
            }
            catch
            {
                try { ctx.Response.StatusCode = 500; ctx.Response.Close(); } catch { }
            }
        }

        private static int RunSelfCheck(string entryUrl)
        {
            try
            {
                var req = (HttpWebRequest)WebRequest.Create(entryUrl);
                req.Timeout = 5000;
                using (var resp = (HttpWebResponse)req.GetResponse())
                using (var reader = new StreamReader(resp.GetResponseStream(), Encoding.UTF8))
                {
                    string body = reader.ReadToEnd();
                    if (resp.StatusCode == HttpStatusCode.OK && body.Contains("战图"))
                    {
                        return 0;
                    }
                }
            }
            catch
            {
                return 3;
            }
            return 4;
        }

        private static void LaunchDesktopWindow(string entryUrl, CancellationTokenSource cts, HttpListener listener)
        {
            string browser = FindChromiumAppBrowser();
            if (browser != null)
            {
                string profileDir = Path.Combine(
                    Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                    "ZhantuGame",
                    "WebProfile");
                Directory.CreateDirectory(profileDir);

                var psi = new ProcessStartInfo
                {
                    FileName = browser,
                    Arguments = string.Format(
                        "--app=\"{0}\" --window-size=1440,920 --user-data-dir=\"{1}\" --no-first-run --no-default-browser-check",
                        entryUrl,
                        profileDir),
                    UseShellExecute = false
                };

                try
                {
                    using (Process proc = Process.Start(psi))
                    {
                        if (proc != null)
                        {
                            proc.WaitForExit();
                            cts.Cancel();
                            listener.Stop();
                            return;
                        }
                    }
                }
                catch
                {
                    // 回退系统默认浏览器
                }
            }

            Process.Start(new ProcessStartInfo { FileName = entryUrl, UseShellExecute = true });
            MessageBox.Show(
                "战图已在默认浏览器中打开。\n本地服务地址：" + entryUrl + "\n\n游戏结束后点击“确定”关闭本地服务。",
                "战图 · 运行中",
                MessageBoxButtons.OK,
                MessageBoxIcon.Information);
            cts.Cancel();
            listener.Stop();
        }

        private static string FindChromiumAppBrowser()
        {
            string[] candidates =
            {
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86), "Microsoft", "Edge", "Application", "msedge.exe"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "Microsoft", "Edge", "Application", "msedge.exe"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "Google", "Chrome", "Application", "chrome.exe"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86), "Google", "Chrome", "Application", "chrome.exe")
            };
            foreach (string path in candidates)
            {
                if (File.Exists(path))
                {
                    return path;
                }
            }
            return null;
        }
    }
}
