// Video export: quick real-time recording, and a frame-perfect offline render with WebCodecs.
import * as Mp4 from '../vendor/mp4-muxer.mjs';
import * as Webm from '../vendor/webm-muxer.mjs';

export const RESOLUTIONS = {
  '16:9': { '720p': [1280, 720], '1080p': [1920, 1080], '1440p': [2560, 1440], '4K': [3840, 2160] },
  '9:16': { '720p': [720, 1280], '1080p': [1080, 1920], '1440p': [1440, 2560], '4K': [2160, 3840] },
  '1:1': { '720p': [720, 720], '1080p': [1080, 1080], '1440p': [1440, 1440], '4K': [2160, 2160] },
};

export function downloadBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

export function safeName(s) {
  return (s || 'visualizer').replace(/\.[a-z0-9]+$/i, '').replace(/[^a-z0-9 _-]+/gi, '').trim().replace(/\s+/g, '-') || 'visualizer';
}

// ---------------- quick record ----------------
export function pickRecorderMime() {
  const list = [
    'video/mp4;codecs=avc1.640028,mp4a.40.2',
    'video/mp4;codecs=avc1,mp4a.40.2',
    'video/mp4',
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
  ];
  if (typeof MediaRecorder === 'undefined') return null;
  return list.find((m) => MediaRecorder.isTypeSupported(m)) || '';
}

export function startQuickRecord(canvas, audioStream, fps, bitrate) {
  const mime = pickRecorderMime();
  if (mime === null) throw new Error('This browser cannot record video. Try Chrome or Edge.');
  const v = canvas.captureStream(fps);
  const stream = new MediaStream([...v.getVideoTracks(), ...audioStream.getAudioTracks()]);
  const rec = new MediaRecorder(stream, { mimeType: mime || undefined, videoBitsPerSecond: bitrate, audioBitsPerSecond: 256000 });
  const chunks = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const done = new Promise((res) => {
    rec.onstop = () => {
      v.getTracks().forEach((t) => t.stop());
      const type = rec.mimeType || mime || 'video/webm';
      res({ blob: new Blob(chunks, { type }), ext: type.includes('mp4') ? 'mp4' : 'webm' });
    };
  });
  rec.start(1000);
  return { recorder: rec, done, stop: () => rec.state !== 'inactive' && rec.stop() };
}

// ---------------- frame-perfect render ----------------
export function webCodecsAvailable() {
  return typeof VideoEncoder !== 'undefined' && typeof AudioEncoder !== 'undefined' && typeof VideoFrame !== 'undefined';
}

async function pickVideoConfig(w, h, fps, bitrate) {
  const avc = ['avc1.640034', 'avc1.640033', 'avc1.64002A', 'avc1.640028', 'avc1.4D4033', 'avc1.42E034'];
  for (const codec of avc) {
    const cfg = { codec, width: w, height: h, bitrate, framerate: fps, latencyMode: 'quality' };
    try { if ((await VideoEncoder.isConfigSupported(cfg)).supported) return { cfg, container: 'mp4', muxCodec: 'avc' }; } catch {}
  }
  for (const codec of ['vp09.00.51.08', 'vp09.00.41.08', 'vp8']) {
    const cfg = { codec, width: w, height: h, bitrate, framerate: fps };
    try { if ((await VideoEncoder.isConfigSupported(cfg)).supported) return { cfg, container: 'webm', muxCodec: codec.startsWith('vp09') ? 'V_VP9' : 'V_VP8' }; } catch {}
  }
  throw new Error('No video encoder for this size. Try a smaller resolution.');
}

async function pickAudioConfig(container, sampleRate, channels) {
  const tries = container === 'mp4'
    ? [['mp4a.40.2', 'aac'], ['opus', 'opus']]
    : [['opus', 'A_OPUS']];
  for (const [codec, mux] of tries) {
    for (const sr of [sampleRate, 48000]) {
      const cfg = { codec, sampleRate: sr, numberOfChannels: channels, bitrate: 256000 };
      try { if ((await AudioEncoder.isConfigSupported(cfg)).supported) return { cfg, muxCodec: mux }; } catch {}
    }
  }
  throw new Error('No audio encoder available in this browser.');
}

function resample(buffer, start, end, sr) {
  // returns planar Float32Arrays for [start,end] seconds at sample rate sr (linear resample if needed)
  const ch = Math.min(2, buffer.numberOfChannels);
  const srcSr = buffer.sampleRate;
  const n = Math.max(0, Math.round((end - start) * sr));
  const out = [];
  for (let c = 0; c < ch; c++) {
    const src = buffer.getChannelData(c);
    const dst = new Float32Array(n);
    const ratio = srcSr / sr, off = start * srcSr;
    for (let i = 0; i < n; i++) {
      const x = off + i * ratio, k = Math.floor(x), f = x - k;
      dst[i] = (src[k] || 0) * (1 - f) + (src[k + 1] || 0) * f;
    }
    out.push(dst);
  }
  return out;
}

/**
 * opts: { width, height, fps, bitrate, start, end, buffer, name, renderFrame(t, dt), canvas, onProgress(frac, info), signal }
 */
export async function renderVideo(opts) {
  const { width: w, height: h, fps, bitrate, start, end, buffer, canvas, renderFrame, onProgress, signal } = opts;
  if (!webCodecsAvailable()) throw new Error('Frame-perfect render needs Chrome or Edge (WebCodecs).');
  const v = await pickVideoConfig(w, h, fps, bitrate);
  const channels = Math.min(2, buffer.numberOfChannels);
  const au = await pickAudioConfig(v.container, buffer.sampleRate, channels);
  const ext = v.container;

  // stream straight to disk when the browser allows it, so long songs don't fill memory
  let fileHandle = v.container === 'mp4' ? opts.fileHandle || null : null, writable = null, target;
  const Lib = v.container === 'mp4' ? Mp4 : Webm;
  if (fileHandle) {
    writable = await fileHandle.createWritable();
    target = new Lib.FileSystemWritableFileStreamTarget(writable);
  } else {
    target = new Lib.ArrayBufferTarget();
  }
  const muxer = v.container === 'mp4'
    ? new Mp4.Muxer({
      target,
      video: { codec: 'avc', width: w, height: h, frameRate: fps },
      audio: { codec: au.muxCodec, numberOfChannels: channels, sampleRate: au.cfg.sampleRate },
      fastStart: fileHandle ? false : 'in-memory',
      firstTimestampBehavior: 'offset',
    })
    : new Webm.Muxer({
      target,
      video: { codec: v.muxCodec, width: w, height: h, frameRate: fps },
      audio: { codec: au.muxCodec, numberOfChannels: channels, sampleRate: au.cfg.sampleRate },
      firstTimestampBehavior: 'offset',
    });

  let failed = null;
  const venc = new VideoEncoder({ output: (c, m) => muxer.addVideoChunk(c, m), error: (e) => (failed = e) });
  venc.configure(v.cfg);
  const aenc = new AudioEncoder({ output: (c, m) => muxer.addAudioChunk(c, m), error: (e) => (failed = e) });
  aenc.configure(au.cfg);

  // audio, encoded in step with the video
  const sr = au.cfg.sampleRate;
  const pcm = resample(buffer, start, end, sr);
  const totalSamples = pcm[0].length;
  let audioPos = 0;
  const AUDIO_CHUNK = 4096;
  const pushAudioUntil = (sec) => {
    const until = Math.min(totalSamples, Math.round(sec * sr));
    while (audioPos < until) {
      const n = Math.min(AUDIO_CHUNK, totalSamples - audioPos);
      const data = new Float32Array(n * channels);
      for (let c = 0; c < channels; c++) data.set(pcm[c].subarray(audioPos, audioPos + n), c * n);
      const ad = new AudioData({ format: 'f32-planar', sampleRate: sr, numberOfFrames: n, numberOfChannels: channels, timestamp: Math.round((audioPos / sr) * 1e6), data });
      aenc.encode(ad);
      ad.close();
      audioPos += n;
    }
  };

  const frames = Math.max(1, Math.round((end - start) * fps));
  const dt = 1 / fps;
  const t0 = performance.now();
  for (let i = 0; i < frames; i++) {
    if (signal && signal.aborted) break;
    if (failed) throw failed;
    const t = start + i * dt;
    renderFrame(t, dt);
    const frame = new VideoFrame(canvas, { timestamp: Math.round(i * dt * 1e6), duration: Math.round(dt * 1e6) });
    venc.encode(frame, { keyFrame: i % (fps * 2) === 0 });
    frame.close();
    pushAudioUntil((i + 1) * dt + 0.5);
    while (venc.encodeQueueSize > 6) await new Promise((r) => setTimeout(r, 1));
    if (i % 10 === 0) {
      const el = (performance.now() - t0) / 1000;
      const left = (el / (i + 1)) * (frames - i - 1);
      onProgress && onProgress((i + 1) / frames, { frame: i + 1, frames, eta: left });
      await new Promise((r) => setTimeout(r, 0));
    }
  }
  const aborted = signal && signal.aborted;
  if (!aborted) pushAudioUntil(end - start + 1);
  await venc.flush();
  await aenc.flush();
  venc.close(); aenc.close();
  if (failed) throw failed;
  muxer.finalize();
  if (writable) {
    await writable.close();
    return { aborted, savedToDisk: true, ext };
  }
  return { aborted, blob: new Blob([target.buffer], { type: ext === 'mp4' ? 'video/mp4' : 'video/webm' }), ext };
}
