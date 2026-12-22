/* The three typefaces, served from this site (2026-12-21). They came from Google Fonts: its
   stylesheet held up the first paint of the script-free pages, and its files then landed
   late and re-wrapped the text, a layout shift of up to 0.40 on a slow phone where 0.1 is
   the "good" line. The files in src/assets/fonts/ are Google's own latin subsets, unchanged,
   one variable file per family. Each family's Open Font License ships beside them. */
export const FONT_DIR = "fonts";
const FACES = [
  { family: "Cinzel", weight: "500 700", file: "cinzel-latin.woff2" },
  { family: "Inter", weight: "400 700", file: "inter-latin.woff2" },
  { family: "JetBrains Mono", weight: "400 700", file: "jetbrains-mono-latin.woff2" }
];
export const FONT_FILES = FACES.map(face => face.file);
export const FONT_ASSETS = [...FONT_FILES, "OFL-cinzel.txt", "OFL-inter.txt", "OFL-jetbrains-mono.txt"];
export const fontAssetType = name => name.endsWith(".woff2") ? "font/woff2" : "text/plain; charset=utf-8";

const faceRules = (base, display) => `<style>\n${FACES.map(({ family, weight, file }) =>
  `@font-face{font-family:'${family}';font-style:normal;font-weight:${weight};font-display:${display};src:url(${base}${FONT_DIR}/${file}) format('woff2')}`).join("\n")}\n</style>`;

/** The tracker's font rules. Its page start decides when to show the text, so a late font may
    still swap in. No preload: opened from disk, Safari then refuses the fonts altogether. */
export const trackerFontsHTML = () => faceRules("", "swap");

/** A script-free page's font rules, where `base` is the path from that page to the site root.
    `optional` keeps the text still: a font that is not in by the first paint is left for the
    next page, never swapped in under the reader. The preloads usually get it in by then. */
export const staticFontsHTML = base => FONT_FILES.map(file =>
  `<link rel="preload" as="font" type="font/woff2" href="${base}${FONT_DIR}/${file}" crossorigin>\n`).join("") + faceRules(base, "optional");
