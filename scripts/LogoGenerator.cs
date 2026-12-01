using System;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.Drawing.Text;
using System.IO;

public static class LogoGenerator
{
    public static void Main(string[] args)
    {
        string outDir = args.Length > 0 ? args[0] : "assets";
        Directory.CreateDirectory(outDir);

        string pngPath = Path.Combine(outDir, "zhantu-logo.png");
        string icoPath = Path.Combine(outDir, "zhantu.ico");

        using (Bitmap master = RenderLogo(512))
        {
            master.Save(pngPath, ImageFormat.Png);
            SaveMultiSizeIco(master, icoPath, new[] { 256, 128, 64, 48, 32, 16 });
        }
        Console.WriteLine("LOGO_OK: " + Path.GetFullPath(pngPath));
        Console.WriteLine("ICO_OK: " + Path.GetFullPath(icoPath));
    }

    private static Bitmap RenderLogo(int size)
    {
        Bitmap bmp = new Bitmap(size, size, PixelFormat.Format32bppArgb);
        using (Graphics g = Graphics.FromImage(bmp))
        {
            g.SmoothingMode = SmoothingMode.HighQuality;
            g.InterpolationMode = InterpolationMode.HighQualityBicubic;
            g.PixelOffsetMode = PixelOffsetMode.HighQuality;
            g.TextRenderingHint = TextRenderingHint.AntiAliasGridFit;
            g.Clear(Color.Transparent);

            float pad = size * 0.04f;
            float boxSize = size - pad * 2f;
            float radius = size * 0.19f;

            using (GraphicsPath bgPath = RoundedRect(new RectangleF(pad, pad, boxSize, boxSize), radius))
            {
                // 深铁绿军工底色渐变
                using (LinearGradientBrush bgBrush = new LinearGradientBrush(
                    new PointF(0, 0), new PointF(size, size),
                    Color.FromArgb(255, 29, 41, 34),
                    Color.FromArgb(255, 13, 19, 16)))
                {
                    g.FillPath(bgBrush, bgPath);
                }

                // 内部裁剪：经纬网与地形等高线纹理
                GraphicsState state = g.Save();
                g.SetClip(bgPath);

                using (Pen gridPen = new Pen(Color.FromArgb(28, 212, 180, 114), Math.Max(1f, size * 0.003f)))
                {
                    float cx = size * 0.5f, cy = size * 0.5f;
                    foreach (float rFactor in new[] { 0.22f, 0.34f, 0.45f })
                    {
                        float r = size * rFactor;
                        g.DrawEllipse(gridPen, cx - r, cy - r, r * 2f, r * 2f);
                    }
                    g.DrawLine(gridPen, cx, pad, cx, size - pad);
                    g.DrawLine(gridPen, pad, cy, size - pad, cy);
                }

                // 顶部微弱高光
                using (LinearGradientBrush sheen = new LinearGradientBrush(
                    new PointF(0, pad), new PointF(0, size * 0.48f),
                    Color.FromArgb(46, 255, 240, 200),
                    Color.FromArgb(0, 255, 240, 200)))
                {
                    g.FillRectangle(sheen, pad, pad, boxSize, size * 0.45f);
                }
                g.Restore(state);

                // 古铜金双层外框
                using (LinearGradientBrush goldBorder = new LinearGradientBrush(
                    new PointF(0, 0), new PointF(size, size),
                    Color.FromArgb(255, 236, 203, 134),
                    Color.FromArgb(255, 146, 112, 54)))
                using (Pen outerPen = new Pen(goldBorder, Math.Max(2f, size * 0.022f)))
                {
                    g.DrawPath(outerPen, bgPath);
                }
            }

            // 中央战地盾徽
            float cx0 = size * 0.5f;
            float cy0 = size * 0.51f;
            float sw = size * 0.62f;
            float sh = size * 0.68f;
            using (GraphicsPath shield = ShieldPath(cx0, cy0, sw, sh))
            {
                // 盾徽阴影
                using (GraphicsPath shadow = (GraphicsPath)shield.Clone())
                {
                    using (Matrix m = new Matrix())
                    {
                        m.Translate(0, size * 0.022f);
                        shadow.Transform(m);
                    }
                    using (SolidBrush sb = new SolidBrush(Color.FromArgb(145, 0, 0, 0)))
                    {
                        g.FillPath(sb, shadow);
                    }
                }

                // 朱砂红渐变盾面
                using (LinearGradientBrush crimson = new LinearGradientBrush(
                    new PointF(cx0, cy0 - sh * 0.5f),
                    new PointF(cx0, cy0 + sh * 0.5f),
                    Color.FromArgb(255, 178, 62, 46),
                    Color.FromArgb(255, 108, 28, 22)))
                {
                    g.FillPath(crimson, shield);
                }

                // 盾徽金属金边
                using (LinearGradientBrush shieldBorder = new LinearGradientBrush(
                    new PointF(cx0 - sw * 0.5f, cy0 - sh * 0.5f),
                    new PointF(cx0 + sw * 0.5f, cy0 + sh * 0.5f),
                    Color.FromArgb(255, 248, 221, 158),
                    Color.FromArgb(255, 162, 123, 56)))
                using (Pen sp = new Pen(shieldBorder, Math.Max(2f, size * 0.026f)))
                {
                    sp.LineJoin = LineJoin.Round;
                    g.DrawPath(sp, shield);
                }
            }

            // 顶部金色五角星
            DrawStar(g, cx0, size * 0.30f, size * 0.072f, size * 0.030f);

            // 中央硬朗宋体「战」字金印
            float fontSize = size * 0.31f;
            using (FontFamily ff = PickSerifFamily())
            using (Font font = new Font(ff, fontSize, FontStyle.Bold, GraphicsUnit.Pixel))
            using (StringFormat sf = new StringFormat { Alignment = StringAlignment.Center, LineAlignment = StringAlignment.Center })
            {
                RectangleF textRect = new RectangleF(0, size * 0.38f, size, size * 0.38f);
                using (SolidBrush shadowBrush = new SolidBrush(Color.FromArgb(165, 20, 6, 4)))
                {
                    RectangleF shadowRect = new RectangleF(textRect.X, textRect.Y + size * 0.016f, textRect.Width, textRect.Height);
                    g.DrawString("战", font, shadowBrush, shadowRect, sf);
                }
                using (LinearGradientBrush textGold = new LinearGradientBrush(
                    new PointF(0, size * 0.38f), new PointF(0, size * 0.74f),
                    Color.FromArgb(255, 255, 241, 198),
                    Color.FromArgb(255, 208, 168, 92)))
                {
                    g.DrawString("战", font, textGold, textRect, sf);
                }
            }
        }
        return bmp;
    }

    private static FontFamily PickSerifFamily()
    {
        string[] candidates = { "Noto Serif SC", "SimSun", "STSong", "FangSong", "Microsoft YaHei UI" };
        foreach (string name in candidates)
        {
            try { return new FontFamily(name); } catch { }
        }
        return FontFamily.GenericSerif;
    }

    private static GraphicsPath RoundedRect(RectangleF r, float radius)
    {
        float d = radius * 2f;
        GraphicsPath p = new GraphicsPath();
        p.AddArc(r.X, r.Y, d, d, 180, 90);
        p.AddArc(r.Right - d, r.Y, d, d, 270, 90);
        p.AddArc(r.Right - d, r.Bottom - d, d, d, 0, 90);
        p.AddArc(r.X, r.Bottom - d, d, d, 90, 90);
        p.CloseFigure();
        return p;
    }

    private static GraphicsPath ShieldPath(float cx, float cy, float w, float h)
    {
        float top = cy - h * 0.46f;
        float mid = cy + h * 0.04f;
        float bot = cy + h * 0.50f;
        float hw = w * 0.5f;
        GraphicsPath p = new GraphicsPath();
        p.AddLine(cx - hw, top + h * 0.06f, cx, top);
        p.AddLine(cx, top, cx + hw, top + h * 0.06f);
        p.AddLine(cx + hw, top + h * 0.06f, cx + hw * 0.94f, mid);
        p.AddBezier(cx + hw * 0.94f, mid, cx + hw * 0.76f, cy + h * 0.32f, cx + hw * 0.25f, cy + h * 0.44f, cx, bot);
        p.AddBezier(cx, bot, cx - hw * 0.25f, cy + h * 0.44f, cx - hw * 0.76f, cy + h * 0.32f, cx - hw * 0.94f, mid);
        p.CloseFigure();
        return p;
    }

    private static void DrawStar(Graphics g, float cx, float cy, float outerR, float innerR)
    {
        PointF[] pts = new PointF[10];
        for (int i = 0; i < 10; i++)
        {
            double ang = -Math.PI * 0.5 + i * Math.PI / 5.0;
            float r = (i % 2 == 0) ? outerR : innerR;
            pts[i] = new PointF(cx + (float)(Math.Cos(ang) * r), cy + (float)(Math.Sin(ang) * r));
        }
        using (LinearGradientBrush brush = new LinearGradientBrush(
            new PointF(cx, cy - outerR), new PointF(cx, cy + outerR),
            Color.FromArgb(255, 255, 242, 188),
            Color.FromArgb(255, 214, 166, 74)))
        {
            g.FillPolygon(brush, pts);
        }
    }

    private static void SaveMultiSizeIco(Bitmap master, string icoPath, int[] sizes)
    {
        List<byte[]> pngFrames = new List<byte[]>();
        foreach (int sz in sizes)
        {
            using (Bitmap scaled = new Bitmap(sz, sz, PixelFormat.Format32bppArgb))
            using (Graphics g = Graphics.FromImage(scaled))
            {
                g.InterpolationMode = InterpolationMode.HighQualityBicubic;
                g.SmoothingMode = SmoothingMode.HighQuality;
                g.PixelOffsetMode = PixelOffsetMode.HighQuality;
                g.DrawImage(master, 0, 0, sz, sz);
                using (MemoryStream ms = new MemoryStream())
                {
                    scaled.Save(ms, ImageFormat.Png);
                    pngFrames.Add(ms.ToArray());
                }
            }
        }

        using (FileStream fs = new FileStream(icoPath, FileMode.Create, FileAccess.Write))
        using (BinaryWriter bw = new BinaryWriter(fs))
        {
            bw.Write((ushort)0);
            bw.Write((ushort)1);
            bw.Write((ushort)sizes.Length);

            int offset = 6 + 16 * sizes.Length;
            for (int i = 0; i < sizes.Length; i++)
            {
                int sz = sizes[i];
                byte[] frame = pngFrames[i];
                bw.Write((byte)(sz >= 256 ? 0 : sz));
                bw.Write((byte)(sz >= 256 ? 0 : sz));
                bw.Write((byte)0);
                bw.Write((byte)0);
                bw.Write((ushort)1);
                bw.Write((ushort)32);
                bw.Write((uint)frame.Length);
                bw.Write((uint)offset);
                offset += frame.Length;
            }
            foreach (byte[] frame in pngFrames)
            {
                bw.Write(frame);
            }
        }
    }
}
