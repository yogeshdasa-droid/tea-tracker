"""Cuts one picture per tea out of the shelf photos in Pictures/ and saves them to images/."""
from pathlib import Path
from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parent.parent
CROPS = {
 1: {"hb-chamomile":(128,12,425,370),"hb-green-orange-pekoe":(420,238,690,560),"hb-turmeric-ginger-lemon":(690,10,960,410),
     "hb-peppermint":(422,562,684,845),"hb-red-fruit":(424,842,668,1092),"hb-lemongrass-citrus-ginger":(92,955,418,1250),
     "pukka-night-time-apple-chai":(62,412,412,958),"yogi-christmas":(674,408,950,775),"yogi-throat-comfort":(656,768,920,1122)},
 2: {"imperial-jasmine":(14,200,452,425),"clipper-after-dinner-mints":(0,418,232,792),"clipper-cleanse":(228,422,444,792),
     "clearspring-hojicha":(444,424,660,790),"yogi-breathe-deep":(660,204,930,545),"hb-nettle":(648,540,946,825),
     "hb-brain-health":(4,795,312,1086),"hb-immunity":(316,790,594,1086),"hb-relaxation":(590,795,900,1130)},
 3: {"qi-white":(218,0,476,390),"tisaniere-menthe-verveine":(214,388,498,672),"yogi-green-energy":(268,672,492,990),
     "taylors-coffee-bags":(276,985,500,1280)},
 4: {"coviran-manzanilla":(0,20,960,555)},
 5: {"organic-india-tulsi-jasmine":(70,36,342,360),"deltea-ceylon":(618,0,880,345),"angelica-mango-passion":(78,375,335,690),
     "angelica-finocchio":(336,325,586,662),"angelica-beauty-detox":(600,338,890,664),"tipson-ashwagandha-mango":(80,700,352,975),
     "deltea-chamomile":(644,658,904,970),"tipson-ashwagandha-ginger-peach":(98,960,364,1250),"artemis-pu-erh":(370,950,624,1232),
     "lord-nelson-basil-cinnamon":(662,972,900,1280)},
 6: {"pukka-three-chamomile":(12,198,330,508),"yogi-ginger-orange":(340,192,626,500),"natur-boutique-hibiscus":(664,155,960,545),
     "yogi-mental-clarity":(0,518,304,855),"clipper-chamomile-lavender":(344,556,648,920),"pukka-joy":(690,525,960,890),
     "yogi-tulsi-relax":(0,830,304,1228),"yogi-black-chai":(304,905,630,1280),"yogi-soul-balm":(645,925,930,1255)},
 7: {"yogi-rose":(50,100,350,444),"yogi-turmeric-chai":(348,62,646,405),"clipper-restoring-roots":(645,35,958,415),
     "yogi-pumpkin-chai":(18,444,372,828)},
 8: {"tipson-matcha":(88,55,352,350),"cheerful-buddha-lions-mane":(355,20,616,320),"dia-te-negro":(618,18,910,318),
     "lord-nelson-menta-poleo":(84,350,388,705),"dr-stuarts-detox":(368,365,624,662),"dr-stuarts-skin-purify":(626,335,936,658)},
}
(ROOT / "images").mkdir(exist_ok=True)
for n, crops in CROPS.items():
    src = next((ROOT / "Pictures").glob(f"photo_{n}_*.jpg"))
    im = Image.open(src).convert("RGB")
    assert im.size == (960, 1280), (src.name, im.size)
    for name, box in crops.items():
        ImageOps.autocontrast(im.crop(box), cutoff=0.5, preserve_tone=True).save(ROOT / "images" / f"{name}.jpg", quality=88)
