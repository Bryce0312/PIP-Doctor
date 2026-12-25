// Adapter for an AIUI Web foreground page. Call only on an explicit capture action.
// No background listeners, cloud endpoint, credentials, or auto-confirmation.
export async function captureOnce(kind, review, runtime = globalThis) {
  if (!['bp','glucose','meal','med'].includes(kind) || typeof review !== 'function') {
    throw new Error('A supported category and a local preview are required.');
  }
  const stream = await runtime.navigator.mediaDevices.getUserMedia({ video: true, audio: false });
  let blob;
  try {
    const camera = new runtime.ImageCapture(stream.getVideoTracks()[0]);
    const mode = ['bp','glucose'].includes(kind) ? 'telephoto' : 'default';
    blob = await camera.takePhoto({mode, quality:'high', enableSystemPreview:true});
  } finally {
    stream.getTracks().forEach(track=>track.stop());
  }
  // The bridge must still present the photo and candidates for review.
  return review({kind, blob, capturedAt:new Date().toISOString()});
}

// Short, voluntary foreground motion sample. Measures device movement only.
// Use stop on page hide/unload. Only a summary leaves this adapter.
export function motionSample(onSummary, runtime = globalThis) {
  const gyro = new runtime.Gyroscope({ frequency: 30 });
  let count=0,squares=0,ended=false,timeout;
  function stop(cancel=true) {
    if (ended) return;
    ended=true;
    clearTimeout(timeout);
    gyro.stop();
    if (!cancel) onSummary({samples:count,angularRms:count>=30?Math.sqrt(squares/count):null});
  }
  gyro.addEventListener('reading',()=>{
    const values=[gyro.x,gyro.y,gyro.z];
    if (ended || !values.every(Number.isFinite)) return;
    squares+=values.reduce((s,v)=>s+v*v,0);
    count++;
  });
  gyro.addEventListener('error',()=>stop(true));
  gyro.start();
  timeout=setTimeout(()=>stop(false),4000);
  return ()=>stop(true);
}

