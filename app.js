/* Flow Pomodoro timer. The clock uses an end timestamp to remain correct in background tabs. */
const FOCUS_SECONDS = 50 * 60;
const BREAK_SECONDS = 10 * 60;
const CIRCUMFERENCE = 2 * Math.PI * 132;

const elements = {
  timer: document.querySelector('#timer'),
  ring: document.querySelector('#progressRing'),
  chip: document.querySelector('#phaseChip'),
  description: document.querySelector('#phaseDescription'),
  statusText: document.querySelector('#statusText'),
  statusDot: document.querySelector('#statusDot'),
  next: document.querySelector('#nextUp'),
  start: document.querySelector('#startButton'),
  pause: document.querySelector('#pauseButton'),
  resume: document.querySelector('#resumeButton'),
  stop: document.querySelector('#stopButton'),
};

let phase = 'focus';
let phaseDuration = FOCUS_SECONDS;
let secondsRemaining = FOCUS_SECONDS;
let endTime = 0;
let tickId = null;
let isRunning = false;
let isPaused = false;
let audioContext = null;

elements.ring.style.strokeDasharray = CIRCUMFERENCE;

function formatTime(totalSeconds) {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

function updateView() {
  const isFocus = phase === 'focus';
  const accent = isFocus ? '#38bdf8' : '#4ade80';
  const softAccent = isFocus ? 'rgba(56, 189, 248, .18)' : 'rgba(74, 222, 128, .18)';
  const progress = Math.max(0, Math.min(1, secondsRemaining / phaseDuration));

  document.documentElement.style.setProperty('--accent', accent);
  document.documentElement.style.setProperty('--accent-soft', softAccent);
  elements.ring.style.strokeDashoffset = CIRCUMFERENCE * (1 - progress);
  elements.timer.textContent = formatTime(secondsRemaining);
  elements.chip.textContent = isFocus ? 'FOCUS SESSION' : 'BREAK TIME';
  elements.chip.className = `phase-chip rounded-full px-3 py-1.5 text-xs font-bold tracking-[.16em] ${isFocus ? 'bg-sky-400/15 text-sky-300' : 'bg-emerald-400/15 text-emerald-300'}`;
  elements.description.textContent = isFocus ? 'Time to concentrate' : 'Step away and recharge';
  elements.next.textContent = isFocus ? '5 min break' : '25 min focus';
  document.title = `${formatTime(secondsRemaining)} — ${isFocus ? 'Focus' : 'Break'} | Flow`;
}

function setStatus(label, color, pulsing = false) {
  elements.statusText.textContent = label;
  elements.statusDot.className = `h-2 w-2 rounded-full ${color}${pulsing ? ' pulse' : ''}`;
}

function syncControls() {
  elements.start.disabled = isRunning || isPaused;
  elements.pause.disabled = !isRunning;
  elements.resume.disabled = !isPaused;
  elements.stop.disabled = !isRunning && !isPaused;
}

const ALERT_DURATION_SECONDS = 10;

// The first click unlocks browser audio. Each transition has a distinct 10-second alert.
async function unlockAudio() {
  const AudioEngine = window.AudioContext || window.webkitAudioContext;
  if (!AudioEngine) return false;
  if (!audioContext) audioContext = new AudioEngine();
  if (audioContext.state !== 'running') await audioContext.resume();
  return true;
}

async function playNotification(startingFocus) {
  try {
    if (!(await unlockAudio())) return;
    const now = audioContext.currentTime;
    
    // Ending the break uses a three-tone alert that is distinct from the focus-ending siren.
    if (startingFocus) {
      const notes = [1047, 698, 1319];
      const repeatEvery = 1;
      for (let offset = 0; offset < ALERT_DURATION_SECONDS; offset += repeatEvery) {
        notes.forEach((frequency, index) => {
          const oscillator = audioContext.createOscillator();
          const gain = audioContext.createGain();
          const startsAt = now + offset + index * 0.22;
          oscillator.type = index === 1 ? 'triangle' : 'square';
          oscillator.frequency.value = frequency;
          gain.gain.setValueAtTime(0.0001, startsAt);
          gain.gain.exponentialRampToValueAtTime(0.16, startsAt + 0.02);
          gain.gain.exponentialRampToValueAtTime(0.0001, startsAt + 0.34);
          oscillator.connect(gain).connect(audioContext.destination);
          oscillator.start(startsAt);
          oscillator.stop(startsAt + 0.36);
        });
      }
      return;
    }

    // Ending the 25-minute focus block uses a deliberately unusual, two-tone alarm.
    // Its sweeping pitches stand out from ordinary music without changing the timer flow.
    for (let offset = 0; offset < ALERT_DURATION_SECONDS; offset += 0.9) {
      [0, 0.27].forEach((beatOffset, index) => {
        const oscillator = audioContext.createOscillator();
        const gain = audioContext.createGain();
        const startsAt = now + offset + beatOffset;
        const endsAt = startsAt + 0.22;
        oscillator.type = index === 0 ? 'square' : 'sawtooth';
        oscillator.frequency.setValueAtTime(index === 0 ? 1180 : 360, startsAt);
        oscillator.frequency.exponentialRampToValueAtTime(index === 0 ? 430 : 970, endsAt);
        gain.gain.setValueAtTime(0.0001, startsAt);
        gain.gain.exponentialRampToValueAtTime(0.12, startsAt + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, endsAt);
        oscillator.connect(gain).connect(audioContext.destination);
        oscillator.start(startsAt);
        oscillator.stop(endsAt + 0.01);
      });
    }
  } catch (error) {
    // The timer must continue even when a browser or device blocks sound.
    console.warn('Notification sound unavailable.', error);
  }
}

function stopTicker() {
  if (tickId !== null) window.clearInterval(tickId);
  tickId = null;
}

function beginTicker() {
  stopTicker();
  tickId = window.setInterval(tick, 250);
  tick();
}

function tick() {
  if (!isRunning) return;
  secondsRemaining = Math.max(0, Math.ceil((endTime - Date.now()) / 1000));
  updateView();
  if (secondsRemaining === 0) advancePhase();
}

function advancePhase() {
  // Stop first: this prevents two near-simultaneous ticks from advancing twice.
  stopTicker();
  phase = phase === 'focus' ? 'break' : 'focus';
  phaseDuration = phase === 'focus' ? FOCUS_SECONDS : BREAK_SECONDS;
  secondsRemaining = phaseDuration;
  endTime = Date.now() + phaseDuration * 1000;
  updateView();
  setStatus('Running', phase === 'focus' ? 'bg-sky-400' : 'bg-emerald-400', true);
  playNotification(phase === 'focus');
  beginTicker();
}

async function startOrResume() {
  try { await unlockAudio(); } catch (error) { console.warn('Audio could not be unlocked.', error); }
  isRunning = true;
  isPaused = false;
  endTime = Date.now() + secondsRemaining * 1000;
  setStatus('Running', phase === 'focus' ? 'bg-sky-400' : 'bg-emerald-400', true);
  syncControls();
  beginTicker();
}

function pause() {
  secondsRemaining = Math.max(0, Math.ceil((endTime - Date.now()) / 1000));
  isRunning = false;
  isPaused = true;
  stopTicker();
  updateView();
  setStatus('Paused', 'bg-amber-400');
  syncControls();
}

function stop() {
  isRunning = false;
  isPaused = false;
  stopTicker();
  phase = 'focus';
  phaseDuration = FOCUS_SECONDS;
  secondsRemaining = FOCUS_SECONDS;
  endTime = 0;
  updateView();
  setStatus('Ready', 'bg-slate-500');
  syncControls();
}

elements.start.addEventListener('click', startOrResume);
elements.pause.addEventListener('click', pause);
elements.resume.addEventListener('click', startOrResume);
elements.stop.addEventListener('click', stop);
updateView();
syncControls();
//Test new deploy