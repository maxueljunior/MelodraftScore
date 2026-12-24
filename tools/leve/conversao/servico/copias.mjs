// Item L30b: the copies respostas.mjs makes, on this computer, of what a person sent with "Bad". The privacy page says a copy
// has the time limit of the service (90 days), so it is given much less here: 30 days after it was downloaded, and always
// a day before the service deletes its own. Nothing here runs by itself: the copies whose time is over are deleted
// whenever respostas.mjs or check:exposed (before each push) runs, and the 60 days left over are for when neither did.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { settings } from './config.mjs';

const DAY = 86_400_000;
const FOLDER = /^(\d{4}-\d{2}-\d{2})-/;
export const COPY_DAYS = 30;
export const copiesDir = () => process.env.RUINS_DIR || path.join(path.dirname(fileURLToPath(import.meta.url)), '../../../../.cache/conversao/ruins');
export const copies = (dir = copiesDir()) => (fs.existsSync(dir) ? fs.readdirSync(dir) : []);

const today = () => new Date().toISOString().slice(0, 10);
/** The day a copy was first downloaded; the day of the sending when its folder does not say. */
export function downloadedOn(dir, day) {
    try {
        const { baixado } = JSON.parse(fs.readFileSync(path.join(dir, 'comentario.json'), 'utf8'));
        if (Number.isFinite(Date.parse(baixado))) return baixado;
    } catch { /* not there, or cut in the middle */ }
    return day;
}

/** The first day a copy of what was sent on `day` may not be here. */
export function copyEnds(day, downloaded = today()) {
    const service = Date.parse(day) + (settings({}).feedback.files.keepDays - 1) * DAY;
    return new Date(Math.min(service, Date.parse(downloaded) + COPY_DAYS * DAY)).toISOString().slice(0, 10);
}

/** Deletes the copies whose time is over; gives their names. */
export function expireCopies(dir = copiesDir()) {
    const gone = [];
    for (const name of copies(dir)) {
        const day = FOLDER.exec(name)?.[1];
        const at = path.join(dir, name);
        if (!day || !Number.isFinite(Date.parse(day)) || today() < copyEnds(day, downloadedOn(at, day))) continue;
        fs.rmSync(at, { recursive: true, force: true });
        gone.push(name);
    }
    return gone;
}
