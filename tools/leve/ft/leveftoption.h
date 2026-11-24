/*
 * The FreeType options of tools/leve/ft/leveft.c (item L6l2): FreeType's own, which are also the desktop app's Qt's
 * (qtbase's ftoption.h is the same file), less what reads no outline: compressed files, Mac files, SVG glyphs and
 * the BDF properties. The hinting options are not touched.
 */
#include <freetype/config/ftoption.h>
#undef FT_CONFIG_OPTION_USE_LZW
#undef FT_CONFIG_OPTION_USE_ZLIB
#undef FT_CONFIG_OPTION_MAC_FONTS
#undef FT_CONFIG_OPTION_SVG
#undef TT_CONFIG_OPTION_BDF
