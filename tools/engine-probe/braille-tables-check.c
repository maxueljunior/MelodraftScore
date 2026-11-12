/* Item 2e3e of docs/PARIDADE.md: are the files the page downloads for a braille table enough for liblouis?
 *
 * Built natively (gcc) with the tag's liblouis by braille-tables-check.sh. For each table of Preferences > Braille's
 * list, the shell script makes a folder with only the files distr/brailletables.js would download for it (the table
 * and what it includes, from tables.json) plus the embedded ones, and runs this in it. This does what
 * NotationBraille::updateTableForLyricsFromPreferences and Braille::brailleLyrics do with them: lou_checkTable on the
 * table's path, then a translation with "<dir>/unicode.dis,<dir>/<table>"; and it prints the translation of a word,
 * so a missing include (liblouis: "Cannot resolve table") shows as a failure.
 *
 * Usage: braille-tables-check <dir> <table> <text>
 * Prints "OK <table> <braille>" or "FAIL <table> <reason>"; exits 0 or 1.
 */
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#include "liblouis/liblouis.h"
#include "liblouis/internal.h"

int main(int argc, char** argv)
{
    if (argc < 4) {
        fprintf(stderr, "usage: %s <dir> <table> <text>\n", argv[0]);
        return 2;
    }
    const char* dir = argv[1];
    const char* table = argv[2];
    lou_setDataPath(dir);

    char path[4096];
    snprintf(path, sizeof(path), "%s/%s", dir, table);
    if (!lou_checkTable(path)) {
        printf("FAIL %s check\n", table);
        return 1;
    }

    char list[8192];
    snprintf(list, sizeof(list), "%s/unicode.dis,%s/%s", dir, dir, table);
    widechar in[1024];
    widechar out[4096];
    int inlen = _lou_extParseChars(argv[3], in);
    int outlen = 4096;
    if (!lou_translateString(list, in, &inlen, out, &outlen, NULL, NULL, 0)) {
        printf("FAIL %s translate\n", table);
        return 1;
    }
    printf("OK %s ", table);
    for (int i = 0; i < outlen; i++) {
        printf("U+%04X ", (unsigned)out[i]);
    }
    printf("\n");
    return 0;
}
