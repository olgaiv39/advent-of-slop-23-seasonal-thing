export class Atmosphere {
  private audio:AudioContext|null=null;
  private gain:GainNode|null=null;
  private filter:BiquadFilterNode|null=null;
  private scene:'archive'|'late'|'quiet'='archive';
  volume=.32;
  active=false;
  async toggle(){
    if(!this.audio){
      const ctx=new AudioContext(), master=ctx.createGain();
      master.gain.value=0;master.connect(ctx.destination);
      const n=ctx.createBuffer(1,ctx.sampleRate*5,ctx.sampleRate);
      const data=n.getChannelData(0);let last=0;
      for(let i=0;i<data.length;i++){last=last*.982+(Math.random()*2-1)*.018;data[i]=last;}
      const wind=ctx.createBufferSource(), low=ctx.createBiquadFilter(),tone=ctx.createOscillator(),quiet=ctx.createGain(), swell=ctx.createOscillator(), depth=ctx.createGain();
      wind.buffer=n;wind.loop=true;low.type='lowpass';low.frequency.value=300;
      wind.connect(low);low.connect(master);wind.start();
      tone.type='sine';tone.frequency.value=53;quiet.gain.value=.012;tone.connect(quiet);quiet.connect(master);tone.start();
      swell.frequency.value=.11;depth.gain.value=68;swell.connect(depth);depth.connect(low.frequency);swell.start();
      this.audio=ctx;this.gain=master;this.filter=low;
    }
    await this.audio.resume();
    this.active=!this.active;this.setVolume(this.volume);
  }
  setScene(scene:'archive'|'late'|'quiet'){
    this.scene=scene;
    if(this.audio&&this.filter)this.filter.frequency.setTargetAtTime(scene==='late'?224:300,this.audio.currentTime,.6);
    this.setVolume(this.volume);
  }
  setVolume(v:number){
    this.volume=v;
    if(this.audio&&this.gain)this.gain.gain.setTargetAtTime(this.active&&this.scene!=='quiet'?v:0,this.audio.currentTime,.18);
  }
}
export class Snow {
  private frame=0;
  attach(canvas:HTMLCanvasElement|null){
    cancelAnimationFrame(this.frame);
    if(!canvas||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    const c=canvas.getContext('2d');if(!c)return;
    const flakes=Array.from({length:135},()=>({x:Math.random(),y:Math.random(),s:Math.random(),v:Math.random()*.55+.25}));
    let last=0;
    const draw=(stamp:number)=>{
      if(!canvas.isConnected)return;
      if(stamp-last<32||document.hidden){this.frame=requestAnimationFrame(draw);return;}
      const dt=Math.min(.09,(stamp-last)/1000);last=stamp;
      const w=canvas.clientWidth,h=canvas.clientHeight;
      if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
      c.clearRect(0,0,w,h);
      const glow=c.createLinearGradient(0,0,w,h*.75);
      glow.addColorStop(0,'#0000');glow.addColorStop(.68,`rgba(86,118,144,${.022+.012*Math.sin(stamp/2400)})`);glow.addColorStop(1,'#0000');
      c.fillStyle=glow;c.fillRect(0,0,w,h);
      for(const f of flakes){
        f.y=(f.y+dt*f.v*.14)%1;f.x=(f.x+dt*(.03+.03*f.v))%1;
        const x=f.x*w,y=f.y*h;
        c.fillStyle=`rgba(205,224,237,${.07+f.s*f.s*.32})`;
        c.fillRect(x,y,.6+f.s*1.7,.85+f.s*2.7);
      }
      const y=h*.68,wave=.5+.5*Math.sin(stamp/4100);
      c.fillStyle=`rgba(205,171,111,${.037+.032*wave})`;
      for(let i=0;i<7;i++)c.fillRect(w*(.62+Math.sin(i*12)*.12),y+i*h*.025,13+i*3,1);
      const headlight=((stamp/14400)%1)*w;
      const beam=c.createLinearGradient(headlight-20,0,headlight+18,0);beam.addColorStop(0,'#0000');beam.addColorStop(.5,'#edd1a53c');beam.addColorStop(1,'#0000');
      c.fillStyle=beam;c.fillRect(headlight-20,h*.585,38,2);
      this.frame=requestAnimationFrame(draw);
    };
    this.frame=requestAnimationFrame(draw);
  }
}
