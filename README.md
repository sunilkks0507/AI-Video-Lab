# AI Video Lab

A small app that runs on your own computer and helps you make better AI videos. You can build and check prompts, make clips, compare them, plan stories, follow 16 short lessons and see your progress.

It works without an account, a key or any payment.

## Run it

1. Install [Node.js](https://nodejs.org) (the LTS version, 20.12 or newer).
2. Download this repository: choose **Code**, then **Download ZIP**, and unzip it. Or use `git clone`.
3. Open a terminal in that folder and run:

   ```
   npm start
   ```

4. Open <http://localhost:4321> in Chrome, Edge or Firefox.

There is nothing else to install. Press `Ctrl+C` in the terminal to stop.

## Your first ten minutes

1. Open **Learn** and start the first lesson.
2. Choose **Open in the playground**, then **Make a preview**.
3. On the clip's page, use **Try one change**, then **Compare the two**.
4. When you are ready for real AI video, pick a free tool in the playground, copy the prompt, and upload the clip you get back.

A practice preview is a drawing with a stand-in figure. It shows framing, camera movement and light. It is not AI video, and its scores don't count towards your progress.

## Where your work is kept

Everything is in the `data` folder: prompts, scores and notes as `.json` files, and videos in `data/clips`. Git ignores this folder, so it is never uploaded. To back up, stop the lab and copy the folder. To restore, put it back.

## Paid generation (optional)

You never need this. One paid tool is included, PixVerse V6 through fal.ai.

1. Copy `.env.example` to `.env` and put your key after `FAL_KEY=`.
2. Restart the lab, choose the tool in the playground and set a monthly limit. The limit starts at $0, so nothing can be spent until you raise it.
3. **Check the cost** shows an estimate. Nothing is sent until you press the button that names the price, and each clip needs its own approval.

The key stays in `.env`, which git ignores. The page never receives it. The estimate uses the price on the date shown and your bill may differ, so set a limit in your fal.ai account too.

This connection was tested against a stand-in, not the real paid service.

## Add or swap a tool

**A tool you use on its own website:** add an entry to `public/data/tools.json`. If its `uses` include `text-to-video`, `image-to-video` or `video-to-video`, it appears in the playground with copy and upload steps.

**A tool with an API:** copy `server/providers/fal-pixverse.js`, change it, and add it to the list in `server/providers/index.js`. That file explains each part. The cost check, approval and monthly limit apply automatically.

## People, voices and brands

Before you save a clip, the lab asks whether it uses a real person, a real voice, or a brand, character, song or footage that isn't yours. Get permission first. Clips are marked "practice only" until you have checked that your plan allows the use you want. These are reminders, not legal advice.

## Tests

```
npm test
```

The browser walkthrough needs Playwright:

```
npm install --no-save playwright
npx playwright install chromium
npm run test:browser
```

No test contacts a paid service.

## Good to know

- Tool prices and free plans were checked on 22 December 2026 from published pages. They change often.
- The prompt coach and storyboard use rules and templates, not AI. The coach reads English only and checks wording, not video.
