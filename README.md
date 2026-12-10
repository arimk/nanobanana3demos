# Banana Lab

A browser-based portal for Nano Banana 3 demos. Choose a demo from the thumbnail gallery or use **All demos** to return to the homepage.

- **Real-Time Relighting Studio** lets you drag up to four point lights over a scene. Select a light to control color, intensity, height and falloff. Compare the original with the relit image, inspect maps, toggle or download layers, and save the current view as PNG.
- **Parallax Viewer** turns image layers into textured depth meshes. Drag or use the arrow keys in the viewport to orbit, and use the zoom and depth controls to explore the scene. On a supported phone, select **Enable tilt** and allow motion access. **Center view** resets the orbit and recalibrates phone tilt.
- **Surface Lettering** lets you type a label, choose a typeface and ink color, then drag the text onto a selected object. Adjust the size, angle and wrap, compare it with the original, or save the finished design as PNG. The included soda can is ready to edit without a key.
- **Move Layers** lets you select an object in the viewport or layer list, drag it sideways or vertically, and change its depth with the Z slider or Page Up and Page Down. Switch to **Orbit scene** to inspect the layout from an angle. **Reset layout** restores the original placement of the extracted cutouts.
- **Text Between Layers** lets you add multiple text blocks. Select a block in the layer stack and use **Placement** to put it behind a foreground object or in front of the whole scene. Drag to move the text and save the composited PNG.
- **Interactive Focus Camera** lets you click a subject to focus, switch between preset focus distances, and adjust aperture, bokeh shape, highlights, and focus transition speed. Uploads use one relative depth map. The lens effect runs in the browser.
- **Virtual Object Placement** has a chair, side table, planter, and floor lamp. Add an item and click a spot in the photo, then adjust size, rotation, or depth offset. The relative depth map lets photographed objects occlude virtual furniture.
- **Cinematic Camera Studio** offers push-in, pan, orbit, and dolly zoom moves. Adjust depth, strength, and duration, scrub the timeline, and export a video. Export uses the browser's canvas recorder and saves WebM or MP4 depending on codec support.
- **Virtual Flashlight** uses depth and normals to light a darkened image as you aim the beam. Adjust width, warmth, ambient light, and simulated shadows.
- **Weather Machine** adds depth-aware rain, snow, fog, or falling leaves. Set the intensity and wind, pause the weather, or compare it with the original.
- **Particle Disintegration** breaks a selected cutout into colored fragments. Scrub or reverse the effect, adjust drift and spread, and let closer objects hide particles as they cross the scene.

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
| **GitHub Pages** | All demos work with their included samples. In **Settings → Pages**, choose **GitHub Actions** and run the included workflow. Pages serves the static `site` folder, and uploads need the Vercel or local backend. |

For a public Vercel deployment, leave the server key unset to charge API usage to each visitor’s project. A private instance can set both `GEMINI_API_KEY` and a long random `STUDIO_ACCESS_CODE` in Vercel, then redeploy. The code unlocks the server key. A server key alone on Vercel leaves visitor-key mode enabled. Keep keys out of Git and browser build variables. Visitor keys are sent to the same-origin function over HTTPS when deployed and forwarded to Google. The app clears the key field when the dialog closes. Uploads and returned assets stay in browser memory after preparation. [Google API keys](https://aistudio.google.com/docs/api-key) · [Vercel environment variables](https://vercel.com/docs/environment-variables)

## How relighting works

The upload is scaled to at most 1,200 pixels on its longest side, padded to a supported aspect ratio for Gemini, and cropped back after processing. Three requests use Google’s Nano Banana 3 Interactions API to ask for layer decomposition, camera-space normals and relative depth. The layer request returns an inpainted background and full-canvas transparent foreground layers. The renderer uses the original colors as a base, normals for light direction, and depth for distance and approximate shadows. When a foreground layer is hidden, newly revealed areas use a flat geometry estimate. This keeps light movement responsive even though the depth and normals for the hidden background are unknown.

The uploaded image’s original lighting remains baked into its colors. Expect approximation around glossy or transparent objects, thin edges and poorly aligned model outputs. The studio never calls Gemini while you move lights. Closing the upload dialog discards the pending result, and Google may still charge for inference already underway. [Nano Banana 3 image generation](https://aistudio.google.com/docs/image-generation)

[Lightstage](https://github.com/egebese/lightstage) was a reference for the workflow of preparing scene geometry and then relighting it in the browser.

## How parallax works

The viewer requests layer decomposition and relative depth from the same source image. It samples the depth map at each layer's visible pixels, turns each layer into a textured WebGL mesh, and estimates depths for hidden regions from nearby pixels on the same layer. The camera orbits and zooms with perspective projection. Depth strength adjusts surface relief and separation between meshes. The viewport has Original and Depth tabs, and falls back to flat parallax if WebGL is unavailable.

The viewer offers a limited orbit around the front of the scene. A single source image does not show the backs of objects. The extent of the reveal depends on the generated layers and how much the inpainted background fills in.

## How surface lettering works

The upload workflow requests transparent object layers and a camera-space normal map from Nano Banana 3. Choose a foreground layer to mask the ink. The renderer integrates the normal angles along each axis so text compresses at steep angles, then shades the ink using the photograph beneath it. Editing, dragging, and PNG export happen in the browser. The resulting fit depends on the generated mask and normals.

[fofr's live SVG editing examples](https://fofr.ai/live-svg-editing-with-nano-banana-3) inspired the live wrapped lettering interaction.

## How Move Layers works

The demo requests the same full-canvas cutouts and relative depth as Parallax Viewer. Every foreground cutout has its own X, Y, and Z offset on its textured depth mesh. Moving a layer forward can change its apparent size and occlusion. The inpainted background stays in place. If WebGL is unavailable, the layer list and position controls can still reposition flat cutouts.

[Nano Banana 3 visual perception guide](https://aistudio.google.com/learn/visual-perception-with-nano-banana-3)

## How text occlusion works

The upload workflow requests ordered foreground cutouts and an inpainted background from Nano Banana 3. Each text block is drawn at its chosen slot in the stack. The alpha channels of layers above it determine how much of the lettering they cover, including soft and semi-transparent edges. Text editing, dragging, and PNG export happen in the browser without further API calls.
