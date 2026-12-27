// scripts/generate-manifest.js
const fs = require('fs');
const path = require('path');

const OWNER = 'Alchemy-AOE-Community';
const REPO = 'CHEM-Published-Specifications';
const BRANCH = 'download-to-click-links';
const TOKEN = process.env.GITHUB_TOKEN;

const headers = {
  Accept: 'application/vnd.github+json',
  ...(TOKEN ? { Authorization: `Bearer ${TOKEN}` } : {})
};

async function main() {
  // 1. Fetch the entire recursive tree in ONE API call
  const treeUrl = `https://api.github.com/repos/${OWNER}/${REPO}/git/trees/${BRANCH}?recursive=1`;
  const treeRes = await fetch(treeUrl, { headers });
  if (!treeRes.ok) throw new Error(`Failed to fetch tree: ${treeRes.status}`);
  const treeData = await treeRes.json();

  // Group PDFs by top-level folder
  const folders = {};
  for (const item of treeData.tree) {
    if (item.type !== 'blob' || !item.path.toLowerCase().endsWith('.pdf')) continue;
    const parts = item.path.split('/');
    if (parts.length < 2) continue;

    const topFolder = parts[0];
    const fileName = parts[parts.length - 1];
    // Only include PDFs directly in the folder or inside an 'archive' subfolder
    if (parts.length === 2 || (parts.length === 3 && parts[1].toLowerCase() === 'archive')) {
      if (fileName.toLowerCase().startsWith(topFolder.toLowerCase())) {
        if (!folders[topFolder]) folders[topFolder] = [];
        folders[topFolder].push({ name: fileName, path: item.path });
      }
    }
  }

  // 2. Fetch last commit date for each PDF at build time (no client rate limits!)
  for (const folder of Object.keys(folders)) {
    for (const pdf of folders[folder]) {
      const commitUrl = `https://api.github.com/repos/${OWNER}/${REPO}/commits?path=${encodeURIComponent(pdf.path)}&sha=${BRANCH}&per_page=1`;
      const commitRes = await fetch(commitUrl, { headers });
      if (commitRes.ok) {
        const commits = await commitRes.json();
        const iso = commits[0]?.commit?.committer?.date;
        if (iso) pdf.commitDate = iso.slice(0, 10);
      }
    }
  }

  const outPath = path.join(__dirname, '..', 'site', 'assets', 'specs-manifest.json');
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify({ generatedAt: new Date().toISOString(), folders }, null, 2));
  console.log(`Manifest generated with ${Object.keys(folders).length} folders.`);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
