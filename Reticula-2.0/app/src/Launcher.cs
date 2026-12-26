using System;
using System.IO;
using System.Diagnostics;
using System.Reflection;
using System.Text;
using System.Windows.Forms;
[assembly: AssemblyTitle("Reticula Studio")]
[assembly: AssemblyProduct("Reticula Studio Portable")]
[assembly: AssemblyVersion("2.0.0.0")]
[assembly: AssemblyFileVersion("2.0.0.0")]
internal static class Reticula {
 [STAThread] public static int Main(string[] args) {
  bool headless=args.Length==1 && args[0]=="--server";
  bool test=args.Length==1 && args[0]=="--self-test";
  try {
   string root=AppDomain.CurrentDomain.BaseDirectory, app=Path.Combine(root,"app");
   string exe=Path.Combine(app,@"py\python.exe");
   if(!File.Exists(exe)||!File.Exists(Path.Combine(app,"studio.py")))
    throw new Exception("找不到 app 文件夹或包内运行环境。请完整解压 ZIP 后再启动，不要单独移动 EXE。");
   ProcessStartInfo info=new ProcessStartInfo(exe,"-IB -X utf8 studio.py"+(headless?" --server":test?" --self-test":""));
   info.UseShellExecute=false;
   info.CreateNoWindow=true;
   info.WorkingDirectory=app;
   info.RedirectStandardError=true;
   info.StandardErrorEncoding=Encoding.UTF8;
   info.RedirectStandardOutput=true;
   info.StandardOutputEncoding=Encoding.UTF8;
   foreach(string v in new string[]{"PYTHONPATH","PYTHONHOME","GAVROG_HOME","JAVA_HOME","CLASSPATH","_JAVA_OPTIONS","JAVA_TOOL_OPTIONS","JDK_JAVA_OPTIONS"})info.EnvironmentVariables.Remove(v);
   info.EnvironmentVariables["PATH"]=Environment.SystemDirectory+";"+Environment.GetFolderPath(Environment.SpecialFolder.Windows);
   using(Process p=Process.Start(info)) {
    var errors=p.StandardError.ReadToEndAsync();
    var lines=new StringBuilder();
    string line;
    while((line=p.StandardOutput.ReadLine())!=null){
     if(headless||test){ Console.WriteLine(line); Console.Out.Flush(); }
     if(test)lines.AppendLine(line);
    }
    p.WaitForExit();
    if(p.ExitCode!=0)throw new Exception(errors.Result+"\n"+lines.ToString());
    return 0;
   }
  } catch(Exception ex){
   if(!headless&&!test)MessageBox.Show(ex.Message+"\n请确认已完整解压至本地文件夹。也可运行 Check.cmd 自检。","Reticula Studio · 启动失败",MessageBoxButtons.OK,MessageBoxIcon.Error);
   else Console.Error.WriteLine(ex.Message);
   return 1;
  }
 }
}

