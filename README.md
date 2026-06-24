# BigQuery Release Notes Explorer

A premium, interactive web application built with **Python Flask** and vanilla **HTML, JS, and CSS** that fetches, parses, caches, and explores BigQuery Release Notes from the official Google Cloud Atom feed.

---

## 🌟 Key Features

* **Real-time Atom Feed Sync**: Crawls live release feed notes directly from Google Cloud.
* **Smart HTML Parser**: Splits and normalizes compound release notes into specific color-coded badges (`Feature`, `Announcement`, `Change`, `Breaking`, `Issue`).
* **High-Performance Caching**: Employs an in-memory cache system with a 1-hour expiration time to decrease external load times and respect rate-limiting.
* **Instant Filtering & Search**: Client-side query search and category triggers respond instantaneously.
* **Local Bookmarks**: Pin specific release updates to inspect later, synchronized automatically using `LocalStorage`.
* **Responsive Dark/Light Themes**: Supports dual themes utilizing HSL variable sheets, preventing repaint lag.
* **JSON Exporter**: Save filtered notes directly to your machine as a formatted JSON document.
* **Direct Documentation Anchors**: Generates copy-paste markdown snippets linking directly to specific Google Cloud anchor segments.

---

## 📂 Project Structure

```text
bq-releases-notes/
├── app.py                  # Flask Application Server (XML/HTML parsing, in-memory caching)
├── templates/
│   └── index.html          # Semantic HTML5 Layout & vector SVGs
├── static/
│   ├── css/
│   │   └── style.css       # Layouts, Light/Dark configurations, animations, timeline
│   └── js/
│       └── app.js          # Local state manager, storage sync, clipboard actions, downloads
├── venv/                   # Python Virtual Environment (ignored in git)
├── .gitignore              # standard ignore configurations
└── README.md               # Setup & Documentation
```

---

## 🛠️ Installation & Setup

Ensure you have **Python 3.8 or higher** installed.

### 1. Clone the repository
```bash
git clone https://github.com/gibranscr/gibsa-event-talks-app.git
cd gibsa-event-talks-app
```

### 2. Configure a virtual environment
```bash
# Windows
py -m venv venv
.\venv\Scripts\activate

# macOS / Linux
python3 -m venv venv
source venv/bin/activate
```

### 3. Install dependencies
```bash
pip install Flask requests beautifulsoup4
```

---

## 🚀 Running the Server

Start the local Flask development server:
```bash
python app.py
```

Open your browser and navigate to:
```text
http://127.0.0.1:5000
```

---

## 🔌 API Endpoints

* **`GET /`** - Serves the frontend single-page dashboard.
* **`GET /api/releases`** - Returns parsed, structured JSON payload of all release notes. Supports `?force=true` query parameter to bypass cache.
* **`POST /api/releases/refresh`** - Triggers a fresh XML crawl from Google Cloud, refreshes the local cache, and returns the updated notes list.
