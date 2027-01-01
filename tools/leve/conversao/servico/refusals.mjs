// What the service (totals.mjs) and the app (leve/src/convertRules.ts) share to count refused files: the ends of names
// that may be counted and, since item L38c, the refusals the app decides alone, before anything is sent. Plain lists, so
// that both sides clean what they say by the same ones.

/** The endings counted of a format not taken (photo, document, audio, video, score); any other is `outra`. The ones the
 *  service takes are here too: such a name over another content. */
export const FORMATS = ['jpg', 'jpeg', 'png', 'heic', 'heif', 'webp', 'gif', 'bmp', 'tif', 'tiff', 'avif', 'svg', 'dng',
    'pdf', 'doc', 'docx', 'odt', 'pages', 'txt', 'rtf', 'ppt', 'pptx', 'xls', 'xlsx', 'zip', 'rar',
    'mp3', 'wav', 'flac', 'm4a', 'm4b', 'm4r', 'aac', 'ogg', 'oga', 'opus', 'wma', 'aif', 'aiff', 'amr', 'caf', 'mid', 'midi',
    'mp4', 'm4v', 'mov', 'avi', 'mkv', 'webm', 'wmv', '3gp',
    'mscz', 'mscx', 'mxl', 'musicxml', 'xml', 'mei', 'gp', 'gp3', 'gp4', 'gp5', 'gpx', 'ptb', 'cap', 'capx', 'ove', 'sib',
    'musx', 'mus', 'enc', 'abc', 'ly', 'kar'];
/** The ending of a file's name, when it is one of FORMATS; the name itself goes nowhere. */
export function formatOf(filename) {
    const end = /\.([a-z0-9]{1,8})$/i.exec(String(filename ?? '').slice(-10))?.[1].toLowerCase();
    return FORMATS.includes(end) ? end : 'outra';
}

/** Item L38c: the refusals of the app itself (the same codes the service would answer): the format, kinds mixed, the
 *  size and the number of files or pages, and a PDF the converter of this computer could not read. */
export const APP_CODES = ['unsupported_format', 'mixed_file_types', 'multiple_pdf_files', 'too_many_audio_files', 'too_many_images',
    'file_too_large', 'audio_file_too_large', 'combined_image_too_large', 'too_many_pages', 'invalid_file'];
