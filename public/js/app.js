// Chronicle Entry Coordinator
// Manages routing, menus, modals, file export/import, and connection state.

import * as api from './api.js';
import * as soundscapes from './soundscapes.js';
import * as editor from './editor.js';
import * as library from './library.js';
import * as dashboard from './dashboard.js';

let storiesList = [];
let isServerOnline = false;

// UI View Elements mapping
const Views = {
  library: document.getElementById('view-library'),
  editor: document.getElementById('view-editor'),
  dashboard: document.getElementById('view-dashboard'),
  about: document.getElementById('view-about')
};

// Initialize App
window.addEventListener('DOMContentLoaded', async () => {
  initTheme();
  setupRouting();
  setupMobileDrawer();
  setupModals();
  setupSoundscapesUI();
  setupGoalsUI();
  setupPromptsUI();
  setupBackupUI();
  
  // Initial load
  await checkNetworkAndLoadData();
  
  // Start connection monitor interval
  setInterval(monitorConnection, 8000);

  // Bind new story buttons
  document.getElementById('sidebar-new-story-btn').addEventListener('click', createNewStoryDraft);
  document.getElementById('new-story-btn').addEventListener('click', createNewStoryDraft);
  document.getElementById('empty-state-write-btn').addEventListener('click', createNewStoryDraft);
  document.getElementById('mobile-new-story').addEventListener('click', createNewStoryDraft);

  // Listen for tag filter changes from library
  window.addEventListener('tagFilterChanged', () => {
    library.refreshTagsAndTimeline(storiesList, openStoryInEditor, reloadStoriesData);
  });
});

// Load stories and synchronize views
async function checkNetworkAndLoadData() {
  const isOnline = await api.checkConnection();
  updateConnectionBadge(isOnline);
  
  if (isOnline) {
    try {
      storiesList = await api.fetchStories();
      isServerOnline = true;
    } catch (e) {
      console.error(e);
      isServerOnline = false;
    }
  } else {
    storiesList = [];
    isServerOnline = false;
  }
  
  // Start views
  library.initLibrary(storiesList, openStoryInEditor, reloadStoriesData);
  dashboard.initDashboard(storiesList);
}

// Reload helper
async function reloadStoriesData() {
  try {
    storiesList = await api.fetchStories();
    library.refreshTagsAndTimeline(storiesList, openStoryInEditor, reloadStoriesData);
    dashboard.initDashboard(storiesList);
  } catch (error) {
    console.error('Failed to reload stories:', error);
  }
}

// Monitor connection status
async function monitorConnection() {
  const online = await api.checkConnection();
  updateConnectionBadge(online);
  
  // If we transition from offline to online, reload data
  if (online && !isServerOnline) {
    console.log('Reconnected to server! Refreshing...');
    await reloadStoriesData();
  }
  isServerOnline = online;
}

function updateConnectionBadge(online) {
  const dot = document.getElementById('status-dot');
  const txt = document.getElementById('status-text');
  
  if (online) {
    dot.className = 'status-dot online';
    txt.textContent = 'Server Connected';
  } else {
    dot.className = 'status-dot offline';
    txt.textContent = 'Server Offline';
  }
}

// Single Page View Routing
function setupRouting() {
  document.querySelectorAll('.nav-item[data-view]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const targetView = btn.dataset.view;
      
      // If we are exiting editor, save draft
      if (Views.editor.classList.contains('active')) {
        await editor.closeAndSave();
        await reloadStoriesData();
      }

      // Update sidebar active highlights
      document.querySelectorAll('.nav-item').forEach(b => b.classList.remove('active'));
      
      // Handle mobile drawer close
      document.getElementById('app-sidebar').classList.remove('show');

      // Show/Hide views
      Object.keys(Views).forEach(viewName => {
        if (viewName === targetView) {
          Views[viewName].classList.add('active');
          
          // If we switch to dashboard, recalculate stats
          if (viewName === 'dashboard') {
            dashboard.initDashboard(storiesList);
          } else if (viewName === 'library') {
            library.refreshTagsAndTimeline(storiesList, openStoryInEditor, reloadStoriesData);
          }
          
          // Highlight correct sidebar button
          const sidebarBtn = document.querySelector(`.nav-item[data-view="${viewName}"]`);
          if (sidebarBtn) sidebarBtn.classList.add('active');
        } else {
          Views[viewName].classList.remove('active');
        }
      });
    });
  });

  // Editor Back button
  document.getElementById('editor-back-btn').addEventListener('click', async () => {
    await editor.closeAndSave();
    await reloadStoriesData();
    switchView('library');
  });

  // Editor Save & Close button
  document.getElementById('editor-done-btn').addEventListener('click', async () => {
    await editor.closeAndSave();
    await reloadStoriesData();
    switchView('library');
  });
  
  // Editor Read Mode button
  document.getElementById('editor-read-btn').addEventListener('click', () => {
    // Collect editor current state
    const plainText = document.getElementById('editor-body').innerText;
    const wordCount = plainText.trim().split(/\s+/).filter(w => w.length > 0).length;
    const readingTime = Math.max(1, Math.round(wordCount / 200));

    const tempStory = {
      title: document.getElementById('editor-title').value.trim() || 'Untitled Story',
      content: document.getElementById('editor-body').innerHTML,
      wordCount,
      readingTime,
      tags: editor.getStoryTags(),
      createdAt: new Date().toISOString()
    };
    
    library.openReadingMode(tempStory);
  });
}

function switchView(targetView) {
  Object.keys(Views).forEach(viewName => {
    if (viewName === targetView) {
      Views[viewName].classList.add('active');
    } else {
      Views[viewName].classList.remove('active');
    }
  });

  document.querySelectorAll('.nav-item').forEach(b => b.classList.remove('active'));
  const btn = document.querySelector(`.nav-item[data-view="${targetView}"]`);
  if (btn) btn.classList.add('active');
}

// Open existing story in editor
async function openStoryInEditor(storyId) {
  try {
    const story = await api.fetchStory(storyId);
    switchView('editor');
    editor.initEditor(story, (updatedStory) => {
      // Find in local array and update
      const idx = storiesList.findIndex(s => s.id === updatedStory.id);
      if (idx !== -1) storiesList[idx] = updatedStory;
    });
  } catch (error) {
    alert('Failed to load story from server.');
  }
}

// Create new blank story
async function createNewStoryDraft() {
  if (!isServerOnline) {
    alert('Server is offline. You cannot create new stories right now.');
    return;
  }
  
  try {
    const newStory = await api.createStory({
      title: '',
      content: '',
      tags: []
    });
    
    storiesList.unshift(newStory); // Add to local memory list
    switchView('editor');
    editor.initEditor(newStory, (updatedStory) => {
      const idx = storiesList.findIndex(s => s.id === updatedStory.id);
      if (idx !== -1) storiesList[idx] = updatedStory;
    });
  } catch (error) {
    alert('Could not create story. Server error.');
  }
}

// Sidebar Drawer (Mobile)
function setupMobileDrawer() {
  const drawer = document.getElementById('app-sidebar');
  const toggle = document.getElementById('mobile-menu-toggle');
  
  toggle.addEventListener('click', (e) => {
    e.stopPropagation();
    drawer.classList.toggle('show');
  });

  // Close on clicking content
  document.querySelector('.app-content').addEventListener('click', () => {
    drawer.classList.remove('show');
  });
}

// Theme Manager
function initTheme() {
  const theme = localStorage.getItem('chronicle-theme') || 'dark';
  document.documentElement.setAttribute('data-theme', theme);

  document.getElementById('theme-toggle-btn').addEventListener('click', () => {
    const current = document.documentElement.getAttribute('data-theme');
    const next = current === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    localStorage.setItem('chronicle-theme', next);
  });
}

// --- Modals Global Handlers ---
function setupModals() {
  // Bind close buttons of all overlays
  document.querySelectorAll('.modal-overlay').forEach(overlay => {
    const closeBtn = overlay.querySelector('.modal-close-btn');
    const closeAction = overlay.querySelector('.modal-close-action');
    
    const closeHandler = () => {
      overlay.classList.remove('active');
    };

    if (closeBtn) closeBtn.addEventListener('click', closeHandler);
    if (closeAction) closeAction.addEventListener('click', closeHandler);
  });
}

function openModal(id) {
  document.getElementById(id).classList.add('active');
}

function closeModal(id) {
  document.getElementById(id).classList.remove('active');
}

// Soundscapes Modal
function setupSoundscapesUI() {
  document.getElementById('soundscape-trigger-btn').addEventListener('click', () => {
    openModal('modal-soundscape');
  });

  // Master Volume slider
  document.getElementById('master-volume').addEventListener('input', (e) => {
    soundscapes.setMasterVolume(e.target.value);
  });

  // Sound Buttons Toggles
  document.querySelectorAll('.btn-play-sound').forEach(btn => {
    const soundName = btn.dataset.sound;
    const volumeSlider = document.getElementById(`vol-${soundName}`);

    btn.addEventListener('click', () => {
      const isPlaying = soundscapes.toggleSound(soundName);
      if (isPlaying) {
        btn.classList.add('playing');
        btn.textContent = 'Pause';
      } else {
        btn.classList.remove('playing');
        btn.textContent = 'Play';
      }
    });

    // Volume sliders
    volumeSlider.addEventListener('input', (e) => {
      soundscapes.setVolume(soundName, e.target.value);
    });
  });
}

// Goals Modal
function setupGoalsUI() {
  const modal = document.getElementById('modal-goals');
  
  document.getElementById('goals-trigger-btn').addEventListener('click', () => {
    openModal('modal-goals');
  });

  // Tab switching
  const tabs = modal.querySelectorAll('.goal-tab');
  const contents = modal.querySelectorAll('.goal-tab-content');

  tabs.forEach(tab => {
    tab.addEventListener('click', () => {
      tabs.forEach(t => t.classList.remove('active'));
      contents.forEach(c => c.classList.remove('active'));

      tab.classList.add('active');
      document.getElementById(`goal-content-${tab.dataset.type}`).classList.add('active');
    });
  });

  // Presets select handlers
  modal.querySelectorAll('.goal-tab-content').forEach(content => {
    const input = content.querySelector('.form-input');
    content.querySelectorAll('.btn-preset').forEach(preset => {
      preset.addEventListener('click', () => {
        content.querySelectorAll('.btn-preset').forEach(p => p.classList.remove('active'));
        preset.classList.add('active');
        input.value = preset.dataset.val;
      });
    });
  });

  // Set Active Goal Button
  document.getElementById('set-goal-btn').addEventListener('click', () => {
    const activeTab = modal.querySelector('.goal-tab.active').dataset.type;
    let target = 0;
    
    if (activeTab === 'words') {
      target = parseInt(document.getElementById('goal-word-input').value) || 300;
      editor.setWritingGoal('words', target);
    } else {
      target = parseInt(document.getElementById('goal-time-input').value) || 15;
      editor.setWritingGoal('time', target);
    }
    
    closeModal('modal-goals');
  });

  // Cancel goal button in editor footer
  document.getElementById('cancel-goal-btn').addEventListener('click', () => {
    if (confirm('Cancel your writing goal for this session?')) {
      editor.cancelGoal();
    }
  });
}

// Prompts Modal
function setupPromptsUI() {
  const modal = document.getElementById('modal-prompts');
  const genreSelect = document.getElementById('prompt-genre-select');
  const rollBtn = document.getElementById('roll-prompt-btn');
  const display = document.getElementById('prompt-modal-display');
  const useBtn = document.getElementById('use-prompt-btn');
  
  let currentRolledPrompt = '';

  document.getElementById('prompts-trigger-btn').addEventListener('click', () => {
    openModal('modal-prompts');
  });

  rollBtn.addEventListener('click', () => {
    const genre = genreSelect.value;
    currentRolledPrompt = editor.rollPrompt(genre);
    display.textContent = currentRolledPrompt;
    useBtn.disabled = false;
  });

  useBtn.addEventListener('click', () => {
    if (currentRolledPrompt) {
      editor.activatePromptInEditor(currentRolledPrompt);
      closeModal('modal-prompts');
    }
  });
}

// Portability / Backup Modal
function setupBackupUI() {
  document.getElementById('backup-btn').addEventListener('click', () => {
    openModal('modal-backup');
    
    // Clear import fields
    document.getElementById('import-json-file').value = '';
    document.getElementById('import-filename-label').textContent = 'No file selected';
    document.getElementById('submit-import-btn').disabled = true;
  });

  // Export JSON Backup
  document.getElementById('export-json-btn').addEventListener('click', () => {
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify({ stories: storiesList }, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute("href", dataStr);
    downloadAnchor.setAttribute("download", `chronicle_backup_${Date.now()}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  });

  // Trigger file browser for Import
  const fileInput = document.getElementById('import-json-file');
  const triggerBtn = document.getElementById('trigger-import-btn');
  const filenameLabel = document.getElementById('import-filename-label');
  const submitBtn = document.getElementById('submit-import-btn');

  triggerBtn.addEventListener('click', () => {
    fileInput.click();
  });

  fileInput.addEventListener('change', () => {
    if (fileInput.files.length > 0) {
      const file = fileInput.files[0];
      filenameLabel.textContent = file.name;
      submitBtn.disabled = false;
    } else {
      filenameLabel.textContent = 'No file selected';
      submitBtn.disabled = true;
    }
  });

  // Submit and Overwrite DB
  submitBtn.addEventListener('click', async () => {
    if (fileInput.files.length === 0) return;
    
    const file = fileInput.files[0];
    const reader = new FileReader();
    
    reader.onload = async (e) => {
      try {
        const backupData = JSON.parse(e.target.result);
        if (!backupData.stories || !Array.isArray(backupData.stories)) {
          alert('Invalid backup file format. Must contain a "stories" list.');
          return;
        }

        const confirmMsg = `WARNING: This will delete your current ${storiesList.length} stories and replace them with ${backupData.stories.length} stories from the backup file. Proceed?`;
        
        if (confirm(confirmMsg)) {
          const result = await api.importBackup(backupData);
          alert(`Successfully restored ${result.count} stories from backup!`);
          closeModal('modal-backup');
          await checkNetworkAndLoadData();
        }
      } catch (err) {
        alert('Failed to parse backup JSON file: ' + err.message);
      }
    };

    reader.readAsText(file);
  });
}
