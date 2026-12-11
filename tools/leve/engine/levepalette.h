/*
 * SPDX-License-Identifier: GPL-3.0-only
 *
 * Item L10g: the palettes, as MuseScore Studio 4.7.6 builds them (src/palette/internal/palettecreator.cpp, compiled as
 * it is by levepalette.cpp) without Qt and without the palette module: the classes that file uses (Palette,
 * PaletteCell, PaletteTree and PaletteCreator), reduced to what it calls, with Qt's few types it names (QString,
 * QPointF, qreal) as the engraving's. The panel itself is the page's (leve/src/palettes.ts); the cells are drawn here as
 * PaletteCellIconEngine draws them (EngravingItemPreviewPainter, compiled as it is too), and applied by leveedit.cpp's
 * "palette-apply" (NotationInteraction::applyPaletteElement).
 * Item L10g5: the user's palette tree, which the panel edits (UserPaletteController's, PaletteTreeModel's and
 * PaletteProvider's edits: leve::paletteEdit), read and written as the workspace and the .mpal files keep it (PaletteTree's,
 * Palette's and PaletteCell's read and write, as palettetree.cpp, palette.cpp and palettecell.cpp do).
 */
#pragma once

#include <array>
#include <cstring>
#include <map>
#include <memory>
#include <string>
#include <vector>

#include "global/types/string.h"
#include "global/types/translatablestring.h"
#include "draw/types/color.h"
#include "draw/types/geometry.h"
#include "engraving/dom/actionicon.h"
#include "engraving/dom/engravingitem.h"

namespace muse::draw {
class Painter;
}
#include "engraving/types/symid.h"

namespace mu::engraving {
class IEngravingFont;
class Score;
class XmlReader;
class XmlWriter;
}

typedef double qreal;
//! (QPointF's constructor of two numbers is all palettecreator.cpp asks of it)
using QPointF = muse::PointF;

//! Qt's QString as palettecreator.cpp uses it: made of a C string (UTF-8) or of one character, and passed where the
//! engraving takes a muse::String
class QString : public muse::String
{
public:
    QString() = default;
    QString(const char* str)
        : muse::String(muse::String::fromUtf8(str)) {}
    QString(char c)
        : muse::String(muse::String::fromUtf8(std::string(1, c).c_str())) {}
};

namespace mu::palette {
using ElementPtr = std::shared_ptr<mu::engraving::EngravingItem>;

//! PaletteCell (palettecell.h): what the palettes' code and the panel read of it
struct PaletteCell {
    ElementPtr element;
    ElementPtr untranslatedElement;
    muse::String name;
    double mag = 1.0;
    double xoffset = 0.0;
    double yoffset = 0.0;
    muse::String tag;
    bool drawStaff = false;
    bool readOnly = false;
    bool visible = true;
    //! Item L10g5: a cell the user put in the palette (PaletteCell::custom)
    bool custom = false;
    //! the code of an ActionIcon's action, which names the cell (Palette::appendActionIcon)
    std::string action;

    PaletteCell() = default;
    PaletteCell(ElementPtr e, const muse::String& name, double mag, const QPointF& offset, const muse::String& tag);
    //! PaletteCell::setElementTranslated: a text's element in the app's language (retranslate)
    void setElementTranslated(bool translate);
    //! PaletteCell::translationContext
    const char* translationContext() const;
    //! PaletteCell::translatedName
    muse::String translatedName() const;
    //! Item L10g5: PaletteCell::read and write
    bool read(mu::engraving::XmlReader& e);
    void write(mu::engraving::XmlWriter& xml) const;
};
using PaletteCellPtr = std::shared_ptr<PaletteCell>;

//! Palette (palette.h)
class Palette
{
public:
    enum class Type {
        Unknown = 0,
        Clef,
        KeySig,
        TimeSig,
        Bracket,
        Accidental,
        Articulation,
        Ornament,
        Breath,
        GraceNote,
        NoteHead,
        Line,
        BarLine,
        Arpeggio,
        Tremolo,
        Text,
        Tempo,
        Dynamic,
        Fingering,
        Repeat,
        FretboardDiagram,
        Accordion,
        BagpipeEmbellishment,
        Layout,
        Beam,
        Guitar,
        Keyboard,
        Pitch,
        Harp,
        StringTunings,
        Playback,
        Handbells,
        Custom
    };

    Palette(int /*iocContext*/, Type t)
        : m_type(t) {}

    Type type() const { return m_type; }
    void setType(Type t) { m_type = t; }
    bool isCustom() const { return m_type == Type::Custom; }
    const muse::String& name() const { return m_name; }
    void setName(const char* name) { m_name = muse::String::fromUtf8(name); }
    void setName(const muse::String& name) { m_name = name; }
    void setGridSize(int w, int h) { m_gridWidth = w; m_gridHeight = h; }
    int gridWidth() const { return m_gridWidth; }
    int gridHeight() const { return m_gridHeight; }
    void setDrawGrid(bool val) { m_drawGrid = val; }
    bool drawGrid() const { return m_drawGrid; }
    void setVisible(bool val) { m_visible = val; }
    bool isVisible() const { return m_visible; }
    void setMag(qreal val) { m_mag = val; }
    qreal mag() const { return m_mag; }
    void setYOffset(qreal val) { m_yOffset = val; }
    qreal yOffset() const { return m_yOffset; }
    bool isEditable() const { return m_isEditable; }
    void setEditable(bool val) { m_isEditable = val; }
    const std::vector<PaletteCellPtr>& cells() const { return m_cells; }
    //! Item L10g5: the cells, to edit (Palette::insertCells and takeCells)
    std::vector<PaletteCellPtr>& cells() { return m_cells; }
    //! Item L10g5: Palette::contentType, guessType, indexOfCell, read, write, readFromFile and writeToFile
    Type contentType() const;
    Type guessType() const;
    int indexOfCell(const PaletteCell& cell, bool matchName = true) const;
    bool read(mu::engraving::XmlReader& e);
    void write(mu::engraving::XmlWriter& xml) const;
    bool readFromFile(const std::string& path);
    bool writeToFile(const std::string& path) const;

    PaletteCellPtr appendElement(ElementPtr element, const muse::String& name, qreal mag = 1.0, const QPointF& offset = QPointF(),
                                 const muse::String& tag = muse::String());
    PaletteCellPtr appendElement(ElementPtr element, const char* name, qreal mag = 1.0, const QPointF& offset = QPointF())
    {
        return appendElement(element, muse::String::fromUtf8(name), mag, offset);
    }
    PaletteCellPtr appendElement(ElementPtr element, const muse::TranslatableString& name, qreal mag = 1.0,
                                 const QPointF& offset = QPointF())
    {
        return appendElement(element, name.str, mag, offset);
    }
    PaletteCellPtr appendActionIcon(mu::engraving::ActionIconType type, const char* code, double mag = 1.0);

private:
    Type m_type = Type::Custom;
    muse::String m_name;
    //! (Palette's m_gridSize: 64 by 64 until set)
    int m_gridWidth = 64;
    int m_gridHeight = 64;
    bool m_drawGrid = false;
    bool m_visible = true;
    bool m_isEditable = true;
    qreal m_mag = 1.0;
    qreal m_yOffset = 0.0;
    std::vector<PaletteCellPtr> m_cells;
};
using PalettePtr = std::shared_ptr<Palette>;

//! PaletteTree (palettetree.h)
struct PaletteTree {
    std::vector<PalettePtr> palettes;
    void append(PalettePtr palette) { palettes.push_back(palette); }
    //! Item L10g5: PaletteTree::read and write
    bool read(mu::engraving::XmlReader& e);
    void write(mu::engraving::XmlWriter& xml) const;
};
using PaletteTreePtr = std::shared_ptr<PaletteTree>;

//! PaletteCreator (palettecreator.h), whose functions palettecreator.cpp defines
class PaletteCreator
{
public:
    int iocContext() const { return 0; }

    PalettePtr newTempoPalette(bool defaultPalette = false);
    PalettePtr newTextPalette(bool defaultPalette = false);
    PalettePtr newTimePalette(bool defaultPalette = false);
    PalettePtr newRepeatsPalette(bool defaultPalette = false);
    PalettePtr newBeamPalette();
    PalettePtr newDynamicsPalette(bool defaultPalette = false);
    PalettePtr newLayoutPalette(bool defaultPalette = false);
    PalettePtr newFingeringPalette(bool defaultPalette = false);
    PalettePtr newTremoloPalette();
    PalettePtr newNoteHeadsPalette();
    PalettePtr newArticulationsPalette(bool defaultPalette = false);
    PalettePtr newOrnamentsPalette(bool defaultPalette = false);
    PalettePtr newAccordionPalette();
    PalettePtr newBracketsPalette();
    PalettePtr newBreathPalette(bool defaultPalette = false);
    PalettePtr newArpeggioPalette();
    PalettePtr newClefsPalette(bool defaultPalette = false);
    PalettePtr newGraceNotePalette();
    PalettePtr newBagpipeEmbellishmentPalette();
    PalettePtr newKeySigPalette();
    PalettePtr newAccidentalsPalette(bool defaultPalette = false);
    PalettePtr newBarLinePalette(bool defaultPalette = false);
    PalettePtr newLinesPalette(bool defaultPalette = false);
    PalettePtr newFretboardDiagramPalette(bool defaultPalette = false);
    PalettePtr newGuitarPalette(bool defaultPalette = false);
    PalettePtr newKeyboardPalette();
    PalettePtr newPitchPalette(bool defaultPalette = false);
    PalettePtr newHarpPalette();
    PalettePtr newHandbellsPalette(bool defaultPalette = false);

    PaletteTreePtr newMasterPaletteTree();
    PaletteTreePtr newDefaultPaletteTree();
};
}

namespace leve {
//! The palette tree the panel shows: the user's (item L10g5: the one in USER_PALETTES, when the page has put it there),
//! else the default one (PaletteCreator::newDefaultPaletteTree, what a new user's
//! workspace has), made at the first call. `actions`: for Palette::appendActionIcon, a line "code\ticon\tname" for each
//! action a palette names (its IconCode in hexadecimal, and its description or else its title, as UiActionsRegister
//! gives them: the page's paletteData.ts, made by tools/leve/menus.mjs); given again, the tree is made again (with the
//! texts of the app's language the engine has now).
const mu::palette::PaletteTree& paletteTree(const std::string* actions = nullptr);
//! Item L10g2: the master palette tree (PaletteCreator::newMasterPaletteTree: every palette with all its cells), which
//! the panel's search filters (PaletteProvider::m_masterPaletteModel); made at the first call, and again after
//! paletteTree() is made again
const mu::palette::PaletteTree& masterPaletteTree();
//! Item L10g5: where the page puts the user's palette tree (the workspace's palettes, PaletteTree::write's XML), which
//! paletteTree() reads when it makes the tree
inline constexpr const char* USER_PALETTES = "/work/palettes.xml";
//! Item L10g5: the user's palette tree as the workspace keeps it (PaletteWorkspaceSetup::writePalette)
std::string paletteTreeXml();
//! Item L10g5: an edit of the user's palette tree (see levepalette.cpp); false when it was not done
bool paletteEdit(const std::string& command, mu::engraving::Score* score = nullptr);
//! Item L10g5: MoreElementsPopup's pool of the palette `palette` of paletteTree(): the master tree's palette `master` (-1:
//! of the palette's type, PaletteProvider::poolPaletteIndex) and its cells the palette has not got, as JSON
//! {"master": M or -1, "cells": [...]}; empty for no such palette
std::string palettePool(size_t palette, int master);
//! The engine's texts translated with the status bar's (main.cpp's s_statusScope) while `on`; returns what it was
bool statusScope(bool on);
//! Item L10g9: the Master palette's Symbols (SymbolDialog::createSymbols): a palette of 64 by 64 with its grid drawn, a
//! Symbol in the music font `font` for each of `ids` (a SMuFL range) whose name in the app's language
//! (SymNames::translatedUserNameForSymId) contains `search` in any case, each with the system flag `systemFlag`
//! (systemFlagChanged); the tree 3 of paletteTreeOf, its one palette, until made again
void symbolPalette(const std::vector<mu::engraving::SymId>& ids, const std::shared_ptr<mu::engraving::IEngravingFont>& font,
                   const muse::String& search, bool systemFlag);
//! The cell `cell` of the palette `palette` of the tree `tree`: 0 paletteTree(), 1 masterPaletteTree() (item L10g2), 2
//! editorPaletteTree() (item L10g6), 3 the Master palette's Symbols (item L10g9); or null
const mu::palette::PaletteCell* paletteCell(size_t palette, size_t cell, int tree = 0);
//! The tree `tree` (as paletteCell's)
const mu::palette::PaletteTree& paletteTreeOf(int tree);
//! Item L10g6: Palette::Type's name, as the XML's <type> has it
const char* paletteTypeName(int type);
//! Item L10g6: the Master palette's editors' palettes (MasterPalette's KeyEditor and TimeDialog): 0 KeyEditor's
//! (newKeySigPalette with its built-in cells read only, or the user's file KEY_SIGNATURES), 1 TimeDialog's
//! (newTimePalette, or TIME_SIGNATURES), 2 KeyEditor's accidentals; made at the first call
const mu::palette::PaletteTree& editorPaletteTree();
//! Item L10g6: where the page puts the editors' palettes the user changed (PaletteConfiguration's keySignaturesDirPath and
//! timeSignaturesDirPath: Palette::writeToFile's files)
inline constexpr const char* KEY_SIGNATURES = "/work/keysigs";
inline constexpr const char* TIME_SIGNATURES = "/work/timesigs";
//! Item L10g6: a command of the editors (see levepalette.cpp), answered as JSON; empty when not done
std::string sigEditor(const std::string& command);
//! Item L10g6: an event of the key signature's canvas `canvas` (0 the Master palette's, 1 the one a palette's "Create key
//! signature" opens), `width` by `height` pixels (see levepalette.cpp); false when nothing was done
bool keyCanvas(int canvas, const std::string& command, double width, double height);
//! Item L10g6: KeyCanvas::paintEvent of the canvas, in pixels
void paintKeyCanvas(int canvas, muse::draw::Painter& painter, double width, double height);
//! Item L10g6: the canvas' accidentals, as JSON {"count", "selected" (-1: none), "dragging"}
std::string keyCanvasState(int canvas);
//! Item L10h5: NoteGroups::setSig of the NoteGroups `which` (2: "Time signature properties")
void noteGroupsSet(int which, const mu::engraving::Fraction& sig, const mu::engraving::Groups& groups, const muse::String& z,
                   const muse::String& n);
//! Item L10h5: ExampleView's size in pixels at `scale`, and its paintEvent: a score laid out in one line
void exampleSize(const mu::engraving::Score* score, double scale, double& width, double& height);
void paintExample(mu::engraving::Score* score, double scale, muse::draw::Painter& painter);
//! Item L10g10: the example `view` (0 eighths, 1 16ths, 2 32nds) of the NoteGroups `which` (0 the Master palette's, 1
//! the editor alone's) at `scale`: its size in pixels and its chords' notes, as JSON [[x, y, width, height, beam mode]...];
//! false when it is not set
bool noteGroupsView(int which, int view, double scale, double& width, double& height, std::string& notes);
//! Item L10g10: NoteGroupsExampleView's paintEvent of that example, in pixels, the chord `target` marked as the drop
//! target (-1: none)
void paintNoteGroups(int which, int view, double scale, int target, muse::draw::Painter& painter);
//! PaletteCellIconEngine::paintCell (without the background): the cell's element drawn in `rect` as the palette of mag
//! `paletteMag` shows it, in `color`
void paintPaletteCell(muse::draw::Painter& painter, const mu::palette::PaletteCell& cell, double paletteMag, const muse::RectF& rect,
                      const mu::engraving::Color& color);
}
