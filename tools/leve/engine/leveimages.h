/*
 * SPDX-License-Identifier: GPL-3.0-only
 *
 * Item L4g: the two services a score's images need, without Qt.
 *
 * LeveCryptographicHash is the desktop's CryptographicHash (QCryptographicHash): MD4, which names each image of a
 * score (ImageStore: Pictures/<md4 of the bytes>.<suffix>, and the <path> of each Image). Without it ImageStore::add
 * called a service that was not registered, and a score with an image (demos/Reunion.mscz) did not open.
 *
 * LeveImageProvider is the desktop's QImageProvider for what the engine asks of it: the size of an image in pixels
 * (Image::imageSize, the default size of an image added) and the image itself for the draw commands. Qt decodes the
 * file and keeps it as a PNG again; here the Pixmap keeps the file's own bytes, read only for its width and height,
 * and the page decodes them (draw.ts). scaled() keeps the bytes and takes the size: the page draws them at that size,
 * as Qt draws its scaled copy. A file whose size it can't read (a format the page can't draw either) gives a null
 * Pixmap, as Qt's does for a file it can't decode. Item L10u2: the thumbnail of a save (MscSaver, Score::createThumbnail)
 * is the PNG the page drew of page 1 (setThumbnail): createPixmap of a size gives it, its painter draws nowhere, and
 * saveAsPng writes it, so it goes where the desktop's goes in the file. The formats a browser does not draw as Qt does (ICO,
 * XPM, PBM, PGM, PPM, XBM; item L4t) are read here only for their size, and decoded by leve/src/qtImage.ts.
 */
#ifndef LEVE_IMAGES_H
#define LEVE_IMAGES_H

#include "global/icryptographichash.h"
#include "draw/iimageprovider.h"

namespace leve {
class LeveCryptographicHash : public muse::ICryptographicHash
{
public:
    muse::ByteArray hash(const muse::ByteArray& data, Algorithm alg) const override;
};

class LeveImageProvider : public muse::draw::IImageProvider
{
public:
    std::shared_ptr<muse::draw::Pixmap> createPixmap(const muse::ByteArray& data) const override;
    std::shared_ptr<muse::draw::Pixmap> createPixmap(int w, int h, int dpm, const muse::draw::Color& color) const override;
    muse::draw::Pixmap scaled(const muse::draw::Pixmap& origin, const muse::Size& s) const override;
    muse::draw::IPaintProviderPtr painterForImage(std::shared_ptr<muse::draw::Pixmap> pixmap) override;
    void saveAsPng(std::shared_ptr<muse::draw::Pixmap> px, muse::io::IODevice* device) override;

    //! The width and height in pixels of a PNG, JPEG, GIF or BMP file, the formats a browser draws, and (item L4t) of
    //! an ICO (its first icon), XPM, PBM, PGM, PPM or XBM file, which the page decodes as the desktop's Qt does; false
    //! for another file, and for one Qt does not read (a WebP or a TIFF: the desktop app has no plugin for them).
    static bool imageSize(const muse::ByteArray& data, int& width, int& height);

    //! Item L10u2: the PNG the next Score::createThumbnail gives (empty: none).
    static void setThumbnail(const muse::ByteArray& png);
};

//! Item L4r: an SVG image (or .svgz) without QSvgRenderer, for muse::draw::SvgRenderer (patch 0028). `size` is what
//! QSvgRenderer::defaultSize gives (QSvgHandler's units at 90 dpi, whole pixels); `drawn` is the file the draw
//! commands carry for the page to draw: unzipped, its root with the viewBox Qt maps to the rect, that viewBox's width
//! and height, and preserveAspectRatio="none" (QSvgRenderer stretches it, Qt::IgnoreAspectRatio). Both are empty for
//! a file without a viewBox, width or height Qt reads (Qt then takes the drawing's bounds) until the page has measured
//! them (item L4t2: svgUnmeasuredJson, svgMeasured).
void readSvg(const muse::ByteArray& file, muse::ByteArray& drawn, muse::SizeF& size);

//! Item L4t2: the SVG files read without a viewBox, width or height whose drawing's bounds are not known yet, as a JSON
//! array of their texts (unzipped), for the page to measure them (svgImage.ts's qtBounds); each goes to svgMeasured by
//! its place in that array, until the next call.
std::string svgUnmeasuredJson();
void svgMeasured(int index, double x, double y, double width, double height);
}

#endif // LEVE_IMAGES_H
