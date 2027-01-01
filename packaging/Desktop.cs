using System;
using System.Drawing;
using System.Diagnostics;
using System.IO;
using System.Net;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.WinForms;
using Microsoft.Web.WebView2.Core;
[assembly: AssemblyTitle("KARMA SOC")]
[assembly: AssemblyProduct("KARMA SOC")]
[assembly: AssemblyDescription("KARMA SOC - Security operations dashboard")]
[assembly: AssemblyVersion("1.14.0.0")]
[assembly: AssemblyFileVersion("1.14.0.0")]
partial class KarmaWindow:Form{
 const string Origin="http://127.0.0.1:4173/";
 static readonly string Root=AppDomain.CurrentDomain.BaseDirectory;
 static readonly string Data=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"KarmaSOC");
 readonly WebView2 view=new WebView2();
 readonly OwlSplash splash=new OwlSplash();
 readonly Label message=new Label();
 readonly Button retry=new Button();
 [DllImport("user32.dll")]static extern bool SetForegroundWindow(IntPtr hwnd);
 [DllImport("dwmapi.dll")]static extern int DwmSetWindowAttribute(IntPtr hwnd,int attr,ref int value,int size);
 static int Probe(){
  try{
   var req=(HttpWebRequest)WebRequest.Create(Origin);
   req.AllowAutoRedirect=false;req.Proxy=null;req.Timeout=1600;req.ReadWriteTimeout=1600;
   using(var response=req.GetResponse())
   using(var reader=new StreamReader(response.GetResponseStream())){
    char[] buffer=new char[4096];int n=reader.ReadBlock(buffer,0,buffer.Length);
    return new string(buffer,0,n).Contains("<title>KARMA SOC</title>")?1:-1;
   }
  }catch(WebException ex){return ex.Status==WebExceptionStatus.ConnectFailure?0:-1;}
 }
 static async Task EnsureAgent(){
  int state=await Task.Run((Func<int>)Probe);
  if(state==1)return;
  if(state<0)throw new Exception("Port 4173 is unavailable. Check the KARMA SOC collector and try again.");
  string agent=Path.Combine(Root,"agent");
  Directory.CreateDirectory(Path.Combine(Data,"Data"));
  var info=new ProcessStartInfo(Path.Combine(agent,"node.exe"),"server.mjs"){
   WorkingDirectory=agent,UseShellExecute=false,CreateNoWindow=true
  };
  info.EnvironmentVariables.Remove("KARMA_PORT");
  info.EnvironmentVariables.Remove("NODE_OPTIONS");
  info.EnvironmentVariables["KARMA_DESKTOP_DATA"]=Path.Combine(Data,"Data");
  using(var child=Process.Start(info)){
   for(int i=0;i<36;i++){
    await Task.Delay(350);
    if(await Task.Run((Func<int>)Probe)==1)return;
    if(child.HasExited)break;
   }
  }
  throw new Exception("The local collector could not start. Verify that port 4173 is free and retry.");
 }
 public KarmaWindow(){
  Text="KARMA SOC";
  Icon=Icon.ExtractAssociatedIcon(Application.ExecutablePath);
  BackColor=Color.FromArgb(9,12,17);ForeColor=Color.FromArgb(80,227,204);
  Font=new Font("Segoe UI",11);
  StartPosition=FormStartPosition.CenterScreen;
  var bounds=Screen.PrimaryScreen.WorkingArea;
  Size=new Size(Math.Min(1480,(int)(bounds.Width*.94)),Math.Min(1000,(int)(bounds.Height*.94)));
  MinimumSize=new Size(680,530);
  message.Dock=DockStyle.Fill;message.TextAlign=ContentAlignment.MiddleCenter;message.Padding=new Padding(30);
  retry.Text="Retry";retry.Dock=DockStyle.Bottom;retry.Height=52;retry.FlatStyle=FlatStyle.Flat;retry.Visible=false;
  retry.Click+=(s,e)=>LoadApp();
  view.Dock=DockStyle.Fill;view.DefaultBackgroundColor=BackColor;view.Visible=false;
  var body=new Panel{Dock=DockStyle.Fill};
  body.Controls.Add(view);body.Controls.Add(message);body.Controls.Add(retry);body.Controls.Add(splash);
  Controls.Add(body);Controls.Add(caption);
  Shown+=(s,e)=>{int one=1;DwmSetWindowAttribute(Handle,20,ref one,4);LoadApp();};
 }
 void Fail(string reason){if(IsDisposed)return;splash.End();view.Visible=false;message.Visible=true;message.Text=reason;retry.Visible=true;}
 async void LoadApp(){
  retry.Visible=false;message.Visible=false;splash.Begin();
  if(!splash.Visible){message.Text="Opening KARMA SOC...";message.Visible=true;}
  try{
   await EnsureAgent();
   if(IsDisposed)return;
   if(view.CoreWebView2==null){
    var env=await CoreWebView2Environment.CreateAsync(null,Path.Combine(Data,"WebView"));
    await view.EnsureCoreWebView2Async(env);
    var core=view.CoreWebView2;
    core.Settings.AreHostObjectsAllowed=false;
    core.Settings.IsWebMessageEnabled=false;
    core.Settings.IsStatusBarEnabled=false;
    core.Settings.AreDevToolsEnabled=false;
    core.Settings.AreDefaultContextMenusEnabled=false;
    core.NavigationStarting+=(s,e)=>{if(!e.Uri.StartsWith(Origin,StringComparison.Ordinal))e.Cancel=true;};
    core.NewWindowRequested+=(s,e)=>{
     e.Handled=true;
     if(e.Uri=="https://db-ip.com/")Process.Start(new ProcessStartInfo(e.Uri){UseShellExecute=true});
    };
    core.NavigationCompleted+=async(s,e)=>{
     if(!e.IsSuccess){if(e.WebErrorStatus!=CoreWebView2WebErrorStatus.OperationCanceled)Fail("Could not open the local dashboard.");return;}
     for(int i=0;i<40&&!IsDisposed;i++){
      if(await core.ExecuteScriptAsync("!!document.querySelector('main .protection')")=="true"){
       await splash.Finish();if(IsDisposed)return;
       message.Visible=false;view.Visible=true;splash.End();view.Focus();Text="KARMA SOC - Security dashboard";return;
      }
      await Task.Delay(200);
     }
     if(!IsDisposed)Fail("The dashboard failed to initialize.");
    };
   }
   view.CoreWebView2.Navigate(Origin);
  }catch(WebView2RuntimeNotFoundException){
   Fail("Microsoft Edge WebView2 Runtime is required. Install it from Microsoft and retry.");
  }catch(Exception e){if(!IsDisposed)Fail(e.Message);}
 }
 void RestoreWindow(){
  if(WindowState==FormWindowState.Minimized)WindowState=FormWindowState.Normal;
  Show();Activate();SetForegroundWindow(Handle);
  if(view.Visible && view.CoreWebView2!=null)RefreshMapLocation();
 }
 async void RefreshMapLocation(){
  try{await view.CoreWebView2.ExecuteScriptAsync("window.dispatchEvent(new Event(\u0027karma-open\u0027))");}
  catch(Exception ex){Trace.TraceWarning(ex.Message);}
 }
 static void Shutdown(){
  foreach(string name in new[]{"KarmaSOC","node","KarmaTray"}){
   string exact=Path.Combine(Root,name=="KarmaSOC"?"":"agent",name+".exe");
   foreach(Process p in Process.GetProcessesByName(name)){
    if(p.Id==Process.GetCurrentProcess().Id)continue;
    try{
     if(!String.Equals(p.MainModule.FileName,exact,StringComparison.OrdinalIgnoreCase))continue;
     if(name=="KarmaSOC")p.CloseMainWindow();
     if(!p.WaitForExit(1200))p.Kill();
     p.WaitForExit(1800);
    }catch(Exception){}
   }
  }
 }
 [STAThread]static void Main(string[] args){
  if(args.Length==1 && args[0]=="--shutdown"){Shutdown();return;}
  bool first;
  using(var signal=new EventWaitHandle(false,EventResetMode.AutoReset,"Local\\KarmaSOC.Desktop.Show",out first)){
   if(!first){signal.Set();return;}
   Application.EnableVisualStyles();Application.SetCompatibleTextRenderingDefault(false);
   using(var window=new KarmaWindow()){
    var timer=new System.Windows.Forms.Timer{Interval=250};
    timer.Tick+=(s,e)=>{if(signal.WaitOne(0))window.RestoreWindow();};timer.Start();
    Application.Run(window);timer.Dispose();
   }
  }
 }
}














