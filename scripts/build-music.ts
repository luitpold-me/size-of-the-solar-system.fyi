/**
 * Makes the music of the site from the two albums in `audio-src/`, as FLAC files from Bandcamp. That folder is not part of
 * the repository. Each album keeps its own dynamics: all of its tracks get the same gain, and nothing is compressed.
 *
 *   node scripts/build-music.ts [folder]
 */
import { execFile } from 'node:child_process'
import { mkdirSync, readdirSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { promisify } from 'node:util'
import { ALBUMS, MUSIC_LICENSE } from '../src/albums.ts'

const run = promisify(execFile)
const [SOURCE, OUT] = [process.argv[2] ?? 'audio-src', 'public/music']
/** Quiet enough for the background. LUFS, and dBTP for the peaks between the samples. */
const [LOUDNESS, PEAK] = [-18, -1.5]
/** Bandcamp shows whole seconds, and not always the same ones. */
const APART = 2

const files = readdirSync(SOURCE, { recursive: true, encoding: 'utf8' }).filter((name) => /\.flac$/i.test(name)).map((name) => join(SOURCE, name))
const known = await Promise.all(files.map(async (file) => {
  const { stdout } = await run('ffprobe', ['-v', 'error', '-of', 'json', '-select_streams', 'a:0', '-show_entries', 'stream=sample_rate:format=duration:format_tags', file])
  const { format: { duration, tags = {} }, streams } = JSON.parse(stdout) as { format: { duration: string; tags?: Record<string, string> }; streams: { sample_rate: string }[] }
  const tag = (name: string) => Object.entries(tags).find(([key]) => key.toLowerCase() === name)?.[1] ?? ''
  return { file, rate: Number(streams[0].sample_rate), seconds: Number(duration), album: tag('album'), no: parseInt(tag('track')) }
}))

for (const { title, by, year, tracks } of Object.values(ALBUMS)) {
  const from = tracks.map((track) => {
    const found = known.find(({ album, no }) => album.toLowerCase() === title.toLowerCase() && no === track.no)
    if (!found) throw new Error(`${SOURCE} has no track ${track.no} of “${title}”, ${track.title}.`)
    if (Math.abs(found.seconds - track.seconds) > APART) throw new Error(`${found.file} takes ${found.seconds} s, and “${track.title}” takes ${track.seconds} s.`)
    return found
  })
  const { stderr } = await run('ffmpeg', ['-hide_banner', '-nostats', ...from.flatMap(({ file }) => ['-i', file]),
    '-filter_complex', `${from.map((_, i) => `[${i}:a]aresample=48000,aformat=channel_layouts=stereo[a${i}];`).join('')}${from.map((_, i) => `[a${i}]`).join('')}concat=n=${from.length}:v=0:a=1,ebur128=peak=true:framelog=quiet`, '-f', 'null', '-'], { maxBuffer: 1e8 })
  const last = (pattern: RegExp) => Number([...stderr.matchAll(pattern)].at(-1)![1])
  const [loud, peak] = [last(/I:\s+(-?[\d.]+) LUFS/g), last(/Peak:\s+(-?[\d.]+) dBFS/g)]
  const gain = Math.min(LOUDNESS - loud, PEAK - peak)
  console.log(`${title}: ${loud} LUFS, peak ${peak} dBTP, gain ${gain.toFixed(1)} dB`)

  await Promise.all(tracks.map(async (track, i) => {
    const file = join(OUT, track.file)
    mkdirSync(dirname(file), { recursive: true })
    const words = { title: track.title, artist: by, album: title, date: String(year), track: String(track.no), copyright: `${by}, ${MUSIC_LICENSE.name}, ${MUSIC_LICENSE.url}` }
    // Studio files with 96,000 samples per second would spend these few bits on what nobody hears, and not every phone plays them.
    // This encoder is the better one at this rate, but not part of every ffmpeg.
    await run('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-i', from[i].file, '-map', '0:a', '-map_metadata', '-1', '-af', `volume=${gain}dB`, '-ac', '2', '-ar', String(Math.min(from[i].rate, 48000)), '-c:a', 'libfdk_aac', '-profile:a', 'aac_low', '-b:a', '128k',
      '-movflags', '+faststart', ...Object.entries(words).flatMap(([key, value]) => ['-metadata', `${key}=${value}`]), file])
    console.log(`  ${file}, ${(statSync(file).size / 1e6).toFixed(1)} MB`)
  }))
}
