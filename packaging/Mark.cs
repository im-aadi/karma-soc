using System;
using System.IO;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.Collections.Generic;
class Mark {
 static void Main(string[] args){
 int[] sizes={16,24,32,48,64,128,256};
 var images=new List<byte[]>();
 foreach(int size in sizes){
  using(var bmp=new Bitmap(size,size))
  using(var g=Graphics.FromImage(bmp))
  using(var stream=new MemoryStream()){
   g.SmoothingMode=SmoothingMode.AntiAlias;
   g.ScaleTransform(size/48f,size/48f);
   GraphicsPath p=new GraphicsPath();
   p.AddArc(1,1,20,20,180,90);p.AddArc(27,1,20,20,270,90);
   p.AddArc(27,27,20,20,0,90);p.AddArc(1,27,20,20,90,90);p.CloseFigure();
   g.FillPath(new LinearGradientBrush(new Point(0,0),new Point(42,46),Color.FromArgb(26,60,64),Color.FromArgb(7,13,22)),p);
   g.DrawPath(new Pen(Color.FromArgb(57,109,108),1),p);
   g.TranslateTransform(6,6);
   var mint=new SolidBrush(Color.FromArgb(80,227,204));
   g.FillPolygon(mint,new[]{new Point(3,8),new Point(10,4),new Point(10,31),new Point(3,27)});
   g.FillPolygon(mint,new[]{new Point(13,15),new Point(25,3),new Point(34,3),new Point(19,18),new Point(34,33),new Point(25,33),new Point(13,21)});
   bmp.Save(stream,ImageFormat.Png);images.Add(stream.ToArray());
  }
 }
 using(var w=new BinaryWriter(File.Create(args[0]))){
 w.Write((short)0);w.Write((short)1);w.Write((short)images.Count);
 int off=6+images.Count*16;
 for(int i=0;i<sizes.Length;i++){
 w.Write((byte)sizes[i]);w.Write((byte)sizes[i]);w.Write((short)0);w.Write((short)1);w.Write((short)32);w.Write(images[i].Length);w.Write(off);off+=images[i].Length;
 }
 foreach(var image in images)w.Write(image);
 }
 }
}
