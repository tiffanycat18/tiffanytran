#!/usr/bin/env python3
"""Shrink the site's photos and videos without visible quality loss.

Run from the repository root:   python3 tools/optimize-media.py [extra files...]

For every photo or video the site's pages (index.html, film.html, …) use (plus any extra files named):
  * photos larger than 2000px on their long side are resized to 2000px;
    opaque PNGs and heavy JPGs are saved as high-quality JPGs (q88, 4:4:4);
    small, already-light files are left untouched;
  * videos are re-encoded with H.264 (CRF 20 — visually identical), the
    silent audio track is removed and the index is moved to the front so
    playback starts at once;
  * the original file is moved to originals/<same path> (never deleted),
    and the pages are updated where a file's extension changes.
It then writes width/height on every slide and marks which slides load
first, so the browser only downloads what's about to be shown.
Safe to run again: files it already optimised are skipped.
Needs Pillow and ffmpeg.
"""
import json, os, re, shutil, subprocess, sys
from PIL import Image, ImageOps

Image.MAX_IMAGE_PIXELS = None
LONG = 2000          # longest side for photos, px
VLONG = 1920         # longest side for videos, px
JPEG = dict(quality=88, optimize=True, progressive=True, subsampling=0)
TAG = 'web-optimized'
PAGES = sorted(f for f in os.listdir('.') if f.endswith('.html'))   # index.html, film.html, …
SLIDE_BLOCKS = ('carousel__stage', 'film-grid', 'film-hero__media')

def mb(n): return f'{n/1e6:.2f}MB'

def run(cmd): return subprocess.run(cmd, capture_output=True, text=True)

def probe(path):
    o = json.loads(run(['ffprobe', '-v', 'error', '-show_entries',
        'format=duration:format_tags=comment:stream=codec_type,width,height:stream_tags=rotate:stream_side_data=rotation',
        '-of', 'json', path]).stdout)
    v = [s for s in o['streams'] if s.get('codec_type') == 'video'][0]
    w, h = v['width'], v['height']
    rot = abs(int(float(v.get('tags', {}).get('rotate', 0) or 0)))
    for sd in v.get('side_data_list', []):
        if 'rotation' in sd: rot = abs(int(float(sd['rotation'])))
    if rot in (90, 270): w, h = h, w
    return w, h, o['format'].get('tags', {}).get('comment', '')

def move_original(path):
    dest = os.path.join('originals', path)
    os.makedirs(os.path.dirname(dest), exist_ok=True)
    if os.path.exists(dest): os.remove(dest)
    shutil.move(path, dest)
    return dest

def optimise_image(path, in_slideshow):
    im = Image.open(path)
    w, h = im.size
    size = os.path.getsize(path)
    ext = os.path.splitext(path)[1].lower()
    transparent = False
    if im.mode in ('RGBA', 'LA', 'P'):
        transparent = im.convert('RGBA').split()[-1].getextrema()[0] < 255
    heavy_jpg = ext in ('.jpg', '.jpeg') and size / (w * h) > 0.5
    if max(w, h) <= LONG and not heavy_jpg and (ext in ('.jpg', '.jpeg') or (transparent and not in_slideshow) or size < 150_000):
        return path, None                       # already fine
    if transparent and not in_slideshow:
        return path, None                       # e.g. the signature: must stay see-through
    src = move_original(path)
    im = ImageOps.exif_transpose(Image.open(src))
    icc = im.info.get('icc_profile')
    if im.mode in ('RGBA', 'LA', 'P'):
        im = im.convert('RGBA')
        bg = Image.new('RGB', im.size, (255, 255, 255))   # slides sit on the white page
        bg.paste(im, mask=im.split()[-1]); im = bg
    else:
        im = im.convert('RGB')
    if max(im.size) > LONG:
        s = LONG / max(im.size)
        im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
    out = os.path.splitext(path)[0] + '.jpg'
    kw = dict(JPEG)
    if icc: kw['icc_profile'] = icc
    im.save(out, 'JPEG', **kw)
    if os.path.getsize(out) >= size and max(w, h) <= LONG:   # no gain: keep the original
        if out != path: os.remove(out)
        shutil.move(src, path)
        return path, None
    return out, (size, os.path.getsize(out))

def optimise_video(path):
    w, h, comment = probe(path)
    size = os.path.getsize(path)
    if comment == TAG or size < 300_000:
        return path, None
    src = move_original(path)
    out = os.path.splitext(path)[0] + '.mp4'
    scale = []
    if max(w, h) > VLONG:
        scale = ['-vf', f"scale='if(gt(iw,ih),{VLONG},-2)':'if(gt(iw,ih),-2,{VLONG})'"]
    r = run(['ffmpeg', '-y', '-loglevel', 'error', '-i', src, '-an', *scale,
             '-c:v', 'libx264', '-preset', 'slow', '-crf', '20', '-profile:v', 'high',
             '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-metadata', f'comment={TAG}', out])
    if r.returncode:
        shutil.move(src, path); sys.exit(f'ffmpeg failed on {path}: {r.stderr}')
    if os.path.getsize(out) >= size:                          # no gain: keep the original
        os.remove(out); shutil.move(src, path)
        return path, None
    return out, (size, os.path.getsize(out))

def stage_ranges(lines, cls='carousel__stage'):
    """Yield (start, end) line indexes of each <div class="…cls…"> block."""
    i = 0
    while i < len(lines):
        if lines[i].lstrip().startswith('<div') and re.search(rf'class="[^"]*\b{cls}\b', lines[i]):
            indent = len(lines[i]) - len(lines[i].lstrip())
            j = i + 1
            while not (lines[j].strip() == '</div>' and len(lines[j]) - len(lines[j].lstrip()) == indent):
                j += 1
            yield i, j
            i = j
        i += 1

def set_attr(tag, name, value):
    tag = re.sub(rf'\s{name}="[^"]*"', '', tag)
    if value is None: return tag
    end = tag.rindex('>') if not tag.endswith('/>') else len(tag) - 2
    return tag[:end].rstrip() + f' {name}="{value}"' + tag[end:]

def media_size(src, kind):
    if kind == 'img':
        return ImageOps.exif_transpose(Image.open(src)).size
    w, h, _ = probe(src)
    return w, h

def main():
    pages = {p: open(p, encoding='utf-8').read() for p in PAGES}
    in_slides = set()
    refs = []
    for html in pages.values():
        lines = html.split('\n')
        for cls in SLIDE_BLOCKS:
            for a, b in stage_ranges(lines, cls):
                for l in lines[a:b]:
                    in_slides.update(re.findall(r'src="([^"]+)"', l))
        live = re.sub(r'<!--.*?-->', '', html, flags=re.S)
        refs += [r for r in re.findall(r'src="([^"]+)"', live)
                 if r.startswith(('images/', 'assets/')) and os.path.exists(r)]
    refs = list(dict.fromkeys(refs))
    extras = [a for a in sys.argv[1:] if os.path.exists(a)]
    refs += extras
    in_slides.update(extras)   # files named on the command line are meant for slideshows
    before = after = 0
    renames = {}
    for path in refs:
        ext = os.path.splitext(path)[1].lower()
        if ext in ('.mp4', '.mov', '.m4v', '.webm'):
            out, sizes = optimise_video(path)
        elif ext in ('.png', '.jpg', '.jpeg', '.webp', '.tif', '.tiff'):
            out, sizes = optimise_image(path, path in in_slides)
        else:
            continue
        if sizes:
            before += sizes[0]; after += sizes[1]
            print(f'{path:58s} {mb(sizes[0]):>8} -> {mb(sizes[1]):>7}')
        if out != path: renames[path] = out
    if before:
        print(f'TOTAL {mb(before)} -> {mb(after)}')
    for page, html in pages.items():
        for old, new in renames.items():
            html = html.replace(f'src="{old}"', f'src="{new}"')
        open(page, 'w', encoding='utf-8').write(fix_tags(html))

def fix_tags(html):
    # Film page: real sizes on the film and its stills
    lines = html.split('\n')
    for cls in ('film-grid', 'film-hero__media'):
        for a, b in stage_ranges(lines, cls):
            for i in range(a + 1, b):
                m = re.search(r'<(img|video)\b[^>]*>', lines[i])
                if not m: continue
                src = re.search(r'src="([^"]+)"', m.group(0)).group(1)
                if not os.path.exists(src): continue
                w, h = media_size(src, m.group(1))
                tag = set_attr(set_attr(m.group(0), 'width', w), 'height', h)
                lines[i] = lines[i][:m.start()] + tag + lines[i][m.end():]
    html = '\n'.join(lines)

    # Slides: real sizes (no jumping while loading) and loading order.
    lines = html.split('\n')
    first_stage = True
    for a, b in stage_ranges(lines):
        k = 0
        for i in range(a + 1, b):
            line = lines[i]
            m = re.search(r'<(img|video)\b[^>]*>', line)
            if not m:
                if line.strip().startswith('<div'): k += 1
                continue
            tag, kind = m.group(0), m.group(1)
            src = re.search(r'src="([^"]+)"', tag).group(1)
            if os.path.exists(src):
                w, h = media_size(src, kind)
                tag = set_attr(set_attr(tag, 'width', w), 'height', h)
            if kind == 'img':
                tag = set_attr(tag, 'loading', None if (k == 0 and first_stage) else 'lazy')
                tag = set_attr(tag, 'decoding', 'async')
                tag = set_attr(tag, 'fetchpriority', 'high' if (k == 0 and first_stage) else None)
            else:
                tag = set_attr(tag, 'preload', 'metadata' if k == 0 else 'none')
            lines[i] = line[:m.start()] + tag + line[m.end():]
            k += 1
        first_stage = False
    return '\n'.join(lines)

if __name__ == '__main__':
    main()
