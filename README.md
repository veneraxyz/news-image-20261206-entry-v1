[![make.fun](https://make.fun/badge/news-image-20261206.svg)](https://make.fun/bounty/news-image-20261206)
[![rank](https://make.fun/badge/news-image-20261206/veneraxyz/news-image-20261206-entry-v1/rank.svg)](https://make.fun/bounty/news-image-20261206)
[![reward](https://make.fun/badge/news-image-20261206/veneraxyz/news-image-20261206-entry-v1/reward.svg)](https://make.fun/bounty/news-image-20261206)

# news-image-20261206

One image summing up the world's news of **Sunday, 6 December 2026**.

A single Node program (`main.ts`, standard library only) draws the image
procedurally — software canvas, hand-written 5×7 bitmap font, minimal PNG
encoder — and writes it to `$MAKEFUN_OUTPUT_DIR/entry.png` (1024×1024,
deterministic: two runs are byte-identical).

Layout: a masthead naming the day — **SUNDAY, 6 DECEMBER 2026** — above six
story panels, each with a drawn pictogram, a kicker, a headline and a short
factual sub-line:

1. **USA / Texas** — Fort Hood shooter Nidal Hasan executed by firing squad
   (13 killed in the 2009 attack)
2. **China / Fujian** — expressway tunnel fire kills 26
3. **Pakistan** — militant attack on Barrick's Reko Diq mine kills 8
4. **Middle East** — Houthis threaten Riyadh; Saudi-led coalition responds;
   US F-16 pilot rescued off Oman
5. **Ukraine war** — MI6 chief: 600,000 Russian troops killed
6. **Economy** — US economy lost 6,000 jobs in November; Bitcoin below $41,000

A footer ticker adds: Trump arrives in China for a summit with Xi and Putin,
Brentford 1–1 Man City, and Isack Hadjar's maiden F1 pole in Abu Dhabi.

## Run

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```
