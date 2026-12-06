// Utility client-side per spezzare qualsiasi audio (mp3, m4a, wav, webm, ogg)
// in blocchi validi da <= 3 MB ottimizzati per OpenAI Whisper (WAV 16kHz mono PCM).

const TARGET_SAMPLE_RATE = 16000;
const BYTES_PER_SAMPLE = 2; // 16-bit PCM
const WAV_HEADER_BYTES = 44;
// 2.9 MB di WAV 16kHz mono 16-bit = ~94 secondi di audio per blocco
// (in Base64 pesa ~3.85 MB, sempre sotto il limite di 6 MB di Netlify Functions)
export const MAX_CHUNK_BYTES = Math.floor(2.9 * 1024 * 1024);

function writeString(view, offset, str) {
  for (let i = 0; i < str.length; i++) {
    view.setUint8(offset + i, str.charCodeAt(i));
  }
}

function encodeMonoWav(samples, sampleRate) {
  const dataBytes = samples.length * BYTES_PER_SAMPLE;
  const buffer = new ArrayBuffer(WAV_HEADER_BYTES + dataBytes);
  const view = new DataView(buffer);

  writeString(view, 0, 'RIFF');
  view.setUint32(4, 36 + dataBytes, true);
  writeString(view, 8, 'WAVE');
  writeString(view, 12, 'fmt ');
  view.setUint32(16, 16, true); // PCM
  view.setUint16(20, 1, true); // Linear PCM
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * BYTES_PER_SAMPLE, true);
  view.setUint16(32, BYTES_PER_SAMPLE, true);
  view.setUint16(34, 16, true);
  writeString(view, 36, 'data');
  view.setUint32(40, dataBytes, true);

  let offset = WAV_HEADER_BYTES;
  for (let i = 0; i < samples.length; i++, offset += 2) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

function mixAndDownsampleTo16k(audioBuffer) {
  const numChannels = audioBuffer.numberOfChannels;
  const srcRate = audioBuffer.sampleRate;
  const srcLen = audioBuffer.length;

  // Mixa tutti i canali in mono
  const mono = new Float32Array(srcLen);
  for (let ch = 0; ch < numChannels; ch++) {
    const chData = audioBuffer.getChannelData(ch);
    for (let i = 0; i < srcLen; i++) {
      mono[i] += chData[i] / numChannels;
    }
  }

  if (srcRate === TARGET_SAMPLE_RATE) {
    return mono;
  }

  // Downsampling lineare veloce e a basso consumo di RAM
  const ratio = srcRate / TARGET_SAMPLE_RATE;
  const outLen = Math.max(1, Math.floor(srcLen / ratio));
  const out = new Float32Array(outLen);
  for (let i = 0; i < outLen; i++) {
    const srcIdx = i * ratio;
    const idx0 = Math.floor(srcIdx);
    const idx1 = Math.min(idx0 + 1, srcLen - 1);
    const frac = srcIdx - idx0;
    out[i] = mono[idx0] * (1 - frac) + mono[idx1] * frac;
  }
  return out;
}

export function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('Errore lettura blocco audio'));
    reader.readAsDataURL(blob);
  });
}

/**
 * Spezza un Blob/File audio in blocchi validi da <= 2.9 MB per Whisper.
 * Se il file è già <= 2.9 MB, lo invia direttamente senza ricodifica.
 */
export async function splitAudioIntoChunks(audioBlob, maxBytes = MAX_CHUNK_BYTES) {
  if (!audioBlob) return [];

  // Caso rapido: file già sotto i 2.9 MB -> invio diretto a Whisper
  if (audioBlob.size <= maxBytes) {
    return [
      {
        blob: audioBlob,
        mimeType: audioBlob.type || 'audio/webm',
        sizeBytes: audioBlob.size,
        index: 0,
        total: 1,
      },
    ];
  }

  // Decodifica e ricodifica in WAV 16kHz mono PCM spezzato in blocchi <= 2.9 MB
  const AudioCtx = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
  if (AudioCtx) {
    let ctx = null;
    try {
      ctx = new AudioCtx();
      const arrayBuf = await audioBlob.arrayBuffer();
      const decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
      const mono16k = mixAndDownsampleTo16k(decoded);

      const maxSamplesPerChunk = Math.floor((maxBytes - WAV_HEADER_BYTES) / BYTES_PER_SAMPLE);
      const totalChunks = Math.max(1, Math.ceil(mono16k.length / maxSamplesPerChunk));
      const chunks = [];

      for (let i = 0; i < totalChunks; i++) {
        const start = i * maxSamplesPerChunk;
        const end = Math.min(start + maxSamplesPerChunk, mono16k.length);
        const slice = mono16k.subarray(start, end);
        const wavBlob = encodeMonoWav(slice, TARGET_SAMPLE_RATE);
        chunks.push({
          blob: wavBlob,
          mimeType: 'audio/wav',
          sizeBytes: wavBlob.size,
          durationSec: Math.round(slice.length / TARGET_SAMPLE_RATE),
          index: i,
          total: totalChunks,
        });
      }

      return chunks;
    } catch (decodeErr) {
      console.warn('Decodifica WebAudio non riuscita, fallback split binario:', decodeErr);
    } finally {
      try {
        await ctx?.close();
      } catch {}
    }
  }

  // Fallback binario a blocchi da 2.9 MB (funziona nativamente per MP3 frame-based)
  const totalChunks = Math.ceil(audioBlob.size / maxBytes);
  const fallbackChunks = [];
  const mime = audioBlob.type || 'audio/mpeg';
  for (let i = 0; i < totalChunks; i++) {
    const start = i * maxBytes;
    const end = Math.min(start + maxBytes, audioBlob.size);
    const part = audioBlob.slice(start, end, mime);
    fallbackChunks.push({
      blob: part,
      mimeType: mime,
      sizeBytes: part.size,
      index: i,
      total: totalChunks,
    });
  }
  return fallbackChunks;
}
