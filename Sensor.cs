using System;
using System.IO;
using System.IO.Pipes;
using System.Diagnostics;
using System.Security.Principal;
using System.Net;
using System.Threading;
using System.Collections.Generic;
using System.Runtime.InteropServices;

// Windows x64 ETW consumer. Only read PID, size and endpoint fields.
class AppMeter {
 const string Lib="advapi32.dll";
 [DllImport(Lib,CharSet=CharSet.Unicode)] static extern uint StartTraceW(out ulong handle,string name,IntPtr props);
 [DllImport(Lib,CharSet=CharSet.Unicode)] static extern uint ControlTraceW(ulong handle,string name,IntPtr props,uint code);
 [DllImport(Lib)] static extern uint EnableTraceEx2(ulong handle,ref Guid id,uint code,byte level,ulong any,ulong all,uint timeout,IntPtr options);
 [DllImport(Lib,CharSet=CharSet.Unicode)] static extern ulong OpenTraceW(IntPtr logfile);
 [DllImport(Lib)] static extern uint ProcessTrace(ulong[] handles,uint count,IntPtr start,IntPtr end);
 [DllImport(Lib)] static extern uint CloseTrace(ulong handle);
 delegate void Callback(IntPtr record);
 static Callback callback=Read;
 static HashSet<IPAddress> local=new HashSet<IPAddress>();
 static void Refresh(){
 var set=new HashSet<IPAddress>();
 foreach(var nic in System.Net.NetworkInformation.NetworkInterface.GetAllNetworkInterfaces())
 foreach(var a in nic.GetIPProperties().UnicastAddresses)set.Add(a.Address);
 local=set;
 }
 static object gate=new object();
 static Dictionary<string,long[]> totals=new Dictionary<string,long[]>();
 static void Read(IntPtr r){
  int id=Marshal.ReadInt16(r,40);
  if(id!=10&&id!=11&&id!=26&&id!=27&&id!=42&&id!=43&&id!=58&&id!=59)return;
  int len=(id&16)!=0?16:4;
  if(Marshal.ReadInt16(r,86)<8+2*len)return;
  IntPtr p=Marshal.ReadIntPtr(r,96);
  int pid=Marshal.ReadInt32(p),size=Marshal.ReadInt32(p,4),incoming=id&1;
  if(size<=0)return;
  byte[] bytes=new byte[len];
  Marshal.Copy(IntPtr.Add(p,8+incoming*len),bytes,0,len);
  var address=new IPAddress(bytes);
  if(address.IsIPv4MappedToIPv6)address=address.MapToIPv4();
  if(local.Contains(address)){
 Marshal.Copy(IntPtr.Add(p,8+(1-incoming)*len),bytes,0,len);
 address=new IPAddress(bytes);
 if(address.IsIPv4MappedToIPv6)address=address.MapToIPv4();
 }
 if(IPAddress.IsLoopback(address))return;
  string key=pid+" "+address+" "+(id>=42?"UDP":"TCP");
  lock(gate){
   long[] values;
   if(!totals.TryGetValue(key,out values))totals[key]=values=new long[2];
   values[incoming]+=size;
  }
 }
 static IntPtr Blank(int n){
  var ptr=Marshal.AllocHGlobal(n);
  Marshal.Copy(new byte[n],0,ptr,n);
  return ptr;
 }
 static int Main(string[] args){
  if(IntPtr.Size!=8||args.Length!=1)return 1;
  int owner=int.Parse(args[0]);
  string name="KarmaAppMeter-"+(owner==0?Process.GetCurrentProcess().Id:owner);
  using(Stream pipe=owner==0?Console.OpenStandardOutput():(Stream)new NamedPipeClientStream(".",name,PipeDirection.Out,PipeOptions.None,TokenImpersonationLevel.Anonymous)){
   try{if(owner!=0)((NamedPipeClientStream)pipe).Connect(4000);}catch{return 2;}
   var writer=new StreamWriter(pipe);
   IntPtr props=Blank(1024),file=Blank(512);
   // EVENT_TRACE_PROPERTIES and EVENT_TRACE_LOGFILEW offsets on x64.
   Marshal.WriteInt32(props,0,1024);
   Marshal.WriteInt32(props,40,1);
   Marshal.WriteInt32(props,44,0x20000);
   Marshal.WriteInt32(props,64,0x100);
   Marshal.WriteInt32(props,68,1);
   Marshal.WriteInt32(props,116,120);
   ulong session,trace=ulong.MaxValue;
   uint result=StartTraceW(out session,name,props);
   if(result!=0)return (int)result;
   try{
    Refresh();var provider=new Guid("7dd42a49-5329-4832-8dfd-43d979153a88");
    result=EnableTraceEx2(session,ref provider,1,5,0,0,0,IntPtr.Zero);
    if(result!=0)return (int)result;
    Marshal.WriteIntPtr(file,8,Marshal.StringToHGlobalUni(name));
    Marshal.WriteInt32(file,28,0x10000100);
    Marshal.WriteIntPtr(file,424,Marshal.GetFunctionPointerForDelegate(callback));
    trace=OpenTraceW(file);
    if(trace==ulong.MaxValue)return 3;
    var thread=new Thread(()=>ProcessTrace(new[]{trace},1,IntPtr.Zero,IntPtr.Zero));
    thread.IsBackground=true;
    thread.Start();
    var timer=Stopwatch.StartNew();
    while(thread.IsAlive){
     Thread.Sleep(2000);Refresh();
     Dictionary<string,long[]> batch;
     lock(gate){batch=totals;totals=new Dictionary<string,long[]>();}
     long ms=timer.ElapsedMilliseconds;timer.Restart();
     foreach(var pair in batch)writer.WriteLine(pair.Key+" "+pair.Value[0]+" "+pair.Value[1]);
     writer.WriteLine("END "+ms);writer.Flush();
    }
   }catch(IOException){}finally{
    ControlTraceW(session,null,props,1);
    if(trace!=ulong.MaxValue)CloseTrace(trace);
   }
  }
  return 0;
 }
}
