using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.IO;

public static class LeaderPortraitGenerator
{
    public static void Main(string[] args)
    {
        string outDir = args.Length > 0 ? args[0] : Path.Combine("assets", "leaders");
        Directory.CreateDirectory(outDir);

        SavePortrait(Path.Combine(outDir, "churchill.png"), DrawChurchill);
        SavePortrait(Path.Combine(outDir, "stalin.png"), DrawStalin);
        SavePortrait(Path.Combine(outDir, "roosevelt.png"), DrawRoosevelt);
        SavePortrait(Path.Combine(outDir, "degaulle.png"), DrawDeGaulle);
        SavePortrait(Path.Combine(outDir, "tojo.png"), DrawTojo);

        Console.WriteLine("LEADERS_OK: " + Path.GetFullPath(outDir));
    }

    private static void SavePortrait(string path, Action<Graphics, int, int> draw)
    {
        const int W = 400, H = 500;
        using (Bitmap bmp = new Bitmap(W, H, PixelFormat.Format32bppArgb))
        using (Graphics g = Graphics.FromImage(bmp))
        {
            g.SmoothingMode = SmoothingMode.HighQuality;
            g.InterpolationMode = InterpolationMode.HighQualityBicubic;
            g.PixelOffsetMode = PixelOffsetMode.HighQuality;
            draw(g, W, H);
            DrawVignetteAndFrame(g, W, H);
            bmp.Save(path, ImageFormat.Png);
        }
    }

    private static void DrawBackdrop(Graphics g, int W, int H, Color top, Color bot, Color accent)
    {
        using (LinearGradientBrush bg = new LinearGradientBrush(new Point(0, 0), new Point(0, H), top, bot))
            g.FillRectangle(bg, 0, 0, W, H);

        using (GraphicsPath halo = new GraphicsPath())
        {
            halo.AddEllipse(W * 0.1f, H * 0.05f, W * 0.8f, H * 0.65f);
            using (PathGradientBrush pgb = new PathGradientBrush(halo))
            {
                pgb.CenterColor = Color.FromArgb(95, accent);
                pgb.SurroundColors = new[] { Color.FromArgb(0, accent) };
                g.FillPath(pgb, halo);
            }
        }
    }

    private static void DrawShoulders(Graphics g, int W, int H, Color coat, Color shade, Color shirt, Color tie)
    {
        using (GraphicsPath body = new GraphicsPath())
        {
            body.AddPolygon(new[]
            {
                new PointF(W * 0.04f, H),
                new PointF(W * 0.13f, H * 0.69f),
                new PointF(W * 0.38f, H * 0.62f),
                new PointF(W * 0.62f, H * 0.62f),
                new PointF(W * 0.87f, H * 0.69f),
                new PointF(W * 0.96f, H),
            });
            using (LinearGradientBrush cb = new LinearGradientBrush(new Point(0, (int)(H * 0.62f)), new Point(W, H), coat, shade))
                g.FillPath(cb, body);
        }

        // 衬衫领与领带
        using (SolidBrush sb = new SolidBrush(shirt))
        {
            g.FillPolygon(sb, new[]
            {
                new PointF(W * 0.40f, H * 0.62f),
                new PointF(W * 0.60f, H * 0.62f),
                new PointF(W * 0.50f, H * 0.84f),
            });
        }
        using (SolidBrush tb = new SolidBrush(tie))
        {
            g.FillPolygon(tb, new[]
            {
                new PointF(W * 0.47f, H * 0.65f),
                new PointF(W * 0.53f, H * 0.65f),
                new PointF(W * 0.54f, H * 0.90f),
                new PointF(W * 0.46f, H * 0.90f),
            });
        }
    }

    private static void DrawHeadBase(Graphics g, int W, int H, float jawWidth, Color skinLight, Color skinShadow, Color hairColor)
    {
        // 颈部
        using (LinearGradientBrush nb = new LinearGradientBrush(
            new PointF(W * 0.40f, H * 0.50f), new PointF(W * 0.60f, H * 0.66f), skinShadow, skinLight))
        {
            g.FillRectangle(nb, W * 0.41f, H * 0.50f, W * 0.18f, H * 0.16f);
        }

        // 耳朵
        using (SolidBrush ear = new SolidBrush(skinShadow))
        {
            g.FillEllipse(ear, W * 0.305f, H * 0.36f, W * 0.045f, W * 0.085f);
            g.FillEllipse(ear, W * 0.650f, H * 0.36f, W * 0.045f, W * 0.085f);
        }

        // 面部轮廓
        float jx = W * jawWidth;
        using (GraphicsPath head = new GraphicsPath())
        {
            head.AddEllipse(W * 0.5f - jx, H * 0.21f, jx * 2f, H * 0.37f);
            using (PathGradientBrush fb = new PathGradientBrush(head))
            {
                fb.CenterPoint = new PointF(W * 0.47f, H * 0.35f);
                fb.CenterColor = skinLight;
                fb.SurroundColors = new[] { skinShadow };
                g.FillPath(fb, head);
            }
        }

        // 眉眼鼻唇基础刻画
        using (Pen brow = new Pen(hairColor, 4.2f) { StartCap = LineCap.Round, EndCap = LineCap.Round })
        {
            g.DrawLine(brow, W * 0.39f, H * 0.35f, W * 0.46f, H * 0.355f);
            g.DrawLine(brow, W * 0.54f, H * 0.355f, W * 0.61f, H * 0.35f);
        }
        using (SolidBrush eyeW = new SolidBrush(Color.FromArgb(240, 236, 228)))
        using (SolidBrush pupil = new SolidBrush(Color.FromArgb(34, 28, 24)))
        {
            foreach (float ex in new[] { W * 0.425f, W * 0.575f })
            {
                g.FillEllipse(eyeW, ex - 10, H * 0.375f, 20, 10);
                g.FillEllipse(pupil, ex - 4.5f, H * 0.376f, 9, 9);
            }
        }
        // 鼻梁阴影
        using (Pen nose = new Pen(Color.FromArgb(140, skinShadow), 3f))
        {
            g.DrawLine(nose, W * 0.50f, H * 0.36f, W * 0.495f, H * 0.445f);
            g.DrawLine(nose, W * 0.48f, H * 0.450f, W * 0.52f, H * 0.450f);
        }
        // 坚定唇线
        using (Pen mouth = new Pen(Color.FromArgb(180, 125, 82, 72), 3.4f) { StartCap = LineCap.Round, EndCap = LineCap.Round })
        {
            g.DrawLine(mouth, W * 0.455f, H * 0.505f, W * 0.545f, H * 0.503f);
        }
    }

    private static void DrawChurchill(Graphics g, int W, int H)
    {
        DrawBackdrop(g, W, H, Color.FromArgb(26, 34, 48), Color.FromArgb(12, 14, 20), Color.FromArgb(148, 42, 46));
        DrawShoulders(g, W, H, Color.FromArgb(36, 38, 44), Color.FromArgb(18, 19, 24), Color.FromArgb(236, 234, 226), Color.FromArgb(30, 36, 54));
        // 经典领结
        using (SolidBrush bow = new SolidBrush(Color.FromArgb(32, 34, 48)))
        {
            g.FillPolygon(bow, new[] { new PointF(W * 0.43f, H * 0.62f), new PointF(W * 0.50f, H * 0.65f), new PointF(W * 0.43f, H * 0.68f) });
            g.FillPolygon(bow, new[] { new PointF(W * 0.57f, H * 0.62f), new PointF(W * 0.50f, H * 0.65f), new PointF(W * 0.57f, H * 0.68f) });
        }
        DrawHeadBase(g, W, H, 0.195f, Color.FromArgb(236, 194, 166), Color.FromArgb(186, 134, 108), Color.FromArgb(158, 148, 140));
        // 洪堡礼帽
        using (SolidBrush hat = new SolidBrush(Color.FromArgb(28, 28, 32)))
        {
            g.FillEllipse(hat, W * 0.25f, H * 0.23f, W * 0.50f, H * 0.07f);
            g.FillRectangle(hat, W * 0.34f, H * 0.12f, W * 0.32f, H * 0.14f);
            g.FillRectangle(new SolidBrush(Color.FromArgb(52, 50, 56)), W * 0.34f, H * 0.22f, W * 0.32f, H * 0.025f);
        }
        // 雪茄与微烟
        using (Pen cigar = new Pen(Color.FromArgb(128, 76, 42), 7f) { EndCap = LineCap.Round })
            g.DrawLine(cigar, W * 0.53f, H * 0.505f, W * 0.63f, H * 0.545f);
        using (SolidBrush ember = new SolidBrush(Color.FromArgb(240, 120, 40)))
            g.FillEllipse(ember, W * 0.625f, H * 0.540f, 7, 7);
    }

    private static void DrawStalin(Graphics g, int W, int H)
    {
        DrawBackdrop(g, W, H, Color.FromArgb(72, 18, 18), Color.FromArgb(20, 8, 8), Color.FromArgb(196, 48, 34));
        DrawShoulders(g, W, H, Color.FromArgb(148, 134, 102), Color.FromArgb(92, 80, 56), Color.FromArgb(148, 134, 102), Color.FromArgb(148, 134, 102));
        // 元帅金色肩章
        using (SolidBrush gold = new SolidBrush(Color.FromArgb(218, 178, 86)))
        {
            g.FillRectangle(gold, W * 0.17f, H * 0.65f, W * 0.13f, H * 0.045f);
            g.FillRectangle(gold, W * 0.70f, H * 0.65f, W * 0.13f, H * 0.045f);
        }
        DrawHeadBase(g, W, H, 0.175f, Color.FromArgb(228, 184, 154), Color.FromArgb(174, 124, 96), Color.FromArgb(52, 46, 42));
        // 浓密八字胡
        using (SolidBrush stache = new SolidBrush(Color.FromArgb(56, 48, 44)))
        {
            g.FillEllipse(stache, W * 0.42f, H * 0.465f, W * 0.085f, H * 0.032f);
            g.FillEllipse(stache, W * 0.495f, H * 0.465f, W * 0.085f, H * 0.032f);
        }
        // 苏军大檐帽 + 金红星
        using (SolidBrush capTop = new SolidBrush(Color.FromArgb(132, 122, 92)))
        using (SolidBrush band = new SolidBrush(Color.FromArgb(158, 32, 28)))
        using (SolidBrush visor = new SolidBrush(Color.FromArgb(24, 24, 26)))
        {
            g.FillPolygon(capTop, new[] { new PointF(W * 0.27f, H * 0.19f), new PointF(W * 0.73f, H * 0.19f), new PointF(W * 0.66f, H * 0.27f), new PointF(W * 0.34f, H * 0.27f) });
            g.FillRectangle(band, W * 0.33f, H * 0.25f, W * 0.34f, H * 0.042f);
            g.FillEllipse(visor, W * 0.33f, H * 0.285f, W * 0.34f, H * 0.036f);
        }
        using (SolidBrush redStar = new SolidBrush(Color.FromArgb(226, 42, 34)))
            g.FillEllipse(redStar, W * 0.48f, H * 0.205f, 16, 16);
    }

    private static void DrawRoosevelt(Graphics g, int W, int H)
    {
        DrawBackdrop(g, W, H, Color.FromArgb(24, 42, 74), Color.FromArgb(10, 18, 32), Color.FromArgb(72, 130, 210));
        DrawShoulders(g, W, H, Color.FromArgb(34, 42, 58), Color.FromArgb(16, 22, 32), Color.FromArgb(236, 238, 242), Color.FromArgb(32, 64, 118));
        DrawHeadBase(g, W, H, 0.172f, Color.FromArgb(234, 192, 164), Color.FromArgb(182, 134, 108), Color.FromArgb(128, 126, 124));
        // 经典夹鼻眼镜
        using (Pen glasses = new Pen(Color.FromArgb(220, 214, 178, 96), 2.4f))
        {
            g.DrawEllipse(glasses, W * 0.385f, H * 0.365f, W * 0.085f, H * 0.044f);
            g.DrawEllipse(glasses, W * 0.530f, H * 0.365f, W * 0.085f, H * 0.044f);
            g.DrawLine(glasses, W * 0.470f, H * 0.382f, W * 0.530f, H * 0.382f);
        }
        // 宽檐呢帽
        using (SolidBrush hat = new SolidBrush(Color.FromArgb(46, 50, 58)))
        {
            g.FillEllipse(hat, W * 0.22f, H * 0.23f, W * 0.56f, H * 0.068f);
            g.FillPolygon(hat, new[] { new PointF(W * 0.34f, H * 0.13f), new PointF(W * 0.66f, H * 0.13f), new PointF(W * 0.68f, H * 0.25f), new PointF(W * 0.32f, H * 0.25f) });
        }
    }

    private static void DrawDeGaulle(Graphics g, int W, int H)
    {
        DrawBackdrop(g, W, H, Color.FromArgb(28, 42, 56), Color.FromArgb(14, 20, 28), Color.FromArgb(88, 128, 178));
        DrawShoulders(g, W, H, Color.FromArgb(74, 82, 54), Color.FromArgb(42, 48, 30), Color.FromArgb(232, 232, 224), Color.FromArgb(36, 40, 32));
        DrawHeadBase(g, W, H, 0.158f, Color.FromArgb(232, 190, 162), Color.FromArgb(180, 132, 108), Color.FromArgb(76, 62, 52));
        // 戴高乐式高筒双星凯皮帽 (Képi)
        using (SolidBrush kepi = new SolidBrush(Color.FromArgb(78, 86, 56)))
        using (SolidBrush band = new SolidBrush(Color.FromArgb(34, 38, 30)))
        {
            g.FillRectangle(kepi, W * 0.34f, H * 0.13f, W * 0.32f, H * 0.12f);
            g.FillRectangle(band, W * 0.34f, H * 0.22f, W * 0.32f, H * 0.045f);
            g.FillEllipse(new SolidBrush(Color.FromArgb(24, 24, 26)), W * 0.33f, H * 0.26f, W * 0.34f, H * 0.036f);
        }
        using (SolidBrush star = new SolidBrush(Color.FromArgb(242, 208, 110)))
        {
            g.FillEllipse(star, W * 0.46f, H * 0.23f, 8, 8);
            g.FillEllipse(star, W * 0.52f, H * 0.23f, 8, 8);
        }
        using (SolidBrush stache = new SolidBrush(Color.FromArgb(76, 62, 52)))
            g.FillRectangle(stache, W * 0.465f, H * 0.475f, W * 0.07f, H * 0.018f);
    }

    private static void DrawTojo(Graphics g, int W, int H)
    {
        DrawBackdrop(g, W, H, Color.FromArgb(52, 30, 20), Color.FromArgb(18, 12, 10), Color.FromArgb(172, 66, 38));
        DrawShoulders(g, W, H, Color.FromArgb(98, 86, 48), Color.FromArgb(58, 50, 26), Color.FromArgb(98, 86, 48), Color.FromArgb(98, 86, 48));
        // 大将红金领章
        using (SolidBrush tab = new SolidBrush(Color.FromArgb(168, 34, 30)))
        {
            g.FillRectangle(tab, W * 0.40f, H * 0.625f, W * 0.055f, H * 0.035f);
            g.FillRectangle(tab, W * 0.545f, H * 0.625f, W * 0.055f, H * 0.035f);
        }
        DrawHeadBase(g, W, H, 0.165f, Color.FromArgb(224, 184, 146), Color.FromArgb(174, 130, 96), Color.FromArgb(38, 36, 34));
        // 标志性圆框眼镜与小胡子
        using (Pen glasses = new Pen(Color.FromArgb(230, 178, 142, 74), 2.8f))
        {
            g.DrawEllipse(glasses, W * 0.382f, H * 0.358f, W * 0.088f, W * 0.058f);
            g.DrawEllipse(glasses, W * 0.530f, H * 0.358f, W * 0.088f, W * 0.058f);
            g.DrawLine(glasses, W * 0.470f, H * 0.384f, W * 0.530f, H * 0.384f);
        }
        using (SolidBrush stache = new SolidBrush(Color.FromArgb(42, 38, 36)))
            g.FillRectangle(stache, W * 0.46f, H * 0.474f, W * 0.08f, H * 0.020f);
        // 陆军略帽
        using (SolidBrush cap = new SolidBrush(Color.FromArgb(104, 92, 52)))
        {
            g.FillPolygon(cap, new[] { new PointF(W * 0.33f, H * 0.17f), new PointF(W * 0.67f, H * 0.17f), new PointF(W * 0.68f, H * 0.27f), new PointF(W * 0.32f, H * 0.27f) });
            g.FillEllipse(new SolidBrush(Color.FromArgb(72, 62, 32)), W * 0.33f, H * 0.26f, W * 0.34f, H * 0.032f);
        }
        using (SolidBrush star = new SolidBrush(Color.FromArgb(226, 186, 86)))
            g.FillEllipse(star, W * 0.485f, H * 0.21f, 12, 12);
    }

    private static void DrawVignetteAndFrame(Graphics g, int W, int H)
    {
        using (LinearGradientBrush botFade = new LinearGradientBrush(
            new Point(0, (int)(H * 0.70f)), new Point(0, H),
            Color.FromArgb(0, 0, 0, 0), Color.FromArgb(165, 10, 12, 10)))
        {
            g.FillRectangle(botFade, 0, H * 0.70f, W, H * 0.30f);
        }
        using (Pen border = new Pen(Color.FromArgb(190, 212, 174, 96), 4f))
            g.DrawRectangle(border, 2, 2, W - 4, H - 4);
    }
}
