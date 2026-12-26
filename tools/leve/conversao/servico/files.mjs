// Item L23b: what comes in. The form (multipart/form-data: one or more "file", and an optional "engine"), what kind of file
// each one is (by its first bytes, not by its name), and MuseScore's rules for the set of files
// (ConvertFileToScoreService::validateFiles: one kind at a time, one PDF, up to 15 images of 75 MiB together, one audio
// file of up to 50 MiB). The pages and the length are read later, by probe.py.

// An error the service answers with: the HTTP status, a code (the same names as MuseScore's Err::Convert..., where it
// has one) and a message in English; the app (L23c) shows its own text for each code.
export class ServiceError extends Error {
    constructor(status, code, message, extra = {}) {
        super(message);
        this.status = status;
        this.code = code;
        this.extra = extra;
    }
}

import { formatOf } from './totals.mjs';

// Item L43d: a sending that did not come whole. All are bad_request to who asks, which sends once more; `why` is only for the
// sums (totals.mjs's UPLOADS), to tell one way of breaking from another.
export const broken = (message, why) => Object.assign(new ServiceError(400, 'bad_request', message), { why });

const CRLF = Buffer.from('\r\n');
// Item L23t: a part's headers hold a name and a type; a browser's take a few hundred bytes.
const PART_HEADER_MAX = 8192;

// The parts of a multipart/form-data body held in one Buffer: [{ name, filename, data }], data a view into body.
export function parseMultipart(body, contentType, maxParts = 32) {
    const m = /boundary=(?:"([^"]+)"|([^;\s]+))/i.exec(contentType || '');
    if (!/^multipart\/form-data/i.test(contentType || '') || !m) {
        throw broken('Send the files as multipart/form-data.', 'sem_formulario');
    }
    if (!body.length) throw broken('The form is empty.', 'vazio');
    const boundary = Buffer.from('--' + (m[1] || m[2]));
    const between = Buffer.concat([CRLF, boundary]);
    const parts = [];
    let pos = body.indexOf(boundary);
    if (pos < 0) throw broken('The form has no parts.', 'sem_partes');
    for (;;) {
        pos += boundary.length;
        if (body[pos] === 0x2d && body[pos + 1] === 0x2d) break; // "--": the end
        if (body[pos] !== 0x0d || body[pos + 1] !== 0x0a) throw broken('The form is broken.', 'quebrado');
        pos += 2;
        const headerEnd = body.indexOf('\r\n\r\n', pos);
        if (headerEnd < 0 || headerEnd - pos > PART_HEADER_MAX) throw broken('The form is broken.', 'quebrado');
        const headers = body.subarray(pos, headerEnd).toString('utf8');
        const next = body.indexOf(between, headerEnd + 4);
        if (next < 0) throw broken('The form is broken.', 'quebrado');
        const disposition = /content-disposition:\s*form-data\s*;([^\r\n]*)/i.exec(headers);
        if (!disposition) throw broken('The form is broken.', 'quebrado');
        const name = /(?:^|;)\s*name="([^"]*)"/i.exec(disposition[1])?.[1] ?? '';
        const filename = /(?:^|;)\s*filename="([^"]*)"/i.exec(disposition[1])?.[1];
        parts.push({ name, filename, data: body.subarray(headerEnd + 4, next) });
        if (parts.length > maxParts) throw new ServiceError(413, 'too_many_parts', 'The form has too many parts.');
        pos = next + 2;
    }
    return parts;
}

// Item L43d: whether each file has the size the app said it has ("bytes": "1234,567"). WebKit sends a file that changed after it
// was chosen as it is now, or cut, in a form that is whole. Who does not say (the app before) is not asked.
export function checkSizes(parts) {
    const said = parts.find(p => p.name === 'bytes' && p.filename === undefined)?.data.subarray(0, 1000).toString('latin1');
    if (!said || !/^\d+(,\d+)*$/.test(said)) return;
    const files = parts.filter(p => p.filename !== undefined && p.name === 'file');
    if (files.map(f => f.data.length).join() !== said) throw broken('The files did not come whole.', 'tamanho');
}

// 'pdf', 'png', 'jpeg', 'wav', 'flac', 'mp3' or null, by the first bytes.
export function fileType(data) {
    const b = data.subarray(0, 12);
    const ascii = (from, to) => b.subarray(from, to).toString('latin1');
    if (ascii(0, 5) === '%PDF-') return 'pdf';
    if (b.length >= 8 && b.readUInt32BE(0) === 0x89504e47 && b.readUInt32BE(4) === 0x0d0a1a0a) return 'png';
    if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpeg';
    if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WAVE') return 'wav';
    if (ascii(0, 4) === 'fLaC') return 'flac';
    if (ascii(0, 3) === 'ID3') return 'mp3';
    // An MPEG audio frame (layer III): 11 bits of sync, a version other than "reserved", layer 01.
    if (b[0] === 0xff && (b[1] & 0xe0) === 0xe0 && (b[1] & 0x18) !== 0x08 && (b[1] & 0x06) === 0x02) return 'mp3';
    return null;
}

export const categoryOf = type => (type === 'pdf' ? 'pdf' : type === 'png' || type === 'jpeg' ? 'image' : type ? 'audio' : null);

const mb = bytes => `${Math.round(bytes / 1048576)} MB`;

// The files of one request, checked by MuseScore's rules; returns { category, files: [{ type, data, filename }] }.
export function checkFiles(parts, limits) {
    const files = parts.filter(p => p.filename !== undefined && p.name === 'file');
    if (files.length === 0) throw new ServiceError(400, 'no_file', 'Send at least one file, in the field "file".');
    let category = null;
    let total = 0;
    const out = [];
    for (const f of files) {
        const type = fileType(f.data);
        const c = categoryOf(type);
        if (!c) { // (L38: the ending of its name, for the sums; not in the answer)
            throw Object.assign(new ServiceError(415, 'unsupported_format', 'Only PDF, PNG, JPG, MP3, WAV and FLAC files can be converted.'), { format: formatOf(f.filename) });
        }
        if (category && c !== category) throw new ServiceError(415, 'mixed_file_types', 'Send files of one kind only: one PDF, images, or one audio file.');
        category = c;
        total += f.data.length;
        if (c === 'audio' && f.data.length > limits.audioMaxBytes) {
            throw new ServiceError(413, 'audio_file_too_large', `The audio file is larger than ${mb(limits.audioMaxBytes)}.`, { max_bytes: limits.audioMaxBytes });
        }
        out.push({ type, data: f.data, filename: f.filename });
    }
    if (category === 'pdf' && out.length > limits.pdfMaxFiles) throw new ServiceError(422, 'multiple_pdf_files', 'Send one PDF at a time.');
    if (category === 'audio' && out.length > limits.audioMaxFiles) throw new ServiceError(422, 'too_many_audio_files', 'Send one audio file at a time.');
    if (category === 'image' && out.length > limits.imagesMaxFiles) {
        throw new ServiceError(422, 'too_many_images', `Send up to ${limits.imagesMaxFiles} images.`, { max_files: limits.imagesMaxFiles });
    }
    if (category === 'image' && total > limits.imagesMaxBytes) {
        throw new ServiceError(413, 'combined_image_too_large', `The images together are larger than ${mb(limits.imagesMaxBytes)}.`, { max_bytes: limits.imagesMaxBytes });
    }
    if (category === 'pdf' && total > limits.pdfMaxBytes) {
        throw new ServiceError(413, 'file_too_large', `The PDF is larger than ${mb(limits.pdfMaxBytes)}.`, { max_bytes: limits.pdfMaxBytes });
    }
    return { category, files: out };
}

// Which program reads it: homr for PDF and images unless Audiveris is asked for (PDF only); for audio, Transkun (piano)
// unless MT3 is asked for (any other instrument, item L23h2) or Basic Pitch (a solo voice, item L23k2).
export function chooseEngine(category, asked) {
    const engine = asked || (category === 'audio' ? 'transkun' : 'homr');
    const ok = { pdf: ['homr', 'audiveris'], image: ['homr'], audio: ['transkun', 'mt3', 'basicpitch'] }[category] || [];
    if (!ok.includes(engine)) throw new ServiceError(422, 'bad_engine', `This kind of file cannot be read by "${engine.slice(0, 40)}".`, { engines: ok });
    return engine;
}

// The name of the result, from the first file's name: letters, digits, spaces and a few signs; at most 80 characters.
export function resultName(filename, ext) {
    // (L23t: only the end of a name too long to be one is looked at, and it is cut between letters, not inside one:
    // half of a letter of two UTF-16 units could not be written in the header of the download)
    const base = String(filename || '').slice(-400).replace(/^.*[\\/]/s, '').replace(/\.[^.]*$/, '');
    const clean = base.normalize('NFC').replace(/[^\p{L}\p{N} _().,'-]+/gu, '_').replace(/^[\s._-]+|[\s._-]+$/g, '');
    return `${[...clean].slice(0, 80).join('') || 'score'}.${ext}`;
}

export function contentDisposition(name) {
    const ascii = name.replace(/[^\x20-\x7e]|["\\%]/g, '_');
    return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name)}`;
}
