using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Diagnostics;
using System.Windows.Forms;
using System.Threading.Tasks;
using System.Text.RegularExpressions;

sealed class OwlSplash:Control {
 readonly Timer timer=new Timer{Interval=16};
 readonly Stopwatch clock=new Stopwatch();
 readonly GraphicsPath[] shapes;
 readonly GraphicsPath type;
 readonly Color mint=Color.FromArgb(80,227,204);
 readonly Color night=Color.FromArgb(9,12,17);
 bool reduced;
 double leave=-1;
 static string ReadOwl(){using(var reader=new System.IO.StreamReader(typeof(OwlSplash).Assembly.GetManifestResourceStream("karma.svg")))return reader.ReadToEnd();}
 public OwlSplash(){
  Dock=DockStyle.Fill;DoubleBuffered=true;ResizeRedraw=true;
  BackColor=night;AccessibleName="Opening KARMA SOC";
  var data=Regex.Matches(ReadOwl()," d=\"([^\"]+)\"");
  shapes=new GraphicsPath[data.Count];
  for(int i=0;i<data.Count;i++)shapes[i]=Outline(data[i].Groups[1].Value);
  type=Outline("M0 0H4V7L12 0H18L8 9L18 18H12L4 11V18H0ZM18 18L26 0H31L39 18H34L32 14H25L23 18ZM26 10H31L28.5 4ZM42 0H55L59 4V9L55 12L60 18H54L48 10H46V18H42ZM46 4V8H54V4ZM63 18V0H67L74 9L81 0H85V18H81V7L74 16L67 7V18ZM87 18L95 0H100L108 18H103L101 14H94L92 18ZM95 10H100L97.5 4Z");
  timer.Tick+=(s,e)=>Invalidate();
 }
 // Absolute, straight-line commands in the two brand marks.
 static GraphicsPath Outline(string svg){
  var p=new GraphicsPath();float x=0,y=0;char op='M';
  var a=Regex.Matches(svg,@"[MLHVZ]|\d+(?:\.\d+)?");
  for(int i=0;i<a.Count;){
   if(char.IsLetter(a[i].Value[0]))op=a[i++].Value[0];
   if(op=='Z'){p.CloseFigure();continue;}
   float u=x,v=y;
   if(op!='V')x=float.Parse(a[i++].Value,System.Globalization.CultureInfo.InvariantCulture);
   if(op!='H')y=float.Parse(a[i++].Value,System.Globalization.CultureInfo.InvariantCulture);
   if(op=='M'){p.StartFigure();op='L';}else p.AddLine(u,v,x,y);
  }
  return p;
 }
 protected override void Dispose(bool disposing){
  if(disposing){if(cue!=null){cue.Stream.Dispose();cue.Dispose();cue=null;}timer.Dispose();foreach(var p in shapes)p.Dispose();type.Dispose();}
  base.Dispose(disposing);
 }
 bool cueAttempted;
 System.Media.SoundPlayer cue;
 void PlayLaunchCue(int volume){
  if(cueAttempted)return;
  cueAttempted=true;
  if(volume==0)return;
  try{
   var audio=typeof(OwlSplash).Assembly.GetManifestResourceStream("Karma.Startup.wav");
   if(audio==null)return;
   // The embedded startup cue is stereo PCM16 with a standard 44-byte WAV header.
   var buffer=new System.IO.MemoryStream();
   using(audio)audio.CopyTo(buffer);
   byte[] bytes=buffer.GetBuffer();
   for(int i=44;i+1<buffer.Length;i+=2){
    int sample=BitConverter.ToInt16(bytes,i)*volume/100;
    bytes[i]=(byte)sample;bytes[i+1]=(byte)(sample>>8);
   }
   buffer.Position=0;
   cue=new System.Media.SoundPlayer(buffer);
   cue.Load();
   cue.Play(); // Asynchronous. The WAV includes the lead-in to the eye reveal.
  }catch(Exception ex){Trace.TraceWarning("Startup audio unavailable: "+ex.Message);}
 }
 public void Begin(){
  bool animate=true,sound=true;
  int volume=100;
  try{
   string path=System.IO.Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"KarmaSOC","startup.cfg");
   if(System.IO.File.Exists(path)){
    var lines=System.IO.File.ReadAllLines(path);int v;
    if(lines.Length==3 && int.TryParse(lines[2],out v) && v>=0 && v<=100){
     animate=lines[0]=="1";sound=lines[1]=="1";volume=v;
    }
   }
  }catch(Exception ex){Trace.TraceWarning(ex.Message);}
  PlayLaunchCue(sound?volume:0);
  if(!animate){End();return;}
  reduced=!SystemInformation.IsMenuAnimationEnabled||SystemInformation.HighContrast;
  leave=-1;clock.Restart();Visible=true;BringToFront();Invalidate();
  if(!reduced)timer.Start();
 }
 public void End(){timer.Stop();Visible=false;}
 public async Task Finish(){
  if(!Visible||reduced)return;
  int wait=1750-(int)clock.ElapsedMilliseconds;
  if(wait>0)await Task.Delay(wait);
  if(IsDisposed||!Visible)return;
  leave=clock.Elapsed.TotalMilliseconds;
  await Task.Delay(235);
 }
 static float Ease(double x){x=Math.Min(1,Math.Max(0,x));return (float)(1-Math.Pow(1-x,3));}
 static int A(float x){return (int)Math.Min(255,Math.Max(0,x));}
 static void Line(Graphics g,Color c,float alpha,float w,float x,float y,float u,float v){
  using(var pen=new Pen(Color.FromArgb(A(alpha),c),w))g.DrawLine(pen,x,y,u,v);
 }
 static void Glow(Graphics g,Color c,float alpha,float r){
  using(var p=new GraphicsPath()){
   p.AddEllipse(-r,-r,r*2,r*2);
   using(var b=new PathGradientBrush(p)){
    b.CenterColor=Color.FromArgb(A(alpha),c);b.SurroundColors=new[]{Color.FromArgb(0,c)};
    g.FillPath(b,p);
   }
  }
 }
 protected override void OnPaint(PaintEventArgs e){
  double t=clock.Elapsed.TotalMilliseconds;
  Render(e.Graphics,ClientSize,reduced?1550:t,leave<0?0:Ease((t-leave)/235));
 }
 public void Render(Graphics g,Size size,double t,float fade){
  g.Clear(night);g.SmoothingMode=SmoothingMode.AntiAlias;
  float scale=Math.Max(.5f,Math.Min(1.5f,Math.Min(size.Width/760f,size.Height/660f)));
  g.TranslateTransform(size.Width/2f,size.Height/2f-46*scale);
  g.ScaleTransform(scale,scale);
  float appear=Ease(t/640),label=Ease((t-510)/570);
  Glow(g,Color.FromArgb(11,105,102),62*appear,360);
  using(var b=new SolidBrush(Color.FromArgb(A(34*appear),mint))){
   for(int x=-14;x<=14;x++)for(int y=-8;y<=8;y++){
    int r=x*x+y*y;
    if(r>35&&r<195)g.FillRectangle(b,x*24,y*24,1.2f,1.2f);
   }
  }
  var center=g.Save();
  g.RotateTransform((float)t*.024f-40*(1-appear));
  for(int i=0;i<72;i++){
   bool major=i%6==0;
   Line(g,mint,(major?110:48)*appear,major?1.5f:1,0,-133,0,major?-124:-130);
   g.RotateTransform(5);
  }
  using(var pen=new Pen(Color.FromArgb(A(36*appear),mint),1)){
   g.DrawEllipse(pen,-113,-113,226,226);
   for(int i=0;i<4;i++)g.DrawArc(pen,-149,-149,298,298,i*90+20,50*appear);
   pen.Color=Color.FromArgb(A(192*appear),mint);pen.Width=2;
   for(int i=0;i<2;i++)g.DrawArc(pen,-113,-113,226,226,i*180+(float)t*.095f,38*appear);
  }
  g.Restore(center);
  float pulse=(float)Math.Exp(-Math.Pow((t-880)/260,2));
  Glow(g,mint,22*appear+46*pulse,112);
  Color[] colors={Color.FromArgb(8,27,36),mint,Color.FromArgb(119,248,219),Color.FromArgb(238,255,251),Color.FromArgb(34,202,178),Color.FromArgb(153,255,234)};
  int[] delays={40,100,200,640,370,410};
  for(int i=0;i<shapes.Length;i++){
   float k=Ease((t-delays[i])/(i==3?210:600));
   if(k<=0)continue;
   var state=g.Save();
   float z=2.25f*(.85f+.15f*k);
   g.TranslateTransform(0,(i==1||i==5?-28:24)*(1-k));
   g.ScaleTransform(z,z);g.TranslateTransform(-32,-32);
   using(Brush b=i==1?(Brush)new LinearGradientBrush(new Point(0,4),new Point(0,31),Color.FromArgb(A(255*k),160,255,235),Color.FromArgb(A(255*k),35,207,182)):new SolidBrush(Color.FromArgb(A(255*k),colors[i])))g.FillPath(b,shapes[i]);
   g.Restore(state);
  }
  var title=g.Save();
  g.TranslateTransform(-108,174+12*(1-label));g.ScaleTransform(2,2);
  using(var b=new SolidBrush(Color.FromArgb(A(255*label),239,249,249)))g.FillPath(b,type);
  g.Restore(title);
  float sub=Ease((t-780)/530);
  using(var font=new Font("Segoe UI",14,FontStyle.Bold,GraphicsUnit.Pixel))
  using(var brush=new SolidBrush(Color.FromArgb(A(255*sub),mint)))
  using(var format=new StringFormat{Alignment=StringAlignment.Center,LineAlignment=StringAlignment.Center}){
   g.DrawString("S   O   C",font,brush,0,240,format);
   for(int side=-1;side<=1;side+=2)Line(g,mint,110*sub,1,side*43,240,side*(43+65*sub),240);
   if(t>2350){
    using(var small=new Font("Segoe UI",13,GraphicsUnit.Pixel))g.DrawString("Connecting to the local dashboard…",small,brush,0,282,format);
   }
  }
  g.ResetTransform();
  if(fade>0)using(var veil=new SolidBrush(Color.FromArgb(A(255*fade),night)))g.FillRectangle(veil,0,0,size.Width,size.Height);
 }
}

