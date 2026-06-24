// ==========================================================================
// STATE MANAGEMENT & LOCAL STORAGE
// ==========================================================================
let allReleases = [];
let parsedStats = {};
let feedMetadata = {};

let currentFilter = 'All'; // 'All', 'Feature', 'Announcement', 'Change', 'Breaking', 'Issue'
let searchQuery = '';
let showBookmarkedOnly = false;
let bookmarkedIds = JSON.parse(localStorage.getItem('bq_bookmarks')) || [];

// ==========================================================================
// ELEMENT DOM REFERENCES
// ==========================================================================
const elements = {
    timeline: document.getElementById('release-timeline'),
    searchInput: document.getElementById('search-input'),
    clearSearchBtn: document.getElementById('clear-search-btn'),
    refreshBtn: document.getElementById('refresh-btn'),
    themeToggle: document.getElementById('theme-toggle'),
    bookmarkFilterBtn: document.getElementById('bookmark-filter-btn'),
    bookmarkCount: document.getElementById('bookmark-count'),
    exportJsonBtn: document.getElementById('export-json-btn'),
    exportCsvBtn: document.getElementById('export-csv-btn'),
    activeFiltersList: document.getElementById('active-filters-list'),
    emptyState: document.getElementById('empty-state'),
    resetFiltersBtn: document.getElementById('reset-filters-btn'),
    syncInfo: document.getElementById('sync-info'),
    toast: document.getElementById('toast'),
    toastMessage: document.getElementById('toast-message'),
    
    // Stat Cards
    statAll: document.getElementById('stat-all'),
    statFeature: document.getElementById('stat-feature'),
    statAnnouncement: document.getElementById('stat-announcement'),
    statChange: document.getElementById('stat-change'),
    statBreaking: document.getElementById('stat-breaking'),
    
    // Stat Values
    valAll: document.getElementById('stat-val-all'),
    valFeature: document.getElementById('stat-val-feature'),
    valAnnouncement: document.getElementById('stat-val-announcement'),
    valChange: document.getElementById('stat-val-change'),
    valBreaking: document.getElementById('stat-val-breaking'),
    resultsStatus: document.getElementById('results-status'),
    filteredCount: document.getElementById('filtered-count'),
    totalCount: document.getElementById('total-count'),
};

// ==========================================================================
// INITIALIZATION & EVENT LISTENERS
// ==========================================================================
document.addEventListener('DOMContentLoaded', () => {
    // 1. Theme initialization
    initTheme();
    
    // 2. Fetch initial release notes
    fetchReleases();
    
    // 3. Register Event Listeners
    elements.refreshBtn.addEventListener('click', () => fetchReleases(true));
    elements.themeToggle.addEventListener('click', toggleTheme);
    elements.bookmarkFilterBtn.addEventListener('click', toggleBookmarkFilter);
    elements.searchInput.addEventListener('input', handleSearchInput);
    elements.clearSearchBtn.addEventListener('click', clearSearch);
    elements.resetFiltersBtn.addEventListener('click', resetAllFilters);
    elements.exportJsonBtn.addEventListener('click', exportFilteredData);
    elements.exportCsvBtn.addEventListener('click', exportFilteredCSV);
    
    // Set up click listeners for stats cards to act as filters
    document.querySelectorAll('.stat-card').forEach(card => {
        card.addEventListener('click', () => {
            const filterType = card.getAttribute('data-type');
            setFilter(filterType);
        });
    });
    
    // Update initial bookmark UI count
    updateBookmarkCountUI();
});

// ==========================================================================
// API INTERACTION (FETCH & REFRESH)
// ==========================================================================
async function fetchReleases(forceRefresh = false) {
    // Show spinner and skeleton
    const refreshIcon = elements.refreshBtn.querySelector('.refresh-icon');
    refreshIcon.classList.add('spin');
    elements.refreshBtn.disabled = true;
    
    // Render skeleton loading
    renderSkeleton();
    
    try {
        const url = forceRefresh ? '/api/releases/refresh' : '/api/releases';
        const method = forceRefresh ? 'POST' : 'GET';
        
        const response = await fetch(url, { method });
        const result = await response.json();
        
        if (result.status === 'success') {
            allReleases = result.data.releases;
            parsedStats = result.data.stats;
            feedMetadata = result.data.metadata;
            
            // Update stats & metadata UI
            updateStatsUI();
            updateMetadataUI(result.source);
            
            // Render actual content
            renderReleases();
            
            if (forceRefresh) {
                showToast("Latest releases fetched from feed!");
            }
        } else {
            console.error("API Error:", result.message);
            showErrorState(result.message);
        }
    } catch (error) {
        console.error("Fetch Exception:", error);
        showErrorState("Unable to connect to Flask server. Please ensure the backend is running.");
    } finally {
        // Hide spinner
        refreshIcon.classList.remove('spin');
        elements.refreshBtn.disabled = false;
    }
}

// ==========================================================================
// RENDER LOGIC
// ==========================================================================
function renderSkeleton() {
    elements.timeline.innerHTML = `
        <div class="skeleton-timeline">
            <div class="skeleton-date-node"></div>
            <div class="skeleton-card"></div>
            <div class="skeleton-card"></div>
            <div class="skeleton-date-node"></div>
            <div class="skeleton-card"></div>
        </div>
    `;
    elements.emptyState.style.display = 'none';
}

function renderReleases() {
    elements.timeline.innerHTML = '';
    
    let totalRenderedUpdates = 0;
    const totalAvailableUpdates = allReleases.reduce((sum, entry) => sum + entry.updates.length, 0);
    
    // Loop through each day/entry
    allReleases.forEach(entry => {
        // Filter updates within this entry
        const filteredUpdates = entry.updates.filter((update, index) => {
            const updateUniqueId = getUniqueUpdateId(entry.id, index);
            
            // 1. Bookmark Filter
            if (showBookmarkedOnly && !bookmarkedIds.includes(updateUniqueId)) {
                return false;
            }
            
            // 2. Category Filter
            if (currentFilter !== 'All') {
                if (currentFilter === 'Breaking') {
                    // Combine 'Breaking' and 'Issue' under the Breaking/Alert stat card or filter them
                    if (update.type !== 'Breaking' && update.type !== 'Issue') return false;
                } else if (update.type !== currentFilter) {
                    return false;
                }
            }
            
            // 3. Search Filter (checks category title and HTML content)
            if (searchQuery) {
                const searchLower = searchQuery.toLowerCase();
                const contentText = stripHtml(update.html).toLowerCase();
                const typeText = update.type.toLowerCase();
                const originalTypeText = (update.original_type || '').toLowerCase();
                
                if (!contentText.includes(searchLower) && 
                    !typeText.includes(searchLower) && 
                    !originalTypeText.includes(searchLower)) {
                    return false;
                }
            }
            
            return true;
        });
        
        // Only render the day group if there are matching updates
        if (filteredUpdates.length > 0) {
            totalRenderedUpdates += filteredUpdates.length;
            
            // Create day group element
            const dayGroup = document.createElement('div');
            dayGroup.className = 'timeline-day-group';
            
            // Create sticky date header
            const dateHeader = document.createElement('div');
            dateHeader.className = 'timeline-date-header';
            
            // Extract anchor hash for Google docs
            // E.g., tag:google.com,2016:bigquery-release-notes#June_23_2026 -> June_23_2026
            const hashParts = entry.id.split('#');
            const dateHash = hashParts.length > 1 ? hashParts[1] : '';
            const officialLink = `https://cloud.google.com/bigquery/docs/release-notes#${dateHash}`;
            
            dateHeader.innerHTML = `
                <div class="timeline-date-dot"></div>
                <div class="timeline-date-badge">${entry.date}</div>
            `;
            dayGroup.appendChild(dateHeader);
            
            // Create cards container
            const cardsContainer = document.createElement('div');
            cardsContainer.className = 'timeline-cards';
            
            filteredUpdates.forEach((update, idx) => {
                // Find actual index in the original entry.updates list
                const originalIndex = entry.updates.indexOf(update);
                const uniqueId = getUniqueUpdateId(entry.id, originalIndex);
                const isBookmarked = bookmarkedIds.includes(uniqueId);
                
                const card = document.createElement('div');
                card.className = `release-card category-${update.type.toLowerCase()}`;
                
                // Highlight search keywords safely
                const highlightedHTML = highlightHTML(update.html, searchQuery);
                
                // Construct details snippet for copying
                const rawTextContent = stripHtml(update.html);
                const copySnippet = `BigQuery Release Note - ${entry.date} [${update.type}]:\n${rawTextContent}\n\nRead more: ${officialLink}`;
                
                card.innerHTML = `
                    <div class="release-card-header">
                        <div class="card-badge-wrapper">
                            <span class="card-badge">${update.original_type || update.type}</span>
                        </div>
                        <button class="btn-bookmark ${isBookmarked ? 'bookmarked' : ''}" 
                                data-id="${uniqueId}" 
                                title="${isBookmarked ? 'Remove Bookmark' : 'Add Bookmark'}"
                                aria-label="${isBookmarked ? 'Remove Bookmark' : 'Add Bookmark'}">
                            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                                <path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z"></path>
                            </svg>
                        </button>
                    </div>
                    <div class="release-card-body-wrapper collapsed-candidate">
                        <div class="release-card-body">
                            ${highlightedHTML}
                        </div>
                    </div>
                    <div class="release-card-actions">
                        <span class="card-action-link copy-btn" data-clipboard-text="${encodeURIComponent(copySnippet)}" title="Copy text to clipboard">
                            <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                                <rect width="14" height="14" x="8" y="8" rx="2" ry="2"></rect>
                                <path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"></path>
                            </svg>
                            <span>Copy to Clipboard</span>
                        </span>
                        <a href="${officialLink}" target="_blank" rel="noopener noreferrer" class="card-action-link" title="Open official Google Cloud Release Notes page">
                            <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                                <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path>
                                <polyline points="15 3 21 3 21 9"></polyline>
                                <line x1="10" y1="14" x2="21" y2="3"></line>
                            </svg>
                            <span>View Source</span>
                        </a>
                    </div>
                `;
                
                // Add copy event listener
                card.querySelector('.copy-btn').addEventListener('click', (e) => {
                    const text = decodeURIComponent(e.currentTarget.getAttribute('data-clipboard-text'));
                    copyTextToClipboard(text);
                });
                
                // Add bookmark event listener
                card.querySelector('.btn-bookmark').addEventListener('click', (e) => {
                    const btn = e.currentTarget;
                    const id = btn.getAttribute('data-id');
                    toggleBookmark(id, btn);
                });
                
                cardsContainer.appendChild(card);
            });
            
            dayGroup.appendChild(cardsContainer);
            elements.timeline.appendChild(dayGroup);
        }
    });
    
    // Update Results Count Status Header
    if (elements.resultsStatus) {
        elements.filteredCount.textContent = totalRenderedUpdates;
        elements.totalCount.textContent = totalAvailableUpdates;
        elements.resultsStatus.style.display = totalRenderedUpdates > 0 ? 'inline-flex' : 'none';
    }
    
    // Apply collapsibility to long cards
    elements.timeline.querySelectorAll('.collapsed-candidate').forEach(wrapper => {
        const body = wrapper.querySelector('.release-card-body');
        if (body.scrollHeight > 220) { // Height threshold in pixels
            wrapper.classList.add('collapsed');
            
            const card = wrapper.closest('.release-card');
            
            const toggleBtn = document.createElement('button');
            toggleBtn.className = 'card-expand-btn';
            toggleBtn.innerHTML = `
                <span>Show More</span>
                <svg class="chevron-icon" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                    <polyline points="6 9 12 15 18 9"></polyline>
                </svg>
            `;
            
            wrapper.after(toggleBtn);
            
            toggleBtn.addEventListener('click', () => {
                const isCollapsed = wrapper.classList.contains('collapsed');
                if (isCollapsed) {
                    wrapper.classList.remove('collapsed');
                    toggleBtn.querySelector('span').textContent = 'Show Less';
                    toggleBtn.querySelector('.chevron-icon').style.transform = 'rotate(180deg)';
                } else {
                    wrapper.classList.add('collapsed');
                    toggleBtn.querySelector('span').textContent = 'Show More';
                    toggleBtn.querySelector('.chevron-icon').style.transform = 'rotate(0deg)';
                    card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                }
            });
        }
    });
    
    // Handle Empty State
    if (totalRenderedUpdates === 0) {
        elements.emptyState.style.display = 'flex';
        elements.timeline.style.display = 'none';
    } else {
        elements.emptyState.style.display = 'none';
        elements.timeline.style.display = 'block';
    }
}

function showErrorState(errMsg) {
    elements.timeline.innerHTML = `
        <div class="empty-state" style="max-width: 650px; border-color: var(--color-breaking);">
            <div class="empty-icon" style="color: var(--color-breaking);">
                <svg viewBox="0 0 24 24" width="64" height="64" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
                    <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"></path>
                    <line x1="12" y1="9" x2="12" y2="13"></line>
                    <line x1="12" y1="17" x2="12.01" y2="17"></line>
                </svg>
            </div>
            <h3>Failed to Fetch Release Notes</h3>
            <p>${errMsg}</p>
            <button onclick="fetchReleases(true)" class="btn btn-primary">Try Again</button>
        </div>
    `;
    elements.emptyState.style.display = 'none';
}

// ==========================================================================
// STATS & CONTROL UI STATE
// ==========================================================================
function updateStatsUI() {
    if (!parsedStats) return;
    
    // Sum all categories for total releases
    // Wait, the stats object returns counts of updates, not days.
    const totalUpdates = Object.values(parsedStats).reduce((a, b) => a + b, 0);
    
    elements.valAll.textContent = totalUpdates;
    elements.valFeature.textContent = parsedStats["Feature"] || 0;
    elements.valAnnouncement.textContent = parsedStats["Announcement"] || 0;
    elements.valChange.textContent = parsedStats["Change"] || 0;
    
    // Breaking stat card combines "Breaking" and "Issue" for simplified display
    const breakingCount = (parsedStats["Breaking"] || 0) + (parsedStats["Issue"] || 0);
    elements.valBreaking.textContent = breakingCount;
}

function updateMetadataUI(source) {
    if (!feedMetadata) return;
    
    const formattedTime = feedMetadata.fetched_at;
    const sourceLabel = source === 'cache' ? 'Cached' : source.startsWith('fallback') ? 'Local Fallback' : 'Live Feed';
    
    elements.syncInfo.innerHTML = `Synced: <strong>${feedMetadata.updated || 'Recent'}</strong> (${sourceLabel} &bull; Refreshed: ${formattedTime.split(' ')[1]})`;
}

function updateBookmarkCountUI() {
    elements.bookmarkCount.textContent = bookmarkedIds.length;
    
    if (showBookmarkedOnly) {
        elements.bookmarkFilterBtn.classList.add('active');
    } else {
        elements.bookmarkFilterBtn.classList.remove('active');
    }
}

// ==========================================================================
// SEARCH, FILTERING, & CONTROLS HANDLERS
// ==========================================================================
function handleSearchInput(e) {
    searchQuery = e.target.value;
    
    if (searchQuery.trim().length > 0) {
        elements.clearSearchBtn.style.display = 'flex';
    } else {
        elements.clearSearchBtn.style.display = 'none';
    }
    
    renderReleases();
    updateFilterPillUI();
}

function clearSearch() {
    elements.searchInput.value = '';
    searchQuery = '';
    elements.clearSearchBtn.style.display = 'none';
    renderReleases();
    updateFilterPillUI();
}

function setFilter(type) {
    currentFilter = type;
    
    // Toggle active state on stat cards
    document.querySelectorAll('.stat-card').forEach(card => {
        if (card.getAttribute('data-type') === type) {
            card.classList.add('active-filter');
        } else {
            card.classList.remove('active-filter');
        }
    });
    
    renderReleases();
    updateFilterPillUI();
}

function toggleBookmarkFilter() {
    showBookmarkedOnly = !showBookmarkedOnly;
    updateBookmarkCountUI();
    renderReleases();
    updateFilterPillUI();
}

function resetAllFilters() {
    currentFilter = 'All';
    searchQuery = '';
    showBookmarkedOnly = false;
    
    elements.searchInput.value = '';
    elements.clearSearchBtn.style.display = 'none';
    
    setFilter('All');
    updateBookmarkCountUI();
    renderReleases();
    updateFilterPillUI();
}

function updateFilterPillUI() {
    elements.activeFiltersList.innerHTML = '';
    
    // 1. Category Pill
    if (currentFilter !== 'All') {
        createFilterPill(`Category: ${currentFilter}`, () => setFilter('All'));
    }
    
    // 2. Search query Pill
    if (searchQuery) {
        let displaySearch = searchQuery;
        if (displaySearch.length > 15) displaySearch = displaySearch.substring(0, 15) + '...';
        createFilterPill(`Search: "${displaySearch}"`, () => clearSearch());
    }
    
    // 3. Bookmarks Pill
    if (showBookmarkedOnly) {
        createFilterPill('Bookmarked Only', () => toggleBookmarkFilter());
    }
}

function createFilterPill(text, onRemove) {
    const pill = document.createElement('div');
    pill.className = 'filter-pill';
    pill.innerHTML = `
        <span>${text}</span>
        <span class="filter-pill-remove">
            <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                <path d="M18 6 6 18M6 6l12 12"></path>
            </svg>
        </span>
    `;
    pill.addEventListener('click', onRemove);
    elements.activeFiltersList.appendChild(pill);
}

// ==========================================================================
// BOOKMARK ACTIONS (LOCAL STORAGE)
// ==========================================================================
function getUniqueUpdateId(entryId, index) {
    // Generate a unique ID for a specific release note segment
    // entryId format: tag:google.com,2016:bigquery-release-notes#June_23_2026
    // Clean it up to be shorter
    const dateAnchor = entryId.split('#')[1] || 'date';
    return `${dateAnchor}_${index}`;
}

function toggleBookmark(id, buttonEl) {
    const index = bookmarkedIds.indexOf(id);
    let added = false;
    
    if (index === -1) {
        bookmarkedIds.push(id);
        buttonEl.classList.add('bookmarked');
        buttonEl.setAttribute('title', 'Remove Bookmark');
        buttonEl.setAttribute('aria-label', 'Remove Bookmark');
        added = true;
    } else {
        bookmarkedIds.splice(index, 1);
        buttonEl.classList.remove('bookmarked');
        buttonEl.setAttribute('title', 'Add Bookmark');
        buttonEl.setAttribute('aria-label', 'Add Bookmark');
    }
    
    localStorage.setItem('bq_bookmarks', JSON.stringify(bookmarkedIds));
    updateBookmarkCountUI();
    
    // Animation bump effect
    buttonEl.classList.add('animate-bump');
    setTimeout(() => buttonEl.classList.remove('animate-bump'), 400);
    
    showToast(added ? "Added to bookmarks!" : "Removed from bookmarks");
    
    // If we are currently in bookmark view, re-render to hide removed items
    if (showBookmarkedOnly) {
        renderReleases();
    }
}

// ==========================================================================
// THEME HANDLING (DARK & LIGHT MODE)
// ==========================================================================
function initTheme() {
    const savedTheme = localStorage.getItem('bq_theme');
    
    if (savedTheme === 'light') {
        document.body.classList.remove('dark-theme');
        document.body.classList.add('light-theme');
    } else {
        document.body.classList.remove('light-theme');
        document.body.classList.add('dark-theme');
    }
}

function toggleTheme() {
    if (document.body.classList.contains('dark-theme')) {
        document.body.classList.remove('dark-theme');
        document.body.classList.add('light-theme');
        localStorage.setItem('bq_theme', 'light');
        showToast("Switched to Light Mode");
    } else {
        document.body.classList.remove('light-theme');
        document.body.classList.add('dark-theme');
        localStorage.setItem('bq_theme', 'dark');
        showToast("Switched to Dark Mode");
    }
}

// ==========================================================================
// EXPORTING DATA & HELPER UTILITIES
// ==========================================================================
function exportFilteredData() {
    // Generate filtered data equivalent to current display view
    const exportData = [];
    
    allReleases.forEach(entry => {
        const filteredUpdates = entry.updates.filter((update, index) => {
            const updateUniqueId = getUniqueUpdateId(entry.id, index);
            
            if (showBookmarkedOnly && !bookmarkedIds.includes(updateUniqueId)) return false;
            if (currentFilter !== 'All') {
                if (currentFilter === 'Breaking') {
                    if (update.type !== 'Breaking' && update.type !== 'Issue') return false;
                } else if (update.type !== currentFilter) {
                    return false;
                }
            }
            if (searchQuery) {
                const searchLower = searchQuery.toLowerCase();
                const contentText = stripHtml(update.html).toLowerCase();
                if (!contentText.includes(searchLower) && !update.type.toLowerCase().includes(searchLower)) return false;
            }
            return true;
        });
        
        if (filteredUpdates.length > 0) {
            exportData.push({
                date: entry.date,
                id: entry.id,
                updates: filteredUpdates.map(u => ({
                    category: u.original_type || u.type,
                    type: u.type,
                    html_content: u.html,
                    text_content: stripHtml(u.html)
                }))
            });
        }
    });
    
    if (exportData.length === 0) {
        showToast("No release notes found to export.");
        return;
    }
    
    // Convert to JSON and download
    const jsonString = JSON.stringify(exportData, null, 2);
    const blob = new Blob([jsonString], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    
    const downloadAnchor = document.createElement('a');
    downloadAnchor.href = url;
    
    // Customize filename with date
    const dateStr = new Date().toISOString().split('T')[0];
    downloadAnchor.download = `bigquery_releases_filtered_${dateStr}.json`;
    
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    document.body.removeChild(downloadAnchor);
    URL.revokeObjectURL(url);
    
    showToast("Exported filtered releases as JSON!");
}

function exportFilteredCSV() {
    // Generate filtered data equivalent to current display view
    const exportData = [];
    
    allReleases.forEach(entry => {
        const filteredUpdates = entry.updates.filter((update, index) => {
            const updateUniqueId = getUniqueUpdateId(entry.id, index);
            
            if (showBookmarkedOnly && !bookmarkedIds.includes(updateUniqueId)) return false;
            if (currentFilter !== 'All') {
                if (currentFilter === 'Breaking') {
                    if (update.type !== 'Breaking' && update.type !== 'Issue') return false;
                } else if (update.type !== currentFilter) {
                    return false;
                }
            }
            if (searchQuery) {
                const searchLower = searchQuery.toLowerCase();
                const contentText = stripHtml(update.html).toLowerCase();
                if (!contentText.includes(searchLower) && !update.type.toLowerCase().includes(searchLower)) return false;
            }
            return true;
        });
        
        filteredUpdates.forEach(update => {
            const hashParts = entry.id.split('#');
            const dateHash = hashParts.length > 1 ? hashParts[1] : '';
            const officialLink = `https://cloud.google.com/bigquery/docs/release-notes#${dateHash}`;
            
            exportData.push({
                date: entry.date,
                category: update.original_type || update.type,
                type: update.type,
                content: stripHtml(update.html).trim(),
                link: officialLink
            });
        });
    });
    
    if (exportData.length === 0) {
        showToast("No release notes found to export.");
        return;
    }
    
    // Build CSV Content
    const headers = ["Date", "Category", "Type", "Content", "Source Link"];
    
    const escapeCSV = (val) => {
        if (val === null || val === undefined) return '';
        let str = String(val);
        str = str.replace(/"/g, '""');
        if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
            return `"${str}"`;
        }
        return str;
    };
    
    const csvRows = [];
    csvRows.push(headers.map(escapeCSV).join(','));
    
    exportData.forEach(row => {
        const rowValues = [row.date, row.category, row.type, row.content, row.link];
        csvRows.push(rowValues.map(escapeCSV).join(','));
    });
    
    const csvString = csvRows.join('\n');
    const blob = new Blob([csvString], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    
    const downloadAnchor = document.createElement('a');
    downloadAnchor.href = url;
    
    const dateStr = new Date().toISOString().split('T')[0];
    downloadAnchor.download = `bigquery_releases_filtered_${dateStr}.csv`;
    
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    document.body.removeChild(downloadAnchor);
    URL.revokeObjectURL(url);
    
    showToast("Exported filtered releases as CSV!");
}

function copyTextToClipboard(text) {
    navigator.clipboard.writeText(text).then(() => {
        showToast("Release note copied to clipboard!");
    }).catch(err => {
        console.error("Clipboard copy failed:", err);
        showToast("Failed to copy. Clipboard permission denied.");
    });
}

function showToast(message) {
    elements.toastMessage.textContent = message;
    elements.toast.classList.add('show');
    
    // Clear existing timeout if click is fast
    if (elements.toastTimeout) {
        clearTimeout(elements.toastTimeout);
    }
    
    elements.toastTimeout = setTimeout(() => {
        elements.toast.classList.remove('show');
    }, 2800);
}

function stripHtml(html) {
    // Basic DOM-based HTML stripping
    const tempDiv = document.createElement('div');
    tempDiv.innerHTML = html;
    
    // Clean up code blocks spacing slightly
    tempDiv.querySelectorAll('code').forEach(code => {
        code.textContent = ` \`${code.textContent}\` `;
    });
    
    return tempDiv.textContent || tempDiv.innerText || "";
}

function highlightHTML(html, query) {
    if (!query || !query.trim()) return html;
    
    const temp = document.createElement('div');
    temp.innerHTML = html;
    
    // Escape special regex characters
    const safeQuery = query.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&');
    const regex = new RegExp(`(${safeQuery})`, 'gi');
    
    const walk = (node) => {
        if (node.nodeType === Node.TEXT_NODE) {
            const text = node.nodeValue;
            if (regex.test(text)) {
                const span = document.createElement('span');
                span.innerHTML = text.replace(regex, '<mark class="search-highlight">$1</mark>');
                node.parentNode.replaceChild(span, node);
            }
        } else {
            const children = Array.from(node.childNodes);
            children.forEach(walk);
        }
    };
    
    walk(temp);
    return temp.innerHTML;
}
