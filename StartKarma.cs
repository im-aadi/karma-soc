using System;
using System.Diagnostics;
using System.IO;
class StartKarma {
 static int Main(){
  string root=AppDomain.CurrentDomain.BaseDirectory;
  try{
   var info=new ProcessStartInfo(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles),"nodejs","node.exe"),"server.mjs");
   info.WorkingDirectory=root;info.UseShellExecute=false;info.CreateNoWindow=true;
   info.EnvironmentVariables.Remove("KARMA_PORT");
   info.RedirectStandardError=true;
   using(var app=Process.Start(info)){
    string errors=app.StandardError.ReadToEnd();
    app.WaitForExit();
    if(app.ExitCode!=0)File.WriteAllText(Path.Combine(root,"startup-error.log"),errors);
    return app.ExitCode;
   }
  }catch(Exception e){
   File.WriteAllText(Path.Combine(root,"startup-error.log"),e.Message);return 1;
  }
 }
}
