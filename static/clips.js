// Sample a local clip without playing it. The recognizer only receives a single JPEG.
(() => {
  'use strict';
  let current = null;
  const accepts = file => !!file && (/^video\//i.test(file.type || '') ||
    /\.(mp4|m4v|mov|webm|ogv)$/i.test(file.name || ''));

  function reset() {
    if (!current) return;
    const {controller, mount} = current;
    current = null;
    controller.abort();
    mount.replaceChildren();
    mount.hidden = true;
  }

  function mediaEvent(video, name, start, signal) {
    return new Promise((resolve, reject) => {
      const done = err => {
        clearTimeout(timeout);
        video.removeEventListener(name, ready);
        video.removeEventListener('error', failed);
        signal.removeEventListener('abort', cancel);
        if (err) reject(err);
        else resolve();
      };
      const ready = () => done();
      const failed = () => done(Error(window.tr('浏览器无法解码这段视频。请换用 WebM、兼容的 MP4 或清晰截图。',"Unsupported video. Try WebM, a compatible MP4 or a screenshot.")));
      const cancel = () => done(Error(window.tr('已取消视频读取。',"Video cancelled.")));
      const timeout = setTimeout(() => done(Error(window.tr('读取视频超时。请剪短视频或改用截图。',"The video timed out. Try a shorter clip or a screenshot."))), 8000);
      if (signal.aborted) return cancel();
      signal.addEventListener('abort', cancel, {once:true});
      video.addEventListener('error', failed);
      video.addEventListener(name, ready);
      try { start(); } catch (e) { failed(); }
    });
  }

  function capture(video, maxSide) {
    const canvas = document.createElement('canvas');
    const scale = Math.min(1, maxSide / Math.max(video.videoWidth, video.videoHeight));
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
    return canvas;
  }

  // Approximate focus using high-frequency contrast away from the image edges.
  function sharpness(canvas) {
    const {width:w, height:h} = canvas;
    const rgba = canvas.getContext('2d').getImageData(0, 0, w, h).data;
    const lum = new Float32Array(w*h);
    for (let i=0; i<lum.length; ++i)
      lum[i] = .299*rgba[i*4] + .587*rgba[i*4+1] + .114*rgba[i*4+2];
    const x0 = Math.ceil(w*.1), y0 = Math.ceil(h*.1);
    let score = 0;
    for (let y=y0; y<h-y0; ++y) {
      for (let x=x0; x<w-x0; ++x) {
        const i = y*w+x;
        score += Math.abs(4*lum[i]-lum[i-1]-lum[i+1]-lum[i-w]-lum[i+w]);
      }
    }
    return score;
  }

  async function sample(file, signal, status) {
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';
    const url = URL.createObjectURL(file);
    try {
      await mediaEvent(video, 'loadedmetadata', () => { video.src = url; }, signal);
      const seconds = video.duration;
      if (!Number.isFinite(seconds) || seconds <= 0)
        throw Error(window.tr('读不到视频时长。请重新导出短视频或使用截图。',"Unknown duration. Export the clip again or try a screenshot."));
      if (seconds > 60) throw Error(window.tr('请先将视频剪到 60 秒以内。',"Trim your video to 60 seconds or less."));
      if (Math.min(video.videoWidth, video.videoHeight) < 20 || video.videoWidth * video.videoHeight > 24000000)
        throw Error(window.tr('视频分辨率不合适。请换用清晰的普通高清视频或截图。',"Try a standard HD clip or a screenshot."));
      const frames = [], count = seconds < 4 ? 3 : 5;
      for (let i=0; i<count; ++i) {
        if (signal.aborted) return [];
        status(window.tr('正在本机读取第 ' + (i+1) + ' 帧，共 ' + count + ' 帧。','Reading frame '+(i+1)+' of '+count+'…'));
        const t = seconds * (i+.5) / count;
        await mediaEvent(video, 'seeked', () => { video.currentTime = t; }, signal);
        if (signal.aborted) return [];
        const thumb = capture(video, 180);
        const large = capture(video, 1800);
        const jpeg = await new Promise(resolve => large.toBlob(resolve, 'image/jpeg', .95));
        large.width = 0;
        if (!jpeg) throw Error(window.tr('提取画面失败。请改用截图。',"Could not read the frame. Try a screenshot."));
        frames.push({jpeg, t, thumb, score:sharpness(thumb)});
      }
      return frames;
    } finally {
      video.pause();
      video.removeAttribute('src');
      video.load();
      URL.revokeObjectURL(url);
    }
  }

  async function load(file, {mount, onFrame, onStatus = () => {}}) {
    reset();
    if (!accepts(file) || !file.size) throw Error(window.tr('请选择一段可播放的短视频。',"Choose a playable clip."));
    if (file.size > 80*1024*1024) throw Error(window.tr('视频超过 80 MB，请剪短或压缩后再试。',"The clip exceeds 80 MB. Trim or compress it first."));
    const controller = new AbortController(), {signal} = controller;
    current = {mount, controller};
    onStatus(window.tr('正在本机打开视频，不上传原片。',"Opening locally. Your video stays on this device."));
    let frames;
    try {
      frames = await sample(file, signal, onStatus);
    } catch (error) {
      if (signal.aborted) return;
      reset();
      throw error;
    }
    if (signal.aborted) return;
    let best = frames[Math.floor(frames.length/2)];
    for (const f of frames) if (f.score > best.score) best = f;

    const strip = document.createElement('div'), help = document.createElement('small');
    strip.className = 'clip-frames';
    strip.setAttribute('role','group');
    strip.setAttribute('aria-label',window.tr('选择要识别的视频画面',"Select a frame to scan"));
    help.textContent = window.tr('只识别选中的画面，不分析声音。换帧保留手动修改。',"Only this frame is scanned. Audio stays out. Switching frames keeps your edits.");
    let locked = false;
    async function select(frame) {
      if (locked || signal.aborted) return;
      locked = true;
      for (const f of frames) {
        f.button.disabled = true;
        f.button.setAttribute('aria-pressed', String(f === frame));
      }
      try {
        await onFrame(frame.jpeg, frame.t);
      } catch (error) {
        if (!signal.aborted) {
          frame.button.setAttribute('aria-pressed', 'false');
          throw error;
        }
      } finally {
        locked = false;
        if (!signal.aborted) for (const f of frames) f.button.disabled = false;
      }
    }
    for (const f of frames) {
      const button = f.button = document.createElement('button');
      const time = f.t.toFixed(1);
      button.type = 'button';
      button.setAttribute('aria-label', window.tr('识别第 ' + time + ' 秒的画面' + (f === best ? '，自动推荐' : ''),'Scan frame at '+time+' sec'+ (f===best?' (suggested)':'')));
      f.thumb.setAttribute('aria-hidden','true');
      button.append(f.thumb, time + 's');
      button.onclick = () => {
        if (button.getAttribute('aria-pressed') === 'true') return;
        select(f).catch(() => { if (!signal.aborted) onStatus(window.tr('换帧识别失败，请重试或换一帧。',"Scan failed. Try again or pick another frame.")); });
      };
      strip.append(button);
    }
    mount.replaceChildren(strip, help);
    mount.hidden = false;
    await select(best);
  }

  window.GlassClips = {accepts, load, reset};
})();
