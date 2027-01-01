using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Runtime.InteropServices;
using System.Windows.Forms;

partial class KarmaWindow {
 readonly KarmaCaption caption=new KarmaCaption();
 [DllImport("user32.dll")] static extern bool IsZoomed(IntPtr hWnd);
 protected override void WndProc(ref Message m){
  const int Calc=0x83, Hit=0x84;
  if(m.Msg==Calc && m.LParam!=IntPtr.Zero){
   // Keep Windows' resize borders and account for the hidden maximized frame.
   int left=Marshal.ReadInt32(m.LParam),top=Marshal.ReadInt32(m.LParam,4);
   base.WndProc(ref m);
   int frame=Marshal.ReadInt32(m.LParam)-left;
   Marshal.WriteInt32(m.LParam,4,top+(IsZoomed(m.HWnd)?frame:0));
   m.Result=IntPtr.Zero;
   return;
  }
  base.WndProc(ref m);
  if(m.Msg==Hit && caption!=null && caption.IsHandleCreated){
   int xy=unchecked((int)m.LParam.ToInt64());
   Point p=PointToClient(new Point((short)xy,(short)(xy>>16)));
   if(!ClientRectangle.Contains(p))return;
   if(!IsZoomed(m.HWnd)&&p.Y<caption.Edge){
    m.Result=(IntPtr)(p.X<caption.Edge*2?13:p.X>=ClientSize.Width-caption.Edge*2?14:12);
   }else if(caption.Bounds.Contains(p)){
    m.Result=(IntPtr)(p.X>=caption.ButtonStart?1:2);
   }else m.Result=(IntPtr)1;
  }
 }
}

sealed class KarmaCaption:Panel {
 readonly ToolTip tips=new ToolTip();
 readonly CaptionButton[] actions=new CaptionButton[3];
 float scale=1;
 public int Edge{get{return (int)Math.Round(5*scale);}}
 public int ButtonStart{get{return actions[0].Left;}}
 public KarmaCaption(){
  DoubleBuffered=true;ResizeRedraw=true;Dock=DockStyle.Top;
  BackColor=Color.FromArgb(13,16,23);
  AccessibleRole=AccessibleRole.TitleBar;AccessibleName="KARMA SOC";
  for(int i=0;i<3;i++){
   var button=new CaptionButton(i);
   actions[i]=button;Controls.Add(button);
   button.Click+=(s,e)=>{
    var form=FindForm();
    if(form==null)return;
    if(button.Kind==2)form.Close();
    else if(button.Kind==0)form.WindowState=FormWindowState.Minimized;
    else form.WindowState=form.WindowState==FormWindowState.Maximized?FormWindowState.Normal:FormWindowState.Maximized;
   };
  }
 }
 protected override void OnHandleCreated(EventArgs e){
  base.OnHandleCreated(e);
  var form=FindForm();
  if(form!=null){
   form.SizeChanged+=UpdateBar;form.TextChanged+=UpdateBar;
   form.Activated+=UpdateBar;form.Deactivate+=UpdateBar;
  }
  UpdateBar(this,EventArgs.Empty);
 }
 protected override void OnHandleDestroyed(EventArgs e){
  var form=FindForm();
  if(form!=null){
   form.SizeChanged-=UpdateBar;form.TextChanged-=UpdateBar;
   form.Activated-=UpdateBar;form.Deactivate-=UpdateBar;
  }
  base.OnHandleDestroyed(e);
 }
 protected override void Dispose(bool disposing){if(disposing)tips.Dispose();base.Dispose(disposing);}
 protected override void WndProc(ref Message m){
  if(m.Msg==0x84){m.Result=(IntPtr)(-1);return;}
  base.WndProc(ref m);
  if(m.Msg==0x2E3)UpdateBar(this,EventArgs.Empty);
 }
 void UpdateBar(object sender,EventArgs e){
  if(!IsHandleCreated||IsDisposed)return;
  using(var g=CreateGraphics())scale=g.DpiX/96f;
  Height=(int)Math.Round(36*scale);
  var f=FindForm();
  bool max=f!=null&&f.WindowState==FormWindowState.Maximized;
  string[] names={"Minimize",max?"Restore down":"Maximize","Close"};
  for(int i=0;i<3;i++){
   var b=actions[i];
   b.Maximized=max;
   if(b.AccessibleName!=names[i]){b.AccessibleName=names[i];tips.SetToolTip(b,names[i]);}
   b.Invalidate();
  }
  PlaceButtons();Invalidate();
 }
 void PlaceButtons(){
  int w=(int)Math.Round(46*scale);
  for(int i=0;i<3;i++)if(actions[i]!=null)actions[i].SetBounds(Width-(3-i)*w,0,w,Height);
 }
 protected override void OnSizeChanged(EventArgs e){base.OnSizeChanged(e);PlaceButtons();}
 protected override void OnPaint(PaintEventArgs e){
  var f=FindForm();if(f==null)return;
  var g=e.Graphics;
  int x=(int)(16*scale),size=(int)(18*scale);
  if(f.Icon!=null)g.DrawIcon(f.Icon,new Rectangle(x,(Height-size)/2,size,size));
  x+=size+(int)(9*scale);
  using(var font=new Font("Segoe UI",12*scale,FontStyle.Regular,GraphicsUnit.Pixel))
   TextRenderer.DrawText(g,f.Text,font,new Rectangle(x,0,Math.Max(1,ButtonStart-x-10),Height),
     Form.ActiveForm==f?Color.FromArgb(193,208,221):Color.FromArgb(146,161,181),
     TextFormatFlags.VerticalCenter|TextFormatFlags.SingleLine|TextFormatFlags.EndEllipsis|TextFormatFlags.NoPadding);
 }
}

sealed class CaptionButton:Button {
 public readonly int Kind;
 public bool Maximized;
 bool over,pressed;
 public CaptionButton(int kind){
  Kind=kind;TabStop=true;AccessibleRole=AccessibleRole.PushButton;
  FlatStyle=FlatStyle.Flat;FlatAppearance.BorderSize=0;
  DoubleBuffered=true;BackColor=Color.FromArgb(13,16,23);
 }
 protected override void OnMouseEnter(EventArgs e){over=true;Invalidate();base.OnMouseEnter(e);}
 protected override void OnMouseLeave(EventArgs e){over=pressed=false;Invalidate();base.OnMouseLeave(e);}
 protected override void OnMouseDown(MouseEventArgs e){pressed=e.Button==MouseButtons.Left;Invalidate();base.OnMouseDown(e);}
 protected override void OnMouseUp(MouseEventArgs e){pressed=false;Invalidate();base.OnMouseUp(e);}
 protected override void OnPaint(PaintEventArgs e){
  var g=e.Graphics;float s=Height/36f;
  g.Clear(!over?BackColor:Kind==2?(pressed?Color.FromArgb(170,40,55):Color.FromArgb(214,49,68)):(pressed?Color.FromArgb(27,70,69):Color.FromArgb(21,46,49)));
  var ink=over?(Kind==2?Color.White:Color.FromArgb(80,227,204)):Color.FromArgb(188,202,217);
  int r=(int)Math.Round(5*s),x=Width/2-r,y=Height/2-r,d=2*r;
  using(var pen=new Pen(ink,Math.Max(1f,s))){
   if(Kind==0)g.DrawLine(pen,x,Height/2,x+d,Height/2);
   else if(Kind==1){
    int a=Maximized?(int)Math.Round(2.5*s):0;
    if(a>0)g.DrawLines(pen,new[]{new Point(x+a,y+a),new Point(x+a,y),new Point(x+d,y),new Point(x+d,y+d-a),new Point(x+d-a,y+d-a)});
    g.DrawRectangle(pen,x,y+a,d-a,d-a);
   }else{
    g.SmoothingMode=SmoothingMode.AntiAlias;
    g.DrawLine(pen,x,y,x+d,y+d);g.DrawLine(pen,x+d,y,x,y+d);
   }
  }
  if(Focused&&ShowFocusCues)ControlPaint.DrawFocusRectangle(g,Rectangle.Inflate(ClientRectangle,-4,-4),ink,BackColor);
 }
}
