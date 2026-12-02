using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.IO;

public class IcoFromPng {
    public static int Main(string[] args) {
        if (args.Length < 2) {
            Console.Error.WriteLine("用法: IcoFromPng <输入png> <输出ico>");
            return 1;
        }
        string src = args[0];
        string dst = args[1];
        if (!File.Exists(src)) {
            Console.Error.WriteLine("未找到源图片: " + src);
            return 2;
        }

        using (var orig = new Bitmap(src))
        using (var resized = new Bitmap(256, 256, PixelFormat.Format32bppArgb))
        using (var g = Graphics.FromImage(resized)) {
            g.InterpolationMode = InterpolationMode.HighQualityBicubic;
            g.SmoothingMode = SmoothingMode.HighQuality;
            g.PixelOffsetMode = PixelOffsetMode.HighQuality;
            g.Clear(Color.Transparent);
            g.DrawImage(orig, 0, 0, 256, 256);

            using (var pngMs = new MemoryStream()) {
                resized.Save(pngMs, ImageFormat.Png);
                byte[] pngBytes = pngMs.ToArray();

                using (var fs = new FileStream(dst, FileMode.Create, FileAccess.Write))
                using (var bw = new BinaryWriter(fs)) {
                    // 标准 PNG-in-ICO 文件头 (256x256 宽高写 0)
                    bw.Write((ushort)0); // Reserved
                    bw.Write((ushort)1); // Type: Icon
                    bw.Write((ushort)1); // Count: 1
                    bw.Write((byte)0);   // Width: 256
                    bw.Write((byte)0);   // Height: 256
                    bw.Write((byte)0);   // ColorCount
                    bw.Write((byte)0);   // Reserved
                    bw.Write((ushort)1); // Planes
                    bw.Write((ushort)32);// BitCount
                    bw.Write((uint)pngBytes.Length);
                    bw.Write((uint)22);  // Offset (6 + 16)
                    bw.Write(pngBytes);
                }
            }
        }
        Console.WriteLine("ICO_OK: " + dst);
        return 0;
    }
}
