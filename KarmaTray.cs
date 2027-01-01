using System;
using System.IO;
using System.Drawing;
using System.Windows.Forms;
using System.Diagnostics;
using System.Threading;
using System.Text;

class KarmaTray:Form {
 readonly NotifyIcon icon=new NotifyIcon();
 readonly Label heading=new Label(),body=new Label();
 readonly System.Windows.Forms.Timer hide=new System.Windows.Forms.Timer();
 readonly string muteFile=Path.Combine(Environment.GetEnvironmentVariable("KARMA_DESKTOP_DATA")??AppDomain.CurrentDomain.BaseDirectory,"notifications.muted");
 readonly ToolStripMenuItem mute=new ToolStripMenuItem("Mute alert pop-ups");
 bool muted;
 protected override bool ShowWithoutActivation{get{return true;}}
 protected override CreateParams CreateParams{get{var cp=base.CreateParams;cp.ExStyle|=0x08000000;return cp;}}
 void Dashboard(){
  string desktop=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"Programs","KarmaSOC","KarmaSOC.exe");
  string beside=Path.GetFullPath(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"..","KarmaSOC.exe"));
  if(Environment.GetEnvironmentVariable("KARMA_DESKTOP_DATA")!=null && File.Exists(beside))desktop=beside;
  Process.Start(new ProcessStartInfo(File.Exists(desktop)?desktop:"http://127.0.0.1:4173"){UseShellExecute=true});Hide();}
 void Display(string text,bool test){
  if(muted&&!test)return;
  if(!SystemInformation.UserInteractive)return;
  icon.Text="KARMA SOC - "+text.Substring(0,Math.Min(text.Length,49));
  body.Text=text;
  heading.Text=test?"KARMA SOC    /    TEST":"KARMA SOC    /    SECURITY ALERT";
  var area=Screen.PrimaryScreen.WorkingArea;
  Location=new Point(area.Right-Width-16,area.Bottom-Height-16);
  Show();
  hide.Stop();hide.Start();
  Console.WriteLine("displayed");Console.Out.Flush();
 }
 KarmaTray(){
  FormBorderStyle=FormBorderStyle.None;ShowInTaskbar=false;TopMost=true;
  StartPosition=FormStartPosition.Manual;BackColor=Color.FromArgb(15,26,35);ClientSize=new Size(364,110);
  heading.SetBounds(16,12,295,23);heading.ForeColor=Color.FromArgb(80,227,204);
  heading.Font=new Font("Segoe UI",9,FontStyle.Bold);
  body.SetBounds(16,38,330,63);body.ForeColor=Color.White;body.Font=new Font("Segoe UI",10);body.AutoEllipsis=true;
  body.UseMnemonic=false;body.Cursor=Cursors.Hand;body.Click+=(s,e)=>Dashboard();
  var close=new Label{Text="X",Cursor=Cursors.Hand,ForeColor=Color.White};
  close.SetBounds(332,12,26,26);close.Click+=(s,e)=>Hide();
  Controls.AddRange(new Control[]{heading,body,close});
  hide.Interval=9000;hide.Tick+=(s,e)=>{Hide();hide.Stop();};
  muted=mute.Checked=File.Exists(muteFile);
  mute.Click+=(s,e)=>{
   try{if(muted)File.Delete(muteFile);else File.WriteAllText(muteFile,"Muted");
   muted=mute.Checked=!muted;if(muted)Hide();}catch(IOException){}
  };
  var menu=new ContextMenuStrip();
  menu.Items.Add("Open KARMA SOC",null,(s,e)=>Dashboard());
  menu.Items.Add("Test notification",null,(s,e)=>Display("Background alerts are working.",true));
  menu.Items.Add(mute);
  icon.Icon=Icon.ExtractAssociatedIcon(Application.ExecutablePath)??SystemIcons.Shield;icon.Text="KARMA SOC - monitoring";icon.ContextMenuStrip=menu;
  icon.DoubleClick+=(s,e)=>Dashboard();icon.Visible=true;
  var handle=Handle;
  var reader=new Thread(()=>{
   try{
    using(var input=new StreamReader(Console.OpenStandardInput(),Encoding.UTF8)){
     string line;
     while((line=input.ReadLine())!=null){
      var text=line;
      BeginInvoke((Action)(()=>Display(text.StartsWith("TEST ")?text.Substring(5):text,text.StartsWith("TEST "))));
     }
    }
   }catch(IOException){}
   BeginInvoke((Action)(()=>Application.ExitThread()));
  });
  reader.IsBackground=true;reader.Start();
 }
 [STAThread]static void Main(){
  Application.EnableVisualStyles();
  using(var tray=new KarmaTray()){Application.Run();tray.icon.Visible=false;tray.icon.Dispose();}
 }
}
