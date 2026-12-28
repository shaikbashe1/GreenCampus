// Every picture the demo data uses.
//
// Issue photos are real photographs from server/src/seed/photos (public domain, see CREDITS.md there),
// each marked SAMPLE in a corner. Categories without photos fall back to the drawings below, so the
// seed still works when nothing has been downloaded. Staff portraits and ID cards are always drawn:
// no real person and no real ID card ever appears in this project.
import { existsSync } from 'node:fs'
// Named nodePath because `path` below is this file's own SVG path helper.
import nodePath from 'node:path'
import sharp from 'sharp'
import { savePhoto } from '../services/images.js'

const W = 1200
const H = 900
const C = {
  canopy: '#14532D', leaf: '#2F855A', sprout: '#7DB88F', mint: '#CFE3D4', paper: '#F5F7F4', white: '#FFFFFF', ink: '#1C2B22',
  steel: '#93A59B', steelDark: '#6C7F75', water: '#5BA4CF', waterLight: '#A9D3EA', sun: '#F4C95D', sunLight: '#FFF0C2',
  clay: '#C46F45', clayDark: '#9D5433', soil: '#7A5A41', dry: '#B08A4A', smoke: '#8D948F',
}

const rect = (x, y, w, h, fill, extra = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" ${extra}/>`
const oval = (x, y, rx, ry, fill, extra = '') => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}" ${extra}/>`
const path = (d, fill, extra = '') => `<path d="${d}" fill="${fill}" ${extra}/>`
const line = (d, color, width, extra = '') =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" ${extra}/>`
const drop = (x, y, s = 1, fill = C.water) =>
  path(`M${x} ${y} c ${-14 * s} ${22 * s} ${-18 * s} ${30 * s} ${-18 * s} ${40 * s} a ${18 * s} ${18 * s} 0 0 0 ${36 * s} 0 c 0 ${-10 * s} ${-4 * s} ${-18 * s} ${-18 * s} ${-40 * s} z`, fill)

const tiles = (color, top, bottom) => {
  let out = ''
  for (let x = 150; x < W; x += 150) out += line(`M${x} ${top} V${bottom}`, color, 3)
  for (let y = top + 130; y < bottom; y += 130) out += line(`M0 ${y} H${W}`, color, 3)
  return out
}

const room = (wall, floor) => rect(0, 0, W, 660, wall) + rect(0, 660, W, 240, floor) + rect(0, 652, W, 12, C.white, 'opacity="0.7"')

const outdoors = (sky, ground) =>
  rect(0, 0, W, 560, sky) +
  path(`M0 560 V430 C160 380 280 420 400 400 S680 340 840 390 S1080 410 1200 370 V560 Z`, C.mint) +
  rect(0, 550, W, 350, ground)

const SCENES = {
  water: [
    // A tap over a wash basin.
    (fixed) =>
      room('#E4EDE7', '#C7D5CB') + tiles('#D5E1D9', 0, 650) +
      rect(430, 84, 340, 210, '#F2F7F4', `rx="14" stroke="${C.steel}" stroke-width="8"`) +
      line('M480 254 L600 124', C.white, 14, 'opacity="0.9"') + line('M560 254 L650 159', C.white, 8, 'opacity="0.9"') +
      rect(545, 560, 110, 200, '#EDF2EE', `stroke="#B8C7BD" stroke-width="6"`) +
      path('M360 455 H840 C840 545 760 590 600 590 S360 545 360 455 Z', C.white, `stroke="#B8C7BD" stroke-width="6"`) +
      rect(345, 436, 510, 30, C.white, `rx="15" stroke="#B8C7BD" stroke-width="6"`) +
      rect(632, 372, 34, 70, C.steelDark) + line('M649 378 C649 352 600 350 566 352 V382', C.steelDark, 30) +
      rect(612, 330, 76, 16, fixed ? C.leaf : C.clay, 'rx="8"') +
      (fixed
        ? rect(884, 420, 90, 130, C.mint, 'rx="10"') + line('M884 446 H974 M900 520 H958', C.sprout, 8)
        : rect(558, 392, 16, 50, C.water, 'rx="8"') +
          line('M420 470 C414 520 420 570 412 640', C.water, 14) + line('M774 474 C784 530 772 590 782 650', C.water, 14) +
          oval(600, 795, 390, 58, C.waterLight) + oval(560, 788, 240, 28, C.white, 'opacity="0.45"') +
          drop(412, 660, 0.9) + drop(782, 676, 0.9) + drop(700, 610, 0.7)),
    // A leaking pipe joint above the floor.
    (fixed) =>
      room('#EFE9DD', '#D3CBB9') + tiles('#E4DCCB', 0, 650) +
      line('M0 250 H760 V660', C.steelDark, 54) + line('M0 238 H756', '#B5C3BB', 12, 'opacity="0.7"') +
      rect(712, 196, 100, 108, fixed ? C.leaf : C.clayDark, 'rx="16"') +
      rect(700, 440, 120, 46, fixed ? C.leaf : C.clayDark, 'rx="12"') +
      line('M250 196 V304 M430 196 V304', '#4F6158', 16) +
      (fixed
        ? oval(330, 770, 180, 24, '#C2B9A5') + path('M200 560 H460 L430 770 H230 Z', C.mint, `stroke="${C.sprout}" stroke-width="6"`) +
          line('M205 570 C240 470 420 470 455 570', C.steel, 8)
        : line('M706 486 C680 540 676 590 664 650', C.water, 16) + line('M816 486 C846 550 846 590 862 660', C.water, 16) +
          line('M700 470 L640 510 M824 470 L884 506', C.waterLight, 12) +
          oval(730, 800, 380, 60, C.waterLight) + oval(690, 792, 220, 26, C.white, 'opacity="0.45"') +
          drop(650, 690, 1) + drop(880, 690, 1) + drop(770, 560, 0.8)),
  ],
  electricity: [
    // An empty classroom.
    (fixed) => {
      const wall = fixed ? '#DDE6E0' : '#FFF0C6'
      const desk = (x) =>
        rect(x, 640, 220, 26, C.clay, 'rx="6"') + line(`M${x + 24} 666 V800 M${x + 196} 666 V800`, C.clayDark, 14) +
        rect(x + 60, 730, 100, 18, C.leaf, 'rx="6"') + line(`M${x + 74} 748 V830 M${x + 146} 748 V830`, C.canopy, 10)
      const tube = (x) =>
        (fixed ? '' : path(`M${x - 20} 96 L${x - 130} 560 H${x + 350} L${x + 240} 96 Z`, C.white, 'opacity="0.5"')) +
        rect(x, 70, 220, 26, fixed ? '#B9C6BE' : C.white, `rx="13" stroke="${fixed ? C.steel : C.sun}" stroke-width="6"`) +
        line(`M${x + 30} 70 V20 M${x + 190} 70 V20`, C.steel, 6)
      return (
        rect(0, 0, W, 660, wall) + rect(0, 660, W, 240, fixed ? '#C4D0C8' : '#E8D7A6') +
        rect(330, 210, 540, 260, C.canopy, `rx="8" stroke="${C.clayDark}" stroke-width="14"`) +
        line('M390 290 H640 M390 340 H560', C.mint, 8, 'opacity="0.55"') +
        rect(70, 220, 180, 230, C.waterLight, `rx="6" stroke="${C.white}" stroke-width="14"`) + line('M160 220 V450', C.white, 10) +
        tube(150) + tube(830) +
        rect(594, 0, 12, 110, C.steelDark) + oval(600, 122, 34, 18, C.steelDark) +
        path('M566 118 C480 96 420 104 396 122 C430 142 500 142 566 128 Z', C.steel) +
        path('M634 118 C720 96 780 104 804 122 C770 142 700 142 634 128 Z', C.steel) +
        (fixed ? '' : line('M380 84 C440 60 520 54 560 66 M820 160 C760 184 680 190 640 178', C.clay, 8)) +
        desk(130) + desk(490) + desk(850) +
        rect(1000, 330, 70, 100, C.white, `rx="8" stroke="${C.steel}" stroke-width="6"`) +
        rect(1022, fixed ? 382 : 350, 26, 28, fixed ? C.leaf : C.clay, 'rx="5"')
      )
    },
    // Lab computers after hours.
    (fixed) => {
      const pc = (x) =>
        rect(x, 330, 280, 190, C.ink, 'rx="12"') + rect(x + 16, 346, 248, 158, fixed ? '#33443A' : '#BFE3F5') +
        (fixed
          ? ''
          : line(`M${x + 44} 386 H${x + 170} M${x + 44} 420 H${x + 220} M${x + 44} 454 H${x + 140}`, C.water, 10) +
            oval(x + 140, 420, 210, 170, C.sunLight, 'opacity="0.35"')) +
        rect(x + 116, 520, 48, 50, C.steelDark) + rect(x + 70, 566, 140, 16, C.steelDark, 'rx="8"') +
        `<circle cx="${x + 248}" cy="512" r="5" fill="${fixed ? C.steel : C.sun}"/>`
      const sky = fixed ? '#24382E' : '#1B2A45'
      return (
        rect(0, 0, W, 790, fixed ? '#D9E3DC' : '#E9E4D2') + rect(0, 790, W, 110, '#B7C4BB') + rect(0, 782, W, 12, C.white, 'opacity="0.7"') +
        rect(420, 60, 360, 200, sky, `rx="8" stroke="${C.white}" stroke-width="14"`) + line('M600 60 V260', C.white, 10) +
        `<circle cx="700" cy="116" r="24" fill="${C.sunLight}"/>` +
        pc(90) + pc(460) + pc(830) +
        rect(40, 582, 1120, 34, C.clay, 'rx="8"') + line('M100 616 V860 M1100 616 V860 M600 616 V860', C.clayDark, 18) +
        rect(500, 690, 200, 54, C.white, `rx="10" stroke="${C.steel}" stroke-width="6"`) +
        `<circle cx="536" cy="717" r="10" fill="${C.steel}"/><circle cx="576" cy="717" r="10" fill="${C.steel}"/>` +
        rect(620, 702, 56, 30, fixed ? '#C9D5CD' : C.clay, 'rx="6"')
      )
    },
  ],
  waste: [
    // An overflowing bin on a path.
    (fixed) => {
      const bin = (x, color, dark, open) =>
        path(`M${x} 430 H${x + 260} L${x + 232} 790 H${x + 28} Z`, color) +
        line(`M${x + 70} 480 L${x + 84} 740 M${x + 130} 480 V740 M${x + 190} 480 L${x + 176} 740`, dark, 12) +
        (open ? '' : rect(x - 18, 392, 296, 46, dark, 'rx="14"') + rect(x + 96, 366, 68, 30, dark, 'rx="10"'))
      return (
        outdoors('#DDECE4', '#D5D9CB') + rect(0, 760, W, 140, '#C3C9B9') +
        (fixed
          ? bin(300, C.leaf, C.canopy, false) + bin(640, C.water, '#33769F', false) +
            line('M430 560 c-30 -40 20 -70 40 -30 c-6 30 -26 36 -40 30 z', C.mint, 8) + line('M740 540 h60 l-10 60 h-40 z', C.white, 8)
          : path('M470 440 C450 340 540 300 600 330 C640 260 740 290 730 360 C800 360 800 430 760 446 Z', '#4F6158') +
            rect(520, 300, 110, 80, C.white, `transform="rotate(-18 575 340)" rx="6"`) +
            rect(650, 290, 50, 110, C.sun, 'transform="rotate(24 675 345)" rx="8"') +
            bin(470, C.leaf, C.canopy, true) + rect(740, 330, 290, 40, C.canopy, 'transform="rotate(38 885 350)" rx="14"') +
            rect(250, 770, 110, 60, C.white, 'transform="rotate(12 305 800)" rx="6"') +
            rect(380, 800, 50, 90, C.clay, 'transform="rotate(68 405 845)" rx="8"') +
            rect(820, 780, 46, 100, C.water, 'transform="rotate(-62 843 830)" rx="14"') +
            oval(960, 832, 70, 26, C.dry) + oval(180, 850, 60, 20, '#4F6158') +
            line('M560 250 q14 -24 0 -46 M680 236 q14 -24 0 -46', C.steelDark, 8))
      )
    },
    // Paper and cups in an indoor corner.
    (fixed) => {
      const ball = (x, y, r) =>
        `<circle cx="${x}" cy="${y}" r="${r}" fill="${C.white}" stroke="#C5CFC8" stroke-width="5"/>` + line(`M${x - r / 2} ${y - 4} l${r / 2} ${r / 3} l${r / 2} ${-r / 2}`, '#C5CFC8', 5)
      const cup = (x, y, turn) =>
        `<g transform="rotate(${turn} ${x} ${y})">${path(`M${x - 32} ${y - 46} h64 l-10 92 h-44 z`, C.clay)}${rect(x - 36, y - 54, 72, 14, C.white, 'rx="5"')}</g>`
      const box = (x, color, dark) =>
        rect(x, 440, 200, 320, color, 'rx="16"') + rect(x - 10, 420, 220, 44, dark, 'rx="12"') + rect(x + 50, 434, 100, 14, C.ink, 'rx="7"')
      return (
        room('#EDE7DA', '#CFC8B6') + rect(120, 120, 300, 210, C.white, `rx="8" stroke="${C.steel}" stroke-width="8"`) +
        line('M160 180 H380 M160 225 H340 M160 270 H300', C.mint, 12) +
        (fixed
          ? box(520, C.leaf, C.canopy) + box(790, C.clay, C.clayDark) +
            line('M590 610 c-24 -40 40 -66 60 -20 c-10 30 -40 36 -60 20 z', C.mint, 8) + line('M862 570 h56 l-8 76 h-40 z', C.sunLight, 8)
          : path('M560 470 H800 L770 780 H590 Z', C.steel) + line('M610 520 L630 740 M680 520 V740 M750 520 L730 740', C.steelDark, 8) +
            ball(620, 440, 44) + ball(700, 420, 50) + ball(765, 446, 38) + cup(690, 340, 14) + rect(555, 466, 250, 22, C.steelDark, 'rx="10"') +
            ball(430, 800, 46) + ball(900, 830, 42) + cup(330, 790, 72) + cup(1000, 800, -66) + cup(840, 760, 96) + ball(230, 850, 34) +
            oval(500, 850, 90, 16, C.dry, 'opacity="0.7"'))
      )
    },
  ],
  green: [
    // Potted plants.
    (fixed) => {
      const pot = (x, s) => {
        const top = 600
        const stem = fixed ? C.leaf : C.dry
        const leafShape = (dx, dy, turn, color) =>
          `<g transform="translate(${x + dx * s} ${top - dy * s}) rotate(${turn})">${path(`M0 0 C${-46 * s} ${-40 * s} ${-40 * s} ${-120 * s} 0 ${-150 * s} C${40 * s} ${-120 * s} ${46 * s} ${-40 * s} 0 0 Z`, color)}${line(`M0 ${-8 * s} V${-126 * s}`, fixed ? C.canopy : C.soil, 4, 'opacity="0.45"')}</g>`
        const leaves = fixed
          ? leafShape(0, 90, 0, C.leaf) + leafShape(-20, 60, -42, C.sprout) + leafShape(20, 60, 42, C.sprout) + leafShape(-30, 30, -76, C.leaf) + leafShape(30, 30, 76, C.leaf)
          : leafShape(-26, 110, -128, '#C79B55') + leafShape(28, 120, 132, C.dry) + leafShape(4, 170, 158, '#C79B55')
        return (
          line(`M${x} ${top + 10} C${x - 6} ${top - 60 * s} ${x + (fixed ? 0 : 26)} ${top - 120 * s} ${x + (fixed ? 0 : 6)} ${top - 180 * s}`, stem, 12) + leaves +
          (fixed ? `<circle cx="${x}" cy="${top - 250 * s}" r="${26 * s}" fill="${C.sun}"/><circle cx="${x}" cy="${top - 250 * s}" r="${11 * s}" fill="${C.clay}"/>` : '') +
          path(`M${x - 110 * s} ${top} H${x + 110 * s} L${x + 84 * s} ${top + 190 * s} H${x - 84 * s} Z`, C.clay) +
          rect(x - 124 * s, top - 26, 248 * s, 48, C.clayDark, 'rx="10"') +
          (fixed ? '' : line(`M${x - 60} ${top + 60} l24 30 l-14 34 l26 30`, C.clayDark, 6)) +
          (fixed ? '' : oval(x + 120 * s, top + 196 * s, 34, 12, '#C79B55') + oval(x - 130 * s, top + 204 * s, 26, 10, C.dry))
        )
      }
      return (
        rect(0, 0, W, 700, fixed ? '#E1EEE6' : '#F0E8D6') + rect(0, 700, W, 200, fixed ? '#C9D6CC' : '#D8CCB2') +
        rect(420, 60, 360, 220, fixed ? '#C6E2EF' : '#EFD9A8', `rx="8" stroke="${C.white}" stroke-width="14"`) + line('M600 60 V280', C.white, 10) +
        pot(280, 1) + pot(620, 1.08) + pot(950, 0.94)
      )
    },
    // Saplings on a lawn.
    (fixed) => {
      const tree = (x, s) =>
        fixed
          ? line(`M${x} 720 V${470 - 20 * s}`, C.soil, 24) +
            oval(x, 400, 130 * s, 120 * s, C.leaf) + oval(x - 70 * s, 460, 80 * s, 70 * s, C.sprout) + oval(x + 72 * s, 452, 84 * s, 74 * s, C.canopy, 'opacity="0.75"')
          : line(`M${x} 720 C${x + 8} 640 ${x + 30} 560 ${x + 64} 480`, C.soil, 18) +
            line(`M${x + 22} 610 L${x - 40} 540 M${x + 40} 550 L${x + 120} 520 M${x + 56} 500 L${x + 20} 430 M${x + 64} 482 L${x + 110} 420`, C.soil, 9) +
            oval(x - 46, 536, 22, 12, C.dry) + oval(x + 128, 516, 24, 12, C.dry) + oval(x + 30, 742, 28, 9, C.dry)
      const crack = (x, y) => line(`M${x} ${y} l40 18 l30 -14 l44 22 M${x + 40} ${y + 18} l-10 34`, '#A8895A', 7)
      return (
        outdoors(fixed ? '#D8EBF2' : '#F1E7CF', fixed ? '#A8CFA9' : '#D9C08E') +
        `<circle cx="1010" cy="140" r="70" fill="${C.sun}"/>` +
        tree(260, 1) + tree(600, 1.15) + tree(940, 0.95) +
        (fixed
          ? line('M120 800 H1080', C.canopy, 10) + [220, 400, 580, 760, 940].map((x) => drop(x, 812, 0.6)).join('') +
            [90, 340, 480, 740, 1090].map((x) => line(`M${x} 760 l-10 -30 M${x} 760 V722 M${x} 760 l12 -28`, C.leaf, 6)).join('')
          : crack(120, 800) + crack(420, 780) + crack(720, 830) + crack(960, 780))
      )
    },
  ],
  other: [
    // Burning waste in the open.
    (fixed) => {
      const puff = (x, y, r, o) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${C.smoke}" opacity="${o}"/>`
      return (
        outdoors(fixed ? '#D8EBF2' : '#D9D8D0', fixed ? '#A8CFA9' : '#C6BE9F') +
        rect(80, 300, 300, 270, '#E8E3D5') + path('M50 310 L230 210 L410 310 Z', C.clayDark) + rect(180, 420, 90, 150, C.steelDark, 'rx="4"') +
        (fixed
          ? line('M560 720 l-12 -44 M560 720 V664 M560 720 l16 -42 M860 760 l-12 -44 M860 760 V704 M860 760 l16 -42', C.leaf, 8) +
            path('M640 540 H860 L838 760 H662 Z', C.leaf) + rect(626, 512, 248, 40, C.canopy, 'rx="12"') +
            rect(700, 596, 100, 76, C.white, 'rx="8"') + line('M722 620 H778 M722 646 H760', C.canopy, 8)
          : oval(740, 790, 270, 44, '#8C7B55') +
            path('M520 780 C560 700 640 690 690 720 C730 650 830 660 860 730 C930 720 970 760 980 790 Z', '#4F5B53') +
            path('M640 760 C620 690 680 680 670 610 C730 650 730 700 720 760 Z', C.clay) + path('M760 764 C740 700 800 690 796 640 C850 680 856 720 836 764 Z', C.sun) +
            path('M684 760 C676 724 704 712 700 684 C728 704 724 736 714 760 Z', C.sunLight) +
            puff(720, 540, 70, 0.55) + puff(800, 450, 95, 0.5) + puff(700, 360, 105, 0.42) + puff(840, 270, 125, 0.34) + puff(720, 170, 140, 0.26))
      )
    },
    // An old battery unit on a shelf.
    (fixed) =>
      room('#E6EBE7', '#C2CEC6') + rect(180, 600, 840, 34, C.clay, 'rx="8"') + line('M240 634 V840 M960 634 V840', C.clayDark, 20) +
      (fixed
        ? rect(400, 330, 400, 270, C.leaf, 'rx="16"') + rect(440, 370, 180, 90, C.mint, 'rx="8"') + line('M462 432 l34 -30 l28 16 l44 -34', C.canopy, 8) +
          `<circle cx="700" cy="414" r="24" fill="${C.mint}"/>` + line('M440 510 H760 M440 550 H760', C.canopy, 10) + line('M800 520 C900 520 900 300 1200 300', C.canopy, 14)
        : rect(400, 330, 400, 270, C.steelDark, 'rx="16"') + rect(440, 370, 180, 90, C.ink, 'rx="8"') + `<circle cx="700" cy="414" r="24" fill="${C.clay}"/>` +
          line('M440 510 H760 M440 550 H700', '#4F6158', 10) + line('M560 332 l30 60 l-24 40 l34 60', C.ink, 8) +
          path('M430 600 C440 660 470 640 474 700 C478 730 520 724 516 690 C512 650 560 650 560 600 Z', C.dry) +
          line('M470 290 q26 -40 0 -80 q-26 -40 0 -80 M600 280 q26 -40 0 -80 q-26 -40 0 -80 M730 290 q26 -40 0 -80 q-26 -40 0 -80', C.smoke, 18, 'opacity="0.7"') +
          line('M800 520 C880 520 860 620 900 640', C.ink, 14) + line('M900 640 l26 -14 M900 640 l22 20', C.clay, 8)),
  ],
}

const sampleTag = `<g><rect x="28" y="828" width="172" height="46" rx="8" fill="${C.ink}" opacity="0.82"/><text x="114" y="861" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="28" font-weight="700" letter-spacing="3" fill="#ffffff">SAMPLE</text></g>`

const draw = (body, width = W, height = H) =>
  sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${body}</svg>`))
    .jpeg({ quality: 90 })
    .toBuffer()

export const drawScene = (category, variant, fixed) => draw(SCENES[category][variant](fixed) + sampleTag)

// Real photographs, downloaded by scripts/fetch-photos.js. Each entry is one before-and-after pair,
// so a sample issue shows the same place broken and then fixed. Categories missing here use the
// drawings above, and so does any pair whose files have not been downloaded.
const PHOTO_DIR = nodePath.join(import.meta.dirname, 'photos')
const PHOTO_PAIRS = {
  water: [
    ['water-before-1.jpg', 'water-after-1.jpg'],
    ['water-before-2.jpg', 'water-after-2.jpg'],
    ['water-before-3.jpg', 'water-after-3.jpg'],
  ],
  electricity: [
    ['electricity-before-1.jpg', 'electricity-after-1.jpg'],
    ['electricity-before-2.jpg', 'electricity-after-2.jpg'],
  ],
}

const hasPhoto = (file) => existsSync(nodePath.join(PHOTO_DIR, file))

// Puts a small SAMPLE label in the corner of a real photo, so demo data can never be mistaken for a
// real report. The label is sized from the photo itself, and the subject stays uncovered.
async function labelPhoto(file) {
  const image = sharp(nodePath.join(PHOTO_DIR, file)).rotate()
  const { width = W, height = H } = await image.metadata()
  const box = Math.max(120, Math.round(width * 0.15))
  const tall = Math.round(box * 0.28)
  const pad = Math.round(width * 0.022)
  const label = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${box}" height="${tall}">` +
      `<rect x="0" y="0" width="${box}" height="${tall}" rx="${Math.round(tall * 0.22)}" fill="${C.ink}" opacity="0.82"/>` +
      `<text x="${box / 2}" y="${Math.round(tall * 0.72)}" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" ` +
      `font-size="${Math.round(tall * 0.58)}" font-weight="700" letter-spacing="${Math.round(tall * 0.1)}" fill="#ffffff">SAMPLE</text></svg>`,
  )
  return image
    .composite([{ input: label, top: height - tall - pad, left: pad }])
    .jpeg({ quality: 82, mozjpeg: true })
    .toBuffer()
}

// Saves one small shared set: { water: { before: [url, url], after: [url, url] }, ... }.
// Real photos come first, and a drawing fills in wherever there is no photo.
export async function saveSampleScenes() {
  const saved = {}
  for (const category of Object.keys(SCENES)) {
    const before = []
    const after = []
    for (const [brokenFile, fixedFile] of PHOTO_PAIRS[category] ?? []) {
      // Both halves must be there, or the before-and-after slider would compare a photo with a drawing.
      if (!hasPhoto(brokenFile) || !hasPhoto(fixedFile)) continue
      before.push(await savePhoto(await labelPhoto(brokenFile)))
      after.push(await savePhoto(await labelPhoto(fixedFile)))
    }
    for (let variant = 0; variant < SCENES[category].length; variant += 1) {
      before.push(await savePhoto(await drawScene(category, variant, false)))
      after.push(await savePhoto(await drawScene(category, variant, true)))
    }
    saved[category] = { before, after }
  }
  return saved
}

const escapeXml = (value) => String(value).replace(/[<>&"']/g, (char) => `&#${char.charCodeAt(0)};`)

const figure = (x, y, s, shirt, skin = '#D9B08C', hair = C.ink) =>
  `<g transform="translate(${x} ${y}) scale(${s})">${path('M-120 230 C-120 120 -60 90 0 90 S120 120 120 230 Z', shirt)}${rect(-26, 50, 52, 60, skin, 'rx="22"')}${oval(0, 10, 62, 72, skin)}${path('M-68 14 C-84 -106 84 -106 68 14 C54 -26 -20 -34 -68 14 Z', hair)}</g>`

// A plain drawn figure for sample staff. Not based on anyone.
export async function saveSamplePortrait(index = 0) {
  const looks = [
    [C.mint, C.leaf, '#D9B08C'], ['#F3E3C3', C.clay, '#C99A73'], ['#D6E6EF', C.canopy, '#E0BA98'], ['#E9E2D3', '#33769F', '#B98A63'],
  ]
  const [background, shirt, skin] = looks[index % looks.length]
  return savePhoto(await draw(rect(0, 0, 600, 600, background) + figure(300, 270, 1.45, shirt, skin), 600, 600), { size: 600 })
}

// A made-up ID card. The word SAMPLE is printed across it so it can never pass for a real one.
export function makeSampleIdCard({ name, idNumber, department = 'Sample department' }) {
  const font = 'font-family="Segoe UI, Arial, sans-serif"'
  const row = (label, value, y) =>
    `<text x="380" y="${y}" ${font} font-size="24" fill="#52635A">${label}</text><text x="380" y="${y + 40}" ${font} font-size="34" font-weight="600" fill="${C.ink}">${escapeXml(value)}</text>`
  return draw(
    rect(0, 0, 1000, 630, C.white) + rect(0, 0, 1000, 120, C.canopy) +
      `<text x="40" y="76" ${font} font-size="42" font-weight="700" fill="#ffffff">Sample College ID card</text>` +
      rect(50, 170, 270, 330, C.mint, 'rx="12"') + figure(185, 308, 0.83, C.leaf) +
      row('Name', name, 200) + row('ID number', idNumber, 310) + row('Department', department, 420) +
      rect(0, 560, 1000, 70, C.mint) + `<text x="40" y="605" ${font} font-size="26" fill="${C.canopy}">Made up for the GreenCampus demo. Not a real ID card.</text>` +
      `<text x="500" y="390" ${font} font-size="190" font-weight="800" text-anchor="middle" fill="#B91C1C" opacity="0.2" transform="rotate(-18 500 340)">SAMPLE</text>`,
    1000,
    630,
  )
}
