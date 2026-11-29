const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");

const ACCOUNT_ID = process.env.CLOUDFLARE_ACCOUNT_ID;
const API_TOKEN = process.env.CLOUDFLARE_API_TOKEN;

const API_BASE =
`https://api.cloudflare.com/client/v4/accounts/${ACCOUNT_ID}/ai/run`;

const TEXT_MODEL = "@cf/qwen/qwen3.8-27b";
const IMAGE_MODEL = "@cf/black-forest-labs/flux-1-schnell";

const SCENE_SECONDS = 4;
const TRANSITION_SECONDS = 0.6;

function randomNumber(max) {
return Math.floor(Math.random() * max);
}

function randomItem(items) {
return items[randomNumber(items.length)];
}

function timestampIST() {
const parts = new Intl.DateTimeFormat("en-GB", {
timeZone: "Asia/Kolkata",
year: "numeric",
month: "2-digit",
day: "2-digit",
hour: "2-digit",
minute: "2-digit",
second: "2-digit",
hourCycle: "h23"
}).formatToParts(new Date());

const p = Object.fromEntries(parts.map(x => [x.type, x.value]));

return `${p.year}-${p.month}-${p.day}_${p.hour}-${p.minute}-${p.second}`;
}

async function cloudflareRequest(model, body) {
const response = await fetch(`${API_BASE}/${model}`, {
method: "POST",
headers: {
Authorization: `Bearer ${API_TOKEN}`,
"Content-Type": "application/json"
},
body: JSON.stringify(body)
});

const data = await response.json();

if (!response.ok || !data.success) {
throw new Error(
`Cloudflare ${model} error: ${JSON.stringify(data.errors || data)}`
);
}

return data.result;
}

function parseJson(text) {
const cleaned = text
.replace(/```json/gi, "")
.replace(/```/g, "")
.trim();

const start = cleaned.indexOf("{");
const end = cleaned.lastIndexOf("}");

if (start < 0 || end < 0) {
throw new Error("AI did not return valid JSON.");
}

return JSON.parse(cleaned.slice(start, end + 1));
}

// Fallback creates fresh combinations if the text model is unavailable.
function createFallbackPlan() {
const places = [
"a misty mountain train station",
"a quiet Japanese street after rain",
"a small seaside town at sunset",
"a rooftop overlooking a glowing city",
"a forest road covered with autumn leaves",
"a hilltop surrounded by clouds",
"a lakeside village in winter",
"a beautiful old railway platform"
];

const weather = [
"gentle rain and soft fog",
"light snowfall",
"warm golden sunlight",
"a cloudy blue evening",
"a cool breeze with drifting flower petals",
"neon reflections after a night shower"
];

const styles = [
"high-quality cinematic Japanese anime film illustration",
"dreamy hand-painted anime movie artwork",
"romantic cinematic anime with detailed backgrounds",
"beautiful soft anime film art with atmospheric lighting"
];

const actions = [
"walking together while holding hands",
"sharing one umbrella and looking at each other",
"watching the distant horizon together",
"sitting beside each other in a quiet moment",
"looking back with a gentle smile",
"standing close as the wind moves their hair"
];

const selectedPlace = randomItem(places);
const selectedWeather = randomItem(weather);
const selectedStyle = randomItem(styles);

const moments = [
"A beautiful first meeting",
"A quiet moment together",
"A memory they never want to lose",
"A little walk with no destination",
"A moment before saying goodbye",
"A promise to meet again"
];

const scenes = moments.map((moment, index) => ({
visual_prompt:
`${selectedStyle}. ${moment}: a young adult romantic couple ` +
`${randomItem(actions)} at ${selectedPlace}. ` +
`${selectedWeather}. Scene ${index + 1} of a connected romantic story. ` +
`Vertical portrait composition, detailed environment, expressive faces, ` +
`beautiful cinematic lighting, original characters, no text, no watermark.`,
overlay: randomItem([
"Somewhere in my heart, it's always you.",
"I wish this moment could stay forever.",
"Some people feel like home.",
"Maybe some stories never really end.",
"In every lifetime, I'd look for you."
])
}));

return {
title: "A new romantic memory",
scenes,
caption: "Some moments become memories. Some people become home. ❤️",
hashtags: [
"#aestheticlove",
"#animecouple",
"#romanticvibes",
"#cinematicreels",
"#love"
]
};
}

async function generateCreativePlan() {
console.log("Asking AI to invent a completely new Reel concept...");

const variation = `${Date.now()}-${Math.random()}`;

const prompt = `
You are a creative director for an aesthetic romance Instagram page.

Create ONE completely original romantic short-film concept for an Instagram Reel.

Variation ID: ${variation}

Requirements:
- Invent a new story. Do not use a fixed genre list.
- Choose an unexpected location, weather, time of day and mood.
- It may be anime, cinematic illustration or dreamy romantic art.
- Create between 5 and 7 connected scenes.
- Every scene must have a visually different composition and action.
- Keep the same two fictional young adult characters throughout.
- Each visual_prompt must be detailed enough for an AI image generator.
- Each image must be portrait 9:16.
- Do not put written words, captions, logos or watermarks inside images.
- Add a short emotional English overlay line for each scene.
- Write a short original Instagram caption and 8 to 12 relevant hashtags.
- Do not copy an existing video or creator.

Return ONLY valid JSON in this exact structure:
{
"title": "short title",
"scenes": [
{
"visual_prompt": "detailed image prompt",
"overlay": "short emotional line"
}
],
"caption": "original caption",
"hashtags": ["#tag1", "#tag2"]
}
`;

const result = await cloudflareRequest(TEXT_MODEL, {
prompt,
max_tokens: 2500,
temperature: 0.95
});

const plan = parseJson(result.response || "");

if (
!Array.isArray(plan.scenes) ||
plan.scenes.length < 4
) {
throw new Error("AI returned fewer than four scenes.");
}

// Keep each Reel within a sensible size.
plan.scenes = plan.scenes.slice(0, 7);

for (const scene of plan.scenes) {
if (
typeof scene.visual_prompt !== "string" ||
typeof scene.overlay !== "string"
) {
throw new Error("AI returned an invalid scene.");
}
}

return plan;
}

async function generateImage(prompt, outputFile) {
console.log(`Generating image: ${path.basename(outputFile)}`);

const result = await cloudflareRequest(IMAGE_MODEL, {
prompt,
steps: 4
});

if (!result.image) {
throw new Error("Image model returned no image.");
}

fs.writeFileSync(
outputFile,
Buffer.from(result.image, "base64")
);

console.log(`Saved ${outputFile}`);
}

function ffmpeg(commandArgs) {
const result = spawnSync("ffmpeg", commandArgs, {
encoding: "utf8",
stdio: "inherit"
});

if (result.error) throw result.error;

if (result.status !== 0) {
throw new Error(`FFmpeg failed with exit code ${result.status}`);
}
}

function ffmpegPath(file) {
return path.resolve(file).replace(/\\/g, "/").replace(/:/g, "\\:");
}

function createReel(images, textFiles, outputFile) {
const args = [];

for (const image of images) {
args.push(
"-loop", "1",
"-framerate", "30",
"-t", String(SCENE_SECONDS),
"-i", image
);
}

const filters = [];

for (let i = 0; i < images.length; i++) {
const textFile = ffmpegPath(textFiles[i]);

filters.push(
`[${i}:v]` +
`scale=1080:1920:force_original_aspect_ratio=increase,` +
`crop=1080:1920,` +
`zoompan=z='min(zoom+0.0007,1.08)':` +
`x='iw/2-(iw/zoom/2)':` +
`y='ih/2-(ih/zoom/2)':` +
`d=${SCENE_SECONDS * 30}:s=1080x1920:fps=30,` +
`drawtext=fontfile=/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf:` +
`textfile='${textFile}':` +
`fontcolor=white:fontsize=46:` +
`borderw=3:bordercolor=black@0.65:` +
`x=(w-text_w)/2:y=h*0.80,` +
`format=yuv420p[v${i}]`
);
}

let previous = "v0";

for (let i = 1; i < images.length; i++) {
const next = `x${i}`;
const offset = i * (SCENE_SECONDS - TRANSITION_SECONDS);

filters.push(
`[${previous}][v${i}]` +
`xfade=transition=fade:` +
`duration=${TRANSITION_SECONDS}:` +
`offset=${offset}[${next}]`
);

previous = next;
}

args.push(
"-filter_complex", filters.join(";"),
"-map", `[${previous}]`,
"-t", String(
images.length * SCENE_SECONDS -
(images.length - 1) * TRANSITION_SECONDS
),
"-c:v", "libx264",
"-preset", "veryfast",
"-crf", "23",
"-pix_fmt", "yuv420p",
"-r", "30"
);

const musicFile = path.join("assets", "music.mp3");

if (fs.existsSync(musicFile)) {
args.push(
"-stream_loop", "-1",
"-i", musicFile,
"-map", `${images.length}:a:0`,
"-c:a", "aac",
"-b:a", "192k",
"-shortest"
);
} else {
args.push("-an");
console.log("No music file supplied. Creating a silent Reel.");
}

args.push("-movflags", "+faststart", outputFile);

ffmpeg(args);
}

async function main() {
if (!ACCOUNT_ID || !API_TOKEN) {
throw new Error(
"Add CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN in GitHub Secrets."
);
}

const folder = path.join("output", timestampIST());
fs.mkdirSync(folder, { recursive: true });

let plan;

try {
plan = await generateCreativePlan();
} catch (error) {
console.error("AI concept generation failed:", error.message);
console.log("Using a fresh random concept fallback.");
plan = createFallbackPlan();
}

console.log(`\nReel concept: ${plan.title}`);
console.log(`Number of scenes: ${plan.scenes.length}\n`);

const images = [];
const textFiles = [];

for (let i = 0; i < plan.scenes.length; i++) {
const scene = plan.scenes[i];

const imageFile = path.join(
folder,
`scene-${String(i + 1).padStart(2, "0")}.jpg`
);

const textFile = path.join(
folder,
`scene-${String(i + 1).padStart(2, "0")}.txt`
);

await generateImage(scene.visual_prompt, imageFile);

fs.writeFileSync(textFile, scene.overlay);

images.push(imageFile);
textFiles.push(textFile);
}

const videoFile = path.join(folder, "instagram-reel.mp4");

console.log("\nCombining scenes into Reel...");
createReel(images, textFiles, videoFile);

const hashtagText = Array.isArray(plan.hashtags)
? plan.hashtags.join(" ")
: String(plan.hashtags || "");

const caption =
`${plan.caption || ""}\n\n${hashtagText}`.trim();

fs.writeFileSync(
path.join(folder, "caption.txt"),
caption
);

fs.writeFileSync(
path.join(folder, "generation-details.json"),
JSON.stringify({
generatedAtIST: timestampIST(),
concept: plan.title,
textModel: TEXT_MODEL,
imageModel: IMAGE_MODEL,
sceneCount: images.length,
scenes: plan.scenes,
video: "instagram-reel.mp4"
}, null, 2)
);

fs.writeFileSync(
path.join(folder, "music-details.txt"),
fs.existsSync(path.join("assets", "music.mp3"))
? "Used assets/music.mp3. Confirm you have the rights to use it."
: "No music added. Add eligible trending audio in Instagram before publishing."
);

console.log("\n==================================");
console.log("AI REEL GENERATED SUCCESSFULLY");
console.log("==================================");
console.log(`Concept: ${plan.title}`);
console.log(`AI images: ${images.length}`);
console.log(`Video: ${videoFile}`);
console.log(`Caption: ${path.join(folder, "caption.txt")}`);
}

main().catch(error => {
console.error("\nGENERATION FAILED:", error);
process.exit(1);
});
