"""Downloads the brand/shop product pictures into product-images/ (max 700 px).
Teas not listed here keep the picture cut from your own photos (images/).
Add a line "tea-id": "picture address" and run again to fill a gap."""
import io, json, sys, urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from PIL import Image, ImageChops

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "product-images"
G = "https://us-east-1-shared-usea1-02.graphassets.com/A2lCPH6tTelhrsostvMQpz/"
URLS = {
 "pukka-night-time-apple-chai": "https://ec.nice-cdn.com/upload/image/product/large/default/pukka-organic-night-time-apple-chai-tea-36-g-3983894-en.jpg",
 "pukka-three-chamomile": "https://healf.com/cdn-cgi/image/width=1200,height=630,fit=pad,background=%23f6f6f6,gravity=auto,quality=85,format=auto,onerror=redirect/img/shopify/s/files/1/0405/7291/1765/files/Frame5520.png?v=1709821095",
 "yogi-christmas": G+"cmw9pqmd9e74y07k1r14pgp9e", "yogi-throat-comfort": "https://ec.nice-cdn.com/upload/image/product/large/default/yogi-tea-throat-comfort-3060-g-4016010-en.jpg",
 "yogi-breathe-deep": "https://ec.nice-cdn.com/upload/image/product/large/default/organic-breathe-deep-tea-17-paasar-2082502-en.jpg", "yogi-green-energy": G+"cmpmt7ve16l7o07k2ilc5wg4r",
 "yogi-ginger-orange": "https://ec.nice-cdn.com/upload/image/product/large/default/organic-ginger-orange-tea-with-vanilla-17-paasar-2082505-en.jpg", "yogi-mental-clarity": G+"cmp5waoedg8l607ik5o1ztzt3",
 "yogi-tulsi-relax": G+"cmp5w95ayfmx707k4zvj2jptz", "yogi-black-chai": G+"cmpfuxeuz8r0207jw8ed2okxi",
 "yogi-soul-balm": G+"cmp5wbqiof1ak07lffmrspbt0", "yogi-turmeric-chai": "https://www.miraherba.de/cdn/shop/files/product-15448370774340-padded.jpg?v=1787251188",
 "yogi-pumpkin-chai": G+"cma1s0swaxyrj07lawzuyxmm9",
 "yogi-rose": "https://ec.nice-cdn.com/upload/image/product/large/default/yogi-tea-organic-rose-34-g-4015980-en.jpg",
 "clipper-after-dinner-mints": "https://shop.clipper-teas.com/cdn/shop/products/20-envs-After-Dinner-Mints-UK_1200x1200.jpg?v=1524572061",
 "clipper-cleanse": "https://shop.clipper-teas.com/cdn/shop/files/CLIP182_161216_1200x1200.jpg?v=1709553008",
 "clipper-restoring-roots": "https://cms.ecomstat.io/api/media/file/clipper-organic-ginger-turmeric-20s-600x600.png",
 "clipper-chamomile-lavender": "https://cms.ecomstat.io/api/media/file/clipper-sleep-time-20s-600x600.png",
 "angelica-beauty-detox": "https://www.angelica.it/media/catalog/product/cache/6b78ac9ed927a3c2db42a3c84dab4ce5/b/e/beauty_detox_new_packaging.jpg",
 "dr-stuarts-detox": "https://cdn11.bigcommerce.com/s-mhzobovg3g/products/5871/images/24746/DST0793_1__82469.1753886259.386.513.png?c=2",
 "dr-stuarts-skin-purify": "https://cdn11.bigcommerce.com/s-mhzobovg3g/products/6093/images/24758/DST0794_1__18228.1753886428.386.513.png?c=2",
 "clearspring-hojicha": "https://www.clearspring.co.uk/cdn/shop/products/TEA0702.036A-Organic-Japanese-Hojicha-1.jpg?v=1785335450",
 "tisaniere-menthe-verveine": "https://cdn.auchan.fr/media/S010000000405XDPRIMARY_0x0/B2CD/?width=1000&height=1000&fit=pad&format=rw&quality=75",
 "organic-india-tulsi-jasmine": "https://dr9wvh6oz7mzp.cloudfront.net/i/9bb4f038ad3b503b5d204067b1c7e251_ra,w403,h806_pa,w403,h806.jpg",
 "cheerful-buddha-lions-mane": "https://www.healthysupplies.co.uk/pics/lions-mane-green-tea-15-bags-cheerful-buddha-CHB0A.webp?tsid=1704891356",
 "tipson-ashwagandha-mango": "https://cd3c14-whites.akinoncloudcdn.com/products/2025/09/09/31837/53a3876f-45a6-45e8-8a01-8d2b1f81dc97.jpg",
 "tipson-matcha": "https://ecombe.nahdionline.com/media/catalog/product/t/i/tipson-tea-organic-matcha-honey-amp-lemon-25-tea-bag-0qjpg.jpg",
 "natur-boutique-hibiscus": "https://econaturalproducts.co.uk/cdn/shop/files/d4162b0e-2852-41f1-8d74-d399676d3871.jpg?v=1775746796",
 "qi-white": "https://econaturalproducts.co.uk/cdn/shop/files/OrganicFairtradeWhiteTea25Bags.png?v=1775847191",
 "tipson-ashwagandha-ginger-peach": "https://cdn.shopify.com/s/files/1/0270/1675/7308/products/80292-00-RE1802.22-ART1910.00-GINGER_PEACH-3.png?v=1753077685",
 "london-nootropics-flow": "https://cdn.shopify.com/s/files/1/0786/5925/6655/files/Ecom_background_edits.png?v=1771870430",
 "london-nootropics-zen": "https://cdn.shopify.com/s/files/1/0786/5925/6655/files/10_34412034-9fcc-4d87-a474-3e672e0a3efd.png?v=1771331560",
 "london-nootropics-mojo": "https://cdn.shopify.com/s/files/1/0786/5925/6655/files/9_c222acaa-5eb5-42d7-bbd7-59e70f331015.png?v=1771331616",
 "hb-chamomile": "https://cdn.hollandandbarrett.com.cy/data/images/Product/2707/1/en/1030108_A_L.webp",
 "hb-peppermint": "https://cdn.hollandandbarrett.com.cy/data/images/Product/2710/1/en/1030111_A_L.webp",
 "hb-turmeric-ginger-lemon": "https://cdn.hollandandbarrett.com.cy/data/images/Product/2711/1/en/1030112_A_L.webp",
 "hb-relaxation": "https://cdn.hollandandbarrett.com.cy/data/images/Product/2871/1/en/1030642_A_L.webp",
}

def trim(im):
    """Cuts away the plain border around the box."""
    diff = ImageChops.difference(im, Image.new("RGB", im.size, im.getpixel((2, 2)))).convert("L")
    box = diff.point(lambda v: 255 if v > 24 else 0).getbbox()
    return im.crop(box) if box else im

def get(item):
    name, url = item
    if (OUT / f"{name}.jpg").exists() and "--all" not in sys.argv:
        return name, "already here"
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0", "Accept": "image/jpeg,image/png,image/webp"})
        im = Image.open(io.BytesIO(urllib.request.urlopen(req, timeout=20).read())).convert("RGBA")
        size = im.size
        flat = Image.new("RGB", size, "white"); flat.paste(im, mask=im.split()[3])
        flat = trim(flat)
        if name == "yogi-turmeric-chai": flat = trim(flat)  # this one has black bars inside the white border
        flat.thumbnail((700, 700))
        flat.save(OUT / f"{name}.jpg", quality=88)
        return name, size
    except Exception as e:
        return name, f"FAILED {e}"

OUT.mkdir(exist_ok=True)
with ThreadPoolExecutor(8) as pool:
    for r in pool.map(get, URLS.items()): print(*r)
have = sorted(p.stem for p in OUT.glob("*.jpg"))
(ROOT / "data" / "product-images.js").write_text("// Written by tools/get_product_images.py\nwindow.PRODUCT_IMAGES = " + json.dumps(have) + ";\n", encoding="utf-8")
