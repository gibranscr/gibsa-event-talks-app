import requests
import xml.etree.ElementTree as ET

url = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"
try:
    response = requests.get(url, timeout=15)
    print(f"Status Code: {response.status_code}")
    print("Content Preview (first 500 characters):")
    print(response.text[:500])
    
    root = ET.fromstring(response.content)
    print("\nRoot tag:", root.tag)
    
    ns = {}
    if '}' in root.tag:
        ns_url = root.tag.split('}')[0][1:]
        ns = {'atom': ns_url}
        print("Namespace:", ns_url)
    
    entries = root.findall('.//atom:entry', ns) if ns else root.findall('.//entry')
    print(f"Number of entries found: {len(entries)}")
    
    if entries:
        first_entry = entries[0]
        print("\nFirst entry tags and preview:")
        for child in first_entry:
            tag_name = child.tag.split('}')[-1] if '}' in child.tag else child.tag
            print(f"  <{tag_name}>: {child.text[:100].strip() if child.text else 'None'}...")
            
except Exception as e:
    print(f"Error occurred: {e}")
