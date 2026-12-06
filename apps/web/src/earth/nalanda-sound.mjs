// Original procedural sound design for the schematic walk. No site recordings or remote assets.
export function createCampusSound(button, feedback, readScene, english, AudioContextClass){
  let context=null, master, ambience, airFilter, airLevel, airPan, buffers;
  let covered=null, distance=0, side=1;
  const playing=new Set();
  function releaseStep(source,pan){
    source.onended=null;
    source.disconnect();pan?.disconnect();
  }
  const say=(zh,en)=>{feedback.textContent=english?en:zh;};
  function buttonState(on){
    button.setAttribute('aria-pressed',String(on));
    button.textContent=english?(on?'Mute walk sounds':'Enable walk sounds'):(on?'静音步行声':'开启步行声');
  }
  function samples(ctx){
    let seed=2307;
    const noise=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/2147483648-1;};
    function mono(seconds,fill){
      const b=ctx.createBuffer(1,Math.ceil(seconds*ctx.sampleRate),ctx.sampleRate);
      const data=b.getChannelData(0);
      for(let i=0;i<data.length;i++)data[i]=fill(i/ctx.sampleRate);
      return b;
    }
    let air=0,grit=0;
    const wind=mono(2.8,t=>{
      air=.94*air+.06*noise();
      return air*(.7+.3*Math.cos(t*Math.PI*2/2.8))*Math.min(1,t*55,(2.8-t)*55);
    });
    const ground=mono(.20,t=>{
      grit=.62*grit+.38*noise();
      const heel=Math.exp(-t*30),toe=t>.055?.52*Math.exp(-32*(t-.055)):0;
      return Math.min(1,t*400)*(.32*Math.sin(2*Math.PI*82*t)*heel+grit*(heel+toe));
    });
    function knock(t){
      if(t<0)return 0;
      return Math.min(1,t*700)*Math.exp(-32*t)*(.5*Math.sin(2*Math.PI*174*t)+.22*Math.sin(2*Math.PI*348*t));
    }
    const gallery=mono(.32,t=>knock(t)+.34*knock(t-.052)+.20*knock(t-.132));
    return {wind,ground,gallery};
  }
  function quiet(){
    distance=0;covered=null;
    if(ambience){ambience.stop();ambience.disconnect();ambience=null;}
    // A suspended context can close without delivering ended for stopped footsteps.
    for(const step of playing){
      step.source.stop();
      releaseStep(step.source,step.pan);
    }
    playing.clear();
  }
  function mute(){
    const old=context;
    context=null;
    if(old){
      old.onstatechange=null;
      quiet();
      master?.disconnect();airLevel?.disconnect();airFilter?.disconnect();airPan?.disconnect();
      old.close().catch(()=>{});
    }
    master=null;airFilter=null;airLevel=null;airPan=null;buffers=null;
    buttonState(false);
    feedback.textContent='';
  }
  function unavailable(){
    mute();
    say('声音暂不可用；仍可继续步行。','Sound is unavailable. You can keep walking.');
  }
  function place(enclosed){
    if(!context||context.state!=='running'||!buffers)return;
    if(!readScene().active){quiet();return;}
    try{
      if(!ambience){
        ambience=context.createBufferSource();ambience.buffer=buffers.wind;ambience.loop=true;
        ambience.connect(airFilter);ambience.start();
      }
      if(covered===enclosed)return;
      covered=enclosed;
      const now=context.currentTime;
      airFilter.frequency.setTargetAtTime(covered?390:1650,now,.08);
      airLevel.gain.setTargetAtTime(covered?.085:.22,now,.09);
      airPan?.pan.setTargetAtTime(covered?.18:-.22,now,.09);
    }catch{unavailable();}
  }
  function move(travel,enclosed){
    if(!context||context.state!=='running'||!buffers||!Number.isFinite(travel)||travel<=0)return;
    place(enclosed);
    if(!context||covered===null)return;
    distance+=travel;
    if(distance<.67)return;
    distance%=.67;
    try{
      const ctx=context,source=ctx.createBufferSource(),pan=ctx.createStereoPanner?.();
      side=-side;source.buffer=covered?buffers.gallery:buffers.ground;
      source.playbackRate.value=side===1?.976:1.024;
      if(pan){pan.pan.value=side*.12;source.connect(pan);pan.connect(master);}
      else source.connect(master);
      const step={source,pan};
      playing.add(step);
      source.onended=()=>{playing.delete(step);releaseStep(source,pan);};
      source.start();
    }catch{unavailable();}
  }
  button.addEventListener('click',async event=>{
    if(context){mute();say('已静音。','Walk muted.');return;}
    if(!event.isTrusted)return;
    if(!readScene().active){
      say('继续步行后可开启声音。','Resume walking to enable sound.');
      return;
    }
    let ctx;
    try{
      ctx=new AudioContextClass();context=ctx;buttonState(true);
      // Invoke resume during the gesture, before awaiting or allocating PCM buffers.
      await ctx.resume();
      if(ctx!==context)return;
      if(ctx.state!=='running'){unavailable();return;}
      buffers=samples(ctx);
      master=ctx.createGain();master.gain.value=.28;master.connect(ctx.destination);
      airFilter=ctx.createBiquadFilter();airFilter.type='lowpass';
      airLevel=ctx.createGain();airLevel.gain.value=0;airFilter.connect(airLevel);
      airPan=ctx.createStereoPanner?.();
      if(airPan){airLevel.connect(airPan);airPan.connect(master);}else airLevel.connect(master);
      ctx.onstatechange=()=>{if(ctx===context&&ctx.state!=='running')mute();};
      place(readScene().sheltered);
      if(ctx===context)say('已开启原创模拟脚步与环境声。','Original simulated footsteps and ambience enabled.');
    }catch{if(ctx===context||!ctx)unavailable();}
  });
  return {place,move,quiet,mute};
}
