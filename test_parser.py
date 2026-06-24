import requests
import xml.etree.ElementTree as ET
from bs4 import BeautifulSoup

url = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"
try:
    response = requests.get(url, timeout=15)
    root = ET.fromstring(response.content)
    ns = {'atom': 'http://www.w3.org/2005/Atom'}
    entries = root.findall('.//atom:entry', ns)
    
    if entries:
        entry = entries[0]
        title = entry.find('atom:title', ns).text
        content_elem = entry.find('atom:content', ns)
        html_content = content_elem.text if content_elem is not None else ""
        
        soup = BeautifulSoup(html_content, 'html.parser')
        h3s = soup.find_all('h3')
        print(f"Entry Title: {title}")
        print(f"Found {len(h3s)} h3 elements in first entry.")
        
        for idx, h3 in enumerate(h3s):
            category = h3.get_text().strip()
            sibling = h3.next_sibling
            content_parts = []
            while sibling and sibling.name != 'h3':
                content_parts.append(str(sibling))
                sibling = sibling.next_sibling
            content_html = ''.join(content_parts).strip()
            print(f"\n  --- Category: {category} ---")
            print(content_html[:300] + "...")
            
except Exception as e:
    print(f"Error: {e}")
