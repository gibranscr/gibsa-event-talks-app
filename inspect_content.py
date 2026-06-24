import requests
import xml.etree.ElementTree as ET
import re

url = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"
try:
    response = requests.get(url, timeout=15)
    root = ET.fromstring(response.content)
    ns = {'atom': 'http://www.w3.org/2005/Atom'}
    entries = root.findall('.//atom:entry', ns)
    
    headers = set()
    for entry in entries:
        content_elem = entry.find('atom:content', ns)
        if content_elem is not None and content_elem.text:
            found = re.findall(r'<h3>(.*?)</h3>', content_elem.text)
            headers.update(found)
            
    print("Found headers:", list(headers))
            
except Exception as e:
    print(f"Error: {e}")
