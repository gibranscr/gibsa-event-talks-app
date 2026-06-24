import os
import time
import requests
import xml.etree.ElementTree as ET
from flask import Flask, jsonify, render_template, request
from bs4 import BeautifulSoup
from datetime import datetime

app = Flask(__name__)

# Feed URL for BigQuery Release Notes
FEED_URL = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"

# In-memory cache
feed_cache = {
    "data": None,
    "last_fetched": 0,
    "expires_at": 0
}

# Cache duration: 1 hour (3600 seconds)
CACHE_DURATION = 3600

def parse_iso_date(date_str):
    """Parse ISO date string from XML to a readable string or datetime object."""
    try:
        # Date string example: "2026-06-23T00:00:00-07:00"
        # We want to display it as "June 23, 2026" or similar
        # For timezone offset, python's fromisoformat works in modern versions
        dt = datetime.fromisoformat(date_str)
        return dt.strftime("%B %d, %Y")
    except Exception:
        return date_str

def parse_release_feed(xml_content):
    """Parse XML content of the BigQuery Release Notes Atom feed."""
    try:
        root = ET.fromstring(xml_content)
    except ET.ParseError as e:
        raise ValueError(f"Failed to parse XML: {e}")
        
    ns = {'atom': 'http://www.w3.org/2005/Atom'}
    
    # Extract feed metadata
    feed_title = root.find('atom:title', ns)
    feed_title = feed_title.text if feed_title is not None else "BigQuery Release Notes"
    
    feed_updated_elem = root.find('atom:updated', ns)
    feed_updated = feed_updated_elem.text if feed_updated_elem is not None else ""
    formatted_feed_updated = parse_iso_date(feed_updated) if feed_updated else ""
    
    entries = root.findall('.//atom:entry', ns)
    
    parsed_releases = []
    stats = {
        "Feature": 0,
        "Announcement": 0,
        "Change": 0,
        "Breaking": 0,
        "Issue": 0,
        "Other": 0
    }
    
    for entry in entries:
        title_elem = entry.find('atom:title', ns)
        title = title_elem.text if title_elem is not None else "Release Note"
        
        id_elem = entry.find('atom:id', ns)
        entry_id = id_elem.text if id_elem is not None else ""
        
        updated_elem = entry.find('atom:updated', ns)
        updated_raw = updated_elem.text if updated_elem is not None else ""
        formatted_date = parse_iso_date(updated_raw)
        
        content_elem = entry.find('atom:content', ns)
        html_content = content_elem.text if content_elem is not None else ""
        
        # Parse content HTML to extract individual updates split by <h3> tags
        updates = []
        if html_content:
            soup = BeautifulSoup(html_content, 'html.parser')
            h3_elements = soup.find_all('h3')
            
            if not h3_elements:
                # Fallback if no h3 categories are found
                updates.append({
                    "type": "Other",
                    "html": str(soup)
                })
                stats["Other"] += 1
            else:
                for h3 in h3_elements:
                    category = h3.get_text().strip()
                    # Standardize category labels
                    norm_category = "Other"
                    if "feature" in category.lower():
                        norm_category = "Feature"
                    elif "announcement" in category.lower():
                        norm_category = "Announcement"
                    elif "change" in category.lower():
                        norm_category = "Change"
                    elif "breaking" in category.lower():
                        norm_category = "Breaking"
                    elif "issue" in category.lower() or "fix" in category.lower() or "bug" in category.lower():
                        norm_category = "Issue"
                    
                    # Accumulate stats
                    stats[norm_category] += 1
                    
                    # Get subsequent elements until the next h3
                    sibling = h3.next_sibling
                    content_parts = []
                    while sibling and sibling.name != 'h3':
                        content_parts.append(str(sibling))
                        sibling = sibling.next_sibling
                    
                    updates.append({
                        "type": norm_category,
                        "original_type": category,
                        "html": ''.join(content_parts).strip()
                    })
        
        parsed_releases.append({
            "id": entry_id,
            "title": title,
            "date": formatted_date,
            "updated_raw": updated_raw,
            "updates": updates
        })
        
    return {
        "metadata": {
            "title": feed_title,
            "updated_raw": feed_updated,
            "updated": formatted_feed_updated,
            "fetched_at": datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        },
        "releases": parsed_releases,
        "stats": stats
    }

def get_feed_data(force=False):
    """Retrieve feed data from cache or fetch from URL if expired/forced."""
    current_time = time.time()
    
    if not force and feed_cache["data"] and current_time < feed_cache["expires_at"]:
        return feed_cache["data"], "cache"
        
    try:
        # Fetch the feed
        response = requests.get(FEED_URL, timeout=15)
        response.raise_for_status()
        
        # Parse
        parsed_data = parse_release_feed(response.text)
        
        # Update cache
        feed_cache["data"] = parsed_data
        feed_cache["last_fetched"] = current_time
        feed_cache["expires_at"] = current_time + CACHE_DURATION
        
        return parsed_data, "network"
    except Exception as e:
        # If network call fails but we have cached data, fall back to cache
        if feed_cache["data"]:
            return feed_cache["data"], f"fallback_error: {str(e)}"
        raise e

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/releases', methods=['GET'])
def get_releases():
    try:
        force = request.args.get('force', 'false').lower() == 'true'
        data, source = get_feed_data(force=force)
        return jsonify({
            "status": "success",
            "source": source,
            "data": data
        })
    except Exception as e:
        return jsonify({
            "status": "error",
            "message": str(e)
        }), 500

@app.route('/api/releases/refresh', methods=['POST'])
def refresh_releases():
    try:
        data, source = get_feed_data(force=True)
        return jsonify({
            "status": "success",
            "source": source,
            "data": data
        })
    except Exception as e:
        return jsonify({
            "status": "error",
            "message": str(e)
        }), 500

if __name__ == '__main__':
    # Running locally
    app.run(debug=True, port=5000)
