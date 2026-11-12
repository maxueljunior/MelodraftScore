// parity overlay (item 2g of docs/PARIDADE.md): uncompressed score folders (.mscx).
//
// The desktop app can save a score as a folder instead of a .mscz: File > Save as, "Uncompressed MuseScore folder
// (experimental)", and a name, makes a folder of that name holding "<name>.mscx" and the other files a .mscz holds
// (META-INF/container.xml, score_style.mss, audiosettings.json, viewsettings.json, Thumbnails/thumbnail.png, a folder
// per part in Excerpts/, the images in Pictures/). It opens such a folder by its main file: File > Open, "Uncompressed
// MuseScore folders (experimental) (*.mscx)", and the app reads the other files next to it (MscReader's DirReader). A
// later File > Save writes the folder again: each entry the app saved goes into it in place of the one there, and what
// the app didn't save stays (NotationProject::doSave).
//
// A browser gives a page the file the user picked, not the folder it is in, and its save picker writes one file. So the
// page asks for the folder with the browser's folder picker (Chrome and Edge; an <input webkitdirectory> elsewhere),
// reads from it what the app reads, and writes the files the app saved into it.

export const FOLDER_TYPE_NAME = "Uncompressed MuseScore folder (experimental)";
export const MAIN_SUFFIX = ".mscx";

export const isScoreFolderName = (name) => typeof name === "string" && name.toLowerCase().endsWith(MAIN_SUFFIX);

// What MscReader reads of a folder besides the main file: these files at the top, and these folders (the parts in
// Excerpts/<n>/, with their own style and settings files, and the images in Pictures/). Nothing else in the folder is
// read, so nothing else is taken from it (a score saved in Documents would have the whole folder for its own).
export const FOLDER_FILES = ["score_style.mss", "chordlist.xml", "audio.ogg", "audiosettings.json", "viewsettings.json", "automation.json"];
export const FOLDER_DIRS = ["META-INF", "Thumbnails", "Pictures", "Excerpts"];

export function folderMainName(folderName) {
    return folderName + MAIN_SUFFIX;
}

// The name a score folder takes from the name typed in the save picker, with the folder type: "Song.mscx" is "Song"
export function folderNameOf(fileName) {
    return isScoreFolderName(fileName) ? fileName.slice(0, -MAIN_SUFFIX.length) : fileName;
}

// The app's path for the main file of a folder is "<somewhere>/<folder>/<main>.mscx": the app takes the folder as the
// container (engraving::containerPath), and suggests the folder's name in File > Save as, as the desktop does.
export function folderOfAppPath(path) {
    const end = path.lastIndexOf("/");
    return end > 0 ? path.slice(0, end) : "";
}

async function readFileOf(handle) {
    const file = await handle.getFile();
    return new Uint8Array(await file.arrayBuffer());
}

async function readTree(dir, prefix, out) {
    for await (const [name, entry] of dir.entries()) {
        if (entry.kind === "directory") {
            await readTree(entry, `${prefix}${name}/`, out);
        } else {
            out.push({ name: `${prefix}${name}`, data: await readFileOf(entry) });
        }
    }
}

// The files of the folder that the app reads, from a folder handle: [{ name: "<path in the folder>", data }], the main
// file first. Null if the main file isn't in it.
export async function readScoreFolder(dir, mainName) {
    let main;
    try {
        main = await dir.getFileHandle(mainName);
    } catch (error) {
        return null;
    }
    const files = [{ name: mainName, data: await readFileOf(main) }];
    for (const name of FOLDER_FILES) {
        if (name === mainName) {
            continue;
        }
        try {
            files.push({ name, data: await readFileOf(await dir.getFileHandle(name)) });
        } catch (error) {
            // not in this score
        }
    }
    for (const name of FOLDER_DIRS) {
        let sub;
        try {
            sub = await dir.getDirectoryHandle(name);
        } catch (error) {
            continue;
        }
        await readTree(sub, `${name}/`, files);
    }
    return files;
}

// The same from the files of an <input webkitdirectory> (each with webkitRelativePath "<folder>/<path>"): the folder's
// name and its files, or null if the main file isn't at its top.
export async function readScoreFolderFromInput(fileList, mainName) {
    const all = Array.from(fileList ?? []);
    const rootOf = (file) => String(file.webkitRelativePath || file.name).split("/")[0];
    const root = all.length ? rootOf(all[0]) : "";
    const inFolder = (file) => {
        const rel = String(file.webkitRelativePath || "").split("/").slice(1).join("/");
        return rootOf(file) === root ? rel : null;
    };
    const wanted = (rel) => rel === mainName || FOLDER_FILES.includes(rel) || FOLDER_DIRS.some((d) => rel.startsWith(`${d}/`));
    const files = [];
    for (const file of all) {
        const rel = inFolder(file);
        if (rel && wanted(rel)) {
            files.push({ name: rel, data: new Uint8Array(await file.arrayBuffer()) });
        }
    }
    const mainIndex = files.findIndex((f) => f.name === mainName);
    if (mainIndex < 0) {
        return null;
    }
    files.unshift(...files.splice(mainIndex, 1));
    return { folderName: root, files };
}

async function removeIfThere(dir, name) {
    try {
        await dir.removeEntry(name, { recursive: true });
    } catch (error) {
        if (error?.name !== "NotFoundError") {
            throw error;
        }
    }
}

// Writes the files the app saved into the folder, as NotationProject::doSave moves the entries of its "<folder>_saving"
// into the folder: each entry at the top (a file, or a folder such as Excerpts) takes the place of the one there, and
// what the app didn't save stays. Resolves to the number of files written.
export async function writeScoreFolder(dir, files) {
    const tops = new Map();
    for (const file of files) {
        const parts = file.name.split("/");
        const top = parts[0];
        if (!tops.has(top)) {
            tops.set(top, { isDir: parts.length > 1, files: [] });
        }
        tops.get(top).files.push({ parts, data: file.data });
    }
    let written = 0;
    for (const [top, entry] of tops) {
        if (entry.isDir) {
            await removeIfThere(dir, top);
        }
        for (const { parts, data } of entry.files) {
            let where = dir;
            for (const part of parts.slice(0, -1)) {
                where = await where.getDirectoryHandle(part, { create: true });
            }
            const handle = await where.getFileHandle(parts[parts.length - 1], { create: true });
            const writable = await handle.createWritable();
            await writable.write(data);
            await writable.close();
            written++;
        }
    }
    return written;
}

// A browser that can't write a folder (no folder picker: Firefox, Safari) gets the folder as one file: a .mscz is a zip
// of the same files, so the folder zipped (stored, no compression) and named "<folder>.mscz" opens in both apps as the
// folder does.
const CRC_TABLE = (() => {
    const table = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
        let c = n;
        for (let k = 0; k < 8; k++) {
            c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
        }
        table[n] = c >>> 0;
    }
    return table;
})();

export function crc32(data) {
    let c = 0xffffffff;
    for (let i = 0; i < data.length; i++) {
        c = CRC_TABLE[(c ^ data[i]) & 0xff] ^ (c >>> 8);
    }
    return (c ^ 0xffffffff) >>> 0;
}

export function zipFolder(files) {
    const encoder = new TextEncoder();
    const chunks = [];
    const central = [];
    let offset = 0;
    for (const file of files) {
        const name = encoder.encode(file.name);
        const crc = crc32(file.data);
        const local = new DataView(new ArrayBuffer(30));
        local.setUint32(0, 0x04034b50, true);
        local.setUint16(4, 20, true);
        local.setUint16(6, 0x0800, true); // UTF-8 names
        local.setUint16(12, 0x0021, true); // 1980-01-01, the first date a zip can say
        local.setUint32(14, crc, true);
        local.setUint32(18, file.data.length, true);
        local.setUint32(22, file.data.length, true);
        local.setUint16(26, name.length, true);
        chunks.push(new Uint8Array(local.buffer), name, file.data);
        const entry = new DataView(new ArrayBuffer(46));
        entry.setUint32(0, 0x02014b50, true);
        entry.setUint16(4, 20, true);
        entry.setUint16(6, 20, true);
        entry.setUint16(8, 0x0800, true);
        entry.setUint16(14, 0x0021, true);
        entry.setUint32(16, crc, true);
        entry.setUint32(20, file.data.length, true);
        entry.setUint32(24, file.data.length, true);
        entry.setUint16(28, name.length, true);
        entry.setUint32(42, offset, true);
        central.push(new Uint8Array(entry.buffer), name);
        offset += 30 + name.length + file.data.length;
    }
    const centralSize = central.reduce((n, c) => n + c.length, 0);
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true);
    end.setUint16(8, files.length, true);
    end.setUint16(10, files.length, true);
    end.setUint32(12, centralSize, true);
    end.setUint32(16, offset, true);
    const all = [...chunks, ...central, new Uint8Array(end.buffer)];
    const out = new Uint8Array(all.reduce((n, c) => n + c.length, 0));
    let at = 0;
    for (const c of all) {
        out.set(c, at);
        at += c.length;
    }
    return out;
}

// The files put where the app reads them, in place of what it had of the folder (Module._writeAppFile, webapi.cpp)
export function giveFolderToApp(Module, folderPath, files) {
    Module.ccall("removeAppFolder", null, ["string"], [folderPath]);
    for (const file of files) {
        const ptr = Module._malloc(Math.max(1, file.data.length));
        Module.HEAPU8.set(file.data, ptr);
        Module.ccall("writeAppFile", null, ["number", "number", "string"], [ptr, file.data.length, `${folderPath}/${file.name}`]);
        Module._free(ptr);
    }
}
