import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // 1. Google Maps Grounded Indian Railways Route & Station Briefing (gemini-4-hydrogen + googleMaps)
  app.post('/api/route-briefing', async (req, res) => {
    try {
      const { originName, originCode, destName, destCode, lat, lng } = req.body ?? {};
      if (!originName || !destName) {
        return res.status(400).json({ error: 'Origin and destination station names are required.' });
      }
      const ai = getGeminiClient();
      if (!ai) {
        return res.status(503).json({
          error: 'Route briefing requires a configured GEMINI_API_KEY in Settings > Secrets. All 3D simulation, 300+ stations, and physics work offline.',
        });
      }

      const prompt = `Provide a concise, accurate Indian Railways route briefing for a loco pilot driving from ${originName} (${originCode}) to ${destName} (${destCode}). Include real-world geographical landmarks, major intermediate railway junctions, notable ghat sections or river bridges along the corridor, and approximate rail distance. Keep it under 180 words in clean Markdown.`;

      const config: Record<string, unknown> = {
        tools: [{ googleMaps: {} }],
      };
      if (typeof lat === 'number' && typeof lng === 'number') {
        config.toolConfig = {
          retrievalConfig: {
            latLng: { latitude: lat, longitude: lng },
          },
        };
      }

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config,
      });

      const rawChunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
      const mapLinks: Array<{ title: string; uri: string }> = [];
      for (const chunk of rawChunks as Array<{
        maps?: { uri?: string; title?: string; placeAnswerSources?: { reviewSnippets?: Array<{ uri?: string; title?: string }> } };
      }>) {
        if (chunk.maps?.uri) {
          mapLinks.push({
            title: chunk.maps.title || 'View on Google Maps',
            uri: chunk.maps.uri,
          });
        }
        const snippets = chunk.maps?.placeAnswerSources?.reviewSnippets ?? [];
        for (const sn of snippets) {
          if (sn.uri) {
            mapLinks.push({
              title: sn.title || 'Google Maps Place Info',
              uri: sn.uri,
            });
          }
        }
      }

      return res.json({
        text: response.text ?? '',
        mapLinks,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to fetch Maps-grounded route briefing.';
      return res.status(502).json({ error: msg });
    }
  });

  // 2. High-Thinking Loco Pilot Traction & Braking Advisory (gemini-4-hydrogen with ThinkingLevel.HIGH)
  app.post('/api/traction-advisor', async (req, res) => {
    try {
      const { locoName, hp, totalMassTonnes, consistSummary, originName, destName, isGhatRoute, weather } = req.body ?? {};
      if (!locoName || !originName || !destName) {
        return res.status(400).json({ error: 'Locomotive and corridor details are required.' });
      }
      const ai = getGeminiClient();
      if (!ai) {
        return res.status(503).json({
          error: 'Traction advisor requires a configured GEMINI_API_KEY in Settings > Secrets.',
        });
      }

      const prompt = `As a Senior Chief Loco Inspector (CLI) of Indian Railways, give a crisp technical driving plan (under 180 words) for operating a ${locoName} (${hp} HP) hauling ${consistSummary} (total trailing + loco mass ${totalMassTonnes} tonnes) from ${originName} to ${destName}${isGhatRoute ? ' across steep ghat gradients (up to 1 in 37)' : ''} in ${weather} weather. Cover recommended starting notches, wheel-slip/sander strategy, twin-pipe BP/FP air braking technique, neutral section VCB coasting, and Kavach speed compliance.`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.HIGH },
        },
      });

      return res.json({
        text: response.text ?? '',
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to generate traction advisory.';
      return res.status(502).json({ error: msg });
    }
  });

  const httpServer = http.createServer(app);

  if (!isProd) {
    if (process.env.DISABLE_HMR === 'true') {
      // Vite 8 middlewareMode still emits a port-24678 WebSocket in /@vite/client even when hmr:false.
      // When HMR is disabled in AI Studio, serve a clean no-WebSocket shim that preserves CSS injection.
      app.get('/@vite/client', (_req, res) => {
        res.type('application/javascript').send(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url) { return url; }
export class ErrorOverlay extends HTMLElement {}
`);
      });
    }

    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR === 'true' ? false : { server: httpServer },
        watch: process.env.DISABLE_HMR === 'true' ? null : undefined,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Bharat Rail Sim server listening on http://localhost:${PORT}`);
  });
}

startServer();
