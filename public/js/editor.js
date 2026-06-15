// Distraction-Free Rich Editor Controller
// Manages text formatting, autosave, speech recognition, and writing goals.

import * as api from './api.js';

let currentStory = null;
let autosaveTimeout = null;
let saveCallback = null;

// Session Writing Goal State
let activeGoal = null; // { type: 'words' | 'time', target: number, progress: number, completed: boolean }
let goalTimerInterval = null;
let goalSecondsElapsed = 0;
let initialWordsForGoal = 0;

// Speech Recognition State
let recognition = null;
let isRecording = false;

// Prompts Database
const PROMPTS = {
  "sci-fi": [
    "You are an astronaut on a solo mission. One day, you receive a radio message from yourself, broadcasting from the surface of the black hole you are orbiting.",
    "A machine is invented that can tell you the exact date of your death. You pay for a ticket, but the screen displays: 'Yesterday'.",
    "In a city where memories can be bought and sold, you discover a memory file labeled with your name, dated twenty years before you were born.",
    "Humanity discovers a signal from space, but it's not a message. It's a countdown timer that has 48 hours left.",
    "Your ship crash-lands on a planet where time moves backwards. You watch your broken engines put themselves back together."
  ],
  "fantasy": [
    "Everyone is born with a mark representing their magical element. Yours is blank, until you touch an ancient rusted key in a museum.",
    "You are a potion merchant in a medieval city, but your best client is a notorious dragon who needs help curing a cold.",
    "A wizard's curse makes you speak in whispers, but whatever you whisper becomes a physical command to the universe.",
    "You find a door in the woods that only opens when it rains. When you step through, you find a forest that is permanently dry.",
    "You are a shadow writer—quite literally. You write the histories of shadow people who live under our floorboards."
  ],
  "mystery": [
    "You find an old diary in your house, but the entries are written in your own handwriting, dated ten years in the future.",
    "You are a detective investigating a murder where the victim left a voicemail on your phone... three hours after they died.",
    "Every day, a mysterious letter arrives at your door containing a photo of your house taken from a slightly closer angle.",
    "A passenger boards a train with a ticket dated 1890, carrying a pocketbook containing photos of you and your family.",
    "You receive a package with no return address. Inside is a lockbox and a note: 'Open this only if you hear me knock three times.'"
  ],
  "drama": [
    "A letter from an old childhood friend arrives in your mailbox. The postmark date shows it was mailed twenty-five years ago.",
    "You decide to take a train ride to the end of the line, to a small coastal town you've never heard of, to start over.",
    "You find an old photo album in an antique shop and find a photo of yourself as a child that you have no memory of taking.",
    "You return to your childhood home, only to find the swing you used to play on is still moving, as if someone just hopped off.",
    "While cleaning the attic, you discover a stack of unsent love letters written by your grandfather to someone who wasn't your grandmother."
  ]
};

// Elements cache
const DOM = {
  title: null,
  body: null,
  wordCount: null,
  charCount: null,
  readingTime: null,
  autosaveBadge: null,
  tagsList: null,
  tagInput: null,
  micBtn: null,
  promptBanner: null,
  promptText: null,
  goalWidget: null,
  goalRing: null,
  goalPercent: null,
  goalSummary: null
};

// Cache DOM elements
function cacheElements() {
  DOM.title = document.getElementById('editor-title');
  DOM.body = document.getElementById('editor-body');
  DOM.wordCount = document.getElementById('editor-word-count');
  DOM.charCount = document.getElementById('editor-char-count');
  DOM.readingTime = document.getElementById('editor-reading-time');
  DOM.autosaveBadge = document.getElementById('autosave-badge');
  DOM.tagsList = document.getElementById('editor-tags-list');
  DOM.tagInput = document.getElementById('editor-tag-input');
  DOM.micBtn = document.getElementById('voice-write-btn');
  DOM.promptBanner = document.getElementById('active-prompt-banner');
  DOM.promptText = document.getElementById('active-prompt-text');
  DOM.goalWidget = document.getElementById('editor-goal-widget');
  DOM.goalRing = document.getElementById('editor-goal-ring');
  DOM.goalPercent = document.getElementById('editor-goal-percent');
  DOM.goalSummary = document.getElementById('editor-goal-summary');
}

export function initEditor(story, onSaveCallback) {
  cacheElements();
  currentStory = story;
  saveCallback = onSaveCallback;

  // Clear goal timer if running
  if (goalTimerInterval) {
    clearInterval(goalTimerInterval);
    goalTimerInterval = null;
  }

  // Set initial content
  DOM.title.value = story.title || '';
  DOM.body.innerHTML = story.content || '';
  
  // Setup tags
  renderTags();

  // Setup Event Listeners
  DOM.title.removeEventListener('input', queueAutosave);
  DOM.title.addEventListener('input', queueAutosave);
  
  DOM.body.removeEventListener('input', onContentChange);
  DOM.body.addEventListener('input', onContentChange);
  
  DOM.tagInput.removeEventListener('keydown', handleTagInput);
  DOM.tagInput.addEventListener('keydown', handleTagInput);

  // Restore active goal if story has one
  if (story.goal && !story.goal.completed) {
    restoreGoal(story.goal);
  } else {
    DOM.goalWidget.classList.add('hide');
    activeGoal = null;
  }

  updateStats();
  setAutosaveStatus('saved');
}

// Stats & Metrics Calculation
function updateStats() {
  const text = DOM.body.innerText || '';
  const charCount = text.length;
  
  // Regex splitting by whitespace to count words accurately
  const wordsArray = text.trim().split(/\s+/).filter(w => w.length > 0);
  const wordCount = wordsArray.length;
  
  // WPM average is 200 words
  const minutes = Math.max(1, Math.round(wordCount / 200));

  DOM.wordCount.textContent = `${wordCount} words`;
  DOM.charCount.textContent = `${charCount} characters`;
  DOM.readingTime.textContent = `${minutes} min read`;

  // Update session goal
  if (activeGoal) {
    updateGoalProgress(wordCount);
  }
}

function onContentChange() {
  updateStats();
  queueAutosave();
}

// Tags Management
function renderTags() {
  DOM.tagsList.innerHTML = '';
  currentStory.tags.forEach((tag, idx) => {
    const pill = document.createElement('div');
    pill.className = 'editor-tag-pill';
    pill.innerHTML = `
      <span>#${tag}</span>
      <button data-index="${idx}">&times;</button>
    `;
    pill.querySelector('button').addEventListener('click', () => {
      currentStory.tags.splice(idx, 1);
      renderTags();
      queueAutosave();
    });
    DOM.tagsList.appendChild(pill);
  });
}

function handleTagInput(e) {
  if (e.key === 'Enter') {
    e.preventDefault();
    const tag = DOM.tagInput.value.trim().toLowerCase().replace(/#/g, '');
    if (tag && !currentStory.tags.includes(tag)) {
      currentStory.tags.push(tag);
      renderTags();
      DOM.tagInput.value = '';
      queueAutosave();
    }
  }
}

// Debounced Autosave System
function queueAutosave() {
  setAutosaveStatus('saving');
  if (autosaveTimeout) clearTimeout(autosaveTimeout);
  autosaveTimeout = setTimeout(executeAutosave, 2500); // Save 2.5s after typing stops
}

async function executeAutosave() {
  if (!currentStory) return;

  const content = DOM.body.innerHTML;
  const plainText = DOM.body.innerText;
  
  // Get word count
  const wordsArray = plainText.trim().split(/\s+/).filter(w => w.length > 0);
  const wordCount = wordsArray.length;
  const readingTime = Math.max(1, Math.round(wordCount / 200));

  currentStory.title = DOM.title.value.trim() || 'Untitled Story';
  currentStory.content = content;
  currentStory.plainText = plainText;
  currentStory.wordCount = wordCount;
  currentStory.readingTime = readingTime;
  
  if (activeGoal) {
    currentStory.goal = { ...activeGoal };
  }

  try {
    const saved = await api.updateStory(currentStory.id, currentStory);
    currentStory.updatedAt = saved.updatedAt;
    setAutosaveStatus('saved');
    if (saveCallback) saveCallback(currentStory);
  } catch (error) {
    console.error('Autosave failed:', error);
    setAutosaveStatus('offline');
  }
}

function setAutosaveStatus(status) {
  DOM.autosaveBadge.className = 'autosave-badge ' + status;
  const badgeText = DOM.autosaveBadge.querySelector('.badge-text');
  
  if (status === 'saved') badgeText.textContent = 'Saved';
  else if (status === 'saving') badgeText.textContent = 'Saving...';
  else if (status === 'offline') badgeText.textContent = 'Offline (Auto-retrying)';
}

// Complete manual save and return
export async function closeAndSave() {
  if (autosaveTimeout) clearTimeout(autosaveTimeout);
  
  // Final save
  await executeAutosave();
  
  // Stop recording if active
  if (isRecording) {
    toggleSpeechRecognition();
  }

  // Clear goal timer
  if (goalTimerInterval) {
    clearInterval(goalTimerInterval);
    goalTimerInterval = null;
  }

  currentStory = null;
}

// --- Session Goal Logic ---
export function setWritingGoal(type, target) {
  const currentWords = getWordCount();
  initialWordsForGoal = currentWords;
  
  activeGoal = {
    type,
    target,
    progress: 0,
    completed: false
  };

  DOM.goalWidget.classList.remove('hide', 'completed');
  
  if (goalTimerInterval) clearInterval(goalTimerInterval);

  if (type === 'words') {
    updateGoalProgress(currentWords);
  } else {
    // Timer target
    goalSecondsElapsed = 0;
    DOM.goalSummary.textContent = `0/${target} mins`;
    updateGoalRingSVG(0);
    
    goalTimerInterval = setInterval(() => {
      goalSecondsElapsed++;
      const targetSecs = target * 60;
      const progress = Math.min(100, Math.round((goalSecondsElapsed / targetSecs) * 100));
      
      activeGoal.progress = progress;
      DOM.goalPercent.textContent = `${progress}%`;
      
      const minsElapsed = Math.floor(goalSecondsElapsed / 60);
      DOM.goalSummary.textContent = `${minsElapsed}/${target} mins`;
      updateGoalRingSVG(progress);

      if (goalSecondsElapsed >= targetSecs && !activeGoal.completed) {
        completeGoal();
      }
    }, 1000);
  }

  queueAutosave();
}

function restoreGoal(goal) {
  activeGoal = goal;
  DOM.goalWidget.classList.remove('hide');
  
  if (goal.completed) {
    DOM.goalWidget.classList.add('completed');
    DOM.goalPercent.textContent = '✓';
    updateGoalRingSVG(100);
    DOM.goalSummary.textContent = goal.type === 'words' ? `${goal.target} words reached!` : `${goal.target} mins reached!`;
  } else {
    if (goal.type === 'words') {
      const currentWords = getWordCount();
      initialWordsForGoal = Math.max(0, currentWords - (goal.progress * goal.target / 100));
      updateGoalProgress(currentWords);
    } else {
      // Restore time-based goal
      setWritingGoal('time', goal.target);
    }
  }
}

function updateGoalProgress(currentWords) {
  if (activeGoal.type !== 'words') return;

  const wordsWrittenSinceStart = Math.max(0, currentWords - initialWordsForGoal);
  const progressPercent = Math.min(100, Math.round((wordsWrittenSinceStart / activeGoal.target) * 100));
  
  activeGoal.progress = progressPercent;
  DOM.goalPercent.textContent = `${progressPercent}%`;
  DOM.goalSummary.textContent = `${wordsWrittenSinceStart}/${activeGoal.target} words`;
  
  updateGoalRingSVG(progressPercent);

  if (wordsWrittenSinceStart >= activeGoal.target && !activeGoal.completed) {
    completeGoal();
  }
}

function updateGoalRingSVG(percent) {
  // Radius = 12, circumference = 2 * PI * r = 75.4
  const circ = 75.4;
  const offset = circ - (percent / 100) * circ;
  DOM.goalRing.style.strokeDashoffset = offset;
}

function completeGoal() {
  activeGoal.completed = true;
  DOM.goalWidget.classList.add('completed');
  DOM.goalPercent.textContent = '✓';
  
  // Quick glow pulse notification animation on the widget
  DOM.goalWidget.style.animation = 'pulse-border 1s 3';
  setTimeout(() => DOM.goalWidget.style.animation = '', 3000);

  DOM.goalSummary.textContent = activeGoal.type === 'words' 
    ? `${activeGoal.target} words reached! 🎉` 
    : `${activeGoal.target} min timer finished! 🎉`;

  if (goalTimerInterval) {
    clearInterval(goalTimerInterval);
    goalTimerInterval = null;
  }
  
  // Sound confirmation: quick synthetically generated bell chime using Web Audio API
  playGoalChime();
  queueAutosave();
}

function playGoalChime() {
  try {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    const ctx = new AudioContextClass();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    
    osc.type = 'sine';
    // Chime notes: C5 (523.25Hz) then E5 (659.25Hz)
    osc.frequency.setValueAtTime(523.25, ctx.currentTime);
    osc.frequency.setValueAtTime(659.25, ctx.currentTime + 0.12);
    
    gain.gain.setValueAtTime(0.2, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.5);
    
    osc.connect(gain);
    gain.connect(ctx.destination);
    
    osc.start();
    osc.stop(ctx.currentTime + 0.6);
  } catch(e){}
}

export function cancelGoal() {
  if (goalTimerInterval) {
    clearInterval(goalTimerInterval);
    goalTimerInterval = null;
  }
  activeGoal = null;
  DOM.goalWidget.classList.add('hide');
  if (currentStory) {
    currentStory.goal = null;
    queueAutosave();
  }
}

function getWordCount() {
  const text = DOM.body.innerText || '';
  return text.trim().split(/\s+/).filter(w => w.length > 0).length;
}

// --- Voice Dictation (Speech-to-Text) ---
export function toggleSpeechRecognition() {
  const SpeechRecognitionClass = window.SpeechRecognition || window.webkitSpeechRecognition;
  
  if (!SpeechRecognitionClass) {
    alert("Speech recognition is not supported in this browser. Please use Google Chrome, Microsoft Edge, or Apple Safari.");
    return;
  }

  if (isRecording) {
    // Stop recording
    recognition.stop();
    isRecording = false;
    DOM.micBtn.classList.remove('recording');
    DOM.micBtn.title = "Start Voice Writing (Speech-to-Text)";
  } else {
    // Start recording
    if (!recognition) {
      recognition = new SpeechRecognitionClass();
      recognition.continuous = true;
      recognition.interimResults = false;
      recognition.lang = 'en-US';

      recognition.onresult = (event) => {
        const resultIndex = event.resultIndex;
        const transcript = event.results[resultIndex][0].transcript;
        
        // Insert at cursor
        insertTextAtCursor(transcript);
        onContentChange();
      };

      recognition.onerror = (event) => {
        console.error('Speech recognition error:', event.error);
        if (event.error === 'not-allowed') {
          alert('Microphone access denied. Please update browser permissions.');
          toggleSpeechRecognition();
        }
      };

      recognition.onend = () => {
        isRecording = false;
        DOM.micBtn.classList.remove('recording');
        DOM.micBtn.title = "Start Voice Writing (Speech-to-Text)";
      };
    }

    try {
      recognition.start();
      isRecording = true;
      DOM.micBtn.classList.add('recording');
      DOM.micBtn.title = "Stop Voice Writing (Mic Active)";
    } catch (error) {
      console.error(error);
    }
  }
}

function insertTextAtCursor(text) {
  DOM.body.focus();
  
  // Clean padding
  const formattedText = text.startsWith(' ') ? text : ' ' + text;

  // Insert standard text command or selection API
  if (window.getSelection) {
    const sel = window.getSelection();
    if (sel.getRangeAt && sel.rangeCount) {
      const range = sel.getRangeAt(0);
      range.deleteContents();
      const textNode = document.createTextNode(formattedText);
      range.insertNode(textNode);
      
      // Shift cursor after inserted text
      range.setStartAfter(textNode);
      range.setEndAfter(textNode);
      sel.removeAllRanges();
      sel.addRange(range);
    }
  } else {
    DOM.body.innerHTML += formattedText;
  }
}

// --- Creative Prompts Service ---
export function rollPrompt(genre) {
  let promptBank = [];
  if (genre === 'random' || !genre) {
    // Combine all prompts
    Object.keys(PROMPTS).forEach(k => {
      promptBank = promptBank.concat(PROMPTS[k]);
    });
  } else {
    promptBank = PROMPTS[genre] || [];
  }

  if (promptBank.length === 0) return '';
  const idx = Math.floor(Math.random() * promptBank.length);
  return promptBank[idx];
}

export function activatePromptInEditor(promptText) {
  DOM.promptBanner.classList.remove('hide');
  DOM.promptText.textContent = promptText;
  
  // Set listener to dismiss banner
  document.getElementById('close-prompt-banner-btn').onclick = () => {
    DOM.promptBanner.classList.add('hide');
  };
}

export function getStoryTags() {
  return currentStory ? currentStory.tags : [];
}
