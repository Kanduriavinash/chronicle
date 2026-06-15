// Analytics Dashboard & Heatmap Controller
// Renders SVG writing frequency heatmap and computes streaks/tag charts.

let storiesList = [];

const DOM = {
  totalStories: null,
  totalWords: null,
  currentStreak: null,
  longestStreak: null,
  avgWords: null,
  activeDay: null,
  goalsCompleted: null,
  tagsChart: null,
  monthsRow: null,
  heatmapGrid: null
};

function cacheElements() {
  DOM.totalStories = document.getElementById('stat-total-stories');
  DOM.totalWords = document.getElementById('stat-total-words');
  DOM.currentStreak = document.getElementById('stat-current-streak');
  DOM.longestStreak = document.getElementById('stat-longest-streak');
  DOM.avgWords = document.getElementById('stat-avg-words');
  DOM.activeDay = document.getElementById('stat-active-day');
  DOM.goalsCompleted = document.getElementById('stat-goals-completed');
  DOM.tagsChart = document.getElementById('tags-chart-container');
  DOM.monthsRow = document.getElementById('heatmap-months-row');
  DOM.heatmapGrid = document.getElementById('heatmap-grid-svg-container');
}

export function initDashboard(stories) {
  cacheElements();
  storiesList = stories;

  calculateStats();
  renderHeatmap();
}

function calculateStats() {
  const totalCount = storiesList.length;
  DOM.totalStories.textContent = totalCount;

  if (totalCount === 0) {
    DOM.totalWords.textContent = '0';
    DOM.currentStreak.textContent = '0 days';
    DOM.longestStreak.textContent = '0 days';
    DOM.avgWords.textContent = '0';
    DOM.activeDay.textContent = '—';
    DOM.goalsCompleted.textContent = '0';
    DOM.tagsChart.innerHTML = '<div class="empty-stats-text">Write stories with tags to see your category breakdown.</div>';
    return;
  }

  // Calculate total words and averages
  let totalWords = 0;
  let totalCompletedGoals = 0;
  const wordCountMap = {}; // Date string YYYY-MM-DD -> word count
  const weekdayCountMap = { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 };
  const tagsMap = {};

  storiesList.forEach(story => {
    totalWords += story.wordCount || 0;
    
    if (story.goal && story.goal.completed) {
      totalCompletedGoals++;
    }

    // Date aggregation
    const d = new Date(story.createdAt);
    const dateKey = getISODateKey(d);
    wordCountMap[dateKey] = (wordCountMap[dateKey] || 0) + (story.wordCount || 0);

    // Weekday calculation
    const dayOfWeek = d.getDay(); // 0 is Sunday
    weekdayCountMap[dayOfWeek] += story.wordCount || 0;

    // Tags aggregation
    if (story.tags) {
      story.tags.forEach(tag => {
        tagsMap[tag] = (tagsMap[tag] || 0) + 1;
      });
    }
  });

  DOM.totalWords.textContent = formatNumber(totalWords);
  DOM.avgWords.textContent = formatNumber(Math.round(totalWords / totalCount));
  DOM.goalsCompleted.textContent = totalCompletedGoals;

  // Active Writing Day
  const weekdaysName = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  let maxWeekdayVal = -1;
  let bestDayIdx = -1;
  for (let i = 0; i < 7; i++) {
    if (weekdayCountMap[i] > maxWeekdayVal) {
      maxWeekdayVal = weekdayCountMap[i];
      bestDayIdx = i;
    }
  }
  DOM.activeDay.textContent = maxWeekdayVal > 0 ? weekdaysName[bestDayIdx] : '—';

  // Calculate Streaks
  const { current, longest } = calculateStreaks(wordCountMap);
  DOM.currentStreak.textContent = `${current} ${current === 1 ? 'day' : 'days'}`;
  DOM.longestStreak.textContent = `${longest} ${longest === 1 ? 'day' : 'days'}`;

  // Render Tags breakdown Chart
  renderTagsBreakdown(tagsMap);
}

// Streaks mathematical calculator
function calculateStreaks(wordCountMap) {
  // Get all unique date keys, sort them ascending
  const dates = Object.keys(wordCountMap).filter(key => wordCountMap[key] > 0).sort();
  
  if (dates.length === 0) return { current: 0, longest: 0 };

  let longest = 0;
  let current = 0;
  let tempStreak = 0;
  
  // Calculate longest streak
  for (let i = 0; i < dates.length; i++) {
    if (i === 0) {
      tempStreak = 1;
    } else {
      const prevDate = new Date(dates[i - 1]);
      const currDate = new Date(dates[i]);
      const diffTime = Math.abs(currDate - prevDate);
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
      
      if (diffDays === 1) {
        tempStreak++;
      } else if (diffDays > 1) {
        longest = Math.max(longest, tempStreak);
        tempStreak = 1;
      }
    }
  }
  longest = Math.max(longest, tempStreak);

  // Calculate current streak
  const todayKey = getISODateKey(new Date());
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const yesterdayKey = getISODateKey(yesterday);

  // Check if user has written today or yesterday to consider streak active
  const hasWrittenToday = wordCountMap[todayKey] > 0;
  const hasWrittenYesterday = wordCountMap[yesterdayKey] > 0;

  if (hasWrittenToday || hasWrittenYesterday) {
    let checkDate = hasWrittenToday ? new Date() : yesterday;
    let checkKey = getISODateKey(checkDate);
    
    while (wordCountMap[checkKey] > 0) {
      current++;
      checkDate.setDate(checkDate.getDate() - 1);
      checkKey = getISODateKey(checkDate);
    }
  } else {
    current = 0;
  }

  return { current, longest };
}

function renderTagsBreakdown(tagsMap) {
  const sortedTags = Object.keys(tagsMap).sort((a, b) => tagsMap[b] - tagsMap[a]);
  
  if (sortedTags.length === 0) {
    DOM.tagsChart.innerHTML = '<div class="empty-stats-text">Write stories with tags to see your category breakdown.</div>';
    return;
  }

  let totalTagUsage = 0;
  sortedTags.forEach(t => totalTagUsage += tagsMap[t]);

  DOM.tagsChart.innerHTML = '';
  
  // Render top 5 tags
  sortedTags.slice(0, 5).forEach(tag => {
    const count = tagsMap[tag];
    const pct = Math.round((count / totalTagUsage) * 100);
    
    const row = document.createElement('div');
    row.className = 'tag-chart-row';
    row.innerHTML = `
      <div class="tag-chart-info">
        <span class="tag-chart-name">#${tag}</span>
        <span class="tag-chart-count">${count} (${pct}%)</span>
      </div>
      <div class="tag-chart-bar-container">
        <div class="tag-chart-bar" style="width: ${pct}%"></div>
      </div>
    `;
    DOM.tagsChart.appendChild(row);
  });
}

// --- GitHub style Heatmap Renderer ---
function renderHeatmap() {
  DOM.heatmapGrid.innerHTML = '';
  DOM.monthsRow.innerHTML = '';

  const now = new Date();
  
  // Calculate grid dates: 365 days ago, snapped back to the starting Sunday of that week
  const daysToShow = 365;
  const startDate = new Date();
  startDate.setDate(startDate.getDate() - daysToShow);
  
  // Snap back to starting Sunday
  const startDayOfWeek = startDate.getDay();
  startDate.setDate(startDate.getDate() - startDayOfWeek);

  // Group stories written count by date
  const wordsByDate = {};
  storiesList.forEach(s => {
    const key = getISODateKey(new Date(s.createdAt));
    wordsByDate[key] = (wordsByDate[key] || 0) + (s.wordCount || 0);
  });

  // Collect weeks and generate SVG elements
  const weeks = [];
  let currentWeek = [];
  const currentDate = new Date(startDate);
  
  const endLimitDate = new Date(now);
  // Ensure we represent a full grid
  endLimitDate.setDate(endLimitDate.getDate() + (6 - endLimitDate.getDay()));

  const monthLabels = []; // { name: string, weekIdx: number }
  let lastMonthName = '';
  let weekIndex = 0;

  while (currentDate <= endLimitDate) {
    const dateKey = getISODateKey(currentDate);
    const words = wordsByDate[dateKey] || 0;
    
    // Level scaling: 0 (empty), 1 (1-200 words), 2 (200-500 words), 3 (500-1000 words), 4 (1000+ words)
    let level = 0;
    if (words > 0 && words <= 200) level = 1;
    else if (words > 200 && words <= 500) level = 2;
    else if (words > 500 && words <= 1000) level = 3;
    else if (words > 1000) level = 4;

    currentWeek.push({
      date: new Date(currentDate),
      words,
      level
    });

    // If Saturday (end of week column), push week and reset
    if (currentDate.getDay() === 6) {
      weeks.push(currentWeek);
      
      // Calculate month name label placement
      const midWeekDate = currentWeek[3] ? currentWeek[3].date : currentWeek[0].date;
      const monthName = midWeekDate.toLocaleString('default', { month: 'short' });
      if (monthName !== lastMonthName) {
        monthLabels.push({ name: monthName, weekIdx: weekIndex });
        lastMonthName = monthName;
      }

      currentWeek = [];
      weekIndex++;
    }

    currentDate.setDate(currentDate.getDate() + 1);
  }

  // Draw Heatmap Month labels
  // Build grid cols count (which matches weeks length)
  DOM.monthsRow.style.gridTemplateColumns = `repeat(${weeks.length}, 1fr)`;
  
  // Fill empty spans
  for (let i = 0; i < weeks.length; i++) {
    const span = document.createElement('span');
    const label = monthLabels.find(l => l.weekIdx === i);
    if (label) {
      span.textContent = label.name;
    }
    DOM.monthsRow.appendChild(span);
  }

  // SVG parameters
  const boxSize = 10;
  const gap = 3;
  const svgWidth = weeks.length * (boxSize + gap);
  const svgHeight = 7 * (boxSize + gap);

  // Generate SVG elements
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('width', '100%');
  svg.setAttribute('height', '98');
  svg.setAttribute('viewBox', `0 0 ${svgWidth} ${svgHeight}`);
  
  // Draw grid rectangles
  weeks.forEach((week, wIdx) => {
    week.forEach(day => {
      const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      
      const x = wIdx * (boxSize + gap);
      const y = day.date.getDay() * (boxSize + gap);
      
      rect.setAttribute('x', x);
      rect.setAttribute('y', y);
      rect.setAttribute('width', boxSize);
      rect.setAttribute('height', boxSize);
      rect.setAttribute('rx', 2); // Rounded corner
      rect.setAttribute('class', `level-${day.level}`);
      
      // Dynamic monochrome styling
      if (day.level === 0) {
        rect.style.fill = 'var(--border-color)';
        rect.style.opacity = '1.0';
      } else {
        rect.style.fill = 'var(--text-primary)';
        const opacities = { 1: 0.2, 2: 0.45, 3: 0.75, 4: 1.0 };
        rect.style.opacity = opacities[day.level];
      }
      
      rect.style.transition = 'all 0.15s ease';

      // Tooltip child element (standard SVG title tag)
      const title = document.createElementNS('http://www.w3.org/2000/svg', 'title');
      const dateText = day.date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
      title.textContent = `${day.words} words written on ${dateText}`;
      rect.appendChild(title);

      // Mouse interactive visual tweaks
      rect.addEventListener('mouseenter', () => {
        rect.style.opacity = '0.7';
      });
      rect.addEventListener('mouseleave', () => {
        rect.style.opacity = '1.0';
      });

      svg.appendChild(rect);
    });
  });

  DOM.heatmapGrid.appendChild(svg);
}

// Helpers
function getISODateKey(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatNumber(num) {
  return num.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}
