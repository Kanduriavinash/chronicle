// Procedural Focus Soundscapes using Web Audio API
// Synthesizes white/brown noise, rain drops, and campfire crackling entirely in code.

let audioCtx = null;
let masterGain = null;

const sounds = {
  rain: {
    playing: false,
    gainVal: 0.5,
    gainNode: null,
    noiseNode: null,
    filterNode: null
  },
  campfire: {
    playing: false,
    gainVal: 0.4,
    gainNode: null,
    flameNoiseNode: null,
    crackleInterval: null
  },
  brownnoise: {
    playing: false,
    gainVal: 0.3,
    gainNode: null,
    noiseNode: null
  }
};

// Initialize Audio Context on user gesture
function initAudio() {
  if (audioCtx) return;
  
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  audioCtx = new AudioContextClass();
  masterGain = audioCtx.createGain();
  masterGain.gain.value = 0.8; // Default master volume
  masterGain.connect(audioCtx.destination);
}

// Helper: Generate a Brown Noise Audio Buffer
function createBrownNoiseBuffer() {
  const bufferSize = 4 * audioCtx.sampleRate; // 4 seconds of noise
  const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
  const data = buffer.getChannelData(0);
  
  let lastOut = 0.0;
  for (let i = 0; i < bufferSize; i++) {
    const white = Math.random() * 2 - 1;
    // Brown noise integration formula
    data[i] = (lastOut + (0.02 * white)) / 1.02;
    lastOut = data[i];
    data[i] *= 3.5; // Boost volume to normal levels
  }
  return buffer;
}

// Helper: Generate a Pink/White Noise Audio Buffer
function createWhiteNoiseBuffer() {
  const bufferSize = 2 * audioCtx.sampleRate;
  const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  return buffer;
}

// Procedural Rain Synthesizer
function startRain() {
  initAudio();
  if (sounds.rain.playing) return;

  const rain = sounds.rain;
  rain.gainNode = audioCtx.createGain();
  rain.gainNode.gain.value = rain.gainVal;

  // Rain base (filtered brown noise for rumble)
  const brownNoise = audioCtx.createBufferSource();
  brownNoise.buffer = createBrownNoiseBuffer();
  brownNoise.loop = true;

  // Filter out very low frequencies and high frequencies
  rain.filterNode = audioCtx.createBiquadFilter();
  rain.filterNode.type = 'bandpass';
  rain.filterNode.frequency.value = 800; // Centered at 800Hz
  rain.filterNode.Q.value = 1.0;

  // Rain hiss (highpass filtered white noise for droplet spray)
  const whiteNoise = audioCtx.createBufferSource();
  whiteNoise.buffer = createWhiteNoiseBuffer();
  whiteNoise.loop = true;

  const highpass = audioCtx.createBiquadFilter();
  highpass.type = 'highpass';
  highpass.frequency.value = 2500; // Hiss above 2.5kHz

  const hissGain = audioCtx.createGain();
  hissGain.gain.value = 0.15; // Subtle hiss

  // Connect components
  brownNoise.connect(rain.filterNode);
  rain.filterNode.connect(rain.gainNode);
  
  whiteNoise.connect(highpass);
  highpass.connect(hissGain);
  hissGain.connect(rain.gainNode);

  rain.gainNode.connect(masterGain);

  // Start sound sources
  brownNoise.start(0);
  whiteNoise.start(0);

  // Keep references to clean up later
  rain.noiseNode = [brownNoise, whiteNoise];
  rain.playing = true;
}

function stopRain() {
  const rain = sounds.rain;
  if (!rain.playing) return;

  if (rain.noiseNode) {
    rain.noiseNode.forEach(node => {
      try { node.stop(); } catch(e){}
    });
  }
  rain.playing = false;
}

// Procedural Campfire Synthesizer
function startCampfire() {
  initAudio();
  if (sounds.campfire.playing) return;

  const fire = sounds.campfire;
  fire.gainNode = audioCtx.createGain();
  fire.gainNode.gain.value = fire.gainVal;

  // Base flame rumble (deep brown noise)
  const flameSource = audioCtx.createBufferSource();
  flameSource.buffer = createBrownNoiseBuffer();
  flameSource.loop = true;

  const flameFilter = audioCtx.createBiquadFilter();
  flameFilter.type = 'lowpass';
  flameFilter.frequency.value = 180; // Keep only warm, low frequencies

  // Modulate volume slowly to simulate flickering flames
  const flameModulator = audioCtx.createOscillator();
  flameModulator.frequency.value = 0.5; // 0.5Hz modulation (slow wave)
  const modGain = audioCtx.createGain();
  modGain.gain.value = 0.1; // Modulate by 10% volume

  flameSource.connect(flameFilter);
  flameFilter.connect(fire.gainNode);
  fire.gainNode.connect(masterGain);

  flameSource.start(0);
  fire.flameNoiseNode = flameSource;

  // High pitched snaps and crackles triggered randomly in scheduler
  fire.crackleInterval = setInterval(() => {
    if (Math.random() < 0.4) { // 40% chance of snap each cycle
      triggerCampfireSnap(fire.gainNode);
    }
  }, 120);

  fire.playing = true;
}

// Generate a randomized hot wood snap/pop
function triggerCampfireSnap(destination) {
  if (!audioCtx) return;

  const snapOsc = audioCtx.createOscillator();
  const snapGain = audioCtx.createGain();
  
  // Random click pitch
  snapOsc.type = 'triangle';
  snapOsc.frequency.setValueAtTime(200 + Math.random() * 800, audioCtx.currentTime);
  
  // Sharp envelope
  snapGain.gain.setValueAtTime(0.005 + Math.random() * 0.02, audioCtx.currentTime);
  snapGain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + 0.01 + Math.random() * 0.02);
  
  snapOsc.connect(snapGain);
  snapGain.connect(destination);
  
  snapOsc.start();
  snapOsc.stop(audioCtx.currentTime + 0.05);
}

function stopCampfire() {
  const fire = sounds.campfire;
  if (!fire.playing) return;

  if (fire.flameNoiseNode) {
    try { fire.flameNoiseNode.stop(); } catch(e){}
  }
  if (fire.crackleInterval) {
    clearInterval(fire.crackleInterval);
    fire.crackleInterval = null;
  }
  fire.playing = false;
}

// Procedural Deep Cosmic Brown Noise
function startBrownNoise() {
  initAudio();
  if (sounds.brownnoise.playing) return;

  const bn = sounds.brownnoise;
  bn.gainNode = audioCtx.createGain();
  bn.gainNode.gain.value = bn.gainVal;

  const source = audioCtx.createBufferSource();
  source.buffer = createBrownNoiseBuffer();
  source.loop = true;

  source.connect(bn.gainNode);
  bn.gainNode.connect(masterGain);

  source.start(0);
  
  bn.noiseNode = source;
  bn.playing = true;
}

function stopBrownNoise() {
  const bn = sounds.brownnoise;
  if (!bn.playing) return;

  if (bn.noiseNode) {
    try { bn.noiseNode.stop(); } catch(e){}
  }
  bn.playing = false;
}

// --- Exposed API ---

export function toggleSound(soundName, forceState) {
  const sound = sounds[soundName];
  if (!sound) return false;

  const shouldPlay = forceState !== undefined ? forceState : !sound.playing;
  
  if (shouldPlay) {
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume();
    }
    
    if (soundName === 'rain') startRain();
    else if (soundName === 'campfire') startCampfire();
    else if (soundName === 'brownnoise') startBrownNoise();
  } else {
    if (soundName === 'rain') stopRain();
    else if (soundName === 'campfire') stopCampfire();
    else if (soundName === 'brownnoise') stopBrownNoise();
  }
  
  return sound.playing;
}

export function setVolume(soundName, val) {
  const sound = sounds[soundName];
  if (!sound) return;
  
  sound.gainVal = parseFloat(val);
  if (sound.playing && sound.gainNode) {
    sound.gainNode.gain.setValueAtTime(sound.gainVal, audioCtx.currentTime);
  }
}

export function setMasterVolume(val) {
  initAudio();
  masterGain.gain.setValueAtTime(parseFloat(val), audioCtx.currentTime);
}

export function stopAll() {
  stopRain();
  stopCampfire();
  stopBrownNoise();
}

export function getSoundStates() {
  return {
    rain: sounds.rain.playing,
    campfire: sounds.campfire.playing,
    brownnoise: sounds.brownnoise.playing
  };
}
