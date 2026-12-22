#!/usr/bin/env python3
"""Build what the app needs to print your Pokémon on real trading cards.

The app shows the real scan of a card (loaded from TCGdex, never stored here) and
covers only its name, HP and attack text with blank card stock, then prints the Pokémon's own
data on top. This script works out that blank stock and picks the cards:

  public/cards/plates/<era>-<type>.webp   header, attack area and footer without text
  src/data/cards.json                     species -> cards, per era

The stock comes from the cards themselves. All cards of an era and type share one
frame, so stacking dozens of them and keeping, per pixel, the samples that agree
with the paper around it leaves the frame without any of the text.

Usage: python3 scripts/build-cards.py [cache-dir]   (needs Pillow and numpy)
"""
import collections, json, os, re, sys, urllib.request
import concurrent.futures as cf
import numpy as np
from PIL import Image, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CACHE = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'node_modules/.cache/cards')
W, H = 600, 825
META = 'https://raw.githubusercontent.com/PokemonTCG/pokemon-tcg-data/master/cards/en/{}.json'
SCAN = 'https://assets.tcgdex.net/en/{}/high.webp'

# Era -> sets, in the order cards are preferred.
ERAS = {
    'base': ['base1', 'base2', 'base3', 'basep', 'base5'],
    'neo': ['neo1', 'neo2', 'neo3', 'neo4'],
    # ex1-ex4 carry an e-Reader strip along the bottom, which moves everything above it.
    'ex': ['ex6', 'ex9', 'ex14', 'ex16', 'ex5', 'ex7', 'ex8', 'ex10', 'ex11', 'ex12', 'ex13', 'ex15'],
    'dp': [f'dp{i}' for i in range(1, 8)],
    'pl': [f'pl{i}' for i in range(1, 5)],
    'hgss': ['hgss1', 'hgss2', 'hgss3', 'hgss4', 'col1'],
}
SERIES = {'basep': 'base', 'col1': 'col'}
TYPES = ['Colorless', 'Fire', 'Water', 'Grass', 'Lightning', 'Psychic', 'Fighting', 'Darkness', 'Metal']
MAX_CARDS = 6

# Regions of a 600x825 scan (x0, y0, x1, y1). Mirrored in src/core/cards/layout.ts.
BODY = {'base': (22, 474, 578, 678), 'neo': (22, 472, 580, 678), 'ex': (22, 421, 578, 735),
        'dp': (20, 438, 580, 722), 'pl': (20, 438, 580, 722), 'hgss': (18, 456, 584, 742)}
FOOT = {'base': (58, 738, 545, 781), 'neo': (56, 738, 545, 781)}
# The header keeps its foil and swooshes: the app only replaces its inked pixels.
HEAD = {'base': (36, 40, 510, 98), 'neo': (36, 40, 512, 94), 'ex': (24, 20, 536, 74),
        'dp': (30, 16, 530, 67), 'pl': (30, 16, 530, 67), 'hgss': (26, 12, 526, 64)}
# "HP" is red and in the same place on every Base card, so its tint survives the
# median. Clean columns beside it show how the stock runs instead.
RED_HP, RED_HP_CLEAR = (366, 48, 509, 90), (318, 362)
# Darkness cards print these parts in white.
LIGHT_INK = {'neo': {'name', 'hp', 'body'}, 'ex': {'hp'}, 'dp': {'name', 'hp', 'body'},
             'pl': {'name', 'hp', 'body'}, 'hgss': {'name', 'body'}}
# The line above the flavor text, which sits where the stat table goes.
RULE = {'dp': (22, 656, 578, 672), 'pl': (22, 656, 578, 672), 'hgss': (18, 692, 584, 716)}


def fetch(url, path):
    if not os.path.exists(path):
        os.makedirs(os.path.dirname(path), exist_ok=True)
        req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'})
        data = urllib.request.urlopen(req, timeout=20).read()
        with open(path, 'wb') as f:
            f.write(data)
    return path


def tcgdex_path(set_id, number):
    return f"{SERIES.get(set_id) or re.match('[a-z]+', set_id)[0]}/{set_id}/{number}"


def species_names():
    text = open(os.path.join(ROOT, 'src/core/constants/species.ts'), encoding='utf-8').read()
    body = text[text.index('= [') + 3:text.rindex(']')]
    return [json.loads('"' + (a or b).replace("\\'", "'").replace('"', '\\"') + '"')
            for a, b in re.findall(r"'((?:\\.|[^'\\])*)'|\"([^\"]*)\"", body)]


def norm(name):
    return re.sub(r'[^a-z0-9♀♂]', '', name.lower().replace('é', 'e'))


# Species printed only under a form's name.
FORM_NAMES = {'burmy', 'wormadam', 'shellos', 'gastrodon', 'castform', 'deoxys', 'unown', 'shaymin', 'giratina', 'rotom', 'cherrim'}


def load_cards():
    """Plain cards of each era: no ex, LV.X, Prime, Dark, SP, delta or trainer-owned variants."""
    names = {norm(n): i for i, n in enumerate(species_names()) if i}
    cards = []
    for era, sets in ERAS.items():
        for rank, set_id in enumerate(sets):
            for c in json.load(open(fetch(META.format(set_id), f'{CACHE}/meta/{set_id}.json'), encoding='utf-8')):
                if c['supertype'] != 'Pokémon' or len(c.get('types', [])) != 1 or not re.fullmatch(r'(AR)?\d+', c['number']):
                    continue
                name = norm(c['name'])
                species = names.get(name) or next((names[f] for f in FORM_NAMES if name.startswith(f)), None)
                plain = {'Basic', 'Stage 1', 'Stage 2', 'Baby'} >= set(c.get('subtypes', []))
                if not species or not plain or re.search(r'δ|★', c['name']) or 'Prime' in c.get('rarity', ''):
                    continue
                stage = 2 if 'Stage 2' in c['subtypes'] else 1 if 'Stage 1' in c['subtypes'] else 0
                cards.append(dict(era=era, rank=rank, set=set_id, number=c['number'], species=species, stage=stage,
                                  type=TYPES.index(c['types'][0]), holo='Holo' in c.get('rarity', '')))
    return cards


def scan(card):
    try:
        path = fetch(SCAN.format(tcgdex_path(card['set'], card['number'])), f"{CACHE}/img/{card['set']}/{card['number']}.webp")
        return np.asarray(Image.open(path).convert('RGB').resize((W, H)))
    except Exception:
        return None


def crop(a, box):
    return a[..., box[1]:box[3], box[0]:box[2], :]


def blank(stack):
    """A stack of the same region from many cards -> that region without text."""
    a = stack.astype(np.float32)
    n = len(a)
    k = int(.62 * (n - 1))
    order = np.argsort(a.mean(-1), 0)[max(0, k - 1):k + 2]
    bright = np.take_along_axis(a, order[..., None], 0).mean(0)
    pad = 48
    im = Image.fromarray(np.pad(bright, ((pad, pad), (pad, pad), (0, 0)), 'reflect').clip(0, 255).astype(np.uint8))
    small = im.resize((im.width // 4, im.height // 4), Image.BOX).filter(ImageFilter.MedianFilter(9)).filter(ImageFilter.MedianFilter(5))
    paper = np.asarray(small.resize(im.size, Image.BICUBIC), np.float32)[pad:-pad, pad:-pad]
    near = np.argsort(np.abs(a - paper).max(-1), 0)[:max(3, int(n * .22))]
    return np.median(np.take_along_axis(a, near[..., None], 0), 0).clip(0, 255).astype(np.uint8)


def lift_ink(im):
    """Remove dark lettering from one scan's header and heal the paper under it."""
    a = im.astype(np.float32)
    closed = np.asarray(Image.fromarray(im).filter(ImageFilter.MaxFilter(17)).filter(ImageFilter.MinFilter(17)), np.float32)
    contrast = (closed - a).max(-1)
    ink = contrast > 78
    for i in range(5):
        near = ink.copy()
        near[1:] |= ink[:-1]; near[:-1] |= ink[1:]; near[:, 1:] |= ink[:, :-1]; near[:, :-1] |= ink[:, 1:]
        ink |= near if i == 0 else near & (contrast > 12)
    a[ink] = closed[ink]
    for _ in range(40):
        p = np.pad(a, ((1, 1), (1, 1), (0, 0)), 'edge')
        a[ink] = ((p[:-2, 1:-1] + p[2:, 1:-1] + p[1:-1, :-2] + p[1:-1, 2:]) / 4)[ink]
    return a


def head_stock(stack, era, dark):
    x0, y0, x1, y1 = HEAD[era]
    def lifted(name, hp):
        halves = []
        for light, cut in ((name, slice(0, 400 - x0)), (hp, slice(400 - x0, None))):
            crops = [s[y0 - 8:y1 + 8, x0 - 8:x1 + 8] for s in stack]
            clean = np.median(np.stack([lift_ink(255 - c if light else c)[8:-8, 8:-8] for c in crops]), 0)
            halves.append((255 - clean if light else clean)[:, cut])
        return np.concatenate(halves, 1)
    out = lifted('name' in dark, 'hp' in dark)
    if era == 'base':
        bx0, by0, bx1, by1 = (RED_HP[0] - x0, RED_HP[1] - y0, RED_HP[2] - x0, RED_HP[3] - y0)
        c0, c1 = RED_HP_CLEAR[0] - x0, RED_HP_CLEAR[1] - x0
        top = out[by0 - 3:by0, bx0:bx1].mean((0, 1))
        down = out[by0:by1, c0:c1].mean(1) - out[by0 - 3:by0, c0:c1].mean((0, 1))
        grain = np.random.default_rng(5).normal(0, 1.6, (by1 - by0, bx1 - bx0, 1))
        out[by0:by1, bx0:bx1] = top + down[:, None] + grain
    return out.clip(0, 255).astype(np.uint8)


def bridge(im, box):
    """Carry the rows just above and below a box across it."""
    x0, y0, x1, y1 = box
    f = im.astype(np.float32)
    top, bottom = f[y0 - 3:y0, x0:x1].mean(0), f[y1:y1 + 3, x0:x1].mean(0)
    t = np.linspace(0, 1, y1 - y0)[:, None, None]
    grain = np.random.default_rng(5).normal(0, 1.6, (y1 - y0, x1 - x0, 1))
    im[y0:y1, x0:x1] = (top * (1 - t) + bottom * t + grain).clip(0, 255).astype(np.uint8)


def frame_error(stack):
    """How far each scan is from the group's common frame: (error, dx, dy)."""
    small = stack[:, ::3, ::3].astype(np.float32).mean(-1)
    med = np.median(small, 0)
    steady = np.median(np.abs(small - med), 0) < 7
    steady[:, 14:-14] &= (np.arange(small.shape[1]) < 28)[:, None] | (np.arange(small.shape[1]) > 138)[:, None]
    out = []
    for s in small:
        # Scans differ in brightness and contrast; only the layout matters here.
        inside, target = s[steady], med[steady]
        s = (s - inside.mean()) * (target.std() / max(inside.std(), 1)) + target.mean()
        best = min((np.abs(np.roll(s, (dy, dx), (0, 1)) - med)[4:-4, 4:-4][steady[4:-4, 4:-4]].mean(), dx * 3, dy * 3)
                   for dx in (-3, -2, -1, 0, 1, 2, 3) for dy in (-3, -2, -1, 0, 1, 2, 3))
        out.append(best)
    return out


def build_type(job):
    era, type_id, cards, donor = job
    loaded = [(c, scan(c)) for c in cards]
    loaded = [(c, s) for c, s in loaded if s is not None]
    keep, stacks = [], {}
    for evolved in (False, True):
        group = [(c, s) for c, s in loaded if (c['stage'] > 0) == evolved]
        if not group:
            continue
        errors = frame_error(np.stack([s for _, s in group]))
        for (c, _), (err, dx, dy) in zip(group, errors):
            c.update(err=err, dx=-dx, dy=-dy)
        keep += [c for c, _ in group if c['err'] < 27 and abs(c['dx']) <= 6 and abs(c['dy']) <= 6]
        good = [(c, s) for c, s in group if c['err'] < 14 and abs(c['dx']) <= 3 and abs(c['dy']) <= 3]
        stacks[evolved] = np.stack([s for _, s in good[::max(1, len(good) // 34)]])
    if donor:
        # Too few cards here to average the text away: use the same frame from the set before.
        for evolved in stacks:
            stacks[evolved] = np.stack([s for s in (scan(c) for c in donor if (c['stage'] > 0) == evolved) if s is not None])
    every = np.concatenate(list(stacks.values()))
    light = LIGHT_INK.get(era, set()) if TYPES[type_id] == 'Darkness' else set()
    sheet = []
    for evolved in (False, True):
        full = np.zeros((H, W, 3), np.uint8)
        x0, y0, x1, y1 = HEAD[era]
        full[y0:y1, x0:x1] = head_stock(stacks.get(evolved, every), era, light)
        sheet.append(full[y0:y1])
    # On EX cards the panel's corner differs between Basic and evolved cards.
    bodies = [stacks.get(False, every), stacks.get(True, every)] if era == 'ex' else [every]
    for region, source in [(BODY[era], b) for b in bodies] + [(FOOT.get(era), every)]:
        if region:
            full = np.zeros((H, W, 3), np.uint8)
            full[region[1]:region[3], region[0]:region[2]] = (
                255 - blank(255 - crop(source, region)) if 'body' in light else blank(crop(source, region)))
            if region is BODY[era] and era in RULE:
                bridge(full, RULE[era])
            sheet.append(full[region[1]:region[3]])
    out = f'{ROOT}/public/cards/plates/{era}-{TYPES[type_id].lower()}.webp'
    Image.fromarray(np.concatenate(sheet)).save(out, quality=84, method=6)
    return era, len(loaded), keep


def main():
    os.makedirs(f'{ROOT}/public/cards/plates', exist_ok=True)
    cards = load_cards()
    with cf.ThreadPoolExecutor(24) as pool:
        list(pool.map(lambda c: scan(c) is not None, [c for c in cards if not os.path.exists(f"{CACHE}/img/{c['set']}/{c['number']}.webp")]))
    jobs = collections.defaultdict(list)
    for c in cards:
        jobs[(c['era'], c['type'])].append(c)
    index = {era: collections.defaultdict(list) for era in ERAS}
    dropped = collections.Counter()
    dark = TYPES.index('Darkness')
    with cf.ProcessPoolExecutor(6) as pool:
        for era, seen, keep in pool.map(build_type, [(e, t, cs, jobs[('dp', dark)] if (e, t) == ('pl', dark) else None)
                                                     for (e, t), cs in sorted(jobs.items())]):
            dropped[era] += seen - len(keep)
            for c in keep:
                index[era][c['species']].append(c)
    out = {}
    for era, by_species in index.items():
        # [set, number, type, stage, holo, dx, dy], best first: the era's leading set, then holo prints.
        out[era] = {n: [[c['set'], c['number'], c['type'], c['stage'], int(c['holo']), c['dx'], c['dy']]
                        for c in sorted(cs, key=lambda c: (c['rank'], not c['holo'], c['number'].zfill(4)))[:MAX_CARDS]]
                    for n, cs in sorted(by_species.items())}
        print(f'{era}: {len(out[era])} species, {dropped[era]} odd cards left out')
    with open(f'{ROOT}/src/data/cards.json', 'w') as f:
        json.dump(out, f, separators=(',', ':'))


if __name__ == '__main__':
    main()
