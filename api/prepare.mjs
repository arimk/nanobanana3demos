const model = 'gemini-nano-banana-3';
const endpoint = 'https://generativelanguage.googleapis.com/v1beta/interactions';
const allowedRatios = ['1:1', '2:3', '3:2', '3:4', '4:3', '4:5', '5:4', '9:16', '16:9', '21:9'];
const prompts = {
  layers: 'Decompose this photograph into 3 to 6 full-canvas raster PNG layers in back-to-front order. Return the inpainted background first. Then return each main object or logical group as its own transparent RGBA PNG. Preserve original position, scale, crop, colors and proportions. Every layer must match the input canvas exactly. Do not return a contact sheet, borders, extra space or labels.',
  normals: 'Return one lossless, full-canvas RGB PNG camera-space surface normal map, 1:1 aligned with the supplied image. No crop, borders, illustration, source texture, shadows, or labels. +X right, +Y up, +Z toward viewer. Encode R=(1-nx)*127.5, G=(1+ny)*127.5, B=(1+nz)*127.5. Front-facing is (128,128,255), right-facing (0,128,128), left-facing (255,128,128), up (128,255,128), down (128,0,128).',
  depth: 'Return one lossless, full-canvas grayscale RGB PNG relative scene depth map exactly aligned with the supplied image. Use identical R, G and B for each pixel. Black means nearest visible surfaces, white means farthest background, with smooth depth variation between them and sharp changes where objects occlude other surfaces. Ignore lighting, texture and color. Do not crop, add borders or include a legend.',
};

async function handler(request) {
  const local = !process.env.VERCEL;
  const serverKey = process.env.GEMINI_API_KEY?.trim();
  const accessCode = process.env.STUDIO_ACCESS_CODE;
  const mode = serverKey && local ? 'local' : serverKey && accessCode ? 'protected' : 'visitor';
  const headers = {'cache-control': 'no-store', 'x-content-type-options': 'nosniff'};
  const json = (body, status = 200) => Response.json(body, {status, headers});
  if (request.method === 'GET') return json({model, mode});
  if (request.method !== 'POST') return json({error: 'Method not allowed.'}, 405);
  const origin = request.headers.get('origin');
  if (origin && origin !== new URL(request.url).origin) return json({error: 'Cross-origin requests are disabled.'}, 403);
  const visitorKey = request.headers.get('x-studio-key')?.trim();
  const canUseServer = mode === 'local' || (mode === 'protected' && request.headers.get('x-studio-access') === accessCode);
  const key = canUseServer ? serverKey : visitorKey;
  if (!key || key.length > 256) return json({error: mode === 'protected' ? 'Enter a Gemini API key or a valid studio access code.' : 'Enter a Gemini API key.'}, 401);
  if (Number(request.headers.get('content-length')) > 3_900_000) return json({error: 'Image is too large.'}, 413);

  let body;
  try { body = await request.json(); } catch { return json({error: 'Invalid request.'}, 400); }
  const {kind, aspect, data} = body ?? {};
  if (!Object.hasOwn(prompts, kind) || !allowedRatios.includes(aspect) || typeof data !== 'string' ||
      data.length > 3_800_000 || !/^[A-Za-z0-9+/]+={0,2}$/.test(data)) {
    return json({error: 'Unsupported map request or image data.'}, 400);
  }
  try {
    const google = await fetch(endpoint, {
      method: 'POST',
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(288_000)]),
      headers: {'Content-Type': 'application/json', 'x-goog-api-key': key, 'Api-Revision': '2026-05-20'},
      body: JSON.stringify({
        model,
        store: false,
        input: [{type: 'image', mime_type: 'image/jpeg', data}, {type: 'text', text: prompts[kind]}],
        generation_config: {thinking_level: 'high'},
        response_format: {type: 'image', mime_type: 'image/png', image_size: '1K', aspect_ratio: aspect},
      }),
    });
    if (!google.ok) {
      await google.body?.cancel();
      const messages = {
        400: 'Google rejected the request. Check that the key can use this model and try another image.',
        401: 'Google rejected the Gemini API key.',
        403: 'Google denied access. Check this key’s permissions, region and model access.',
        404: 'Google could not find this model for the associated project.',
        429: 'Google quota or rate limit reached. Check the project’s quota or try again later.',
      };
      return json({error: messages[google.status] || `Google returned HTTP ${google.status}. Try again in a moment.`}, google.status);
    }
    return new Response(google.body, {headers: {...headers, 'content-type': 'application/json'}});
  } catch (error) {
    return json({error: error.name === 'TimeoutError' ? 'Google timed out preparing this asset.' : 'Could not reach the Gemini API.'}, 502);
  }
}
export {handler as GET, handler as POST};
