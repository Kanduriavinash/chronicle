const API_BASE = window.location.origin + '/api';

export async function fetchStories() {
  const response = await fetch(`${API_BASE}/stories`);
  if (!response.ok) throw new Error('Failed to fetch stories');
  return response.json();
}

export async function fetchStory(id) {
  const response = await fetch(`${API_BASE}/stories/${id}`);
  if (!response.ok) throw new Error('Failed to fetch story');
  return response.json();
}

export async function createStory(storyData) {
  const response = await fetch(`${API_BASE}/stories`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(storyData)
  });
  if (!response.ok) throw new Error('Failed to create story');
  return response.json();
}

export async function updateStory(id, storyData) {
  const response = await fetch(`${API_BASE}/stories/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(storyData)
  });
  if (!response.ok) throw new Error('Failed to update story');
  return response.json();
}

export async function deleteStory(id) {
  const response = await fetch(`${API_BASE}/stories/${id}`, {
    method: 'DELETE'
  });
  if (!response.ok) throw new Error('Failed to delete story');
  return response.json();
}

export async function importBackup(backupData) {
  const response = await fetch(`${API_BASE}/backup/import`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(backupData)
  });
  if (!response.ok) throw new Error('Failed to import backup');
  return response.json();
}

// Check network status by pinging stories endpoint
export async function checkConnection() {
  try {
    // Timeout of 2 seconds
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 2000);
    
    const response = await fetch(`${API_BASE}/stories`, { 
      method: 'GET',
      signal: controller.signal
    });
    
    clearTimeout(timeoutId);
    return response.ok;
  } catch (error) {
    return false;
  }
}
