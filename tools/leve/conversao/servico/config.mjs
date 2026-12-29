// Item L23b: the settings of the conversion service (docs/LEVE-REGISTRO.md, L23b). Every number can be changed by an
// environment variable of the same name, in Coolify, without a new image.
//
// The limits of the files are MuseScore Studio 4.7.6's (src/project/internal/convertfiletoscoreservice.cpp, the fallback
// of its upload-config.json): one PDF of up to 75 MiB and 50 pages, up to 15 JPG or PNG images of 75 MiB together, one
// MP3, WAV or FLAC of up to 50 MiB. On top of them, what a VPS of 2 processors can do one conversion at a time (the
// analysis "Converter arquivo" and L23a): about 10 pages with homr and 10 minutes of music with Transkun.

export const MiB = 1024 * 1024;

// Who may call the service from a browser (L23c calls it from the app). The CSP of the app is L23c's.
export const DEFAULT_ORIGINS = [
    'https://app.melodraft.com',
    'https://notavia.pages.dev',
    'http://localhost:5174',
    'http://127.0.0.1:5174',
    'http://localhost:4174',
    'http://127.0.0.1:4174',
];

export const SOURCE_URL = 'https://github.com/maxueljunior/MelodraftScore/tree/main/tools/leve/conversao/servico';

// What runs behind the service, with its licence and its code (homr and Audiveris are AGPL-3.0: the code of this service
// is public, at SOURCE_URL).
export const ENGINES = {
    homr: { name: 'homr', version: '1.0.0', license: 'AGPL-3.0', source: 'https://github.com/liebharc/homr', reads: ['pdf', 'image'], gives: 'musicxml' },
    audiveris: { name: 'Audiveris', version: '5.11.0', license: 'AGPL-3.0', source: 'https://github.com/Audiveris/audiveris', reads: ['pdf'], gives: 'mxl' },
    transkun: { name: 'Transkun', version: '2.0.1', license: 'MIT', source: 'https://github.com/Yujia-Yan/Transkun', reads: ['audio'], gives: 'mid' },
    // Item L23h2: audio that is not piano. MR-MT3's code (MIT) runs Google Magenta's MT3 checkpoint "mt3" (Apache-2.0).
    mt3: { name: 'MT3', version: 'mt3 checkpoint, MR-MT3 826ea84', license: 'Apache-2.0 (MT3), MIT (MR-MT3)',
        source: 'https://github.com/gudgud96/MR-MT3', model: 'https://github.com/magenta/mt3', reads: ['audio'], gives: 'mid' },
    // Item L41: the same audio, heard by it beside MT3, when its weights are there (ymt3.mjs); the notes of the two joined.
    ymt3: { name: 'YourMT3+', version: 'YPTF.MoE+Multi (PS), 5e66c1e', license: 'Apache-2.0', source: 'https://huggingface.co/spaces/mimbres/YourMT3', reads: ['audio'], gives: 'mid' },
    // Item L23k2: a solo voice. MT3 was not trained on voices (vocadito: 19.1%, Basic Pitch 49.1%).
    basicpitch: { name: 'Basic Pitch', version: '0.4.0', license: 'Apache-2.0', source: 'https://github.com/spotify/basic-pitch', reads: ['audio'], gives: 'mid' },
    // Item L40b: the same solo voice, asked for by the same name (basicpitch), when its weights are there (game.mjs).
    game: { name: 'GAME', version: '1.0.3, small', license: 'MIT (code), CC BY-NC-SA 4.0 (weights)', source: 'https://github.com/openvpi/GAME', reads: ['audio'], gives: 'mid' },
    // Item L34: the beats of an audio, which the notes of the programs above are written on: BEATS_FOR says of which (beats.mjs).
    beats: { name: 'Beat This!', version: 'final0, b95c8ab', license: 'MIT', source: 'https://github.com/CPJKU/beat_this', reads: ['audio'], gives: 'mid' },
};

// The engines whose audio Beat This! gives the rhythm of (L34), by the names BEATS_FOR has for them.
function beatsFor(names) {
    const engine = { voice: 'basicpitch', piano: 'transkun', others: 'mt3' };
    const list = names.split(',').map(n => engine[n.trim()]).filter(Boolean);
    return { for: list, off: list.length ? null : 'off' };
}

export function settings(env = process.env) {
    const n = (key, fallback) => {
        const v = env[key];
        if (v === undefined || v === '') return fallback;
        const x = Number(v);
        if (!Number.isFinite(x)) throw new Error(`${key} is not a number: ${v}`);
        return x;
    };
    // Item L41: YourMT3+ beside MT3, when it is wanted and there is memory for the two at once.
    const budget = n('MEMORY_BUDGET_MB', 2900);
    const bothMb = n('BOTH_MB', 3500);
    const noYmt3 = (env.OTHERS_ENGINE || 'both') !== 'both' ? 'off' : bothMb > budget ? 'memory' : null;
    return {
        port: n('PORT', 8000),
        host: env.HOST || '0.0.0.0',
        workDir: env.WORK_DIR || '/work',
        // Only what came through Cloudflare (whose address is in its published ranges) is served; the address of the
        // person is then the one Cloudflare gives (CF-Connecting-IP). Off only in the tests.
        // Item L28: "tunnel" when a Cloudflare Tunnel brings the requests (address.mjs says who is trusted then).
        requireCloudflare: env.REQUIRE_CLOUDFLARE !== '0',
        tunnel: env.REQUIRE_CLOUDFLARE === 'tunnel',
        origins: (env.ALLOWED_ORIGINS ? env.ALLOWED_ORIGINS.split(',') : DEFAULT_ORIGINS).map(s => s.trim()).filter(Boolean),
        // The programs: run-engine.sh <engine> <job dir> <input>... and probe.py <kind> <input>... (in the image).
        runner: (env.RUNNER || '/app/run-engine.sh').split(' '),
        probe: (env.PROBE || '/opt/homr/bin/python /app/probe.py').split(' '),
        limits: {
            pdfMaxBytes: n('PDF_MAX_BYTES', 78643200),
            pdfMaxFiles: 1,
            imagesMaxBytes: n('IMAGES_MAX_BYTES', 78643200),
            imagesMaxFiles: n('IMAGES_MAX_FILES', 15),
            audioMaxBytes: n('AUDIO_MAX_BYTES', 52428800),
            audioMaxFiles: 1,
            homrMaxPages: n('HOMR_MAX_PAGES', 10),
            audiverisMaxPages: n('AUDIVERIS_MAX_PAGES', 50),
            transkunMaxSeconds: n('TRANSKUN_MAX_SECONDS', 600),
            imageMaxPixels: n('IMAGE_MAX_PIXELS', 60e6),
            // The whole request: Cloudflare Free takes up to 100 MB in one.
            bodyMaxBytes: n('BODY_MAX_BYTES', 80 * MiB),
            queueMax: n('QUEUE_MAX', 20),
            // Item L28 (decision of the user, 2026-12-22): generous, only against abuse. By device, the number the app
            // makes for itself each day (leve/src/deviceId.ts); and by address, wide enough for a class on one Wi-Fi or
            // the many people of a phone network behind one address: it holds who makes up numbers, and who sends none.
            activePerDevice: n('ACTIVE_PER_DEVICE', 10),
            dailyJobsPerDevice: n('DAILY_JOBS_PER_DEVICE', 50),
            // A page (homr or Audiveris) or a minute of music (begun) is one unit.
            dailyUnitsPerDevice: n('DAILY_UNITS_PER_DEVICE', 150),
            activePerAddress: n('ACTIVE_PER_ADDRESS', 60),
            dailyJobs: n('DAILY_JOBS', 600),
            dailyUnits: n('DAILY_UNITS', 1800),
            // Per address and minute, against a robot: the app asks up to 40 times a minute for each conversion.
            requestsPerMinute: n('REQUESTS_PER_MINUTE', 6000),
            sendsPerMinute: n('SENDS_PER_MINUTE', 120),
            uploadsAtOnce: n('UPLOADS_AT_ONCE', 2),
            smallUploadBytes: n('SMALL_UPLOAD_BYTES', 8 * MiB), // (L23t: up to this size, their own places)
            smallUploadsAtOnce: n('SMALL_UPLOADS_AT_ONCE', 6),
            minFreeDiskBytes: n('MIN_FREE_DISK_BYTES', 2048 * MiB),
        },
        // Item L28: how many conversions run at once in each lane (queue.mjs), as far as the memory below goes.
        atOnce: { score: n('SCORES_AT_ONCE', 1), audio: n('AUDIO_AT_ONCE', 1) },
        // Item L28: each file more that one person has waiting takes its turn as if it had come this much later.
        fairS: n('FAIR_S', 600),
        // Seconds, measured on the VPS with the demos of L23a (L23b): homr 51 s for 2 pages and 86 to 88 s for 4,
        // Audiveris 35 to 42 s for 2 and 63 s for 4, Transkun 238 s for 139.5 s of music. For the wait shown and the time
        // limit of each conversion. L23m: homr with the title and the composer, 57 s for 2 pages and 99 to 105 s for 4.
        speed: {
            startS: n('START_S', 15),
            homrPageS: n('HOMR_PAGE_S', 23),
            audiverisPageS: n('AUDIVERIS_PAGE_S', 13),
            // (L23q: 2, and not L23b's 1.7: the confidence of each note, L23o, made Transkun 18% slower)
            transkunFactor: n('TRANSKUN_FACTOR', 2),
            // (L41: the same with YourMT3+ beside MT3, each on two processors of a slower computer: 776 s for 10 minutes of a band,
            // 62 to 93 s for 45 to 70 s; a choir, which MT3 is slow with, 94 s for 27 s)
            mt3Factor: n('MT3_FACTOR', 2),
            // (L23k2: Basic Pitch 5.4 to 6.4 s for 9 to 33 s of a voice, 30 s for 10 minutes. L40b: GAME, on a computer three
            // times slower than the VPS, 128 s for 10 minutes and 172 s with noise)
            basicpitchFactor: n('BASICPITCH_FACTOR', 0.15),
        },
        // Item L23h2: the peak memory of each program (MB, measured on the VPS) and what the container has for them
        // together (its 3 GB, less the service): the score lane and the audio lane run at once only when they fit.
        memory: {
            budget,
            homr: n('HOMR_MB', 1600),
            // (L23m: with the title and the composer, 1738 to 1844 MB on the VPS; queue.mjs starts it so only when it fits)
            homrTitle: n('HOMR_TITLE_MB', 2000),
            audiveris: n('AUDIVERIS_MB', 1000),
            // (L23q: 1497 to 1527 MB for 2 minutes of music, 1861 MB for 10: Audiveris no longer goes beside it)
            transkun: n('TRANSKUN_MB', 2000),
            mt3: noYmt3 ? n('MT3_MB', 1300) : bothMb, // (L41: 3158 MB in the whole container for 10 minutes of a band)
            basicpitch: n('BASICPITCH_MB', 900), // (10 minutes: L23k2, Basic Pitch 709 MB; L40b, GAME 703 MB)
        },
        // Item L40b: GAME for a solo voice, with its weights in dir, a volume (game.mjs). VOICE_ENGINE=basicpitch goes back to
        // Basic Pitch without a new image (as anything else than "game" does). A download that failed is tried again after
        // retryS, and then four times as late each time, up to 6 hours.
        voice: { game: (env.VOICE_ENGINE || 'game') === 'game', dir: env.GAME_DIR || '/game', url: env.GAME_URL || '', retryS: n('GAME_RETRY_S', 60), timeoutS: n('GAME_TIMEOUT_S', 600) },
        // Item L41: YourMT3+ beside MT3 for the other instruments, with its weights in dir, a volume (ymt3.mjs). off: why it
        // stays out: OTHERS_ENGINE=mt3 (as anything else than "both") goes back to MT3 alone without a new image.
        others: { off: noYmt3, dir: env.YMT3_DIR || '/ymt3', url: env.YMT3_URL || '', retryS: n('YMT3_RETRY_S', 60), timeoutS: n('YMT3_TIMEOUT_S', 3600) },
        // Item L34: Beat This! for the rhythm of the audios in BEATS_FOR ("voice", "piano", "others", with commas), with its
        // weights in dir, a volume (beats.mjs). The rest, and all of them when it is empty, have the rhythm of before, without a
        // new image. The voice and, since L23k5, the piano are on: no set of music got worse for them (docs/LEVE-REGISTRO.md).
        // The others too (L40f): 17 sets of 20 get better and 3 get worse, which the user took (2026-12-27).
        beats: { ...beatsFor(env.BEATS_FOR ?? 'voice,piano,others'), dir: env.BEATS_DIR || '/beats', url: env.BEATS_URL || '', retryS: n('BEATS_RETRY_S', 60), timeoutS: n('BEATS_TIMEOUT_S', 1800) },
        // What went wrong, in the words of who rated a score "Bad" (L23g, feedback.mjs): kept in dir (a volume of
        // Coolify), up to perAddress a day for each address and perDay in all, maxBytes kept, for keepMonths. Read with
        // the token (respostas.mjs); without one, nobody reads them through the service.
        feedback: {
            dir: env.FEEDBACK_DIR || '/feedback',
            token: env.FEEDBACK_TOKEN || '',
            // (L28: or the token's SHA-256, so that no secret is in the service's settings)
            tokenSha256: env.FEEDBACK_READER_SHA256 || '',
            perAddress: n('FEEDBACK_PER_ADDRESS', 5),
            perDay: n('FEEDBACK_PER_DAY', 300),
            maxBytes: n('FEEDBACK_MAX_BYTES', 20 * MiB),
            keepMonths: n('FEEDBACK_KEEP_MONTHS', 12),
            bodyMaxBytes: 32 * 1024,
            // Item L30: the file and the score, when the person ticks the box (feedbackFiles.mjs). One sending holds the
            // largest file the converter takes (75 MiB) and its score, under the 100 MB Cloudflare lets through. At most
            // maxBytes are kept, of them dayMaxBytes from one day, so that nobody fills it in an afternoon; and never the
            // disk the conversions ask for (MIN_FREE_DISK_BYTES), with room to spare. FEEDBACK_FILES_MAX_BYTES=0 turns it
            // off: the app then doesn't offer it. How many a person sends is held by perAddress, above.
            files: {
                dir: `${env.FEEDBACK_DIR || '/feedback'}/arquivos`,
                maxBytes: n('FEEDBACK_FILES_MAX_BYTES', 10240 * MiB),
                dayMaxBytes: n('FEEDBACK_FILES_DAY_MAX_BYTES', 1024 * MiB),
                bodyMaxBytes: n('FEEDBACK_FILES_BODY_MAX_BYTES', 88 * MiB),
                scoreMaxBytes: n('FEEDBACK_FILES_SCORE_MAX_BYTES', 12 * MiB),
                keepDays: n('FEEDBACK_FILES_KEEP_DAYS', 90),
                waitS: n('FEEDBACK_FILES_WAIT_S', 3600),
                uploadsAtOnce: n('FEEDBACK_FILES_AT_ONCE', 2),
                minFreeDiskBytes: n('FEEDBACK_FILES_MIN_FREE_DISK_BYTES', n('MIN_FREE_DISK_BYTES', 2048 * MiB) + 2048 * MiB),
            },
        },
        // Item L28b: the sums of each day (totals.mjs), in the volume of the feedback, saved this long after a change.
        totals: { file: `${env.FEEDBACK_DIR || '/feedback'}/totais.json`, saveS: n('TOTALS_SAVE_S', 5), keepDays: n('TOTALS_KEEP_DAYS', 800), refusalsPerAddress: n('REFUSALS_PER_ADDRESS', 50) },
        // Item L23t: an upload is cut when nothing comes for idleS, or when after graceS it is slower than minBytesPerS.
        slowUpload: { idleS: n('UPLOAD_IDLE_S', 30), graceS: n('UPLOAD_GRACE_S', 60), minBytesPerS: n('UPLOAD_MIN_BYTES_PER_S', 16 * 1024) },
        // A conversion is stopped when it takes this many times its estimate (and at least timeoutMinS).
        timeoutFactor: n('TIMEOUT_FACTOR', 3),
        timeoutMinS: n('TIMEOUT_MIN_S', 300),
        // (item L51: pages of many staffs, or others beside it: while homr goes on saying what it reads, up to this many times that)
        timeoutMoving: n('TIMEOUT_MOVING', 3),
        probeTimeoutS: n('PROBE_TIMEOUT_S', 60),
        // A result is deleted as soon as it is downloaded, or after keepResultS; the record of a job (no file, no address)
        // after keepJobS. A queued job nobody asked about for abandonS is dropped when its turn comes, or after keepWaitingS
        // if its turn takes longer (L23t: its files are not kept for hours). The sweeper comes each sweepS, so a result is
        // gone within the 30 minutes the privacy page tells.
        keepResultS: n('KEEP_RESULT_S', 1740),
        keepWaitingS: n('KEEP_WAITING_S', 1740),
        keepJobS: n('KEEP_JOB_S', 3600),
        abandonS: n('ABANDON_S', 180),
        sweepS: n('SWEEP_S', 60),
    };
}
