import React, { useEffect, useRef } from "react";

// Each vertex samples a moving surface. Depth controls perspective and light.
export function SignalField({ still }: { still: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    const gl = canvas.getContext("webgl", { alpha: true, antialias: false });
    if (!gl) return;
    const program = gl.createProgram()!;
    function attach(type: number, source: string) {
      const shader = gl!.createShader(type)!;
      gl!.shaderSource(shader, source);
      gl!.compileShader(shader);
      gl!.attachShader(program, shader);
      gl!.deleteShader(shader);
    }
    attach(
      gl.VERTEX_SHADER,
      `
 attribute vec2 grid;
 uniform vec4 motion;
 varying float light;
 void main(){
 float x=grid.x,z=grid.y,t=motion.x;
 float a=sin(4.1*x+2.8*z+t);
 float b=cos(6.5*x-3.6*z-t*.74);
 float y=.38*a+.21*b+.12*sin(10.*x+z*5.+t*.42);
 float depth=1.0-z*.19;
 gl_Position=vec4(x+motion.z*.06*z,y-z*.48+motion.y*.42+.09*motion.z,0.,depth);
 gl_PointSize=motion.w*(1.9-.65*z);
 light=(.19+.36*(1.-z)+.27*a+.18*b)*smoothstep(1.,.55,abs(z));
 }`.replace("smoothstep(1.,.55,abs(z))", "(1.-smoothstep(.55,1.,abs(z)))"),
    );
    attach(
      gl.FRAGMENT_SHADER,
      `
 precision mediump float;
 varying float light;
 void main(){
 float k=1.-smoothstep(.12,.5,length(gl_PointCoord-.5));
 gl_FragColor=vec4(.31,.89,.8,clamp(light,.04,1.)*k);
 }`,
    );
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gl.deleteProgram(program);
      return;
    }
    gl.useProgram(program);
    const points = [];
    for (let j = 0; j <= 64; j++)
      for (let i = 0; i <= 230; i++) points.push((i - 115) / 94, j / 32 - 1);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(points), gl.STATIC_DRAW);
    const pos = gl.getAttribLocation(program, "grid");
    gl.enableVertexAttribArray(pos);
    gl.vertexAttribPointer(pos, 2, gl.FLOAT, false, 0, 0);
    const uniform = gl.getUniformLocation(program, "motion");
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    let frame = 0,
      last = -100,
      visible = true,
      target = 0,
      pointer = 0;
    function render(ms: number) {
      if (!gl) return;
      pointer += (target - pointer) * 0.09;
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform4f(
        uniform,
        still ? 0 : ms * 0.00048,
        still ? 0 : Math.min(1, scrollY / 350),
        still ? 0 : pointer,
        canvas.width / Math.max(1, canvas.clientWidth),
      );
      gl.drawArrays(gl.POINTS, 0, points.length / 2);
    }
    function loop(ms: number) {
      if (!visible || still) return;
      if (ms - last > 32) {
        render(ms);
        last = ms;
      }
      frame = requestAnimationFrame(loop);
    }
    const resize = new ResizeObserver(() => {
      const scale = Math.min(2, devicePixelRatio);
      canvas.width = canvas.clientWidth * scale;
      canvas.height = canvas.clientHeight * scale;
      gl.viewport(0, 0, canvas.width, canvas.height);
      render(performance.now());
    });
    resize.observe(canvas);
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      cancelAnimationFrame(frame);
      if (visible && !still) frame = requestAnimationFrame(loop);
    });
    observer.observe(canvas);
    const parent = canvas.parentElement!;
    const move = (e: PointerEvent) => {
      target = (e.clientX / innerWidth) * 2 - 1;
    };
    parent.addEventListener("pointermove", move);
    return () => {
      parent.removeEventListener("pointermove", move);
      observer.disconnect();
      resize.disconnect();
      cancelAnimationFrame(frame);
      gl.deleteBuffer(buf);
      gl.deleteProgram(program);
    };
  }, [still]);
  return <canvas className="field" ref={ref} aria-hidden="true" />;
}
