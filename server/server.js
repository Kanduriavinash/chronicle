const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const os = require('os');

const app = express();
const PORT = process.env.PORT || 3000;
const DB_PATH = path.join(__dirname, 'db.json');
const PUBLIC_DIR = path.join(__dirname, '../public');

// Middleware
app.use(cors());
app.use(express.json({ limit: '10mb' })); // Support larger story sizes
app.use(express.static(PUBLIC_DIR));

// Helper: Read JSON database
function readDB() {
  try {
    if (!fs.existsSync(DB_PATH)) {
      const initialDB = { stories: [] };
      fs.writeFileSync(DB_PATH, JSON.stringify(initialDB, null, 2), 'utf8');
      return initialDB;
    }
    const data = fs.readFileSync(DB_PATH, 'utf8');
    return JSON.parse(data || '{"stories":[]}');
  } catch (error) {
    console.error('Error reading database file:', error);
    return { stories: [] };
  }
}

// Helper: Write JSON database
function writeDB(data) {
  try {
    fs.writeFileSync(DB_PATH, JSON.stringify(data, null, 2), 'utf8');
    return true;
  } catch (error) {
    console.error('Error writing database file:', error);
    return false;
  }
}

// Helper: Get local network IP addresses
function getLocalIPs() {
  const interfaces = os.networkInterfaces();
  const addresses = [];
  for (const name in interfaces) {
    for (const net of interfaces[name]) {
      // IPv4 and not internal (localhost)
      if (net.family === 'IPv4' && !net.internal) {
        addresses.push(net.address);
      }
    }
  }
  return addresses;
}

// --- API Endpoints ---

// Get all stories
app.get('/api/stories', (req, res) => {
  const db = readDB();
  // Sort stories by date descending (newest first)
  const sortedStories = db.stories.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  res.json(sortedStories);
});

// Get a single story
app.get('/api/stories/:id', (req, res) => {
  const db = readDB();
  const story = db.stories.find(s => s.id === req.params.id);
  if (!story) {
    return res.status(404).json({ error: 'Story not found' });
  }
  res.json(story);
});

// Create a new story
app.post('/api/stories', (req, res) => {
  const { title, content, plainText, tags, wordCount, readingTime, goal, createdAt } = req.body;
  
  if (!title) {
    return res.status(400).json({ error: 'Title is required' });
  }

  const db = readDB();
  const timestamp = createdAt || new Date().toISOString();
  
  const newStory = {
    id: 'story_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9),
    title,
    content: content || '',
    plainText: plainText || '',
    tags: tags || [],
    wordCount: wordCount || 0,
    readingTime: readingTime || 0,
    goal: goal || null,
    createdAt: timestamp,
    updatedAt: timestamp
  };

  db.stories.push(newStory);
  if (writeDB(db)) {
    res.status(201).json(newStory);
  } else {
    res.status(500).json({ error: 'Could not save story to database' });
  }
});

// Update an existing story
app.put('/api/stories/:id', (req, res) => {
  const { title, content, plainText, tags, wordCount, readingTime, goal, createdAt } = req.body;
  const db = readDB();
  const index = db.stories.findIndex(s => s.id === req.params.id);

  if (index === -1) {
    return res.status(404).json({ error: 'Story not found' });
  }

  // Update fields
  const updatedStory = {
    ...db.stories[index],
    title: title !== undefined ? title : db.stories[index].title,
    content: content !== undefined ? content : db.stories[index].content,
    plainText: plainText !== undefined ? plainText : db.stories[index].plainText,
    tags: tags !== undefined ? tags : db.stories[index].tags,
    wordCount: wordCount !== undefined ? wordCount : db.stories[index].wordCount,
    readingTime: readingTime !== undefined ? readingTime : db.stories[index].readingTime,
    goal: goal !== undefined ? goal : db.stories[index].goal,
    // Allow manually overriding createdAt for mock data, otherwise preserve
    createdAt: createdAt || db.stories[index].createdAt,
    updatedAt: new Date().toISOString()
  };

  db.stories[index] = updatedStory;
  if (writeDB(db)) {
    res.json(updatedStory);
  } else {
    res.status(500).json({ error: 'Could not save story changes' });
  }
});

// Delete a story
app.delete('/api/stories/:id', (req, res) => {
  const db = readDB();
  const filteredStories = db.stories.filter(s => s.id !== req.params.id);

  if (filteredStories.length === db.stories.length) {
    return res.status(404).json({ error: 'Story not found' });
  }

  db.stories = filteredStories;
  if (writeDB(db)) {
    res.json({ success: true, message: 'Story deleted successfully' });
  } else {
    res.status(500).json({ error: 'Could not delete story' });
  }
});

// Import entire database backup
app.post('/api/backup/import', (req, res) => {
  const { stories } = req.body;
  if (!Array.isArray(stories)) {
    return res.status(400).json({ error: 'Invalid backup structure. Must contain "stories" array.' });
  }

  const db = { stories };
  if (writeDB(db)) {
    res.json({ success: true, count: stories.length });
  } else {
    res.status(500).json({ error: 'Failed to import backup' });
  }
});

// Start the server
app.listen(PORT, () => {
  console.log('==================================================');
  console.log(`🚀 Chronicle Server is running on port ${PORT}`);
  console.log(`👉 Access on this machine: http://localhost:${PORT}`);
  
  const localIPs = getLocalIPs();
  if (localIPs.length > 0) {
    console.log('\n📱 Access on other devices on your Wi-Fi network:');
    localIPs.forEach(ip => {
      console.log(`   http://${ip}:${PORT}`);
    });
  } else {
    console.log('\n⚠️ No local network interfaces found. Connect to Wi-Fi to share.');
  }
  console.log('==================================================');
});
