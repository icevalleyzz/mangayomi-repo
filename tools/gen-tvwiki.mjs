// Generates the three tvwiki27.site sources from tools/tvwiki.template.js.
// Run: node tools/gen-tvwiki.mjs
import { readFileSync, writeFileSync, copyFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const template = readFileSync(join(root, "tools", "tvwiki.template.js"), "utf8");
const icon = join(root, "src", "icon", "tvwiki.png");
if (!existsSync(icon)) throw new Error("Missing src/icon/tvwiki.png");

const sources = [
    {
        file: "tvwiki_anime",
        id: 388019865,
        name: "티비위키 애니",
        boards: [["animation", "일반 애니메이션"], ["ani_movie", "극장판 애니메이션"]]
    },
    {
        file: "tvwiki_movie",
        id: 501343824,
        name: "티비위키 영화",
        boards: [["movie", "영화"], ["kor_movie", "한국영화"]]
    },
    {
        file: "tvwiki_drama",
        id: 1703834777,
        name: "티비위키 드라마",
        boards: [["drama", "드라마"], ["world", "해외드라마"], ["short_drama", "숏폼 드라마"], ["old_drama", "추억의 드라마"]]
    }
];

for (const source of sources) {
    const code = template
        .replace("__ID__", String(source.id))
        .replace("__NAME__", source.name)
        .replace("__ICON__", source.file)
        .replace("__BOARDS__", JSON.stringify(source.boards));
    writeFileSync(join(root, "src", "anime", source.file + ".js"), code, "utf8");
    copyFileSync(icon, join(root, "src", "icon", source.file + ".png"));
    console.log("wrote", "src/anime/" + source.file + ".js", "and icon");
}
