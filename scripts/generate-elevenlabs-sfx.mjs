#!/usr/bin/env node
/**
 * ElevenLabs Sound Effects Generator for SUDOKU ARENA
 *
 * Generates bespoke game sound effects (.mp3) using the ElevenLabs Sound Generation API
 * (POST https://api.elevenlabs.io/v1/sound-generation) and writes them into public/sfx/
 * along with public/sfx/manifest.json so the client SoundEngine preloads them automatically.
 *
 * Usage:
 *   ELEVENLABS_API_KEY=... npm run generate:sfx
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.resolve(__dirname, '../public/sfx');

const API_KEY = process.env.ELEVENLABS_API_KEY;
if (!API_KEY) {
  console.error('Missing ELEVENLABS_API_KEY environment variable.');
  process.exit(1);
}

const SFX_SPECS = [
  {
    id: 'select',
    duration_seconds: 0.5,
    prompt_influence: 0.65,
    text: 'Crisp tactile mechanical arcade glass tile tap click, subtle clean UI sound effect, no reverb tail',
  },
  {
    id: 'note',
    duration_seconds: 0.5,
    prompt_influence: 0.65,
    text: 'Soft delicate graphite pencil tick on parchment, short minimal puzzle UI foley sound',
  },
  {
    id: 'place',
    duration_seconds: 0.7,
    prompt_influence: 0.7,
    text: 'Satisfying crystalline puzzle tile lock-in chime with tactile wooden click transient, bright major tone',
  },
  {
    id: 'nexus',
    duration_seconds: 1.1,
    prompt_influence: 0.75,
    text: 'Magical golden jackpot crystal power-up chime burst, shimmering harmonic sparkle arcade reward sound',
  },
  {
    id: 'mistake',
    duration_seconds: 0.8,
    prompt_influence: 0.7,
    text: 'Short punchy low synth shield thud error buzz, tactical video game overheat warning cue',
  },
  {
    id: 'frost_shatter',
    duration_seconds: 0.9,
    prompt_influence: 0.75,
    text: 'Crisp brittle ice crystal shattering crackle burst, clean high-definition video game foley',
  },
  {
    id: 'sector_capture',
    duration_seconds: 1.3,
    prompt_influence: 0.75,
    text: 'Triumphant futuristic esports territory capture brass and crystal chord stinger, punchy game UI reward',
  },
  {
    id: 'card_cast',
    duration_seconds: 1.1,
    prompt_influence: 0.75,
    text: 'Holographic spell card activation whoosh with electric energy discharge chime, tactical card game SFX',
  },
  {
    id: 'boss_alert',
    duration_seconds: 1.4,
    prompt_influence: 0.75,
    text: 'Dramatic deep taiko drum hit with ominous metallic clockwork boss warning pulse, video game boss cue',
  },
  {
    id: 'victory',
    duration_seconds: 2.4,
    prompt_influence: 0.8,
    text: 'Uplifting arcade puzzle victory fanfare, bright rising synth brass and sparkling crystal arpeggio',
  },
];

async function generateClip(spec) {
  console.log(`Generating ElevenLabs SFX: ${spec.id}...`);
  const resp = await fetch('https://api.elevenlabs.io/v1/sound-generation', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'xi-api-key': API_KEY,
    },
    body: JSON.stringify({
      text: spec.text,
      duration_seconds: spec.duration_seconds,
      prompt_influence: spec.prompt_influence,
    }),
  });

  if (!resp.ok) {
    const errText = await resp.text().catch(() => resp.statusText);
    throw new Error(`ElevenLabs API error (${resp.status}) on ${spec.id}: ${errText}`);
  }

  const buf = Buffer.from(await resp.arrayBuffer());
  const filePath = path.join(OUT_DIR, `${spec.id}.mp3`);
  await fs.writeFile(filePath, buf);
  console.log(`Saved ${filePath} (${buf.byteLength} bytes)`);
  return `${spec.id}.mp3`;
}

async function main() {
  await fs.mkdir(OUT_DIR, { recursive: true });
  const files = {};
  for (const spec of SFX_SPECS) {
    files[spec.id] = `/sfx/${await generateClip(spec)}`;
  }
  const manifest = {
    provider: 'elevenlabs',
    generatedAt: new Date().toISOString(),
    cues: files,
  };
  await fs.writeFile(path.join(OUT_DIR, 'manifest.json'), JSON.stringify(manifest, null, 2));
  console.log('All ElevenLabs sound effects generated successfully into public/sfx/!');
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
