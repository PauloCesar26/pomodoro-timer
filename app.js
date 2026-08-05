/* Flow Pomodoro timer — all timing uses an absolute end time so it stays accurate in background tabs. */
const FOCUS_SECONDS = 25 * 60;
const BREAK_SECONDS = 5 * 60;
const CIRCUMFERENCE = 2 * Math.PI * 132;

const elements = {
  timer: document.querySelector('#timer'), ring: document.querySelector('#progressRing'),
  card: document.querySelector('#timerCard'), chip: document.querySelector('#phaseChip'),
  description: document.querySelector('#phaseDescription'), status: document.querySelector('#status'),
  dot: document.querySelector('#statusDot'), completed: document.querySelector('#completedCount'),
  next: document.querySelector('#nextUp'), start: document.querySelector('#startButton'),
  pause: document.querySelector('#pauseButton'), resume: document.querySelector('#resumeButton'), stop: document.querySelector('#stopButton'),
};

let phase = 'focus';
let secondsRemaining = FOCUS_SECONDS;
let phaseDuration = FOCUS_SECONDS;
let timerId = null;
let endTime = null;
let completedPomodoros = 0;
let audioContext = null;

elements.ring.style.strokeDasharray = CIRCUMFERENCE;

function formatTime(seconds) {
  const minutes = Math.floor(seconds / 60);
  return `${String(minutes).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}

function updateView() {
  const isFocus = phase === 'focus';
  const accent = isFocus ? '#38bdf8' : '#4ade80';
  const accentSoft = isFocus ? 'rgba(56, 189, 248, .18)' : 'rgba(74, 222, 128, .18)';
  const ratio = secondsRemaining / phaseDuration;
  document.documentElement.style.setProperty('--accent', accent);
  document.documentElement.style.setProperty('--accent-soft', accentSoft);
  elements.ring.style.strokeDashoffset = CIRCUMFERENCE * (1 - ratio);
  elements.timer.textContent = formatTime(secondsRemaining);
  elements.chip.textContent = isFocus ? 'FOCUS SESSION' : 'BREAK TIME';
  elements.chip.className = `phase-chip rounded-full px-3 py-1.5 text-xs font-bold tracking-[.16em] ${isFocus ? 'bg-sky-400/15 text-sky-300' : 'bg-emerald-400/15 text-emerald-300'}`;
  elements.description.textContent = isFocus ? 'Time to concentrate' : 'Step away and recharge';
  elements.next.textContent = isFocus ? '5 min break' : '25 min focus';
  elements.completed.textContent = completedPomodoros;
  document.title = `${formatTime(secondsRemaining)} — ${isFocus ? 'Focus' : 'Break'} | Flow`;
}

function setStatus(label, color, pulsing = false) {
  elements.status.lastChild.textContent = ` ${label}`;
  elements.dot.className = `h-2 w-2 rounded-full ${color}${pulsing ? ' pulse' : ''}`;
}

// Notification tones are synthesized, so this project remains a single portable web app.
function playNotification(isStartingFocus) {
  audioContext ??= new (window.AudioContext || window.webkitAudioContext)();
  if (audioContext.state === 'suspended') audioContext.resume();
  const now = audioContext.currentTime;
  const notes = isStartingFocus ? [660, 880, 1047] : [523, 392];
  notes.forEach((frequency, index) => {
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    oscillator.type = 'sine'; oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0.0001, now + index * 0.16);
    gain.gain.exponentialRampToValueAtTime(0.16, now + index * 0.16 + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + index * 0.16 + 0.24);
    oscillator.connect(gain).connect(audioContext);
    oscillator.start(now + index * 0.16); oscillator.stop(now + index * 0.16 + 0.25);
  });
}

function syncControls(state) {
  const running = state === 'running'; const paused = state === 'paused';
  elements.start.disabled = running || paused;
  elements.pause.disabled = !running;
  elements.resume.disabled = !paused;
  elements.stop.disabled = !(running || paused);
}

function tick() {
  secondsRemaining = Math.max(0, Math.ceil((endTime - Date.now()) / 1000));
  updateView();
  if (secondsRemaining === 0) switchPhase();
}

function startInterval() {
  clearInterval(timerId);
  timerId = setInterval(tick, 250);
  tick();
}

function start() {
  // AudioContext must be created in a click handler for browser sound permissions.
  audioContext ??= new (window.AudioContext || window.webkitAudioContext)();
  endTime = Date.now() + secondsRemaining * 1000;
  setStatus('Running', phase === 'focus' ? 'bg-sky-400' : 'bg-emerald-400', true);
  syncControls('running'); startInterval();
}

function pause() {
  secondsRemaining = Math.max(0, Math.ceil((endTime - Date.now()) / 1000));
  clearInterval(timerId); timerId = null; endTime = null;
  updateView(); setStatus('Paused', 'bg-amber-400'); syncControls('paused');
}

function resume() { start(); }

function switchPhase() {
  clearInterval(timerId);
  if (phase === 'focus') completedPomodoros += 1;
  phase = phase === 'focus' ? 'break' : 'focus';
  phaseDuration = phase === 'focus' ? FOCUS_SECONDS : BREAK_SECONDS;
  secondsRemaining = phaseDuration;
  playNotification(phase === 'focus');
  endTime = Date.now() + secondsRemaining * 1000;
  setStatus('Running', phase === 'focus' ? 'bg-sky-400' : 'bg-emerald-400', true);
  updateView(); startInterval();
}

function stop() {
  clearInterval(timerId); timerId = null; endTime = null;
  phase = 'focus'; secondsRemaining = FOCUS_SECONDS; phaseDuration = FOCUS_SECONDS;
  updateView(); setStatus('Ready', 'bg-slate-500'); syncControls('ready');
}

elements.start.addEventListener('click', start);
elements.pause.addEventListener('click', pause);
elements.resume.addEventListener('click', resume);
elements.stop.addEventListener('click', stop);
updateView(); syncControls('ready');
