import {captureOnce,motionSample} from '../examples/rokid-aiui.mjs';
import assert from 'node:assert/strict';
let released=0, captured, gyroStopped=false;
const track={stop(){released++}};
const runtime={
  navigator:{mediaDevices:{getUserMedia:async options=>{
    assert.equal(options.audio,false);
    return {getTracks:()=>[track],getVideoTracks:()=>[track]};
  }}},
  ImageCapture:class {async takePhoto(options){captured=options;return 'mock'}},
  Gyroscope:class {addEventListener(){} start(){} stop(){gyroStopped=true}}
};
const r=await captureOnce('bp',data=>{assert.equal(released,1);return data.kind},runtime);
assert.equal(r,'bp');
assert.equal(captured.mode,'telephoto');
assert.equal(captured.enableSystemPreview,true);
runtime.ImageCapture=class {async takePhoto(){throw Error('cancel')}};
await assert.rejects(captureOnce('meal',()=>{},runtime));
assert.equal(released,2);
const cancel=motionSample(()=>{throw Error('No output after cancel')},runtime);
cancel();
assert.equal(gyroStopped,true);
console.log('Mock AIUI capture, abort and sensor cleanup passed.');

