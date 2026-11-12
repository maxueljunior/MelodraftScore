// parity overlay (item 2i3 of docs/PARIDADE.md): the playlists of the Home page's Learn section ("Get started").
//
// The desktop downloads them from the addresses of its learn.cfg, files on Muse Group's Amazon S3 bucket
// (https://s3.amazonaws.com/extensions.musescore.org/4.0/learn/started_playlist.json and the others), each time the
// app starts and each time the Learn page is shown (LearnService::refreshPlaylists). That bucket doesn't let a page of
// another site read it (its answers carry no CORS headers), so the page asks its own server for the same file
// (learn/<name>, serve.mjs, which fetches it from the same address), writes the answer into Emscripten's file system at
// the path the app gives, and tells the app (Module.loadLearnPlaylist, LearnService::downloadPlaylist). The videos'
// thumbnails come straight from YouTube (i.ytimg.com allows it), as on the desktop, fetched here for the app's image
// provider (Module.loadLearnThumbnail, loadThumbnail below).

// The folder of learn.cfg's four addresses, and the site's path for it (serve.mjs)
export const LEARN_UPSTREAM = "https://s3.amazonaws.com/extensions.musescore.org/4.0/learn/";
export const LEARN_SITE_DIR = "learn/";

// The four files of learn.cfg (the playlists, and their "test mode" copies, [learn] getPlaylistsTestMode)
export const PLAYLIST_NAME = /^(started|advanced)_playlist(\.test)?\.json$/;

// The address the page fetches for one of learn.cfg's: the site's copy for the bucket's four files, null otherwise
// (the page fetches nothing else for the app)
export function siteUrlOf(url) {
    if (typeof url !== "string" || !url.startsWith(LEARN_UPSTREAM)) {
        return null;
    }
    const name = url.slice(LEARN_UPSTREAM.length);
    return PLAYLIST_NAME.test(name) ? LEARN_SITE_DIR + name : null;
}

// fetch: the browser's fetch; fs(): Emscripten's FS once the app has one (null before). load(url, path) downloads the
// playlist, writes it at path and resolves to { ok, bytes, error }
export function createLearnPlaylists({ fetch: fetchFn, fs }) {
    const load = async (url, path) => {
        const siteUrl = siteUrlOf(url);
        if (!siteUrl) {
            return { ok: false, bytes: 0, error: "not a playlist of learn.cfg: " + url };
        }
        if (typeof path !== "string" || !path.startsWith("/tmp/")) {
            return { ok: false, bytes: 0, error: "not a path for a playlist: " + path };
        }
        const FS = fs();
        if (!FS) {
            return { ok: false, bytes: 0, error: "no file system yet" };
        }
        let text;
        try {
            const response = await fetchFn(siteUrl, { cache: "no-cache" });
            if (!response.ok) {
                throw new Error("HTTP " + response.status + " for " + siteUrl);
            }
            text = await response.text();
        } catch (error) {
            return { ok: false, bytes: 0, error: String(error) };
        }
        try {
            const bytes = new TextEncoder().encode(text);
            FS.writeFile(path, bytes);
            return { ok: true, bytes: bytes.length, error: "" };
        } catch (error) {
            return { ok: false, bytes: 0, error: String(error) };
        }
    };

    // A video's thumbnail (the playlist's thumbnailUrl, YouTube's i.ytimg.com), for the app's image provider
    // (LearnThumbnailProvider, learnpagemodel.cpp): Qt Network's WebAssembly reply breaks the app's memory when Qt Quick
    // cancels a download, so the browser downloads it here. Only https addresses; no cookies are sent.
    const loadThumbnail = async (url, path) => {
        if (typeof url !== "string" || !url.startsWith("https://")) {
            return { ok: false, bytes: 0, error: "not a thumbnail address: " + url };
        }
        if (typeof path !== "string" || !path.startsWith("/tmp/")) {
            return { ok: false, bytes: 0, error: "not a path for a thumbnail: " + path };
        }
        const FS = fs();
        if (!FS) {
            return { ok: false, bytes: 0, error: "no file system yet" };
        }
        try {
            const response = await fetchFn(url, { mode: "cors", credentials: "omit" });
            if (!response.ok) {
                throw new Error("HTTP " + response.status + " for " + url);
            }
            const bytes = new Uint8Array(await response.arrayBuffer());
            FS.writeFile(path, bytes);
            return { ok: true, bytes: bytes.length, error: "" };
        } catch (error) {
            return { ok: false, bytes: 0, error: String(error) };
        }
    };

    return { load, loadThumbnail };
}
