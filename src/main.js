const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");

const ideas = [
"Some feelings never fade ♡",
"A little love, a lifetime of memories",
"You are my favourite feeling",
"Somewhere between a song and a memory"
];

const captions = [
"Where words become feelings ♡",
"Some memories feel like yesterday.",
"A beautiful feeling called love.",
"For the ones who live in our hearts."
];

const index = Math.floor(Math.random() * ideas.length);
const idea = ideas[index];
const caption = captions[index];

const output = path.join(__dirname, "..", "output");
fs.mkdirSync(output, { recursive: true });

const video = path.join(output, "tamil-love-reel.mp4");

const result = spawnSync("ffmpeg", [
"-y",
"-f", "lavfi",
"-i", "color=c=#24182f:s=1080x1920:d=10",
"-vf",
"drawtext=text='Somewhere in my heart':fontcolor=white:fontsize=58:x=(w-text_w)/2:y=(h-text_h)/2",
"-r", "30",
"-c:v", "libx264",
"-pix_fmt", "yuv420p",
"-movflags", "+faststart",
video
], { stdio: "inherit" });

if (result.status !== 0) {
throw new Error("FFmpeg video generation failed");
}

fs.writeFileSync(
path.join(output, "caption.txt"),
`${caption}\n\n#TamilLove #AestheticLove #TamilSongs #LoveEdits`
);

fs.writeFileSync(
path.join(output, "idea.txt"),
idea
);

console.log("Reel generated:", video);
console.log("Caption:", caption);
