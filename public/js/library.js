// Library & Timeline Controller
// Groups stories by dates, handles search/tags, and implements e-reader reading mode.

import * as api from './api.js';

let storiesList = [];
let activeFilterTag = 'all';
let searchQuery = '';

// Reader Scroll State
let autoScrollInterval = null;
let isAutoScrolling = false;
let readerFontSizeLevel = 3; // 1 to 5

const DOM = {
  timeline: null,
  search: null,
  tagContainer: null,
  emptyState: null,
  
  // Reader elements
  readerView: null,
  readerTitle: null,
  readerBody: null,
  readerDate: null,
  readerWords: null,
  readerTime: null,
  readerTags: null,
  readerScroller: null,
  readerScrollBtn: null,
  readerScrollBtnText: null,
  readerScrollSpeed: null
};

function cacheElements() {
  DOM.timeline = document.getElementById('story-timeline-container');
  DOM.search = document.getElementById('library-search');
  DOM.tagContainer = document.getElementById('tag-filters-container');
  DOM.emptyState = document.getElementById('timeline-empty-state');
  
  DOM.readerView = document.getElementById('view-reader');
  DOM.readerTitle = document.getElementById('reader-title');
  DOM.readerBody = document.getElementById('reader-body');
  DOM.readerDate = document.getElementById('reader-date');
  DOM.readerWords = document.getElementById('reader-wordcount');
  DOM.readerTime = document.getElementById('reader-readtime');
  DOM.readerTags = document.getElementById('reader-tags-container');
  DOM.readerScroller = document.getElementById('reader-scroller');
  DOM.readerScrollBtn = document.getElementById('reader-scroll-btn');
  DOM.readerScrollBtnText = document.getElementById('scroll-btn-text');
  DOM.readerScrollSpeed = document.getElementById('reader-scroll-speed');
}

export function initLibrary(stories, onEditCallback, onDeleteCallback) {
  cacheElements();
  storiesList = stories;

  // Render elements
  renderTags();
  renderTimeline(onEditCallback, onDeleteCallback);

  // Setup Search Listeners
  DOM.search.removeEventListener('input', handleSearch);
  DOM.search.addEventListener('input', (e) => handleSearch(e, onEditCallback, onDeleteCallback));

  // Initialize Reader Controls
  setupReaderControls();
}

// Date categorizer: maps stories to Today, Yesterday, This Week, Last Week, etc.
function categorizeDate(dateString) {
  const date = new Date(dateString);
  const now = new Date();
  
  // Midnight boundaries
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  
  const yesterdayStart = new Date(todayStart);
  yesterdayStart.setDate(yesterdayStart.getDate() - 1);
  
  const sevenDaysAgoStart = new Date(todayStart);
  sevenDaysAgoStart.setDate(sevenDaysAgoStart.getDate() - 7);
  
  const fourteenDaysAgoStart = new Date(todayStart);
  fourteenDaysAgoStart.setDate(fourteenDaysAgoStart.getDate() - 14);
  
  const thirtyDaysAgoStart = new Date(todayStart);
  thirtyDaysAgoStart.setDate(thirtyDaysAgoStart.getDate() - 30);
  
  const storyDay = new Date(date.getFullYear(), date.getMonth(), date.getDate());

  if (storyDay.getTime() === todayStart.getTime()) {
    return 'Today';
  } else if (storyDay.getTime() === yesterdayStart.getTime()) {
    return 'Yesterday';
  } else if (storyDay > sevenDaysAgoStart) {
    return 'This Week';
  } else if (storyDay > fourteenDaysAgoStart) {
    return 'Last Week';
  } else if (storyDay > thirtyDaysAgoStart) {
    return 'This Month';
  } else {
    return 'Older';
  }
}

// Format date nicely for human reading
function formatHumanDate(dateString) {
  const d = new Date(dateString);
  return d.toLocaleDateString(undefined, { 
    year: 'numeric', 
    month: 'long', 
    day: 'numeric', 
    hour: '2-digit', 
    minute: '2-digit' 
  });
}

// Filter and Render Timeline
function renderTimeline(onEditCallback, onDeleteCallback) {
  // Filter stories
  let filtered = storiesList;

  if (activeFilterTag !== 'all') {
    filtered = filtered.filter(s => s.tags && s.tags.includes(activeFilterTag));
  }

  if (searchQuery) {
    const q = searchQuery.toLowerCase();
    filtered = filtered.filter(s => 
      s.title.toLowerCase().includes(q) || 
      (s.plainText && s.plainText.toLowerCase().includes(q)) ||
      (s.tags && s.tags.some(t => t.toLowerCase().includes(q)))
    );
  }

  // Clear timeline (keep empty state hidden by default)
  DOM.timeline.querySelectorAll('.timeline-group').forEach(el => el.remove());
  DOM.emptyState.classList.add('hide');

  if (filtered.length === 0) {
    DOM.emptyState.classList.remove('hide');
    return;
  }

  // Group by category
  const groups = {
    'Today': [],
    'Yesterday': [],
    'This Week': [],
    'Last Week': [],
    'This Month': [],
    'Older': []
  };

  filtered.forEach(story => {
    const category = categorizeDate(story.createdAt);
    groups[category].push(story);
  });

  // Render groups in order of closeness
  const groupOrder = ['Today', 'Yesterday', 'This Week', 'Last Week', 'This Month', 'Older'];
  
  groupOrder.forEach(groupName => {
    const storiesInGroup = groups[groupName];
    if (storiesInGroup.length === 0) return;

    // Create Group Container
    const groupElement = document.createElement('div');
    groupElement.className = 'timeline-group';
    groupElement.innerHTML = `
      <div class="timeline-group-header">${groupName}</div>
      <div class="timeline-grid"></div>
    `;

    const grid = groupElement.querySelector('.timeline-grid');

    // Add Story Cards
    storiesInGroup.forEach(story => {
      const card = document.createElement('div');
      card.className = 'story-card';
      
      const snippet = story.plainText 
        ? story.plainText.substring(0, 160) + (story.plainText.length > 160 ? '...' : '')
        : 'Empty draft.';

      const tagsHTML = story.tags.map(t => `<span class="story-card-tag">#${t}</span>`).join('');
      
      card.innerHTML = `
        <div class="story-card-header">
          <h4 class="story-card-title">${escapeHTML(story.title)}</h4>
          <div class="story-actions-dropdown">
            <button class="story-menu-btn" title="Story options">
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="1"></circle><circle cx="12" cy="5" r="1"></circle><circle cx="12" cy="19" r="1"></circle></svg>
            </button>
            <div class="card-menu-panel">
              <button class="card-menu-item edit-item">Edit</button>
              <button class="card-menu-item read-item">Read Mode</button>
              <button class="card-menu-item delete-item">Delete</button>
            </div>
          </div>
        </div>
        <p class="story-card-snippet">${escapeHTML(snippet)}</p>
        <div class="story-card-tags">${tagsHTML}</div>
        <div class="story-card-footer">
          <div class="story-card-meta">
            <span>${story.wordCount} words</span>
            <span class="meta-dot"></span>
            <span>${story.readingTime} min read</span>
          </div>
          <span class="story-card-date">${formatHumanDate(story.createdAt).split(' at')[0]}</span>
        </div>
      `;

      // Setup click on card body (opens editor)
      card.addEventListener('click', (e) => {
        // Prevent opening editor if they click dropdown menu or buttons
        if (e.target.closest('.story-actions-dropdown') || e.target.closest('.card-menu-panel')) return;
        onEditCallback(story.id);
      });

      // Dropdown toggle
      const menuBtn = card.querySelector('.story-menu-btn');
      const menuPanel = card.querySelector('.card-menu-panel');
      
      menuBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        // Close all other panels first
        document.querySelectorAll('.card-menu-panel').forEach(p => {
          if (p !== menuPanel) p.classList.remove('show');
        });
        menuPanel.classList.toggle('show');
      });

      // Bind actions
      card.querySelector('.edit-item').addEventListener('click', (e) => {
        e.stopPropagation();
        menuPanel.classList.remove('show');
        onEditCallback(story.id);
      });

      card.querySelector('.read-item').addEventListener('click', (e) => {
        e.stopPropagation();
        menuPanel.classList.remove('show');
        openReadingMode(story);
      });

      card.querySelector('.delete-item').addEventListener('click', async (e) => {
        e.stopPropagation();
        menuPanel.classList.remove('show');
        if (confirm(`Are you sure you want to delete "${story.title}"? This cannot be undone.`)) {
          try {
            await api.deleteStory(story.id);
            onDeleteCallback(); // Reload library database
          } catch (error) {
            alert('Could not delete story. Server might be offline.');
          }
        }
      });

      grid.appendChild(card);
    });

    DOM.timeline.appendChild(groupElement);
  });

  // Close menus on clicking elsewhere
  document.addEventListener('click', () => {
    document.querySelectorAll('.card-menu-panel').forEach(p => p.classList.remove('show'));
  });
}

function handleSearch(e, onEdit, onDelete) {
  searchQuery = e.target.value;
  renderTimeline(onEdit, onDelete);
}

// Generate tags from story list dynamically
function renderTags() {
  // Collect tags
  const tagsSet = new Set();
  storiesList.forEach(s => {
    if (s.tags) s.tags.forEach(t => tagsSet.add(t));
  });

  // Keep first pill (All)
  DOM.tagContainer.innerHTML = `<button class="tag-filter-pill ${activeFilterTag === 'all' ? 'active' : ''}" data-tag="all">All</button>`;

  tagsSet.forEach(tag => {
    const btn = document.createElement('button');
    btn.className = `tag-filter-pill ${activeFilterTag === tag ? 'active' : ''}`;
    btn.dataset.tag = tag;
    btn.textContent = `#${tag}`;
    DOM.tagContainer.appendChild(btn);
  });

  // Bind clicks
  DOM.tagContainer.querySelectorAll('.tag-filter-pill').forEach(btn => {
    btn.addEventListener('click', () => {
      DOM.tagContainer.querySelectorAll('.tag-filter-pill').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      activeFilterTag = btn.dataset.tag;
      
      // Recall renderTimeline
      const currentActiveMenu = document.querySelector('.nav-item.active');
      const view = currentActiveMenu ? currentActiveMenu.dataset.view : 'library';
      if (view === 'library') {
        // We will just invoke a click/trigger re-rendering
        const event = new CustomEvent('tagFilterChanged');
        window.dispatchEvent(event);
      }
    });
  });
}

export function refreshTagsAndTimeline(stories, onEdit, onDelete) {
  storiesList = stories;
  renderTags();
  renderTimeline(onEdit, onDelete);
}

// --- Immersive Reading Mode ---
export function openReadingMode(story) {
  DOM.readerView.classList.add('active');
  
  DOM.readerTitle.textContent = story.title;
  DOM.readerDate.textContent = formatHumanDate(story.createdAt).split(' at')[0];
  DOM.readerWords.textContent = `${story.wordCount} words`;
  DOM.readerTime.textContent = `${story.readingTime} min read`;
  
  // Tags
  DOM.readerTags.innerHTML = story.tags.map(t => `<span class="reader-tag">#${t}</span>`).join('');
  
  // Format body paragraphs cleanly (double spacing, indentations)
  // Ensure we display H1, H2, blockquotes cleanly
  DOM.readerBody.innerHTML = story.content || '<p>No content in this story.</p>';
  
  // Apply initial font size level class
  applyFontSize();

  // Scroll to top
  DOM.readerScroller.scrollTop = 0;
  
  // Reset auto scroll
  stopReaderScroll();
}

function setupReaderControls() {
  // Exit Reader
  document.getElementById('reader-close-btn').addEventListener('click', () => {
    stopReaderScroll();
    DOM.readerView.classList.remove('active');
  });

  // Font adjustments
  document.getElementById('reader-font-dec-btn').onclick = () => {
    if (readerFontSizeLevel > 1) {
      readerFontSizeLevel--;
      applyFontSize();
    }
  };

  document.getElementById('reader-font-inc-btn').onclick = () => {
    if (readerFontSizeLevel < 5) {
      readerFontSizeLevel++;
      applyFontSize();
    }
  };

  // Auto Scroll Toggle
  DOM.readerScrollBtn.onclick = () => {
    if (isAutoScrolling) {
      stopReaderScroll();
    } else {
      startReaderScroll();
    }
  };

  // Auto Scroll Speed
  DOM.readerScrollSpeed.onchange = () => {
    if (isAutoScrolling) {
      // Restart with new speed
      startReaderScroll();
    }
  };

  // If user scrolls manually, stop auto-scroller
  DOM.readerScroller.addEventListener('wheel', () => {
    if (isAutoScrolling) stopReaderScroll();
  }, { passive: true });

  DOM.readerScroller.addEventListener('touchmove', () => {
    if (isAutoScrolling) stopReaderScroll();
  }, { passive: true });
}

function applyFontSize() {
  DOM.readerView.className = 'content-view-reader active reader-size-' + readerFontSizeLevel;
}

function startReaderScroll() {
  isAutoScrolling = true;
  DOM.readerScrollBtn.classList.add('scrolling');
  DOM.readerScrollBtnText.textContent = "Pause Scroll";

  const speed = parseInt(DOM.readerScrollSpeed.value);

  // Clear previous
  if (autoScrollInterval) clearInterval(autoScrollInterval);

  // Smooth incremental scrolling
  autoScrollInterval = setInterval(() => {
    DOM.readerScroller.scrollTop += speed;
    
    // Check if reached bottom
    const maxScroll = DOM.readerScroller.scrollHeight - DOM.readerScroller.clientHeight;
    if (DOM.readerScroller.scrollTop >= maxScroll - 2) {
      stopReaderScroll();
    }
  }, 40);
}

function stopReaderScroll() {
  isAutoScrolling = false;
  DOM.readerScrollBtn.classList.remove('scrolling');
  DOM.readerScrollBtnText.textContent = "Auto Scroll";
  
  if (autoScrollInterval) {
    clearInterval(autoScrollInterval);
    autoScrollInterval = null;
  }
}

// Helpers
function escapeHTML(str) {
  if (!str) return '';
  return str.replace(/[&<>'"]/g, 
    tag => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      "'": '&#39;',
      '"': '&quot;'
    }[tag] || tag)
  );
}
