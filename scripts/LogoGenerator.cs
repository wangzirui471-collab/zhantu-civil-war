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

        using (Bitmap master = RenderLogo(1024))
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

            float cx = size * 0.5f;
            float cy = size * 0.5f;
            float outerR = size * 0.45f;

            // 1. 深玄黑战场勋章圆盘底色 + 暗红战火径向光晕
            using (GraphicsPath disc = new GraphicsPath())
            {
                disc.AddEllipse(cx - outerR, cy - outerR, outerR * 2f, outerR * 2f);

                // 外圈投影
                using (GraphicsPath shadow = (GraphicsPath)disc.Clone())
                using (Matrix sm = new Matrix())
                {
                    sm.Translate(0, size * 0.018f);
                    shadow.Transform(sm);
                    using (SolidBrush sb = new SolidBrush(Color.FromArgb(160, 0, 0, 0)))
                        g.FillPath(sb, shadow);
                }

                using (PathGradientBrush bg = new PathGradientBrush(disc))
                {
                    bg.CenterPoint = new PointF(cx, cy * 0.94f);
                    bg.CenterColor = Color.FromArgb(255, 76, 22, 18);
                    bg.SurroundColors = new[] { Color.FromArgb(255, 13, 16, 14) };
                    g.FillPath(bg, disc);
                }

                // 内部裁剪：战略经纬网 + 冲击波同心环
                GraphicsState st = g.Save();
                g.SetClip(disc);

                using (Pen gridPen = new Pen(Color.FromArgb(32, 226, 188, 114), size * 0.0025f))
                {
                    foreach (float f in new[] { 0.16f, 0.27f, 0.37f })
                    {
                        float r = size * f;
                        g.DrawEllipse(gridPen, cx - r, cy - r, r * 2f, r * 2f);
                    }
                    g.DrawLine(gridPen, cx, cy - outerR, cx, cy + outerR);
                    g.DrawLine(gridPen, cx - outerR, cy, cx + outerR, cy);
                }

                // 战火光晕（红金交融）
                using (GraphicsPath glow = new GraphicsPath())
                {
                    float gr = size * 0.34f;
                    glow.AddEllipse(cx - gr, cy - gr * 0.92f, gr * 2f, gr * 2f);
                    using (PathGradientBrush gb = new PathGradientBrush(glow))
                    {
                        gb.CenterColor = Color.FromArgb(120, 232, 128, 42);
                        gb.SurroundColors = new[] { Color.FromArgb(0, 120, 24, 16) };
                        g.FillPath(gb, glow);
                    }
                }
                g.Restore(st);

                // 古铜金双层锻铁圆环
                using (LinearGradientBrush rimGrad = new LinearGradientBrush(
                    new PointF(cx - outerR, cy - outerR),
                    new PointF(cx + outerR, cy + outerR),
                    Color.FromArgb(255, 252, 225, 158),
                    Color.FromArgb(255, 138, 102, 46)))
                using (Pen outerPen = new Pen(rimGrad, size * 0.024f))
                {
                    g.DrawEllipse(outerPen, cx - outerR, cy - outerR, outerR * 2f, outerR * 2f);
                }

                float innerR = outerR * 0.91f;
                using (Pen innerPen = new Pen(Color.FromArgb(140, 228, 188, 112), size * 0.004f))
                {
                    g.DrawEllipse(innerPen, cx - innerR, cy - innerR, innerR * 2f, innerR * 2f);
                }
            }

            // 2. 两军战戈 · 干戈相接（左下方朝右上刺出的玄铁戈 + 右下方朝左上劈砍的青铜金戈）
            DrawHalberd(g, size, -1); // 左戈（暗钢冷锋 + 朱红缨）
            DrawHalberd(g, size, +1); // 右戈（古铜金锋 + 战金缨）

            // 3. 干戈交锋中心迸发炽烈火花与星芒
            DrawClashSpark(g, cx, cy - size * 0.03f, size);

            // 4. 下方硬朗「战」字金印徽记
            float fontSize = size * 0.22f;
            using (FontFamily ff = PickSerifFamily())
            using (Font font = new Font(ff, fontSize, FontStyle.Bold, GraphicsUnit.Pixel))
            using (StringFormat sf = new StringFormat { Alignment = StringAlignment.Center, LineAlignment = StringAlignment.Center })
            {
                RectangleF rect = new RectangleF(0, size * 0.59f, size, size * 0.26f);
                using (SolidBrush shadow = new SolidBrush(Color.FromArgb(210, 8, 6, 5)))
                {
                    g.DrawString("战", font, shadow, new RectangleF(rect.X, rect.Y + size * 0.012f, rect.Width, rect.Height), sf);
                }
                using (LinearGradientBrush gold = new LinearGradientBrush(
                    new PointF(0, rect.Top), new PointF(0, rect.Bottom),
                    Color.FromArgb(255, 255, 244, 206),
                    Color.FromArgb(255, 204, 156, 72)))
                {
                    g.DrawString("战", font, gold, rect, sf);
                }
            }
        }
        return bmp;
    }

    private static void DrawHalberd(Graphics g, int size, int dir)
    {
        GraphicsState st = g.Save();
        g.TranslateTransform(size * 0.5f, size * 0.48f);
        g.RotateTransform(dir * 38f); // 两戈呈 76 度夹角在中心碰撞

        float s = size;
        // 戈杆（玄木长柄 + 金属箍环）
        float shaftW = s * 0.022f;
        float shaftTop = -s * 0.34f;
        float shaftBot = s * 0.36f;
        using (LinearGradientBrush shaftBrush = new LinearGradientBrush(
            new PointF(-shaftW, 0), new PointF(shaftW, 0),
            Color.FromArgb(255, 58, 36, 22),
            Color.FromArgb(255, 28, 16, 10)))
        {
            g.FillRectangle(shaftBrush, -shaftW * 0.5f, shaftTop, shaftW, shaftBot - shaftTop);
        }

        // 矛尖（戟锋直刺苍穹）
        PointF[] spear =
        {
            new PointF(0, -s * 0.41f),
            new PointF(s * 0.030f, -s * 0.27f),
            new PointF(0, -s * 0.24f),
            new PointF(-s * 0.030f, -s * 0.27f),
        };
        Color bladeBright = dir > 0 ? Color.FromArgb(255, 250, 228, 174) : Color.FromArgb(255, 225, 234, 244);
        Color bladeDark = dir > 0 ? Color.FromArgb(255, 148, 110, 48) : Color.FromArgb(255, 86, 100, 114);
        using (LinearGradientBrush bladeBrush = new LinearGradientBrush(
            new PointF(-s * 0.03f, -s * 0.41f), new PointF(s * 0.03f, -s * 0.24f), bladeBright, bladeDark))
        {
            g.FillPolygon(bladeBrush, spear);
        }

        // 横向戈援（向外斜伸的弯月利刃 + 戈胡穿孔）
        float side = dir > 0 ? -1f : 1f;
        using (GraphicsPath ge = new GraphicsPath())
        {
            ge.AddPolygon(new[]
            {
                new PointF(0, -s * 0.26f),
                new PointF(side * s * 0.145f, -s * 0.21f),
                new PointF(side * s * 0.165f, -s * 0.185f),
                new PointF(side * s * 0.095f, -s * 0.165f),
                new PointF(side * s * 0.025f, -s * 0.11f),
                new PointF(0, -s * 0.12f),
            });
            using (LinearGradientBrush geBrush = new LinearGradientBrush(
                new PointF(0, -s * 0.26f), new PointF(side * s * 0.16f, -s * 0.14f), bladeBright, bladeDark))
            {
                g.FillPath(geBrush, ge);
            }
            using (Pen edge = new Pen(Color.FromArgb(220, 255, 245, 215), s * 0.003f))
            {
                g.DrawPath(edge, ge);
            }
        }

        // 朱红战缨（戈颈处飘扬红缨）
        using (GraphicsPath tassel = new GraphicsPath())
        {
            tassel.AddBezier(
                0, -s * 0.23f,
                -side * s * 0.045f, -s * 0.19f,
                -side * s * 0.065f, -s * 0.12f,
                -side * s * 0.035f, -s * 0.07f);
            tassel.AddLine(-side * s * 0.035f, -s * 0.07f, 0, -s * 0.14f);
            tassel.CloseFigure();
            using (LinearGradientBrush red = new LinearGradientBrush(
                new PointF(0, -s * 0.23f), new PointF(0, -s * 0.07f),
                Color.FromArgb(255, 214, 48, 36),
                Color.FromArgb(255, 118, 18, 14)))
            {
                g.FillPath(red, tassel);
            }
        }

        // 金属箍环
        using (SolidBrush goldBand = new SolidBrush(Color.FromArgb(255, 216, 174, 92)))
        {
            g.FillRectangle(goldBand, -shaftW * 0.65f, -s * 0.245f, shaftW * 1.3f, s * 0.016f);
            g.FillRectangle(goldBand, -shaftW * 0.65f, s * 0.08f, shaftW * 1.3f, s * 0.014f);
        }

        g.Restore(st);
    }

    private static void DrawClashSpark(Graphics g, float cx, float cy, int size)
    {
        float r = size * 0.14f;
        using (GraphicsPath halo = new GraphicsPath())
        {
            halo.AddEllipse(cx - r, cy - r, r * 2f, r * 2f);
            using (PathGradientBrush pgb = new PathGradientBrush(halo))
            {
                pgb.CenterColor = Color.FromArgb(235, 255, 246, 200);
                pgb.SurroundColors = new[] { Color.FromArgb(0, 255, 140, 40) };
                g.FillPath(pgb, halo);
            }
        }

        // 锐利八芒撞击星光
        PointF[] pts = new PointF[16];
        for (int i = 0; i < 16; i++)
        {
            double ang = i * Math.PI / 8.0;
            float rad = (i % 4 == 0) ? size * 0.095f : (i % 2 == 0) ? size * 0.048f : size * 0.015f;
            pts[i] = new PointF(cx + (float)(Math.Cos(ang) * rad), cy + (float)(Math.Sin(ang) * rad));
        }
        using (SolidBrush core = new SolidBrush(Color.FromArgb(245, 255, 250, 224)))
        {
            g.FillPolygon(core, pts);
        }
    }

    private static FontFamily PickSerifFamily()
    {
        foreach (string name in new[] { "Noto Serif SC", "SimSun", "STSong", "FangSong", "Microsoft YaHei UI" })
        {
            try { return new FontFamily(name); } catch { }
        }
        return FontFamily.GenericSerif;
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
