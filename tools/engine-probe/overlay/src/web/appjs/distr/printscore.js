// parity overlay: File > Print (Ctrl+P), on the browser's print dialog.
//
// The desktop (print/internal/printprovider.cpp) shows the system's print dialog, where the user picks
// the printer, the pages and the copies, and paints the score's pages on the printer, each page the
// whole paper, with no margins. A page can reach a printer only through the browser's print dialog.
// So the app paints the same pages into a PDF (ProjectActionsController::printScore) and gives it here,
// and the page puts it in a hidden frame and prints that frame: the browser shows its print dialog
// with the score's pages, at their size.
//
// A browser that can't show a PDF in a page (Chrome on Android, or one set to download PDFs instead)
// can't print it from a frame either; there the PDF is downloaded, for the system's viewer to print.

// A name the systems accept for a file: the desktop's doc name is the score's title, and the part's
export function printFileName(docName) {
    const name = String(docName ?? '').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').trim();
    return (name || 'score') + '.pdf';
}

// The page's events after which the print dialog has closed: the user is back on the page
const BACK_EVENTS = ['focus', 'pointerdown', 'keydown'];

// doc, win: the page's document and window. download(data, name): saves a file without a picker.
export function createPrinter({ doc = globalThis.document, win = globalThis, download } = {}) {
    let frame = null;
    let url = null;
    let pageTitle = null;

    // The desktop names the print job after the score (QPrinter::setDocName), and a printer that writes
    // a file suggests that name. The browser names it after the page's title, which is the page's own
    // name, so the page takes the score's name while the dialog is open.
    function restoreTitle() {
        for (const type of BACK_EVENTS) win.removeEventListener(type, restoreTitle, true);
        if (pageTitle !== null) doc.title = pageTitle;
        pageTitle = null;
    }

    function useTitle(docName) {
        restoreTitle();
        if (!docName) return;
        pageTitle = doc.title;
        doc.title = docName;
        for (const type of BACK_EVENTS) win.addEventListener(type, restoreTitle, true);
    }

    // The frame stays until the next print: the browser prints from it while its dialog is open,
    // and the page isn't told when the dialog closes.
    function clear() {
        frame?.remove();
        frame = null;
        if (url) win.URL.revokeObjectURL(url);
        url = null;
    }

    // data: the PDF's bytes. Returns 'dialog' when the browser's print dialog is asked for, or
    // 'download' when the PDF is downloaded instead.
    function print(data, docName) {
        clear();
        if (win.navigator?.pdfViewerEnabled === false) {
            download(data, printFileName(docName));
            return 'download';
        }

        url = win.URL.createObjectURL(new win.Blob([data], { type: 'application/pdf' }));
        const printing = doc.createElement('iframe');
        frame = printing;
        printing.title = String(docName ?? '');
        printing.setAttribute('aria-hidden', 'true');
        printing.tabIndex = -1;
        // Laid out, so that the browser loads the PDF, but not seen
        printing.style.cssText = 'position: fixed; right: 0; bottom: 0; width: 1px; height: 1px; border: 0; opacity: 0; pointer-events: none;';
        printing.addEventListener('load', () => {
            if (frame !== printing) return;
            useTitle(String(docName ?? ''));
            printing.contentWindow?.print();
        }, { once: true });
        printing.src = url;
        doc.body.appendChild(printing);
        return 'dialog';
    }

    return { print, clear, get frame() { return frame; } };
}
