const $=id=>document.getElementById(id);
let stream=null,ctx=null,source=null,processor=null,capturing=false,chunksRef=[],chunksMic=[],captured=0,targetSamples=0,currentSub=0,measurements={1:null,2:null};
const CAPTURE_SECONDS=3,DECIMATE=4,MAX_DELAY_MS=100;
async function refreshDevices(){
  if(!navigator.mediaDevices?.enumerateDevices){$('hint').textContent='Browser audio input is unavailable. Open this page over HTTPS in Chrome or Edge.';return;}
  const list=(await navigator.mediaDevices.enumerateDevices()).filter(d=>d.kind==='audioinput');
  const select=$('device'),old=select.value;select.innerHTML='';
  if(!list.length){select.add(new Option('No audio inputs found',''));return;}
  list.forEach((d,i)=>select.add(new Option(d.label||('Audio input '+(i+1)),d.deviceId)));
  if(list.some(d=>d.deviceId===old))select.value=old;
}
function setConnected(yes){
  $('connect').disabled=yes;$('disconnect').disabled=!yes;
  $('measure1').disabled=!yes||capturing;$('measure2').disabled=!yes||capturing;
  $('status').textContent=yes?'INPUT CONNECTED':'NOT CONNECTED';
  $('status').style.color=yes?'#43d6a0':'#ffc66d';
  $('input-indicator').textContent=yes?'INPUT READY':'INPUT OFF';
  $('input-indicator').classList.toggle('on',yes);
}
async function connect(){
  try{
    await disconnect(false);
    const constraints={channelCount:{exact:2},sampleRate:{ideal:Number($('rate').value)},echoCancellation:false,noiseSuppression:false,autoGainControl:false};
    if($('device').value)constraints.deviceId={exact:$('device').value};
    stream=await navigator.mediaDevices.getUserMedia({audio:constraints});
    const actualChannels=stream.getAudioTracks()[0].getSettings().channelCount;
    if(actualChannels&&actualChannels<2)throw new Error('Scarlett input is being exposed as mono. Set the Windows recording format to 2-channel stereo.');
    ctx=new(window.AudioContext||window.webkitAudioContext)({sampleRate:Number($('rate').value)});
    await ctx.resume();
    source=ctx.createMediaStreamSource(stream);
    processor=ctx.createScriptProcessor(4096,2,2);
    processor.onaudioprocess=onAudio;
    source.connect(processor);processor.connect(ctx.destination);
    const track=stream.getAudioTracks()[0],settings=track.getSettings();
    $('actual').textContent=ctx.sampleRate+' Hz';
    $('channels').textContent=(settings.channelCount||'Unknown')+' reported';
    $('hint').textContent='Input 1 = measurement mic. Input 2 = mixer line-level reference. Confirm both channels are active before measuring.';
    setConnected(true);
    await refreshDevices();
  }catch(e){
    $('hint').textContent=e.name+': '+e.message+' Check browser microphone permission and Windows input settings.';
    await disconnect(false);
  }
}
async function disconnect(update=true){
  capturing=false;
  if(processor){processor.onaudioprocess=null;processor.disconnect();}
  if(source)source.disconnect();
  if(stream)stream.getTracks().forEach(t=>t.stop());
  if(ctx&&ctx.state!=='closed')await ctx.close();
  stream=ctx=source=processor=null;
  chunksRef=[];chunksMic=[];captured=0;
  $('actual').textContent='—';$('channels').textContent='—';
  $('progress-bar').style.width='0%';
  setConnected(false);
  if(update)$('progress').textContent='Audio input disconnected.';
}
function onAudio(event){
  if(!capturing)return;
  const input=event.inputBuffer;
  for(let c=0;c<event.outputBuffer.numberOfChannels;c++)event.outputBuffer.getChannelData(c).fill(0);
  if(input.numberOfChannels<2){
    capturing=false;$('progress').textContent='ERROR: Browser is exposing only one input channel. Stereo input from Scarlett is required.';
    $('hint').textContent='Set the Scarlett/Windows recording input to 2-channel stereo, then reconnect.';
    updateButtons();return;
  }
  const ref=input.getChannelData(1),mic=input.getChannelData(0);
  chunksRef.push(new Float32Array(ref));chunksMic.push(new Float32Array(mic));captured+=ref.length;
  const pct=Math.min(100,captured/targetSamples*100);
  $('progress-bar').style.width=pct+'%';
  $('progress').textContent='Capturing '+Math.min(CAPTURE_SECONDS,captured/ctx.sampleRate).toFixed(1)+' / '+CAPTURE_SECONDS.toFixed(1)+' seconds…';
  if(captured>=targetSamples)finishCapture();
}
function flatten(chunks,total){
  const out=new Float32Array(total);let offset=0;
  for(const part of chunks){const n=Math.min(part.length,total-offset);out.set(part.subarray(0,n),offset);offset+=n;if(offset>=total)break;}
  return out;
}
function estimateDelay(reference,microphone,sampleRate){
  // Anti-aliased decimation: never take every Nth sample directly (that aliases
  // high-frequency content and can create false correlation peaks).
  const factor=4,half=Math.floor(Math.min(reference.length,microphone.length)/factor);
  if(half<2000)throw new Error('Not enough audio was captured. Use a 3-second measurement.');
  const ref=new Float64Array(half),mic=new Float64Array(half);
  let meanR=0,meanM=0;
  for(let i=0;i<half;i++){
    const p=i*factor;
    ref[i]=(reference[p]+reference[p+1]+reference[p+2]+reference[p+3])*0.25;
    mic[i]=(microphone[p]+microphone[p+1]+microphone[p+2]+microphone[p+3])*0.25;
    meanR+=ref[i];meanM+=mic[i];
  }
  meanR/=half;meanM/=half;
  let energyR=0,energyM=0;
  for(let i=0;i<half;i++){ref[i]-=meanR;mic[i]-=meanM;energyR+=ref[i]*ref[i];energyM+=mic[i]*mic[i];}
  if(energyR/half<1e-10||energyM/half<1e-10)throw new Error('Signal level too low. Check both Scarlett input channels.');
  const maxLag=Math.min(Math.floor(sampleRate*0.100/factor),Math.floor(half/3));
  const scores=new Float64Array(maxLag+1);
  let bestLag=-1,best=0;
  for(let lag=0;lag<=maxLag;lag++){
    let cross=0,eR=0,eM=0;
    const len=half-lag;
    for(let i=0;i<len;i++){const a=ref[i],b=mic[i+lag];cross+=a*b;eR+=a*a;eM+=b*b;}
    const score=(eR>0&&eM>0)?Math.abs(cross)/Math.sqrt(eR*eM):0;
    scores[lag]=score;
    if(score>best){best=score;bestLag=lag;}
  }
  if(bestLag<0||best<0.20)throw new Error('No reliable reference-to-microphone correlation. Check channel routing and use broadband noise or a sweep.');
  // Reject periodic/ambiguous signals: a second comparable peak means the
  // arrival time cannot be identified reliably from this capture.
  const exclusion=Math.max(2,Math.round(sampleRate*0.002/factor));
  let second=0;
  for(let i=0;i<scores.length;i++)if(Math.abs(i-bestLag)>exclusion&&scores[i]>second)second=scores[i];
  if(second>best*0.94)throw new Error('Ambiguous delay peak. Use a broadband sweep or pink noise, not a steady tone, and measure again.');
  let fraction=0;
  if(bestLag>0&&bestLag<maxLag){
    const l=scores[bestLag-1],c=scores[bestLag],r=scores[bestLag+1],den=l-2*c+r;
    if(Math.abs(den)>1e-12)fraction=Math.max(-1,Math.min(1,0.5*(l-r)/den));
  }
  return {delayMs:(bestLag+fraction)*factor/sampleRate*1000,correlation:best,peakRatio:second/best};
}
function finishCapture(){
  capturing=false;
  const ref=flatten(chunksRef,captured),mic=flatten(chunksMic,captured);
  chunksRef=[];chunksMic=[];
  try{
    const result=estimateDelay(ref,mic,ctx.sampleRate);
    measurements[currentSub]={...result,sampleRate:ctx.sampleRate};
    showMeasurement(currentSub,result);
    $('progress').textContent='SUB '+currentSub+' measurement complete. Correlation '+(result.correlation*100).toFixed(0)+'%.';
    $('progress').textContent='SUB '+currentSub+' measurement complete. Correlation '+(result.correlation*100).toFixed(0)+'%. Peak separation '+((1-result.peakRatio)*100).toFixed(0)+'%.';
  }catch(e){$('progress').textContent='Measurement failed: '+e.message;}
  $('progress-bar').style.width='100%';updateButtons();showDifference();
}
function showMeasurement(sub,result){
  $('sub'+sub+'-delay').innerHTML=result.delayMs.toFixed(2)+' <small>ms</small>';
  $('sub'+sub+'-note').textContent='Reference correlation: '+(result.correlation*100).toFixed(0)+'% · '+result.sampleRate+' Hz';
}
function showDifference(){
  const a=measurements[1],b=measurements[2];
  if(!a||!b){$('difference').innerHTML='— <small>ms</small>';$('difference-note').textContent='Measure both subwoofers to compare arrival times.';return;}
  const delta=b.delayMs-a.delayMs,abs=Math.abs(delta);
  $('difference').innerHTML=abs.toFixed(2)+' <small>ms</small>';
  $('difference-note').textContent=abs<0.01?'Both subs have the same measured arrival time.':(delta>0?'SUB 2 arrives '+abs.toFixed(2)+' ms later than SUB 1.':'SUB 1 arrives '+abs.toFixed(2)+' ms later than SUB 2.');
}
function updateButtons(){
  const ready=!!stream&&!capturing;
  $('measure1').disabled=!ready;$('measure2').disabled=!ready;
}
function measure(sub){
  if(!stream||!ctx){$('progress').textContent='Connect Scarlett first.';return;}
  if(capturing)return;
  currentSub=sub;capturing=true;chunksRef=[];chunksMic=[];captured=0;targetSamples=Math.ceil(ctx.sampleRate*CAPTURE_SECONDS);
  $('progress-bar').style.width='0%';
  $('progress').textContent='SUB '+sub+': Play the test signal and keep SUB '+sub+' alone active. Capturing…';
  updateButtons();
}
function clearMeasurements(){
  measurements={1:null,2:null};
  [1,2].forEach(n=>{$('sub'+n+'-delay').innerHTML='— <small>ms</small>';$('sub'+n+'-note').textContent='Not measured';});
  showDifference();$('progress-bar').style.width='0%';$('progress').textContent='Measurements cleared.';
}
$('connect').addEventListener('click',connect);
$('disconnect').addEventListener('click',()=>disconnect());
$('refresh').addEventListener('click',()=>refreshDevices().catch(e=>$('hint').textContent=e.message));
$('measure1').addEventListener('click',()=>measure(1));
$('measure2').addEventListener('click',()=>measure(2));
$('clear').addEventListener('click',clearMeasurements);
navigator.mediaDevices?.addEventListener?.('devicechange',()=>refreshDevices().catch(()=>{}));
refreshDevices().catch(()=>{});
