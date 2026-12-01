using System;
using System.Drawing;
using System.IO;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace ZhantuDesktop
{
    internal sealed class GameWindow : Form
    {
        private readonly string _rootDir;
        private readonly WebView2 _webView;
        private bool _isFullScreen = true;

        public GameWindow(string rootDir)
        {
            _rootDir = rootDir;

            Text = "战图 · 统一战区";
            BackColor = Color.Black;
            KeyPreview = true;
            FormBorderStyle = FormBorderStyle.None;
            WindowState = FormWindowState.Maximized;
            StartPosition = FormStartPosition.CenterScreen;
            MinimumSize = new Size(1024, 640);

            string icoPath = Path.Combine(rootDir, "assets", "zhantu.ico");
            if (File.Exists(icoPath))
            {
                try { Icon = new Icon(icoPath); } catch { }
            }

            _webView = new WebView2
            {
                Dock = DockStyle.Fill,
                DefaultBackgroundColor = Color.Black
            };
            Controls.Add(_webView);

            Load += async (_, __) => await InitWebViewAsync();
            KeyDown += (_, e) =>
            {
                if (e.KeyCode == Keys.F11)
                {
                    ToggleFullScreen();
                    e.Handled = true;
                }
            };
        }

        private async Task InitWebViewAsync()
        {
            try
            {
                string userDataDir = Path.Combine(
                    Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                    "ZhantuGame",
                    "WebView2Data");
                Directory.CreateDirectory(userDataDir);

                var options = new CoreWebView2EnvironmentOptions("--autoplay-policy=no-user-gesture-required");
                var env = await CoreWebView2Environment.CreateAsync(null, userDataDir, options);
                await _webView.EnsureCoreWebView2Async(env);

                var settings = _webView.CoreWebView2.Settings;
                settings.AreDefaultContextMenusEnabled = false;
                settings.IsStatusBarEnabled = false;
                settings.IsZoomControlEnabled = false;
                settings.AreBrowserAcceleratorKeysEnabled = false;
                settings.IsBuiltInErrorPageEnabled = false;

                // 虚拟主机映射：直接把本地游戏目录映射为 https://zhantu.game/，无需开启本地 HTTP 端口
                _webView.CoreWebView2.SetVirtualHostNameToFolderMapping(
                    "zhantu.game",
                    _rootDir,
                    CoreWebView2HostResourceAccessKind.Allow);

                _webView.CoreWebView2.WebMessageReceived += (_, args) =>
                {
                    string msg = args.TryGetWebMessageAsString();
                    if (string.Equals(msg, "quit", StringComparison.OrdinalIgnoreCase))
                    {
                        BeginInvoke((Action)Close);
                    }
                    else if (string.Equals(msg, "toggle-fullscreen", StringComparison.OrdinalIgnoreCase))
                    {
                        BeginInvoke((Action)ToggleFullScreen);
                    }
                };

                _webView.CoreWebView2.Navigate("https://zhantu.game/legacy-web/index.html");
            }
            catch (Exception ex)
            {
                MessageBox.Show(
                    "初始化桌面渲染引擎失败：" + ex.Message + "\n请确认系统已安装 Microsoft Edge WebView2 运行时。",
                    "战图 · 启动失败",
                    MessageBoxButtons.OK,
                    MessageBoxIcon.Error);
                Close();
            }
        }

        private void ToggleFullScreen()
        {
            _isFullScreen = !_isFullScreen;
            if (_isFullScreen)
            {
                FormBorderStyle = FormBorderStyle.None;
                WindowState = FormWindowState.Normal;
                WindowState = FormWindowState.Maximized;
            }
            else
            {
                WindowState = FormWindowState.Normal;
                FormBorderStyle = FormBorderStyle.Sizable;
                Size = new Size(1440, 900);
                CenterToScreen();
            }
        }
    }

    internal static class Program
    {
        [STAThread]
        private static int Main(string[] args)
        {
            bool selfCheck = args != null && args.Length > 0
                && string.Equals(args[0], "--check", StringComparison.OrdinalIgnoreCase);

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

            if (selfCheck)
            {
                return VerifyResources(rootDir) ? 0 : 3;
            }

            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            Application.Run(new GameWindow(rootDir));
            return 0;
        }

        private static bool VerifyResources(string rootDir)
        {
            string[] required =
            {
                Path.Combine(rootDir, "legacy-web", "index.html"),
                Path.Combine(rootDir, "assets", "zhantu-logo.png"),
                Path.Combine(rootDir, "assets", "zhantu.ico"),
                Path.Combine(rootDir, "assets", "leaders", "churchill.png"),
                Path.Combine(rootDir, "assets", "leaders", "stalin.png"),
                Path.Combine(rootDir, "assets", "leaders", "roosevelt.png"),
                Path.Combine(rootDir, "assets", "leaders", "degaulle.png"),
                Path.Combine(rootDir, "assets", "leaders", "tojo.png"),
                Path.Combine(rootDir, "WebView2Loader.dll"),
                Path.Combine(rootDir, "Microsoft.Web.WebView2.Core.dll"),
                Path.Combine(rootDir, "Microsoft.Web.WebView2.WinForms.dll"),
            };
            foreach (string path in required)
            {
                if (!File.Exists(path))
                {
                    return false;
                }
            }
            return true;
        }

        private static string FindGameRoot()
        {
            string dir = AppDomain.CurrentDomain.BaseDirectory;
            for (int i = 0; i < 4 && !string.IsNullOrEmpty(dir); i++)
            {
                if (File.Exists(Path.Combine(dir, "legacy-web", "index.html")))
                {
                    return Path.GetFullPath(dir);
                }
                DirectoryInfo parent = Directory.GetParent(dir);
                dir = parent != null ? parent.FullName : null;
            }
            return null;
        }
    }
}
