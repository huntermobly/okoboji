#!/usr/bin/env node
/**
 * Downloads all product images from data/wordpress_data.csv, preserves transparency,
 * and saves verified PNGs to client/public/images/products/<wpId>-<idx>.png
 * along with data/png-image-manifest.json.
 *
 * Requires Python 3 + Pillow on Ubuntu VPS:
 *   sudo apt install -y python3 python3-pil
 *   npm run sync:png
 *
 * After running this script, re-run `npm run import:csv` and `npm run build` so both
 * the database and production static bundle serve every machine image as local PNG.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const csvPath = process.argv[2] || path.resolve(process.cwd(), "data/wordpress_data.csv");
const outDir = path.resolve(process.cwd(), "client/public/images/products");
const manifestPath = path.resolve(process.cwd(), "data/png-image-manifest.json");
fs.mkdirSync(outDir, { recursive: true });

const pyScript = `
import csv, json, os, sys, io, urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from PIL import Image

csv_path = sys.argv[1]
out_dir = sys.argv[2]
manifest_path = sys.argv[3]
PNG_MAGIC = b'\\x89PNG\\r\\n\\x1a\\n'

def is_valid_png(path):
    try:
        with open(path, 'rb') as fh:
            if fh.read(8) != PNG_MAGIC:
                return False
        with Image.open(path) as im:
            im.verify()
        return True
    except Exception:
        return False

with open(csv_path, 'r', encoding='utf-8-sig') as f:
    rows = list(csv.DictReader(f))

tasks = []
manifest = {}
for r in rows:
    wp_id = r.get('ID', '').strip()
    imgs = [u.strip().replace('http://', 'https://') for u in (r.get('Images') or '').split(',') if u.strip()]
    local_paths = []
    for idx, url in enumerate(imgs, start=1):
        filename = f"{wp_id}-{idx}.png"
        dest = os.path.join(out_dir, filename)
        local_paths.append(f"/images/products/{filename}")
        if not is_valid_png(dest):
            tasks.append((wp_id, idx, url, dest))
    manifest[wp_id] = local_paths

print(f"Verified catalog rows: {len(rows)}. Images to download/convert to PNG: {len(tasks)}")

def fetch_and_save(item):
    wp_id, idx, url, dest = item
    tmp_dest = dest + ".tmp"
    try:
        req = urllib.request.Request(url, headers={'User-Agent': 'OkobojiPaperStudio/1.0'})
        with urllib.request.urlopen(req, timeout=25) as resp:
            data = resp.read()
        im = Image.open(io.BytesIO(data)).convert('RGBA')
        bbox = im.getbbox()
        if bbox:
            im = im.crop(bbox)
        im.thumbnail((1200, 1200), Image.Resampling.LANCZOS)
        im.save(tmp_dest, 'PNG', optimize=True)
        os.replace(tmp_dest, dest)
        return (True, dest)
    except Exception as e:
        if os.path.exists(tmp_dest):
            try:
                os.remove(tmp_dest)
            except OSError:
                pass
        return (False, f"{url}: {e}")

ok, fail = 0, 0
with ThreadPoolExecutor(max_workers=8) as pool:
    futs = [pool.submit(fetch_and_save, t) for t in tasks]
    for fut in as_completed(futs):
        success, info = fut.result()
        if success:
            ok += 1
        else:
            fail += 1
            print("ERROR:", info, file=sys.stderr)
        if (ok + fail) % 25 == 0:
            print(f"Progress: {ok + fail}/{len(tasks)} (ok={ok}, fail={fail})")

with open(manifest_path, 'w', encoding='utf-8') as mf:
    json.dump({"products": manifest, "converted": ok, "failed": fail}, mf, indent=2)

print(f"PNG sync finished: {ok} converted, {fail} failed. Manifest written to {manifest_path}")
if fail > 0:
    sys.exit(1)
`;

execFileSync("python3", ["-c", pyScript, csvPath, outDir, manifestPath], { stdio: "inherit" });
