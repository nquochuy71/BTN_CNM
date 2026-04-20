const fs = require('fs');
const path = require('path');

const sampleRate = 44100;
const channels = 1;
const bitsPerSample = 16;

function noteFreq(name) {
  const map = { C:0, 'C#':1, D:2, 'D#':3, E:4, F:5, 'F#':6, G:7, 'G#':8, A:9, 'A#':10, B:11 };
  const m = name.match(/^([A-G]#?)(\d)$/);
  const semitone = map[m[1]] + (parseInt(m[2],10) + 1) * 12;
  return 440 * Math.pow(2, (semitone - 69) / 12);
}

function buildMelody(notes) {
  const data = [];
  for (const n of notes) {
    const f = noteFreq(n.note);
    const count = Math.floor(n.dur * sampleRate);
    const attack = Math.floor(0.01 * sampleRate);
    const release = Math.floor(0.02 * sampleRate);
    for (let i = 0; i < count; i++) {
      let env = 1;
      if (i < attack) env = i / attack;
      else if (i > count - release) env = Math.max(0, (count - i) / release);
      const t = i / sampleRate;
      const s = Math.sin(2 * Math.PI * f * t) * 0.9 * env;
      data.push(s);
    }
  }
  let peak = 0;
  for (const v of data) peak = Math.max(peak, Math.abs(v));
  const gain = peak > 0 ? 0.82 / peak : 1;
  return Int16Array.from(data.map(v => Math.max(-1, Math.min(1, v * gain)) * 32767));
}

function writeWav(filePath, pcm) {
  const dataSize = pcm.length * 2;
  const byteRate = sampleRate * channels * bitsPerSample / 8;
  const blockAlign = channels * bitsPerSample / 8;
  const buf = Buffer.alloc(44 + dataSize);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(channels, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(byteRate, 28);
  buf.writeUInt16LE(blockAlign, 32);
  buf.writeUInt16LE(bitsPerSample, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(dataSize, 40);
  for (let i = 0; i < pcm.length; i++) buf.writeInt16LE(pcm[i], 44 + i * 2);
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, buf);
}

const incomingSeq = [
  {note:'E5',dur:0.45},{note:'G5',dur:0.45},{note:'B5',dur:0.45},{note:'G5',dur:0.45},
  {note:'E5',dur:0.45},{note:'D5',dur:0.45},{note:'E5',dur:0.45},{note:'G5',dur:0.45},
  {note:'B5',dur:0.45},{note:'A5',dur:0.45},{note:'G5',dur:0.45},{note:'E5',dur:0.45},
  {note:'D5',dur:0.45},{note:'E5',dur:0.45},{note:'G5',dur:0.45},{note:'B5',dur:0.45},
  {note:'A5',dur:0.45},{note:'G5',dur:0.45},{note:'E5',dur:0.45},{note:'D5',dur:0.45},
  {note:'E5',dur:0.45},{note:'G5',dur:0.45},{note:'B5',dur:0.45},{note:'G5',dur:0.45},
  {note:'E5',dur:0.45},{note:'D5',dur:0.45}
];

const outgoingSeq = [
  {note:'C5',dur:0.5},{note:'E5',dur:0.5},{note:'G5',dur:0.5},{note:'A5',dur:0.5},
  {note:'G5',dur:0.5},{note:'E5',dur:0.5},{note:'D5',dur:0.5},{note:'E5',dur:0.5},
  {note:'G5',dur:0.5},{note:'A5',dur:0.5},{note:'C6',dur:0.5},{note:'A5',dur:0.5},
  {note:'G5',dur:0.5},{note:'E5',dur:0.5},{note:'D5',dur:0.5},{note:'C5',dur:0.5},
  {note:'E5',dur:0.5},{note:'G5',dur:0.5},{note:'A5',dur:0.5},{note:'G5',dur:0.5},
  {note:'E5',dur:0.5},{note:'D5',dur:0.5},{note:'E5',dur:0.5},{note:'G5',dur:0.5}
];

writeWav('assets/sounds/incoming-ringtone.wav', buildMelody(incomingSeq));
writeWav('assets/sounds/outgoing-ringback.wav', buildMelody(outgoingSeq));
console.log('Generated WAV files.');
