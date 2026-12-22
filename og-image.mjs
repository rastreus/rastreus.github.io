#!/usr/bin/env node
/* rastreus.com — the share card, drawn by script.

   Writes og-image.svg (the master) and og-image.png (1200×630) beside this file:

     node og-image.mjs

   Node only, no packages; the PNG is a headless Chrome screenshot of the SVG, so set
   CHROME if Chrome is not in the usual macOS place. Run it by hand, never as a build step.

   The card is a cross-section of Strata: the four layers whose keepers hold the chimes,
   Sky to Deep, at the densities of the home page's core sample (2, 5, 8, and 13 of 16 on
   the 4×4 Bayer matrix), with Mola Strata asleep on the lowest.

   Everything that matters stands on the centre line, inside the middle 630×630 that
   square-cropping platforms keep. Only the layers and their chimes run on past it. */
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const here = (name) => fileURLToPath(new URL(name, import.meta.url));

const W = 1200;
const H = 630;
const BG = '#fcfcfa'; // --bg
const INK = '#161613'; // --ink
const ACCENT = '#7a3b1e'; // --accent

/* ---------- The layers ---------- */
const BLOCK = 15; // divides the card and its centre square alike, so neither cuts a block
const COLS = W / BLOCK;
const ROWS = H / BLOCK; // ten to a layer, and one more of Sky and of the Deep
const DENSITY = [2, 5, 8, 13]; // of 16: Sky, Grown Country, Stone Country, The Deep
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]; // as in dither.js

const MOLA = { x: W / 2, y: 464, r: 138, px: 5 }; // the medallion, and her pixel size
const HALO = 10; // clear paper around the medallion

// The layers thin out to paper toward the centre line, the deeper reaching further in
const smooth = (a, b, v) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const EDGE = [[300, 620], [280, 560], [90, 480], [-1, 0]]; // from the centre: each begins, is whole

/* One terracotta bar to a layer: the four chimes, longer with depth */
const CHIMES = [[77, 4, 3], [74, 14, 6], [70, 24, 10], [57, 34, 23]]; // column, row, length

const ink = [];
const ember = [];
const onChime = (c, r, grow) => CHIMES.some(([x, y, n]) =>
  r >= y - grow && r <= y + grow && c >= x - grow && c < x + n + grow);

for (let r = 0; r < ROWS; r++) {
  for (let c = 0; c < COLS; c++) {
    if (onChime(c, r, 0)) { ember.push([c, r]); continue; }
    if (onChime(c, r, 1)) continue;
    const x = (c + 0.5) * BLOCK;
    const y = (r + 0.5) * BLOCK;
    // Whole blocks only: one is drawn if no part of it enters the halo
    const near = Math.hypot(
      Math.max(0, Math.abs(x - MOLA.x) - BLOCK / 2),
      Math.max(0, Math.abs(y - MOLA.y) - BLOCK / 2)
    );
    if (near < MOLA.r + HALO) continue;
    const layer = Math.min(3, Math.max(0, Math.floor((r - 1) / 10)));
    const level = DENSITY[layer] * smooth(EDGE[layer][0], EDGE[layer][1], Math.abs(x - W / 2));
    if (BAYER[(r % 4) * 4 + (c % 4)] + 0.5 < level) ink.push([c, r]);
  }
}

// Neighbouring blocks in a row become one run
function runs(cells) {
  const lines = new Map();
  for (const [c, r] of cells) {
    const line = lines.get(r) ?? lines.set(r, []).get(r);
    const last = line.at(-1);
    if (last && last[0] + last[1] === c) last[1]++;
    else line.push([c, 1]);
  }
  return [...lines].map(([r, line]) =>
    line.map(([c, n]) => `M${c} ${r}h${n}v1h-${n}z`).join('')).join('\n      ');
}

/* ---------- Mola Strata ----------
   Her pixels are read from avatar.svg, never redrawn. Her eye is shut the way blink.js
   shuts it: its box for her, its lid and lash, on her own 64-pixel grid. */
const mola = Array.from({ length: 64 }, () => Array(64).fill(false));
for (const [, x, y, w, h] of readFileSync(here('avatar.svg'), 'utf8')
  .split('fill="#000000"')[1]
  .matchAll(/<rect x="(\d+)" y="(\d+)" width="(\d+)" height="(\d+)"/g)) {
  for (let j = 0; j < +h; j++) for (let i = 0; i < +w; i++) mola[+y + j][+x + i] = true;
}
{
  const [x0, y0, x1, y1] = [16, 28, 23, 32];
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  const rx = (x1 - x0 + 1) / 2;
  const ry = (y1 - y0 + 1) / 2;
  for (let x = x0; x <= x1; x++) {
    const half = ry * (1 - Math.abs((x - cx) / rx) ** 6) ** (1 / 6);
    const line = Math.round(cy + 0.32 * half);
    for (let y = Math.round(cy - half + 0.5); y <= Math.round(cy + half - 0.5); y++) {
      mola[y][x] = y === line;
    }
  }
}
const molaCells = mola.flatMap((row, y) => row.flatMap((on, x) => (on ? [[x, y]] : [])));
// Centred on her drawn extent, to a whole pixel, not on the square she is drawn in
const mid = (i) => {
  const at = molaCells.map((cell) => cell[i]);
  return (Math.min(...at) + Math.max(...at) + 1) / 2;
};
const molaX = Math.round(MOLA.x - mid(0) * MOLA.px);
const molaY = Math.round(MOLA.y - mid(1) * MOLA.px);

/* ---------- The words ----------
   Cormorant Garamond Medium and Medium Italic (SIL Open Font License), as outlines at
   1000 units to the em, so the card needs no font and no network. */
const TITLE = 'M154 -513Q154 -473 174 -444Q194 -415 226 -392Q258 -370 294 -348Q331 -326 366 -301Q400 -276 422 -242Q445 -209 445 -161Q445 -112 420 -73Q394 -34 348 -11Q301 12 236 12Q210 12 184 8Q157 3 133 -5Q109 -13 89 -25Q85 -28 82 -32Q80 -36 80 -44L70 -187Q69 -192 74 -192Q80 -193 81 -189Q90 -158 105 -126Q120 -94 141 -68Q162 -41 192 -24Q221 -7 260 -7Q287 -7 312 -17Q338 -27 354 -50Q370 -74 370 -116Q370 -164 349 -197Q328 -230 295 -254Q262 -278 225 -300Q190 -322 158 -346Q125 -370 105 -402Q85 -433 85 -478Q85 -532 114 -567Q142 -602 186 -619Q231 -636 278 -636Q309 -636 341 -630Q373 -624 399 -613Q408 -609 411 -604Q414 -600 414 -595L419 -470Q419 -467 414 -466Q409 -465 407 -469Q404 -486 394 -512Q384 -537 367 -562Q350 -586 324 -602Q297 -619 259 -619Q224 -619 201 -604Q178 -590 166 -566Q154 -543 154 -513ZM656 12Q632 12 609 4Q586 -3 572 -22Q557 -41 557 -73L557 -304Q557 -327 553 -339Q549 -351 538 -355Q527 -359 505 -359Q502 -359 502 -366Q502 -374 505 -374Q549 -375 576 -396Q604 -416 611 -452Q612 -455 619 -455Q626 -455 626 -452L626 -107Q626 -66 646 -47Q667 -28 703 -28Q728 -28 748 -37Q769 -46 782 -56Q786 -59 790 -54Q793 -50 789 -47Q752 -16 721 -2Q690 12 656 12ZM759 -337Q719 -346 682 -349Q645 -352 604 -352L604 -375Q644 -375 682 -378Q719 -381 762 -385Q765 -385 767 -378Q769 -371 769 -362Q769 -354 766 -345Q763 -336 759 -337ZM926 -271L920 -282Q958 -328 983 -352Q1008 -376 1026 -386Q1044 -395 1060 -395Q1081 -395 1102 -382Q1123 -369 1123 -349Q1123 -334 1113 -324Q1103 -313 1086 -313Q1070 -313 1060 -322Q1051 -331 1042 -340Q1032 -348 1016 -348Q1008 -348 998 -343Q988 -338 972 -322Q955 -305 926 -271ZM820 0Q817 0 817 -6Q817 -12 820 -12Q856 -12 868 -26Q879 -39 879 -81L879 -276Q879 -308 872 -323Q864 -338 846 -338Q836 -338 823 -334Q810 -331 793 -324Q789 -322 787 -328Q785 -333 788 -335L911 -394Q915 -395 917 -395Q926 -395 937 -373Q948 -351 948 -310L948 -81Q948 -53 956 -38Q963 -23 984 -18Q1004 -12 1043 -12Q1046 -12 1046 -6Q1046 0 1043 0Q1017 0 984 -1Q951 -2 914 -2Q887 -2 862 -1Q838 0 820 0ZM1417 6Q1413 8 1408 8Q1393 8 1380 -14Q1366 -37 1366 -79L1366 -262Q1366 -324 1350 -350Q1335 -377 1308 -377Q1283 -377 1268 -364Q1253 -350 1246 -332Q1240 -315 1237 -300Q1235 -281 1226 -268Q1216 -255 1194 -255Q1174 -255 1165 -265Q1156 -275 1156 -287Q1156 -308 1176 -327Q1195 -346 1225 -362Q1255 -378 1288 -387Q1320 -396 1346 -396Q1387 -396 1410 -370Q1434 -343 1434 -292L1434 -108Q1434 -75 1443 -59Q1452 -43 1472 -43Q1489 -43 1516 -54Q1520 -56 1522 -50Q1525 -45 1520 -43L1417 6ZM1233 7Q1193 7 1172 -13Q1152 -33 1152 -63Q1152 -87 1165 -104Q1178 -120 1202 -133Q1227 -146 1262 -159L1376 -201L1379 -188L1288 -151Q1273 -145 1260 -137Q1248 -129 1240 -118Q1232 -106 1232 -90Q1232 -66 1248 -50Q1264 -35 1287 -35Q1296 -35 1306 -38Q1316 -41 1330 -49L1389 -86L1391 -72L1318 -24Q1295 -7 1276 0Q1256 7 1233 7ZM1678 12Q1654 12 1631 4Q1608 -3 1594 -22Q1579 -41 1579 -73L1579 -304Q1579 -327 1575 -339Q1571 -351 1560 -355Q1549 -359 1527 -359Q1524 -359 1524 -366Q1524 -374 1527 -374Q1571 -375 1598 -396Q1626 -416 1633 -452Q1634 -455 1641 -455Q1648 -455 1648 -452L1648 -107Q1648 -66 1668 -47Q1689 -28 1725 -28Q1750 -28 1770 -37Q1791 -46 1804 -56Q1808 -59 1812 -54Q1815 -50 1811 -47Q1774 -16 1743 -2Q1712 12 1678 12ZM1781 -337Q1741 -346 1704 -349Q1667 -352 1626 -352L1626 -375Q1666 -375 1704 -378Q1741 -381 1784 -385Q1787 -385 1789 -378Q1791 -371 1791 -362Q1791 -354 1788 -345Q1785 -336 1781 -337ZM2115 6Q2111 8 2106 8Q2091 8 2078 -14Q2064 -37 2064 -79L2064 -262Q2064 -324 2048 -350Q2033 -377 2006 -377Q1981 -377 1966 -364Q1951 -350 1944 -332Q1938 -315 1935 -300Q1933 -281 1924 -268Q1914 -255 1892 -255Q1872 -255 1863 -265Q1854 -275 1854 -287Q1854 -308 1874 -327Q1893 -346 1923 -362Q1953 -378 1986 -387Q2018 -396 2044 -396Q2085 -396 2108 -370Q2132 -343 2132 -292L2132 -108Q2132 -75 2141 -59Q2150 -43 2170 -43Q2187 -43 2214 -54Q2218 -56 2220 -50Q2223 -45 2218 -43L2115 6ZM1931 7Q1891 7 1870 -13Q1850 -33 1850 -63Q1850 -87 1863 -104Q1876 -120 1900 -133Q1925 -146 1960 -159L2074 -201L2077 -188L1986 -151Q1971 -145 1958 -137Q1946 -129 1938 -118Q1930 -106 1930 -90Q1930 -66 1946 -50Q1962 -35 1985 -35Q1994 -35 2004 -38Q2014 -41 2028 -49L2087 -86L2089 -72L2016 -24Q1993 -7 1974 0Q1954 7 1931 7Z';
const SITE = 'M118 -9L108 -10Q117 -57 131 -110Q145 -163 163 -214Q181 -264 202 -305Q223 -346 246 -370Q268 -395 292 -395Q306 -395 320 -388Q335 -380 344 -367Q353 -354 350 -338Q348 -325 338 -316Q329 -307 314 -307Q299 -307 290 -315Q282 -323 276 -331Q269 -339 258 -339Q245 -339 229 -316Q213 -293 196 -256Q179 -219 164 -174Q148 -130 136 -86Q124 -43 118 -9ZM79 8Q63 8 58 6Q53 4 53 1Q53 -2 58 -26Q64 -50 68 -74L104 -271Q110 -304 108 -321Q107 -338 101 -346Q95 -353 86 -353Q74 -353 58 -342Q43 -330 27 -315Q24 -312 20 -316Q16 -320 19 -323Q51 -360 78 -378Q105 -395 131 -395Q150 -395 160 -384Q171 -373 172 -347Q174 -321 166 -276L118 -9Q115 8 79 8ZM393 13Q360 13 342 -11Q325 -35 332 -91Q340 -144 367 -198Q394 -252 432 -298Q471 -344 515 -372Q559 -399 599 -399Q618 -399 637 -392Q656 -385 670 -370Q683 -354 685 -328L637 -357Q651 -359 668 -374Q685 -388 693 -407Q695 -410 700 -408Q706 -407 705 -405L647 -89Q637 -34 660 -34Q671 -34 688 -46Q704 -58 723 -77Q726 -80 730 -76Q734 -72 731 -69Q699 -32 672 -12Q645 9 619 9Q592 9 584 -14Q576 -36 585 -89L609 -229L627 -246Q600 -168 560 -110Q521 -51 478 -19Q434 13 393 13ZM438 -44Q465 -44 493 -64Q521 -85 546 -119Q572 -153 590 -193Q609 -233 616 -269Q624 -309 610 -334Q595 -360 560 -359Q527 -359 494 -331Q461 -303 435 -256Q409 -208 400 -147Q392 -93 402 -68Q412 -44 438 -44ZM842 11Q802 11 773 -8Q744 -27 748 -54Q750 -70 760 -78Q771 -86 783 -86Q798 -86 806 -75Q814 -64 822 -50Q829 -37 842 -26Q854 -15 878 -15Q902 -15 916 -28Q930 -42 933 -69Q938 -100 924 -122Q910 -145 888 -164Q865 -182 843 -200Q821 -219 808 -242Q796 -265 802 -297Q807 -326 828 -348Q848 -371 878 -384Q907 -396 940 -396Q979 -396 1004 -381Q1029 -366 1026 -343Q1023 -327 1012 -319Q1001 -311 991 -311Q973 -311 964 -320Q956 -330 950 -342Q943 -354 932 -363Q922 -372 901 -372Q883 -372 870 -362Q857 -352 855 -335Q850 -306 864 -284Q877 -262 900 -243Q922 -224 944 -204Q967 -185 980 -161Q993 -137 988 -105Q983 -77 963 -50Q943 -23 912 -6Q881 11 842 11ZM1158 12Q1137 12 1118 4Q1100 -3 1091 -23Q1082 -43 1088 -80L1130 -306Q1137 -342 1131 -351Q1125 -360 1096 -360Q1092 -360 1093 -367Q1094 -374 1097 -374Q1136 -374 1162 -398Q1189 -421 1201 -454Q1202 -458 1210 -457Q1219 -456 1218 -453L1156 -106Q1149 -67 1160 -49Q1172 -31 1203 -31Q1229 -31 1252 -43Q1274 -55 1296 -73Q1298 -75 1302 -71Q1306 -67 1304 -65Q1258 -24 1224 -6Q1189 12 1158 12ZM1304 -340Q1302 -340 1282 -343Q1263 -346 1236 -348Q1210 -351 1185 -351L1187 -376Q1215 -376 1244 -378Q1274 -380 1298 -382Q1321 -384 1330 -384Q1334 -384 1336 -381Q1338 -378 1337 -374Q1335 -366 1325 -353Q1315 -340 1304 -340ZM1440 -9L1430 -10Q1439 -57 1453 -110Q1467 -163 1485 -214Q1503 -264 1524 -305Q1545 -346 1568 -370Q1590 -395 1614 -395Q1628 -395 1642 -388Q1657 -380 1666 -367Q1675 -354 1672 -338Q1670 -325 1660 -316Q1651 -307 1636 -307Q1621 -307 1612 -315Q1604 -323 1598 -331Q1591 -339 1580 -339Q1567 -339 1551 -316Q1535 -293 1518 -256Q1501 -219 1486 -174Q1470 -130 1458 -86Q1446 -43 1440 -9ZM1401 8Q1385 8 1380 6Q1375 4 1375 1Q1375 -2 1380 -26Q1386 -50 1390 -74L1426 -271Q1432 -304 1430 -321Q1429 -338 1423 -346Q1417 -353 1408 -353Q1396 -353 1380 -342Q1365 -330 1349 -315Q1346 -312 1342 -316Q1338 -320 1341 -323Q1373 -360 1400 -378Q1427 -395 1453 -395Q1472 -395 1482 -384Q1493 -373 1494 -347Q1496 -321 1488 -276L1440 -9Q1437 8 1401 8ZM1796 12Q1741 12 1710 -16Q1679 -44 1670 -89Q1660 -134 1669 -185Q1676 -223 1697 -261Q1718 -299 1749 -330Q1780 -361 1819 -380Q1858 -399 1902 -399Q1940 -399 1958 -384Q1977 -370 1974 -345Q1970 -321 1946 -298Q1923 -275 1886 -257Q1849 -239 1803 -226Q1757 -213 1709 -208L1711 -221Q1786 -232 1837 -256Q1888 -281 1896 -324Q1902 -349 1888 -360Q1875 -372 1855 -372Q1825 -372 1802 -351Q1779 -330 1764 -295Q1749 -260 1742 -218Q1732 -164 1740 -120Q1748 -77 1773 -51Q1798 -25 1840 -25Q1863 -25 1888 -32Q1914 -39 1938 -58Q1940 -60 1944 -56Q1947 -52 1945 -49Q1907 -16 1870 -2Q1832 12 1796 12ZM2106 13Q2064 13 2048 -18Q2032 -50 2046 -119L2082 -297Q2087 -327 2082 -340Q2078 -352 2066 -352Q2056 -352 2040 -340Q2024 -328 2005 -309Q2001 -305 1997 -309Q1993 -313 1997 -317Q2030 -355 2056 -375Q2083 -395 2110 -395Q2136 -395 2145 -373Q2154 -351 2143 -297L2111 -138Q2099 -83 2108 -57Q2118 -31 2145 -31Q2176 -31 2210 -72Q2243 -112 2273 -189Q2303 -266 2323 -377L2337 -376Q2318 -259 2282 -172Q2247 -84 2202 -36Q2157 13 2106 13ZM2305 9Q2278 9 2270 -13Q2263 -35 2272 -84L2323 -377Q2326 -394 2363 -394Q2379 -394 2384 -392Q2389 -390 2389 -387Q2389 -384 2384 -361Q2379 -338 2374 -312L2333 -89Q2324 -33 2349 -33Q2360 -33 2377 -44Q2394 -56 2415 -77Q2418 -81 2422 -76Q2426 -72 2423 -69Q2388 -29 2360 -10Q2332 9 2305 9ZM2537 11Q2497 11 2468 -8Q2439 -27 2443 -54Q2445 -70 2456 -78Q2466 -86 2478 -86Q2493 -86 2501 -75Q2509 -64 2516 -50Q2524 -37 2536 -26Q2549 -15 2573 -15Q2597 -15 2611 -28Q2625 -42 2628 -69Q2633 -100 2619 -122Q2605 -145 2582 -164Q2560 -182 2538 -200Q2516 -219 2504 -242Q2491 -265 2497 -297Q2502 -326 2522 -348Q2543 -371 2572 -384Q2602 -396 2635 -396Q2674 -396 2699 -381Q2724 -366 2721 -343Q2718 -327 2707 -319Q2696 -311 2686 -311Q2668 -311 2660 -320Q2651 -330 2644 -342Q2638 -354 2628 -363Q2617 -372 2596 -372Q2578 -372 2565 -362Q2552 -352 2550 -335Q2545 -306 2558 -284Q2572 -262 2594 -243Q2617 -224 2640 -204Q2662 -185 2675 -161Q2688 -137 2683 -105Q2678 -77 2658 -50Q2638 -23 2607 -6Q2576 11 2537 11ZM2801 10Q2779 10 2766 -2Q2754 -15 2754 -37Q2754 -58 2766 -70Q2779 -82 2801 -82Q2823 -82 2835 -70Q2847 -58 2847 -37Q2847 10 2801 10ZM3078 13Q3034 13 3006 -6Q2979 -26 2964 -58Q2950 -89 2948 -127Q2945 -165 2953 -202Q2965 -264 3000 -308Q3035 -352 3080 -376Q3126 -399 3170 -399Q3194 -399 3215 -392Q3236 -385 3248 -371Q3261 -357 3259 -337Q3258 -322 3248 -312Q3238 -301 3220 -301Q3202 -301 3193 -312Q3184 -323 3180 -337Q3176 -350 3166 -362Q3156 -375 3132 -375Q3104 -375 3082 -356Q3060 -338 3046 -306Q3032 -274 3024 -234Q3015 -179 3022 -132Q3028 -84 3054 -55Q3079 -26 3126 -26Q3155 -26 3181 -39Q3207 -52 3226 -67Q3229 -69 3233 -65Q3237 -61 3234 -58Q3195 -21 3155 -4Q3115 13 3078 13ZM3411 14Q3361 14 3330 -14Q3298 -42 3288 -89Q3277 -136 3287 -193Q3299 -252 3330 -298Q3361 -345 3406 -372Q3450 -399 3501 -399Q3554 -399 3586 -371Q3618 -343 3628 -296Q3639 -249 3628 -193Q3615 -128 3581 -82Q3547 -35 3502 -10Q3457 14 3411 14ZM3446 -11Q3484 -11 3515 -48Q3546 -84 3558 -149Q3565 -189 3564 -228Q3562 -268 3551 -302Q3540 -335 3520 -355Q3500 -375 3470 -375Q3433 -375 3402 -339Q3370 -303 3357 -236Q3349 -195 3351 -156Q3353 -116 3364 -83Q3376 -50 3396 -30Q3417 -11 3446 -11ZM4195 9Q4167 9 4160 -14Q4153 -37 4162 -89L4191 -248Q4200 -302 4193 -328Q4186 -355 4161 -355Q4132 -355 4100 -316Q4067 -276 4038 -198Q4008 -121 3988 -9L3974 -10Q3994 -128 4028 -216Q4063 -304 4107 -352Q4151 -399 4199 -399Q4239 -399 4254 -368Q4268 -337 4255 -267L4223 -89Q4218 -59 4222 -46Q4227 -34 4238 -34Q4249 -34 4264 -46Q4280 -58 4300 -77Q4304 -81 4308 -77Q4312 -73 4308 -69Q4276 -32 4249 -12Q4222 9 4195 9ZM3728 8Q3712 8 3707 6Q3702 4 3702 1Q3702 -2 3708 -24Q3713 -47 3717 -71L3758 -297Q3768 -353 3742 -353Q3731 -353 3714 -342Q3697 -330 3676 -309Q3673 -305 3669 -310Q3665 -314 3668 -317Q3703 -357 3732 -376Q3760 -395 3787 -395Q3814 -395 3822 -373Q3829 -351 3820 -302L3768 -9Q3764 8 3728 8ZM3949 8Q3933 8 3928 6Q3923 4 3923 1Q3923 -2 3928 -26Q3934 -50 3938 -74L3971 -249Q3979 -303 3972 -329Q3964 -355 3940 -355Q3911 -355 3878 -314Q3845 -273 3816 -196Q3787 -119 3768 -9L3753 -10Q3773 -127 3808 -214Q3842 -302 3886 -350Q3930 -399 3979 -399Q4017 -399 4032 -368Q4048 -338 4035 -268L3988 -9Q3986 8 3949 8Z';

// Each word is set by its ink: centred, WORDS.width wide, its lowest point on a given line
const WORDS = { width: 528, title: 201, site: 297 };
const setWord = (d, bottom) => {
  const n = d.match(/-?[\d.]+/g).map(Number); // M, L, and Q only, so x and y alternate
  const xs = n.filter((_, i) => i % 2 === 0);
  const ys = n.filter((_, i) => i % 2 === 1);
  const [left, right] = [Math.min(...xs), Math.max(...xs)];
  const scale = WORDS.width / (right - left);
  const at = [W / 2 - (left + right) / 2 * scale, bottom - Math.max(...ys) * scale];
  return `translate(${at.map((v) => v.toFixed(2)).join(' ')}) scale(${scale.toFixed(5)})`;
};

// The same words as og:image:alt on every page
const label = 'Link-preview card: Strata in large serif type at the centre, with rastreus.com in italic beneath it at the same width. Below them the 1-bit sunfish-spirit Mola Strata sleeps, eye shut, in a round medallion set into the lowest of four layers of square dither, which run from sparse at the top to nearly solid at the bottom and leave clear paper around the words, each with one terracotta bar at the right edge.';

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${label}">
  <!-- Drawn by og-image.mjs; change that and run it, not this file. -->
  <rect width="${W}" height="${H}" fill="${BG}"/>
  <!-- The four layers, Sky to Deep, in ${BLOCK}px blocks -->
  <g transform="scale(${BLOCK})" shape-rendering="crispEdges">
    <path fill="${INK}" d="
      ${runs(ink)}"/>
    <!-- The four chimes -->
    <path fill="${ACCENT}" d="
      ${runs(ember)}"/>
  </g>
  <!-- Mola Strata, asleep, at ${MOLA.px}px to the pixel -->
  <circle cx="${MOLA.x}" cy="${MOLA.y}" r="${MOLA.r}" fill="#ffffff" stroke="#e3e1d8" stroke-width="1.5"/>
  <g transform="translate(${molaX} ${molaY}) scale(${MOLA.px})" shape-rendering="crispEdges">
    <path fill="${INK}" d="
      ${runs(molaCells)}"/>
  </g>
  <!-- Strata / rastreus.com -->
  <path fill="${INK}" transform="${setWord(TITLE, WORDS.title)}" d="${TITLE}"/>
  <path fill="${INK}" transform="${setWord(SITE, WORDS.site)}" d="${SITE}"/>
</svg>
`;
writeFileSync(here('og-image.svg'), svg);

const chrome = process.env.CHROME
  ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
execFileSync(chrome, [
  '--headless', '--hide-scrollbars', '--force-device-scale-factor=1',
  `--window-size=${W},${H}`, `--screenshot=${here('og-image.png')}`,
  new URL('og-image.svg', import.meta.url).href,
], { stdio: 'ignore' });

const png = readFileSync(here('og-image.png'));
const size = [png.readUInt32BE(16), png.readUInt32BE(20)];
if (size[0] !== W || size[1] !== H) throw new Error(`og-image.png is ${size.join('×')}`);
console.log(`og-image.svg, og-image.png ${size.join('×')}`);
