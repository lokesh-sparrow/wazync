// Voice notes to text with Shruti (Udgam Labs, Apache-2.0): offline speech-to-text for
// Indian languages and English, run on this computer with ONNX Runtime. No audio leaves
// the machine; each language model is downloaded once, the first time it is needed.
//
// This is a JavaScript port of the reference shruti_onnx runner: same three graphs
// (frontend, encoder, decoder), same 5-beam search with length-normalised scores.

"use strict";

const fs = require("fs");
const path = require("path");
const https = require("https");

const RATE = 16000;
const MODEL_REPO = "udgamlabs/Shruti-ONNX";
const MODEL_VARIANT = "onnx-int8"; // about 52 MB per language and about 120 MB of memory
const MODEL_FILES = ["shruti.json", "frontend.onnx", "encoder.onnx", "decoder.onnx"];

const LANGUAGES = {
  as: "Assamese", bn: "Bengali", brx: "Bodo", doi: "Dogri", gu: "Gujarati", hi: "Hindi", kn: "Kannada",
  ks: "Kashmiri", kok: "Konkani", mai: "Maithili", ml: "Malayalam", mni: "Manipuri", mr: "Marathi",
  ne: "Nepali", or: "Odia", pa: "Punjabi", sa: "Sanskrit", sat: "Santali", sd: "Sindhi", ta: "Tamil",
  te: "Telugu", ur: "Urdu",
};
const ALIASES = {
  bangla: "bn", oriya: "or", meitei: "mni", meetei: "mni", panjabi: "pa",
  thanglish: "ta", tanglish: "ta", manglish: "ml", hinglish: "hi", tenglish: "te", benglish: "bn",
};

// "Tamil", "tamil", "ta" or "Thanglish" -> "ta"
function languageCode(name) {
  const key = String(name || "").trim().toLowerCase();
  if (LANGUAGES[key]) return key;
  for (const [code, word] of Object.entries(LANGUAGES)) if (word.toLowerCase() === key) return code;
  if (ALIASES[key]) return ALIASES[key];
  const list = Object.entries(LANGUAGES).sort((a, b) => a[1].localeCompare(b[1])).map(([c, w]) => `${w} (${c})`).join(", ");
  throw new Error(`Unknown language "${name}". Voice notes can be read in: ${list}, each together with English.`);
}

// ---------- audio ----------

let opusModule = null;

// Any WhatsApp voice note (.ogg / .opus) or a 16-bit WAV -> 16 kHz mono samples.
async function readAudio(file) {
  const ext = path.extname(file).toLowerCase();
  const data = fs.readFileSync(file);
  if ([".ogg", ".opus", ".oga"].includes(ext)) {
    if (!opusModule) opusModule = await import("ogg-opus-decoder");
    const decoder = new opusModule.OggOpusDecoder({ sampleRate: RATE });
    await decoder.ready;
    try {
      const { channelData, samplesDecoded } = await decoder.decodeFile(new Uint8Array(data));
      return mono(channelData, samplesDecoded);
    } finally {
      decoder.free();
    }
  }
  if (ext === ".wav") return readWav(data);
  throw new Error(`Cannot read "${ext}" audio. WhatsApp voice notes (.ogg / .opus) and WAV files are supported.`);
}

function mono(channels, length) {
  if (channels.length === 1) return channels[0].subarray(0, length);
  const out = new Float32Array(length);
  for (const ch of channels) for (let i = 0; i < length; i++) out[i] += ch[i] / channels.length;
  return out;
}

function readWav(buf) {
  if (buf.toString("ascii", 0, 4) !== "RIFF" || buf.toString("ascii", 8, 12) !== "WAVE") throw new Error("Not a WAV file.");
  let off = 12, fmt = null, pcm = null;
  while (off + 8 <= buf.length) {
    const id = buf.toString("ascii", off, off + 4), size = buf.readUInt32LE(off + 4);
    if (id === "fmt ") fmt = { channels: buf.readUInt16LE(off + 10), rate: buf.readUInt32LE(off + 12), bits: buf.readUInt16LE(off + 22) };
    if (id === "data") pcm = buf.subarray(off + 8, off + 8 + size);
    off += 8 + size + (size % 2);
  }
  if (!fmt || !pcm || fmt.bits !== 16) throw new Error("Only 16-bit PCM WAV files are supported.");
  const frames = Math.floor(pcm.length / (2 * fmt.channels));
  const x = new Float32Array(frames);
  for (let i = 0; i < frames; i++) {
    let s = 0;
    for (let c = 0; c < fmt.channels; c++) s += pcm.readInt16LE((i * fmt.channels + c) * 2);
    x[i] = s / fmt.channels / 32768;
  }
  return resample(x, fmt.rate);
}

// Linear interpolation, as the reference runner does when no resampling library is installed.
function resample(x, rate) {
  if (rate === RATE) return x;
  const n = Math.round(x.length * RATE / rate), out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i * rate / RATE, j = Math.floor(t), f = t - j;
    out[i] = j + 1 < x.length ? x[j] * (1 - f) + x[j + 1] * f : x[x.length - 1];
  }
  return out;
}

// ---------- model files ----------

function download(url, dest, redirects = 5) {
  return new Promise((resolve, reject) => {
    https.get(url, { headers: { "User-Agent": "wazync" } }, (res) => {
      if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location && redirects > 0) {
        res.resume();
        return resolve(download(new URL(res.headers.location, url).toString(), dest, redirects - 1));
      }
      if (res.statusCode !== 200) { res.resume(); return reject(new Error(`download failed (HTTP ${res.statusCode})`)); }
      const tmp = dest + ".part", out = fs.createWriteStream(tmp);
      res.pipe(out);
      out.on("finish", () => out.close(() => { fs.renameSync(tmp, dest); resolve(); }));
      out.on("error", reject);
    }).on("error", reject);
  });
}

// Make sure a language's model is on this computer, fetching it once if needed.
async function ensureModel(modelsDir, code) {
  const dir = path.join(modelsDir, code);
  fs.mkdirSync(dir, { recursive: true });
  for (const f of MODEL_FILES) {
    const dest = path.join(dir, f);
    if (fs.existsSync(dest) && fs.statSync(dest).size > 0) continue;
    await download(`https://huggingface.co/${MODEL_REPO}/resolve/main/${code}/${MODEL_VARIANT}/${f}`, dest);
  }
  return dir;
}

// ---------- the model ----------

class Shruti {
  static async load(ort, dir, threads = 4) {
    const opts = { intraOpNumThreads: threads, interOpNumThreads: 1, executionProviders: ["cpu"] };
    const s = new Shruti();
    [s.frontend, s.encoder, s.decoder] = await Promise.all(
      ["frontend", "encoder", "decoder"].map((f) => ort.InferenceSession.create(path.join(dir, `${f}.onnx`), opts)));
    s.ort = ort;
    const meta = JSON.parse(fs.readFileSync(path.join(dir, "shruti.json"), "utf8"));
    s.vocab = meta.vocab; s.cfg = meta.config;
    s.text = s.cfg.text; s.bos = s.cfg.bos; s.eos = s.cfg.eos;
    s.tags = Object.fromEntries(s.cfg.languages.map((l, i) => [l, s.text + i]));
    const base = ["en", "de", "fr", "es", "it", "nl", "pl"];
    s.languages = [s.cfg.languages.find((l) => !base.includes(l)), "en"];
    s.stateNames = s.decoder.inputNames.slice(2);
    const shapes = Object.fromEntries(s.decoder.inputMetadata.map((m) => [m.name, m.shape]));
    s.stateShapes = Object.fromEntries(s.stateNames.map((n) => [n, shapes[n].map((d) => (typeof d === "number" ? d : 0))]));
    return s;
  }

  tensor(type, data, dims) { return new this.ort.Tensor(type, data, dims); }
  int64(values, dims) { return this.tensor("int64", BigInt64Array.from(values, (v) => BigInt(v)), dims); }

  detok(ids) {
    const out = []; let raw = [];
    const flush = () => { if (raw.length) { out.push(Buffer.from(raw).toString("utf8").replace(/�/g, "")); raw = []; } };
    for (const i of ids) {
      const p = this.vocab[i];
      if (p.length === 6 && p.startsWith("<0x") && p.endsWith(">")) { raw.push(parseInt(p.slice(3, 5), 16)); continue; }
      flush();
      if (!(p.startsWith("<") && p.endsWith(">"))) out.push(p);
    }
    flush();
    return out.join("").replace(/▁/g, " ").trim();
  }

  initState(B) {
    const st = {};
    for (const n of this.stateNames) {
      if (n === "pos") { st[n] = this.int64([0], [1]); continue; }
      const dims = [...this.stateShapes[n]]; dims[0] = B;
      const size = dims.reduce((a, b) => a * b, 1);
      st[n] = n === "hist" ? this.tensor("int64", new BigInt64Array(size), dims) : this.tensor("float32", new Float32Array(size), dims);
    }
    return st;
  }

  // Keep rows `rows` (in that order) of every batched state; "pos" is shared.
  gather(st, rows) {
    const out = {};
    for (const [n, t] of Object.entries(st)) {
      if (n === "pos") { out[n] = t; continue; }
      const row = t.dims.slice(1).reduce((a, b) => a * b, 1);
      const data = new t.data.constructor(rows.length * row);
      rows.forEach((r, i) => data.set(t.data.subarray(r * row, (r + 1) * row), i * row));
      out[n] = this.tensor(t.type, data, [rows.length, ...t.dims.slice(1)]);
    }
    return out;
  }

  async step(tokens, cross, st) {
    const B = tokens.length, T = tokens[0].length;
    const r = await this.decoder.run({ tokens: this.int64(tokens.flat(), [B, T]), cross, ...st });
    const outs = this.decoder.outputNames;
    const logits = r[outs[0]], V = logits.dims[2];
    const rows = [];
    for (let b = 0; b < B; b++) rows.push(Float32Array.from(logits.data.subarray(b * logits.dims[1] * V, b * logits.dims[1] * V + V)));
    const next = {};
    this.stateNames.forEach((n, i) => { next[n] = r[outs[i + 1]]; });
    return [rows, next];
  }

  async encode(wav) {
    const feats = (await this.frontend.run({ audio: this.tensor("float32", wav, [1, wav.length]) }))[this.frontend.outputNames[0]];
    const frames = this.int64([Math.floor(wav.length / this.cfg.hop)], [1]);
    return (await this.encoder.run({ features: feats, frames }))[this.encoder.outputNames[0]];
  }

  mask(row) { row.fill(-Infinity, this.text); return row; }

  static logSoftmax(row) {
    let m = -Infinity; for (const v of row) if (v > m) m = v;
    let s = 0; for (const v of row) s += Math.exp(v - m);
    const ls = Math.log(s), out = new Float64Array(row.length);
    for (let i = 0; i < row.length; i++) out[i] = row[i] - m - ls;
    return out;
  }

  // language: "en", the model's own code, or null to detect between the two.
  async transcribe(wav, language = null, beams = 5) {
    if (language !== null && !this.languages.includes(language)) {
      throw new Error(`This is the ${LANGUAGES[this.languages[0]]} model: it reads ${LANGUAGES[this.languages[0]]} and English.`);
    }
    let peak = 0; for (const v of wav) { const a = Math.abs(v); if (a > peak) peak = a; }
    if (wav.length === 0 || peak < 1e-4) return { text: "", language };
    // Up to 30 s is one pass; longer audio is cut into equal windows (as numpy.array_split).
    const n = Math.max(1, Math.ceil(wav.length / (30 * RATE)));
    const base = Math.floor(wav.length / n), extra = wav.length % n;
    const parts = []; let at = 0;
    for (let i = 0; i < n; i++) {
      const len = base + (i < extra ? 1 : 0);
      parts.push(await this.window(wav.subarray(at, at + len), language, beams));
      at += len;
    }
    return { text: parts.map((p) => p.text).filter(Boolean).join(" "), language: parts[0].language };
  }

  async window(wav, language, beams) {
    const cross = await this.encode(wav);
    const cap = Math.floor(Math.min(this.cfg.max_tokens - 2, wav.length / RATE * 12 + 8));
    let st = this.initState(1), lg;
    if (language === null) {
      [lg, st] = await this.step([[this.bos]], cross, st);
      language = this.languages.reduce((a, b) => (lg[0][this.tags[b]] > lg[0][this.tags[a]] ? b : a));
      [lg, st] = await this.step([[this.tags[language]]], cross, st);
    } else {
      [lg, st] = await this.step([[this.bos, this.tags[language]]], cross, st);
    }
    this.mask(lg[0]);

    const norm = (sc, s) => sc / (s.length + 1);
    const lp = Shruti.logSoftmax(lg[0]);
    const first = topK(lp, beams);
    let seqs = first.map((k) => [k]);
    let scores = first.map((k) => lp[k]);
    const finished = [];
    seqs.forEach((s, i) => { if (s[s.length - 1] === this.eos) finished.push([scores[i], s.slice(0, -1)]); });
    const live = seqs.map((s, i) => i).filter((i) => seqs[i][seqs[i].length - 1] !== this.eos);
    seqs = live.map((i) => seqs[i]); scores = live.map((i) => scores[i]);
    st = this.gather(st, seqs.map(() => 0));

    for (let t = 0; t < cap - 1 && seqs.length; t++) {
      [lg, st] = await this.step(seqs.map((s) => [s[s.length - 1]]), cross, st);
      const V = lg[0].length;
      const cand = new Float64Array(seqs.length * V);
      lg.forEach((row, b) => { const ls = Shruti.logSoftmax(this.mask(row)); for (let k = 0; k < V; k++) cand[b * V + k] = scores[b] + ls[k]; });
      const newSeqs = [], newScores = [], src = [];
      for (const flat of topK(cand, 2 * beams)) {
        const b = Math.floor(flat / V), k = flat % V;
        if (k === this.eos) finished.push([cand[flat], seqs[b]]);
        else { newSeqs.push([...seqs[b], k]); newScores.push(cand[flat]); src.push(b); }
        if (newSeqs.length === beams) break;
      }
      const bestDone = finished.reduce((m, [sc, s]) => Math.max(m, norm(sc, s)), -Infinity);
      if (finished.length >= beams && (!newScores.length || Math.max(...newScores.map((sc, i) => norm(sc, newSeqs[i]))) < bestDone)) break;
      seqs = newSeqs; scores = newScores;
      st = this.gather(st, src);
    }
    const pool = finished.length ? finished : scores.map((sc, i) => [sc, seqs[i]]);
    let best = pool[0];
    for (const f of pool) if (norm(f[0], f[1]) > norm(best[0], best[1])) best = f;
    return { text: this.detok(best[1]), language };
  }
}

// Indices of the k largest values, largest first (ties: lower index first).
function topK(values, k) {
  const idx = [];
  for (let i = 0; i < values.length; i++) {
    const v = values[i];
    if (idx.length === k && !(v > values[idx[k - 1]])) continue;
    let p = idx.length < k ? idx.length : k - 1;
    if (idx.length < k) idx.push(i);
    while (p > 0 && values[idx[p - 1]] < v) { idx[p] = idx[p - 1]; p--; }
    idx[p] = i;
  }
  return idx;
}

// ---------- the public entry point ----------

const loaded = new Map();

// Transcribe an audio file. language: a name or code ("Tamil", "ta"); its model reads that
// language and English, and detects which of the two is spoken unless `spoken` says.
async function transcribeFile(ort, modelsDir, file, language, spoken = null) {
  const code = languageCode(language);
  if (!loaded.has(code)) {
    const dir = await ensureModel(modelsDir, code);
    loaded.set(code, await Shruti.load(ort, dir));
  }
  const model = loaded.get(code);
  let force = null;
  if (spoken) force = ["en", "english"].includes(String(spoken).toLowerCase()) ? "en" : languageCode(spoken);
  const wav = await readAudio(file);
  const started = Date.now();
  const r = await model.transcribe(wav, force);
  return {
    text: r.text,
    spoken: r.language === "en" ? "English" : LANGUAGES[r.language] || r.language,
    model: LANGUAGES[code],
    audio_seconds: Math.round(wav.length / RATE * 10) / 10,
    work_seconds: Math.round((Date.now() - started) / 100) / 10,
  };
}

module.exports = { transcribeFile, languageCode, readAudio, Shruti, ensureModel, LANGUAGES };
