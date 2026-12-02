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
        string preferred = args.Length > 1 ? args[1] : "charge";
        Directory.CreateDirectory(outDir);

        string chargePng = Path.Combine(outDir, "zhantu-logo-charge.png");
        string buglerPng = Path.Combine(outDir, "zhantu-logo-bugler.png");
        string mainPng = Path.Combine(outDir, "zhantu-logo.png");
        string mainIco = Path.Combine(outDir, "zhantu.ico");

        using (Bitmap bmpCharge = RenderBadge(1024, true))
        using (Bitmap bmpBugler = RenderBadge(1024, false))
        {
            bmpCharge.Save(chargePng, ImageFormat.Png);
            bmpBugler.Save(buglerPng, ImageFormat.Png);

            Bitmap chosen = string.Equals(preferred, "bugler", StringComparison.OrdinalIgnoreCase)
                ? bmpBugler : bmpCharge;
            chosen.Save(mainPng, ImageFormat.Png);
            SaveMultiSizeIco(chosen, mainIco, new[] { 256, 128, 64, 48, 32, 16 });
        }

        Console.WriteLine("CHARGE_OK: " + Path.GetFullPath(chargePng));
        Console.WriteLine("BUGLER_OK: " + Path.GetFullPath(buglerPng));
        Console.WriteLine("MAIN_OK: " + Path.GetFullPath(mainPng));
    }

    private static Bitmap RenderBadge(int size, bool isCharge)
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

            using (GraphicsPath disc = new GraphicsPath())
            {
                disc.AddEllipse(cx - outerR, cy - outerR, outerR * 2f, outerR * 2f);

                using (PathGradientBrush bg = new PathGradientBrush(disc))
                {
                    bg.CenterPoint = new PointF(cx, cy * 0.85f);
                    bg.CenterColor = isCharge
                        ? Color.FromArgb(255, 138, 34, 24)
                        : Color.FromArgb(255, 142, 72, 24);
                    bg.SurroundColors = new[] { Color.FromArgb(255, 12, 16, 14) };
                    g.FillPath(bg, disc);
                }

                GraphicsState st = g.Save();
                g.SetClip(disc);

                // 科技创新感：经纬雷达同心圆 + 十字瞄准刻度
                using (Pen gridPen = new Pen(Color.FromArgb(36, 232, 194, 118), size * 0.0025f))
                {
                    foreach (float f in new[] { 0.16f, 0.27f, 0.38f })
                    {
                        float r = size * f;
                        g.DrawEllipse(gridPen, cx - r, cy - r, r * 2f, r * 2f);
                    }
                    g.DrawLine(gridPen, cx, cy - outerR, cx, cy + outerR);
                    g.DrawLine(gridPen, cx - outerR, cy, cx + outerR, cy);
                }

                // 背光旭日金光晕（烘托红军英雄剪影）
                using (GraphicsPath halo = new GraphicsPath())
                {
                    float hr = size * 0.34f;
                    halo.AddEllipse(cx - hr, cy - hr * 0.96f, hr * 2f, hr * 2f);
                    using (PathGradientBrush hb = new PathGradientBrush(halo))
                    {
                        hb.CenterColor = Color.FromArgb(190, 255, 212, 112);
                        hb.SurroundColors = new[] { Color.FromArgb(0, 180, 56, 28) };
                        g.FillPath(hb, halo);
                    }
                }

                // 下方大地坡线
                using (SolidBrush ground = new SolidBrush(Color.FromArgb(255, 16, 18, 16)))
                {
                    g.FillPolygon(ground, new[]
                    {
                        new PointF(0, size * 0.74f),
                        new PointF(size * 0.35f, size * 0.69f),
                        new PointF(size * 0.72f, size * 0.73f),
                        new PointF(size, size * 0.68f),
                        new PointF(size, size),
                        new PointF(0, size),
                    });
                }

                if (isCharge)
                {
                    DrawRedArmyCharge(g, size);
                }
                else
                {
                    DrawRedArmyBugler(g, size);
                }

                g.Restore(st);

                // 古铜金双层外环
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
                using (Pen innerPen = new Pen(Color.FromArgb(150, 228, 188, 112), size * 0.004f))
                {
                    g.DrawEllipse(innerPen, cx - innerR, cy - innerR, innerR * 2f, innerR * 2f);
                }
            }

            // 底部「战」字金印
            float fontSize = size * 0.17f;
            using (FontFamily ff = PickSerifFamily())
            using (Font font = new Font(ff, fontSize, FontStyle.Bold, GraphicsUnit.Pixel))
            using (StringFormat sf = new StringFormat { Alignment = StringAlignment.Center, LineAlignment = StringAlignment.Center })
            {
                RectangleF rect = new RectangleF(0, size * 0.71f, size, size * 0.21f);
                using (SolidBrush shadow = new SolidBrush(Color.FromArgb(220, 8, 6, 5)))
                    g.DrawString("战 图", font, shadow, new RectangleF(rect.X, rect.Y + size * 0.01f, rect.Width, rect.Height), sf);
                using (LinearGradientBrush gold = new LinearGradientBrush(
                    new PointF(0, rect.Top), new PointF(0, rect.Bottom),
                    Color.FromArgb(255, 255, 242, 198),
                    Color.FromArgb(255, 214, 166, 76)))
                    g.DrawString("战 图", font, gold, rect, sf);
            }
        }
        return bmp;
    }

    // 方案一：红军战士高举战旗、端枪上刺刀发起冲锋
    private static void DrawRedArmyCharge(Graphics g, float s)
    {
        // 飘扬猎猎红旗
        using (GraphicsPath flag = new GraphicsPath())
        {
            flag.AddBezier(
                s * 0.45f, s * 0.16f,
                s * 0.34f, s * 0.13f,
                s * 0.24f, s * 0.20f,
                s * 0.14f, s * 0.16f);
            flag.AddLine(s * 0.14f, s * 0.16f, s * 0.18f, s * 0.34f);
            flag.AddBezier(
                s * 0.18f, s * 0.34f,
                s * 0.28f, s * 0.37f,
                s * 0.37f, s * 0.31f,
                s * 0.47f, s * 0.34f);
            flag.CloseFigure();
            using (LinearGradientBrush fb = new LinearGradientBrush(
                new PointF(s * 0.14f, s * 0.16f), new PointF(s * 0.47f, s * 0.35f),
                Color.FromArgb(255, 224, 44, 32), Color.FromArgb(255, 132, 18, 14)))
                g.FillPath(fb, flag);
            using (Pen edge = new Pen(Color.FromArgb(220, 248, 212, 128), s * 0.004f))
                g.DrawPath(edge, flag);
        }
        DrawSmallStar(g, s * 0.26f, s * 0.245f, s * 0.036f);

        // 旗杆（斜握于左手高举）
        using (Pen pole = new Pen(Color.FromArgb(255, 224, 188, 114), s * 0.012f))
            g.DrawLine(pole, s * 0.45f, s * 0.14f, s * 0.56f, s * 0.64f);

        // 红军冲锋战士剪影（深玄金描边）
        using (SolidBrush sil = new SolidBrush(Color.FromArgb(255, 20, 18, 16)))
        using (Pen rim = new Pen(Color.FromArgb(220, 245, 205, 125), s * 0.005f) { LineJoin = LineJoin.Round })
        {
            // 八角军帽与头部
            g.FillEllipse(sil, s * 0.485f, s * 0.27f, s * 0.088f, s * 0.095f);
            g.FillPolygon(sil, new[] {
                new PointF(s * 0.47f, s * 0.29f), new PointF(s * 0.57f, s * 0.265f),
                new PointF(s * 0.59f, s * 0.305f), new PointF(s * 0.49f, s * 0.315f),
            });
            // 前倾冲锋躯干 + 弓箭步双腿
            PointF[] body = {
                new PointF(s * 0.49f, s * 0.36f), new PointF(s * 0.57f, s * 0.37f),
                new PointF(s * 0.54f, s * 0.54f), new PointF(s * 0.66f, s * 0.72f),
                new PointF(s * 0.60f, s * 0.73f), new PointF(s * 0.50f, s * 0.58f),
                new PointF(s * 0.38f, s * 0.73f), new PointF(s * 0.32f, s * 0.72f),
                new PointF(s * 0.44f, s * 0.53f),
            };
            g.FillPolygon(sil, body);
            g.DrawPolygon(rim, body);

            // 高举旗杆的左臂与端枪前刺的右臂
            using (Pen arm = new Pen(sil, s * 0.038f) { StartCap = LineCap.Round, EndCap = LineCap.Round })
            {
                g.DrawLine(arm, s * 0.50f, s * 0.39f, s * 0.47f, s * 0.29f);
                g.DrawLine(arm, s * 0.55f, s * 0.40f, s * 0.64f, s * 0.46f);
            }

            // 端起冲锋的长枪与明亮刺刀锋芒
            using (Pen rifle = new Pen(Color.FromArgb(255, 34, 28, 24), s * 0.018f))
                g.DrawLine(rifle, s * 0.52f, s * 0.49f, s * 0.77f, s * 0.41f);
            PointF[] bayonet = {
                new PointF(s * 0.76f, s * 0.408f),
                new PointF(s * 0.87f, s * 0.376f),
                new PointF(s * 0.76f, s * 0.424f),
            };
            using (SolidBrush steel = new SolidBrush(Color.FromArgb(255, 248, 242, 224)))
                g.FillPolygon(steel, bayonet);
        }
        DrawSmallStar(g, s * 0.535f, s * 0.282f, s * 0.015f);
    }

    // 方案二：红军司号员昂首吹响冲锋号（唢呐铜号）
    private static void DrawRedArmyBugler(Graphics g, float s)
    {
        // 号角吹出的金色声浪冲击波纹
        for (int i = 0; i < 3; i++)
        {
            float r = s * (0.09f + i * 0.065f);
            using (Pen wave = new Pen(Color.FromArgb(210 - i * 55, 255, 220, 126), s * (0.008f - i * 0.0018f)))
                g.DrawArc(wave, s * 0.67f - r * 0.3f, s * 0.25f - r, r * 1.4f, r * 2f, -45, 70);
        }

        using (SolidBrush sil = new SolidBrush(Color.FromArgb(255, 18, 17, 15)))
        using (Pen rim = new Pen(Color.FromArgb(225, 245, 206, 128), s * 0.005f) { LineJoin = LineJoin.Round })
        {
            // 昂首头颅与八角军帽
            g.FillEllipse(sil, s * 0.41f, s * 0.26f, s * 0.092f, s * 0.100f);
            g.FillPolygon(sil, new[] {
                new PointF(s * 0.39f, s * 0.285f), new PointF(s * 0.495f, s * 0.245f),
                new PointF(s * 0.525f, s * 0.285f), new PointF(s * 0.415f, s * 0.305f),
            });

            // 挺拔站姿躯干与跨步双腿
            PointF[] body = {
                new PointF(s * 0.40f, s * 0.36f), new PointF(s * 0.495f, s * 0.365f),
                new PointF(s * 0.485f, s * 0.55f), new PointF(s * 0.55f, s * 0.73f),
                new PointF(s * 0.49f, s * 0.73f), new PointF(s * 0.44f, s * 0.59f),
                new PointF(s * 0.36f, s * 0.73f), new PointF(s * 0.30f, s * 0.72f),
                new PointF(s * 0.385f, s * 0.54f),
            };
            g.FillPolygon(sil, body);
            g.DrawPolygon(rim, body);

            // 高举军号的手臂 + 叉腰手臂
            using (Pen arm = new Pen(sil, s * 0.038f) { StartCap = LineCap.Round, EndCap = LineCap.Round })
            {
                g.DrawLine(arm, s * 0.48f, s * 0.39f, s * 0.59f, s * 0.32f);
                g.DrawLine(arm, s * 0.40f, s * 0.39f, s * 0.34f, s * 0.49f);
                g.DrawLine(arm, s * 0.34f, s * 0.49f, s * 0.40f, s * 0.53f);
            }
        }

        // 闪亮铜制冲锋号（高扬朝天）+ 飘扬红绸号穗
        PointF[] bugle = {
            new PointF(s * 0.50f, s * 0.315f),
            new PointF(s * 0.69f, s * 0.220f),
            new PointF(s * 0.735f, s * 0.195f),
            new PointF(s * 0.755f, s * 0.265f),
            new PointF(s * 0.69f, s * 0.242f),
            new PointF(s * 0.50f, s * 0.328f),
        };
        using (LinearGradientBrush brass = new LinearGradientBrush(
            new PointF(s * 0.50f, s * 0.32f), new PointF(s * 0.75f, s * 0.20f),
            Color.FromArgb(255, 255, 238, 176), Color.FromArgb(255, 186, 134, 46)))
            g.FillPolygon(brass, bugle);

        // 号身飘扬红绸穗
        using (GraphicsPath ribbon = new GraphicsPath())
        {
            ribbon.AddBezier(s * 0.62f, s * 0.27f, s * 0.60f, s * 0.36f, s * 0.53f, s * 0.41f, s * 0.56f, s * 0.49f);
            ribbon.AddLine(s * 0.56f, s * 0.49f, s * 0.61f, s * 0.46f);
            ribbon.AddBezier(s * 0.61f, s * 0.46f, s * 0.59f, s * 0.39f, s * 0.65f, s * 0.34f, s * 0.65f, s * 0.26f);
            ribbon.CloseFigure();
            using (LinearGradientBrush red = new LinearGradientBrush(
                new PointF(s * 0.62f, s * 0.26f), new PointF(s * 0.58f, s * 0.49f),
                Color.FromArgb(255, 224, 42, 32), Color.FromArgb(255, 138, 18, 14)))
                g.FillPath(red, ribbon);
        }

        DrawSmallStar(g, s * 0.465f, s * 0.268f, s * 0.015f);
    }

    private static void DrawSmallStar(Graphics g, float cx, float cy, float outerR)
    {
        float innerR = outerR * 0.42f;
        PointF[] pts = new PointF[10];
        for (int i = 0; i < 10; i++)
        {
            double ang = -Math.PI * 0.5 + i * Math.PI / 5.0;
            float r = (i % 2 == 0) ? outerR : innerR;
            pts[i] = new PointF(cx + (float)(Math.Cos(ang) * r), cy + (float)(Math.Sin(ang) * r));
        }
        using (SolidBrush b = new SolidBrush(Color.FromArgb(255, 255, 224, 118)))
            g.FillPolygon(b, pts);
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
            foreach (byte[] frame in pngFrames) bw.Write(frame);
        }
    }
}
