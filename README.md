# Banana Lab

A browser-based portal for Nano Banana 3 demos. Choose a demo from the thumbnail gallery or use **All demos** to return to the homepage.

- **Real-Time Relighting Studio** lets you drag up to four point lights over a scene. Select a light to control color, intensity, height and falloff. Compare the original with the relit image, inspect maps, toggle or download layers, and save the current view as PNG.
- **Parallax Viewer** repositions separated layers as you move the mouse, drag on touchscreens, or press the arrow keys in the viewport. On a supported phone, select **Enable tilt** and allow motion access. **Center view** resets the viewpoint and recalibrates phone tilt.

## Run locally

Requires Node.js 20.12 or later and a WebGL-enabled browser. The app has no package dependencies.

```powershell
npm run dev
```

Open [127.0.0.1:4173](http://127.0.0.1:4173). The included Orbital Forms scene works without a key. To process your own image, paste a [Gemini API key](https://aistudio.google.com/apikey) in the upload dialog or copy `.env.example` to `.env` and fill in `GEMINI_API_KEY` before starting the server. In PowerShell, you can also run `npm.cmd run dev` if script execution blocks `npm.ps1`.

## Deploy from GitHub

| Host | What works |
| --- | --- |
| **Vercel** | Full studio and uploads. Import the repository, select **Other** as the framework preset if prompted, and deploy. `vercel.json` sets the static output to `site` and gives the Node function up to 300 seconds. With no environment variables, visitors use their own Gemini keys. |
| **GitHub Pages** | Both demos work with the included sample. In **Settings → Pages**, choose **GitHub Actions** and run the included workflow. Pages serves the static `site` folder, and uploads need the Vercel or local backend. |

For a public Vercel deployment, leave the server key unset to charge API usage to each visitor’s project. A private instance can set both `GEMINI_API_KEY` and a long random `STUDIO_ACCESS_CODE` in Vercel, then redeploy. The code unlocks the server key. A server key alone on Vercel leaves visitor-key mode enabled. Keep keys out of Git and browser build variables. Visitor keys are sent to the same-origin function over HTTPS when deployed and forwarded to Google. The app clears the key field when the dialog closes. Uploads and returned assets stay in browser memory after preparation. [Google API keys](https://aistudio.google.com/docs/api-key) · [Vercel environment variables](https://vercel.com/docs/environment-variables)

## How relighting works

The upload is scaled to at most 1,200 pixels on its longest side, padded to a supported aspect ratio for Gemini, and cropped back after processing. Three requests use Google’s Nano Banana 3 Interactions API to ask for layer decomposition, camera-space normals and relative depth. The layer request returns an inpainted background and full-canvas transparent foreground layers. The renderer uses the original colors as a base, normals for light direction, and depth for distance and approximate shadows. When a foreground layer is hidden, newly revealed areas use a flat geometry estimate. This keeps light movement responsive even though the depth and normals for the hidden background are unknown.

The uploaded image’s original lighting remains baked into its colors. Expect approximation around glossy or transparent objects, thin edges and poorly aligned model outputs. The studio never calls Gemini while you move lights. Closing the upload dialog discards the pending result, and Google may still charge for inference already underway. [Nano Banana 3 image generation](https://aistudio.google.com/docs/image-generation)

[Lightstage](https://github.com/egebese/lightstage) was a reference for the workflow of preparing scene geometry and then relighting it in the browser.

## How parallax works

The viewer requests layer decomposition and relative depth from the same source image. It samples the depth map at each layer's visible pixels and uses the median to control that plane's sideways motion. The inpainted background moves only slightly. Depth strength adjusts the movement range and the viewport has Original and Depth tabs for inspection.

This is a 2.5D view of the original composition. The viewer can reveal parts of the inpainted background behind cutouts. The extent of that reveal depends on how the model decomposed the scene.
