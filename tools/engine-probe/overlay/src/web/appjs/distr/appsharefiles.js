// parity overlay (item 2i4 of docs/PARIDADE.md): pictures of the app's data folder, downloaded when the app shows them.
//
// The desktop installs its plugins next to the app (share/extensions and share/plugins), each with a picture, its
// thumbnail on the Home page's Plugins section, read from the disk. On the web the plugins' text files are embedded in
// Emscripten's file system, at /files/share/extensions and /files/share/plugins (appDataPath() is "/files/share"), but
// not their pictures (2.8 MB, which every visit would download): the site has them in appshare/, at the same relative
// paths (build-app-web.sh). When the Plugins section shows a picture that isn't in the file system yet, the app asks
// (Module.loadAppShareFile, from the thumbnail provider of extensionslistmodel.cpp): the page downloads it and writes it
// at the path the app gave, then tells the app (_parityAppShareFileLoaded).

// The app's data folder in Emscripten's file system, and the site's folder with its downloadable files
export const APP_SHARE_DIR = "/files/share/";
export const SITE_SHARE_DIR = "appshare/";

// Only these are on the site: the plugins' pictures
const SITE_FILE = /^(extensions|plugins)\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\.png$/;

// The site's address of a file of the app's data folder, or null when the site doesn't have it
export function siteUrlOf(path) {
    if (typeof path !== "string" || !path.startsWith(APP_SHARE_DIR)) {
        return null;
    }
    const relative = path.slice(APP_SHARE_DIR.length);
    if (relative.split("/").some((part) => part === "." || part === "..")) {
        return null;
    }
    return SITE_FILE.test(relative) ? SITE_SHARE_DIR + relative : null;
}

function makeDirs(FS, dir) {
    let current = "";
    for (const part of dir.split("/")) {
        if (!part) {
            continue;
        }
        current += "/" + part;
        try {
            FS.mkdir(current);
        } catch (error) {
            // already there
        }
    }
}

// fetch: the browser's fetch; fs(): Emscripten's FS once the app has one (null before). load(path) downloads the file
// (once at a time: a second ask for the same path waits for the first) and resolves to { ok, bytes, error }
export function createAppShareFiles({ fetch: fetchFn, fs }) {
    const loading = new Map();

    const download = async (path) => {
        const url = siteUrlOf(path);
        if (!url) {
            return { ok: false, bytes: 0, error: "not a file of the site's app data: " + path };
        }
        const FS = fs();
        if (!FS) {
            return { ok: false, bytes: 0, error: "no file system yet" };
        }
        let bytes;
        try {
            const response = await fetchFn(url);
            if (!response.ok) {
                throw new Error("HTTP " + response.status + " for " + url);
            }
            bytes = new Uint8Array(await response.arrayBuffer());
        } catch (error) {
            return { ok: false, bytes: 0, error: String(error) };
        }
        try {
            makeDirs(FS, path.slice(0, path.lastIndexOf("/")));
            FS.writeFile(path, bytes);
            return { ok: true, bytes: bytes.length, error: "" };
        } catch (error) {
            return { ok: false, bytes: 0, error: String(error) };
        }
    };

    const load = (path) => {
        if (loading.has(path)) {
            return loading.get(path);
        }
        const promise = download(path).finally(() => loading.delete(path));
        loading.set(path, promise);
        return promise;
    };

    return { load };
}
