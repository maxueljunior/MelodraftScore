/*
 * SPDX-License-Identifier: GPL-3.0-only
 *
 * Item L10g: the palettes (see levepalette.h). MuseScore's palettecreator.cpp and EngravingItemPreviewPainter are
 * compiled here as they are, with levepalette.h's classes in place of the palette module's: the guard of the module's
 * palettecreator.h is defined before, so its own header (which needs Qt) adds nothing. In the engine's part "edit"
 * (split-engine.mjs).
 */
#include "levepalette.h"

#include <fstream>
#include <set>
#include <sstream>

#include "draw/fontmetrics.h"
#include "draw/painter.h"
#include "draw/types/font.h"
#include "engraving/dom/articulation.h"
#include "engraving/dom/bracket.h"
#include "engraving/dom/factory.h"
#include "engraving/dom/image.h"
#include "engraving/dom/imageStore.h"
#include "engraving/dom/masterscore.h"
#include "engraving/dom/textbase.h"
#include "engraving/dom/tremolosinglechord.h"
#include "engraving/dom/tremolotwochord.h"
#include "engraving/rendering/single/singlerenderer.h"
#include "engraving/rw/compat/tremolocompat.h"
#include "engraving/rw/rwregister.h"
#include "engraving/rw/xmlreader.h"
#include "engraving/rw/xmlwriter.h"
#include "engraving/types/constants.h"
#include "io/buffer.h"
#include "serialization/zipreader.h"
#include "serialization/zipwriter.h"
#include "translation.h"
#include "log.h"

#define MU_PALETTE_PALETTECREATOR_H
#include "palette/internal/palettecreator.cpp"
#include "notationscene/utilities/engravingitempreviewpainter.cpp"

using namespace mu::palette;
using namespace mu::engraving;

namespace {
//! Palette::appendActionIcon's UiActionsRegister: the icon and the name of each action, by its code
struct PaletteAction {
    char16_t icon = 0;
    muse::String name;
};
std::map<std::string, PaletteAction> s_actions;
PaletteTreePtr s_tree;
PaletteTreePtr s_masterTree;

//! palettecell.cpp's needsStaff
bool needsStaff(const ElementPtr& e)
{
    if (!e) {
        return false;
    }
    switch (e->type()) {
    case ElementType::CHORD:
    case ElementType::BAR_LINE:
    case ElementType::CLEF:
    case ElementType::KEYSIG:
    case ElementType::TIMESIG:
    case ElementType::REST:
    case ElementType::BAGPIPE_EMBELLISHMENT:
        return true;
    default:
        return false;
    }
}

void readActions(const std::string& actions)
{
    s_actions.clear();
    std::istringstream in(actions);
    std::string line;
    while (std::getline(in, line)) {
        const size_t first = line.find('\t');
        const size_t second = first == std::string::npos ? std::string::npos : line.find('\t', first + 1);
        if (second == std::string::npos) {
            continue;
        }
        PaletteAction action;
        action.icon = static_cast<char16_t>(std::strtoul(line.substr(first + 1, second - first - 1).c_str(), nullptr, 16));
        action.name = muse::String::fromUtf8(line.substr(second + 1).c_str());
        s_actions[line.substr(0, first)] = action;
    }
}
}

PaletteCell::PaletteCell(ElementPtr e, const muse::String& name_, double mag_, const QPointF& offset, const muse::String& tag_)
    : element(e), name(name_), mag(mag_), xoffset(offset.x()), yoffset(offset.y()), tag(tag_)
{
    drawStaff = needsStaff(element);
}

void PaletteCell::setElementTranslated(bool translate)
{
    if (translate && element) {
        untranslatedElement = element;
        element.reset(untranslatedElement->clone());
        //! retranslate
        if (element->isTextBase()) {
            TextBase* target = toTextBase(element.get());
            const TextBase* orig = toTextBase(untranslatedElement.get());
            target->setXmlText(muse::mtrc("palette", orig->xmlText()));
        }
    } else {
        untranslatedElement.reset();
    }
}

const char* PaletteCell::translationContext() const
{
    // Keep in sync with PaletteCreator and all element types
    const ElementType type = element ? element->type() : ElementType::INVALID;
    switch (type) {
    case ElementType::ACTION_ICON:
        return "action";
    case ElementType::ARPEGGIO:
    case ElementType::CHORD_BRACKET:
    case ElementType::CHORDLINE:
    case ElementType::GLISSANDO:
    case ElementType::HARMONY:
    case ElementType::JUMP:
    case ElementType::KEYSIG:
    case ElementType::MARKER:
        return "engraving";
    case ElementType::BAGPIPE_EMBELLISHMENT:
        return "engraving/bagpipeembellishment";
    case ElementType::CLEF:
        return "engraving/cleftype";
    case ElementType::DYNAMIC:
        return "engraving/dynamictype";
    case ElementType::HAIRPIN:
        return "engraving/hairpintype";
    case ElementType::LAYOUT_BREAK:
        return "engraving/layoutbreaktype";
    case ElementType::NOTEHEAD:
        return "engraving/noteheadgroup";
    case ElementType::OTTAVA:
        return "engraving/ottavatype";
    case ElementType::SPACER:
        return "engraving/spacertype";
    case ElementType::ACCIDENTAL:
    case ElementType::ARTICULATION:
    case ElementType::BAR_LINE:
    case ElementType::BREATH:
    case ElementType::FERMATA:
    case ElementType::MEASURE_REPEAT:
    case ElementType::ORNAMENT:
    case ElementType::SYMBOL:
        return "engraving/sym";
    case ElementType::PLAYTECH_ANNOTATION:
        return "engraving/playtechtype";
    case ElementType::TIMESIG:
        return "engraving/timesig";
    case ElementType::TREMOLO_SINGLECHORD:
    case ElementType::TREMOLO_TWOCHORD:
        return "engraving/tremolotype";
    case ElementType::TRILL:
        return "engraving/trilltype";
    case ElementType::TRIPLET_FEEL:
        return "engraving/tripletfeel";
    case ElementType::VIBRATO:
        return "engraving/vibratotype";
    default:
        break;
    }
    return "palette";
}

muse::String PaletteCell::translatedName() const
{
    const muse::String trName = muse::mtrc(translationContext(), name);
    if (element && element->isTextBase() && name.contains(u"%1")) {
        return trName.arg(toTextBase(element.get())->plainText());
    }
    return trName;
}

PaletteCellPtr Palette::appendElement(ElementPtr element, const muse::String& name, qreal mag, const QPointF& offset, const muse::String& tag)
{
    if (element) {
        // layout may be important for comparing cells, e.g. filtering "More" popup content
        rendering::single::SingleRenderer().layoutItem(element.get());
    }

    PaletteCellPtr cell = std::make_shared<PaletteCell>(element, name, mag, offset, tag);

    //! cellHandlerByPaletteType
    if (m_type == Type::Bracket && cell->element && cell->element->isBracket()) {
        Bracket* bracket = toBracket(cell->element.get());
        if (bracket->bracketType() == BracketType::BRACE) {
            bracket->setStaffSpan(0, 1);
            cell->mag = 1.2;
        }
    }

    m_cells.emplace_back(cell);
    return cell;
}

PaletteCellPtr Palette::appendActionIcon(ActionIconType type, const char* code, double mag)
{
    const auto found = s_actions.find(code);
    const PaletteAction action = found != s_actions.end() ? found->second : PaletteAction();
    auto icon = std::make_shared<ActionIcon>(gpaletteScore->dummy());
    icon->setActionType(type);
    icon->setAction(code, action.icon);

    PaletteCellPtr cell = appendElement(icon, action.name, mag);
    cell->action = code;
    return cell;
}

// --- Item L10g5: the palettes read and written (palettetree.cpp, palette.cpp and palettecell.cpp)

namespace {
//! Palette::Type's names, as QMetaEnum gives them for the XML's <type>
const char* const TYPE_NAMES[] = {
    "Unknown", "Clef", "KeySig", "TimeSig", "Bracket", "Accidental", "Articulation", "Ornament", "Breath", "GraceNote",
    "NoteHead", "Line", "BarLine", "Arpeggio", "Tremolo", "Text", "Tempo", "Dynamic", "Fingering", "Repeat",
    "FretboardDiagram", "Accordion", "BagpipeEmbellishment", "Layout", "Beam", "Guitar", "Keyboard", "Pitch", "Harp",
    "StringTunings", "Playback", "Handbells", "Custom"
};
constexpr int TYPE_COUNT = static_cast<int>(sizeof(TYPE_NAMES) / sizeof(TYPE_NAMES[0]));

//! Palette::cellHandlerByPaletteType: a brace of a palette of brackets spans two staves, at 1.2
void handleCell(Palette::Type type, const PaletteCellPtr& cell)
{
    if (type != Palette::Type::Bracket || !cell || !cell->element || !cell->element->isBracket()) {
        return;
    }
    Bracket* bracket = toBracket(cell->element.get());
    if (bracket->bracketType() == BracketType::BRACE) {
        bracket->setStaffSpan(0, 1);
        cell->mag = 1.2;
    }
}

//! A file of the engine's file system, whole
bool readWhole(const std::string& path, muse::ByteArray& data)
{
    std::ifstream in(path, std::ios::binary);
    if (!in) {
        return false;
    }
    const std::string bytes((std::istreambuf_iterator<char>(in)), std::istreambuf_iterator<char>());
    data = muse::ByteArray(reinterpret_cast<const uint8_t*>(bytes.data()), bytes.size());
    return true;
}

//! PaletteWorkspaceSetup::readPalette: the tree of the workspace's XML (its <PaletteBox>, with the version it was
//! written in), or null
PaletteTreePtr readTree(const muse::ByteArray& data)
{
    XmlReader reader(data);
    while (!reader.atEnd()) {
        reader.readNextStartElement();
        if (reader.name() == "PaletteBox") {
            int mscVersion = 460;
            if (reader.hasAttribute("version")) {
                const muse::StringList sl = reader.attribute("version").split(u'.');
                mscVersion = sl.size() == 2 ? sl[0].toInt() * 100 + sl[1].toInt() : 0;
            }
            gpaletteScore->setMscVersion(mscVersion);
            PaletteTreePtr tree = std::make_shared<PaletteTree>();
            tree->read(reader);
            //! (the palette score reads the scores' version again: the desktop leaves it, here it goes back)
            gpaletteScore->setMscVersion(Constants::MSC_VERSION);
            return tree;
        }
    }
    return nullptr;
}

//! The default tree's palette of the type `type`, else the master tree's (PaletteProvider::doResetPalette's
//! convertIndex, by the palette's type), else null
PalettePtr defaultPaletteOfType(Palette::Type type)
{
    const auto ofType = [type](const PaletteTreePtr& tree) -> PalettePtr {
        for (const PalettePtr& palette : tree->palettes) {
            if (palette->type() == type) {
                return palette;
            }
        }
        return nullptr;
    };
    PalettePtr found = ofType(PaletteCreator().newDefaultPaletteTree());
    return found ? found : ofType(PaletteCreator().newMasterPaletteTree());
}

//! PaletteCell::toMimeData and fromMimeData: a copy of the cell, written and read again as its XML (what a cell moved
//! from the "More" popup into a palette is: UserPaletteController::insert), or null
PaletteCellPtr copyCell(const PaletteCell& cell)
{
    muse::io::Buffer buf;
    buf.open(muse::io::IODevice::WriteOnly);
    XmlWriter writer(&buf);
    cell.write(writer);
    writer.flush();
    XmlReader reader(buf.data());
    reader.readNextStartElement();
    PaletteCellPtr copy = std::make_shared<PaletteCell>();
    return copy->read(reader) ? copy : nullptr;
}

//! PaletteProvider::poolPaletteIndex: the master tree's palette of the type of `palette` (convertIndex), else of its
//! content's type (Palette::contentType), else -1
int poolPaletteOf(const Palette& palette)
{
    const PaletteTree& master = leve::masterPaletteTree();
    for (const Palette::Type type : { palette.type(), palette.contentType() }) {
        for (size_t i = 0; i < master.palettes.size(); ++i) {
            if (master.palettes[i]->type() == type) {
                return int(i);
            }
        }
    }
    return -1;
}

//! PaletteTreeModel::insertRows of a palette: "Untitled palette", custom, of 48 by 48
PalettePtr untitledPalette()
{
    PalettePtr palette = std::make_shared<Palette>(0, Palette::Type::Custom);
    palette->setName("Untitled palette");
    palette->setGridSize(48, 48);
    return palette;
}
}

bool PaletteCell::read(XmlReader& e)
{
    bool add = true;
    name = e.attribute("name");
    custom = e.hasAttribute("custom") ? e.intAttribute("custom") : false;
    visible = e.hasAttribute("visible") ? e.intAttribute("visible") : true;
    const bool translateElement = e.hasAttribute("trElement") ? e.intAttribute("trElement") : false;

    while (e.readNextStartElement()) {
        const muse::AsciiStringView s(e.name());
        if (s == "staff") {
            drawStaff = e.readInt();
        } else if (s == "xoffset") {
            xoffset = e.readDouble();
        } else if (s == "yoffset") {
            yoffset = e.readDouble();
        } else if (s == "mag") {
            mag = e.readDouble();
        } else if (s == "tag") {
            tag = e.readText();
        } else if (s == "custom") {
            custom = e.readBool();
        } else if (s == "visible") {
            visible = e.readBool();
        } else if (s == "Tremolo") {
            compat::TremoloCompat tc;
            tc.parent = gpaletteScore->dummy()->chord();
            rw::RWRegister::reader(gpaletteScore->mscVersion())->readTremoloCompat(&tc, e);
            if (tc.single) {
                element.reset(tc.single);
            } else if (tc.two) {
                element.reset(tc.two);
            }
            if (element) {
                element->styleChanged();
            }
        } else {
            element.reset(Factory::createItemByName(s, gpaletteScore->dummy()));
            if (!element) {
                e.unknown();
            } else {
                rw::RWRegister::reader(gpaletteScore->mscVersion())->readItem(element.get(), e);
            }
        }
    }

    setElementTranslated(translateElement);

    if (element) {
        //! (PaletteCompat::migrateOldPaletteCellIfNeeded is not compiled here: the palettes of before 4.7 keep their
        //! old cells)
        element->styleChanged();
        if (element->isActionIcon()) {
            //! (the action's icon, as UiActionsRegister has it: the actions the palettes name, Palette::appendActionIcon)
            //! (with no actions given yet, as in an engine started again before the panel asks, the cell is kept: the
            //! cells keep their places in the tree)
            ActionIcon* icon = toActionIcon(element.get());
            action = icon->actionCode();
            const auto found = s_actions.find(icon->actionCode());
            if (found != s_actions.end()) {
                icon->setAction(icon->actionCode(), found->second.icon);
            } else if (!s_actions.empty()) {
                add = false;
            }
        }
    }
    return add && element;
}

void PaletteCell::write(XmlWriter& xml) const
{
    if (!element) {
        xml.tag("Cell");
        return;
    }
    XmlWriter::Attributes cellAttrs;
    if (!name.isEmpty()) {
        cellAttrs.push_back({ "name", name });
    }
    if (custom) {
        cellAttrs.push_back({ "custom", "1" });
    }
    if (!visible) {
        cellAttrs.push_back({ "visible", "0" });
    }
    if (untranslatedElement) {
        cellAttrs.push_back({ "trElement", "1" });
    }
    xml.startElement("Cell", cellAttrs);
    if (drawStaff) {
        xml.tag("staff", drawStaff);
    }
    if (xoffset) {
        xml.tag("xoffset", xoffset);
    }
    if (yoffset) {
        xml.tag("yoffset", yoffset);
    }
    if (!tag.isEmpty()) {
        xml.tag("tag", tag);
    }
    if (!muse::RealIsEqual(mag, 1.0)) {
        xml.tag("mag", mag);
    }
    const EngravingItem* written = untranslatedElement ? untranslatedElement.get() : element.get();
    rw::RWRegister::writer(written->iocContext())->writeItem(written, xml);
    xml.endElement();
}

Palette::Type Palette::contentType() const
{
    Type t = type();
    if (t == Type::Unknown || t == Type::Custom) {
        t = guessType();
    }
    if (t == Type::Unknown || t == Type::Custom) {
        return Type::Clef;
    }
    return t;
}

Palette::Type Palette::guessType() const
{
    const EngravingItem* e = nullptr;
    for (const PaletteCellPtr& cell : m_cells) {
        if (cell->element) {
            e = cell->element.get();
            break;
        }
    }
    if (!e) {
        return Type::Custom;
    }
    switch (e->type()) {
    case ElementType::CLEF:
        return Type::Clef;
    case ElementType::KEYSIG:
        return Type::KeySig;
    case ElementType::TIMESIG:
        return Type::TimeSig;
    case ElementType::BRACKET:
    case ElementType::BRACKET_ITEM:
        return Type::Bracket;
    case ElementType::ACCIDENTAL:
        return Type::Accidental;
    case ElementType::ARTICULATION:
    case ElementType::BEND:
        return toArticulation(e)->isOrnament() ? Type::Ornament : Type::Articulation;
    case ElementType::FERMATA:
        return Type::Articulation;
    case ElementType::BREATH:
        return Type::Breath;
    case ElementType::NOTEHEAD:
        return Type::NoteHead;
    case ElementType::BAR_LINE:
        return Type::BarLine;
    case ElementType::ARPEGGIO:
    case ElementType::CHORD_BRACKET:
    case ElementType::GLISSANDO:
        return Type::Arpeggio;
    case ElementType::TREMOLO_SINGLECHORD:
    case ElementType::TREMOLO_TWOCHORD:
        return Type::Tremolo;
    case ElementType::TEMPO_TEXT:
        return Type::Tempo;
    case ElementType::DYNAMIC:
        return Type::Dynamic;
    case ElementType::FINGERING:
        return Type::Fingering;
    case ElementType::MARKER:
    case ElementType::JUMP:
    case ElementType::MEASURE_REPEAT:
        return Type::Repeat;
    case ElementType::FRET_DIAGRAM:
        return Type::FretboardDiagram;
    case ElementType::BAGPIPE_EMBELLISHMENT:
        return Type::BagpipeEmbellishment;
    case ElementType::LAYOUT_BREAK:
    case ElementType::SPACER:
        return Type::Layout;
    case ElementType::SYMBOL:
        return Type::Accordion;
    case ElementType::HARP_DIAGRAM:
        return Type::Harp;
    case ElementType::STRING_TUNINGS:
        return Type::StringTunings;
    case ElementType::ACTION_ICON: {
        const std::string code = toActionIcon(e)->actionCode();
        const auto has = [&code](const char* part) { return code.find(part) != std::string::npos; };
        if (has("beam")) {
            return Type::Beam;
        }
        if (has("grace") || has("acciaccatura") || has("appoggiatura")) {
            return Type::GraceNote;
        }
        if (has("frame") || has("box") || has("measure")) {
            return Type::Layout;
        }
        return Type::Custom;
    }
    default:
        if (e->isSpanner()) {
            return Type::Line;
        }
        if (e->isTextBase()) {
            return Type::Text;
        }
    }
    return Type::Custom;
}

int Palette::indexOfCell(const PaletteCell& cell, bool matchName) const
{
    const EngravingItem* el = cell.element.get();
    if (!el) {
        return -1;
    }
    for (size_t i = 0; i < m_cells.size(); ++i) {
        const PaletteCell& localCell = *m_cells[i];
        if (matchName && localCell.name != cell.name) {
            continue;
        }
        const EngravingItem* exElement = localCell.element.get();
        //! (isEquivalent: the type, the subtype and the element's MIME data)
        if (exElement && !(exElement->type() == el->type() && exElement->subtype() == el->subtype()
                           && exElement->mimeData() == el->mimeData())) {
            continue;
        }
        if (localCell.drawStaff != cell.drawStaff || localCell.xoffset != cell.xoffset || localCell.yoffset != cell.yoffset
            || localCell.mag != cell.mag || localCell.readOnly != cell.readOnly || localCell.visible != cell.visible
            || localCell.custom != cell.custom) {
            continue;
        }
        return int(i);
    }
    return -1;
}

bool Palette::read(XmlReader& e)
{
    m_name = e.attribute("name");
    m_type = Type::Unknown;
    while (e.readNextStartElement()) {
        const muse::AsciiStringView tag(e.name());
        if (tag == "gridWidth") {
            m_gridWidth = static_cast<int>(e.readDouble());
        } else if (tag == "gridHeight") {
            m_gridHeight = static_cast<int>(e.readDouble());
        } else if (tag == "mag") {
            m_mag = e.readDouble();
        } else if (tag == "grid") {
            m_drawGrid = e.readInt();
        } else if (tag == "yoffset") {
            m_yOffset = e.readDouble();
        } else if (tag == "drumPalette") {
            e.skipCurrentElement();
        } else if (tag == "type") {
            const std::string key = e.readText().toStdString();
            for (int t = 0; t < TYPE_COUNT; ++t) {
                if (key == TYPE_NAMES[t]) {
                    m_type = Type(t);
                }
            }
        } else if (tag == "visible") {
            m_visible = e.readBool();
        } else if (tag == "editable") {
            m_isEditable = e.readBool();
        } else if (tag == "Cell") {
            PaletteCellPtr cell = std::make_shared<PaletteCell>();
            if (!cell->read(e)) {
                continue;
            }
            handleCell(m_type, cell);
            m_cells.push_back(cell);
        } else {
            e.unknown();
        }
    }
    if (m_gridWidth <= 0) {
        m_gridWidth = 28;
    }
    if (m_gridHeight <= 0) {
        m_gridHeight = 28;
    }
    if (m_type == Type::Unknown) {
        m_type = guessType();
    }
    //! (PaletteCompat::removeOldItemsIfNeeded and addNewItemsIfNeeded are not compiled here: see PaletteCell::read)
    return true;
}

void Palette::write(XmlWriter& xml) const
{
    xml.startElement("Palette", { { "name", m_name } });
    xml.tag("type", TYPE_NAMES[std::clamp(static_cast<int>(m_type), 0, TYPE_COUNT - 1)]);
    xml.tag("gridWidth", m_gridWidth);
    xml.tag("gridHeight", m_gridHeight);
    xml.tag("mag", m_mag);
    if (m_drawGrid) {
        xml.tag("grid", m_drawGrid);
    }
    if (!muse::RealIsNull(m_yOffset)) {
        xml.tag("yoffset", m_yOffset);
    }
    xml.tag("visible", m_visible, true);
    xml.tag("editable", m_isEditable, true);
    for (const PaletteCellPtr& cell : m_cells) {
        if (!cell) {
            xml.tag("Cell");
            continue;
        }
        cell->write(xml);
    }
    xml.endElement();
}

bool Palette::readFromFile(const std::string& path)
{
    muse::ZipReader f { muse::io::path_t(path) };
    if (!f.exists()) {
        return false;
    }
    m_cells.clear();
    muse::ByteArray ba = f.fileData("META-INF/container.xml");
    XmlReader e(ba);
    muse::String rootfile;
    std::vector<std::string> images;
    while (e.readNextStartElement()) {
        if (e.name() != "container") {
            e.unknown();
            break;
        }
        while (e.readNextStartElement()) {
            if (e.name() != "rootfiles") {
                e.unknown();
                break;
            }
            while (e.readNextStartElement()) {
                const muse::AsciiStringView tag(e.name());
                if (tag == "rootfile") {
                    if (rootfile.isEmpty()) {
                        rootfile = e.attribute("full-path");
                    }
                    e.readNext();
                } else if (tag == "file") {
                    images.push_back(e.readAsciiText().ascii());
                } else {
                    e.unknown();
                }
            }
        }
    }
    for (const std::string& s : images) {
        imageStore.add(s, f.fileData(s));
    }
    if (rootfile.isEmpty()) {
        return false;
    }
    ba = f.fileData(rootfile.toStdString());
    e.setData(ba);
    while (e.readNextStartElement()) {
        if (e.name() == "museScore") {
            const muse::StringList sl = e.attribute("version").split(u'.');
            gpaletteScore->setMscVersion(sl.size() >= 2 ? sl[0].toInt() * 100 + sl[1].toInt() : 0);
            while (e.readNextStartElement()) {
                if (e.name() == "Palette") {
                    read(e);
                } else {
                    e.unknown();
                }
            }
        } else {
            e.unknown();
        }
    }
    gpaletteScore->setMscVersion(Constants::MSC_VERSION);
    return true;
}

bool Palette::writeToFile(const std::string& path) const
{
    std::set<ImageStoreItem*> images;
    for (const PaletteCellPtr& cell : m_cells) {
        if (cell && cell->element && cell->element->isImage()) {
            images.insert(toImage(cell->element.get())->storeItem());
        }
    }
    muse::ZipWriter f { muse::io::path_t(path) };
    if (f.hasError()) {
        return false;
    }
    muse::io::Buffer cbuf;
    cbuf.open(muse::io::IODevice::ReadWrite);
    XmlWriter xml(&cbuf);
    xml.startDocument();
    xml.startElement("container");
    xml.startElement("rootfiles");
    xml.startElement("rootfile", { { "full-path", "palette.xml" } });
    xml.endElement();
    for (const ImageStoreItem* ip : images) {
        xml.tag("file", "Pictures/" + ip->hashName());
    }
    xml.endElement();
    xml.endElement();
    xml.flush();
    f.addFile("META-INF/container.xml", cbuf.data());
    for (const ImageStoreItem* ip : images) {
        f.addFile("Pictures/" + ip->hashName(), ip->buffer());
    }
    {
        muse::io::Buffer cbuf1;
        cbuf1.open(muse::io::IODevice::ReadWrite);
        XmlWriter xml1(&cbuf1);
        xml1.startDocument();
        xml1.startElement("museScore", { { "version", Constants::MSC_VERSION_STR } });
        write(xml1);
        xml1.endElement();
        xml1.flush();
        f.addFile("palette.xml", cbuf1.data());
    }
    f.close();
    return !f.hasError();
}

bool PaletteTree::read(XmlReader& e)
{
    while (e.readNextStartElement()) {
        if (e.name() == "Palette") {
            PalettePtr p = std::make_shared<Palette>(0, Palette::Type::Custom);
            p->read(e);
            palettes.push_back(p);
        } else {
            e.unknown();
        }
    }
    return true;
}

void PaletteTree::write(XmlWriter& xml) const
{
    xml.startElement("PaletteBox", { { "version", Constants::MSC_VERSION_STR } });
    for (const PalettePtr& palette : palettes) {
        palette->write(xml);
    }
    xml.endElement();
}

const PaletteTree& leve::paletteTree(const std::string* actions)
{
    if (actions) {
        readActions(*actions);
    }
    if (!s_tree || actions) {
        //! (in the app's language, the texts the page gave: also when "palette-apply" done again builds it first)
        const bool was = leve::statusScope(true);
        //! Item L10g5: the user's tree, as the workspace keeps it, when the page has put one (PaletteWorkspaceSetup's
        //! loadData), else the default one
        muse::ByteArray data;
        s_tree = readWhole(USER_PALETTES, data) && !data.empty() ? readTree(data) : nullptr;
        if (!s_tree) {
            s_tree = PaletteCreator().newDefaultPaletteTree();
        }
        s_masterTree.reset();
        leve::statusScope(was);
    }
    return *s_tree;
}

std::string leve::paletteTreeXml()
{
    paletteTree();
    muse::io::Buffer buf;
    buf.open(muse::io::IODevice::WriteOnly);
    XmlWriter writer(&buf);
    s_tree->write(writer);
    writer.flush();
    const muse::ByteArray data = buf.data();
    return std::string(reinterpret_cast<const char*>(data.constData()), data.size());
}

//! Item L10g5: an edit of the user's tree, `command` (the page's palettes.ts), the palettes P and the cells C by their
//! places in the tree, as UserPaletteController, PaletteTreeModel and PaletteProvider do them:
//!   "move P TO"          a palette moved to the place TO (PaletteTreeModel::moveRows, "Allow reordering palettes")
//!   "insert P\tNAME"     a new palette (insertNewItem: "Insert new palette", "Create custom palette")
//!   "visible P 0|1"      shown or hidden (remove's Hide; "Add palettes" shows it and moves it to the top: "top P")
//!   "top P"              PaletteProvider::addPalette of a palette of the user's tree
//!   "delete P"           a palette deleted (remove's DeletePermanently, of a custom palette)
//!   "editable P 0|1"     "Enable editing"
//!   "props P W H MAG OFFSET GRID\tNAME"  Palette properties (UserPaletteController::editPaletteProperties)
//!   "reset P"            "Reset palette" (PaletteProvider::doResetPalette)
//!   "add P M C..."       the master palette M's cells C added at the end (MoreElementsPopup's "Add to %1")
//!   "cell-delete P C"    a cell deleted (remove of a cell: DeletePermanently)
//!   "cell-visible P C 0|1"  a custom cell hidden
//!   "cell-props P C X Y MAG STAFF\tNAME"  Palette cell properties (editCellProperties)
//!   "save P PATH"        "Save palette…" (Palette::writeToFile)
//!   "load P PATH"        "Load palette…" (PaletteProvider::loadPalette: a custom palette put before P)
//!   "arrange P...        the palettes P shown, in that order, first; the others hidden after them (the page's
//!                        palettes shown before the tree was kept)
bool leve::paletteEdit(const std::string& command)
{
    paletteTree();
    std::vector<PalettePtr>& palettes = s_tree->palettes;
    const size_t tab = command.find('\t');
    const std::string text = tab == std::string::npos ? std::string() : command.substr(tab + 1);
    std::istringstream in(command.substr(0, tab));
    std::string verb;
    in >> verb;
    size_t p = 0;
    const auto palette = [&]() -> PalettePtr {
        return (in >> p) && p < palettes.size() ? palettes[p] : nullptr;
    };
    const auto cellOf = [&](const PalettePtr& pal) -> PaletteCellPtr {
        size_t c = 0;
        return pal && (in >> c) && c < pal->cells().size() ? pal->cells()[c] : nullptr;
    };
    bool done = false;
    if (verb == "arrange") {
        std::vector<PalettePtr> arranged;
        size_t index = 0;
        while (in >> index) {
            if (index < palettes.size() && std::find(arranged.begin(), arranged.end(), palettes[index]) == arranged.end()) {
                arranged.push_back(palettes[index]);
            }
        }
        for (const PalettePtr& pal : palettes) {
            pal->setVisible(std::find(arranged.begin(), arranged.end(), pal) != arranged.end());
            if (!pal->isVisible()) {
                arranged.push_back(pal);
            }
        }
        palettes = arranged;
        done = true;
    } else if (verb == "insert") {
        if ((in >> p) && p <= palettes.size()) {
            PalettePtr pal = untitledPalette();
            if (!text.empty()) {
                pal->setName(muse::String::fromUtf8(text.c_str()));
            }
            palettes.insert(palettes.begin() + p, pal);
            done = true;
        }
    } else if (verb == "load") {
        std::string path;
        if ((in >> p) && p <= palettes.size() && (in >> path)) {
            PalettePtr pal = std::make_shared<Palette>(0, Palette::Type::Custom);
            const bool was = leve::statusScope(true);
            done = pal->readFromFile(path);
            leve::statusScope(was);
            if (done) {
                pal->setType(Palette::Type::Custom);
                palettes.insert(palettes.begin() + p, pal);
            }
        }
    } else if (PalettePtr pal = palette()) {
        int flag = 0;
        if (verb == "move") {
            size_t to = 0;
            if ((in >> to) && to < palettes.size() && to != p) {
                palettes.erase(palettes.begin() + p);
                palettes.insert(palettes.begin() + to, pal);
                done = true;
            }
        } else if (verb == "visible" && (in >> flag)) {
            pal->setVisible(flag != 0);
            done = true;
        } else if (verb == "top") {
            pal->setVisible(true);
            palettes.erase(palettes.begin() + p);
            palettes.insert(palettes.begin(), pal);
            done = true;
        } else if (verb == "delete") {
            palettes.erase(palettes.begin() + p);
            done = true;
        } else if (verb == "editable" && (in >> flag)) {
            pal->setEditable(flag != 0);
            done = true;
        } else if (verb == "props") {
            int width = 0;
            int height = 0;
            double mag = 1.0;
            double offset = 0.0;
            if ((in >> width >> height >> mag >> offset >> flag) && width > 0 && height > 0 && mag > 0) {
                pal->setName(muse::String::fromUtf8(text.c_str()));
                pal->setGridSize(width, height);
                pal->setMag(mag);
                pal->setYOffset(offset);
                pal->setDrawGrid(flag != 0);
                done = true;
            }
        } else if (verb == "reset") {
            //! (the default tree's palette of its type, else the master's, else a new one; visible as it was)
            const bool was = leve::statusScope(true);
            PalettePtr reset = defaultPaletteOfType(pal->type());
            leve::statusScope(was);
            if (!reset) {
                reset = untitledPalette();
            }
            reset->setVisible(pal->isVisible());
            palettes[p] = reset;
            done = true;
        } else if (verb == "save") {
            std::string path;
            done = (in >> path) && pal->writeToFile(path);
        } else if (verb == "add") {
            //! (MoreElementsPopup's "Add to %1": the master palette M's cells C..., each at the palette's end, or shown
            //! again when the palette has it: UserPaletteController::insert with Qt::MoveAction)
            size_t master = 0;
            const PaletteTree& pool = masterPaletteTree();
            size_t c = 0;
            if (pal->isEditable() && (in >> master) && master < pool.palettes.size()) {
                while (in >> c) {
                    const auto& from = pool.palettes[master]->cells();
                    PaletteCellPtr cell = c < from.size() && from[c] ? copyCell(*from[c]) : nullptr;
                    if (!cell) {
                        continue;
                    }
                    cell->visible = true;
                    cell->custom = false;
                    const int found = pal->indexOfCell(*cell);
                    if (found >= 0) {
                        pal->cells()[found]->visible = true;
                    } else {
                        handleCell(pal->type(), cell);
                        pal->cells().push_back(cell);
                    }
                    done = true;
                }
            }
        } else if (verb == "cell-delete") {
            if (PaletteCellPtr cell = cellOf(pal)) {
                auto& cells = pal->cells();
                cells.erase(std::remove(cells.begin(), cells.end(), cell), cells.end());
                done = true;
            }
        } else if (verb == "cell-visible") {
            PaletteCellPtr cell = cellOf(pal);
            if (cell && (in >> flag)) {
                cell->visible = flag != 0;
                done = true;
            }
        } else if (verb == "cell-props") {
            PaletteCellPtr cell = cellOf(pal);
            double x = 0.0;
            double y = 0.0;
            double mag = 1.0;
            if (cell && (in >> x >> y >> mag >> flag) && mag > 0) {
                cell->name = muse::String::fromUtf8(text.c_str());
                cell->xoffset = x;
                cell->yoffset = y;
                cell->mag = mag;
                cell->drawStaff = flag != 0;
                done = true;
            }
        }
    }
    if (done) {
        //! (kept where the tree is read from, as the workspace keeps it after each change: userPaletteTreeChanged)
        std::ofstream(USER_PALETTES, std::ios::binary | std::ios::trunc) << paletteTreeXml();
    }
    return done;
}

std::string leve::palettePool(size_t palette, int master)
{
    const PaletteTree& tree = paletteTree();
    if (palette >= tree.palettes.size()) {
        return std::string();
    }
    const Palette& user = *tree.palettes[palette];
    const PaletteTree& pool = masterPaletteTree();
    const int from = master >= 0 && size_t(master) < pool.palettes.size() ? master : poolPaletteOf(user);
    std::string cells;
    if (from >= 0) {
        const auto& all = pool.palettes[from]->cells();
        for (size_t c = 0; c < all.size(); ++c) {
            //! (ExcludePaletteCellFilter: the cells the palette has not got, by any name)
            if (all[c] && user.indexOfCell(*all[c], false) == -1) {
                cells += (cells.empty() ? "" : ", ") + std::to_string(c);
            }
        }
    }
    return "{\"master\": " + std::to_string(from) + ", \"cells\": [" + cells + "]}";
}

const PaletteTree& leve::masterPaletteTree()
{
    paletteTree();
    if (!s_masterTree) {
        const bool was = leve::statusScope(true);
        s_masterTree = PaletteCreator().newMasterPaletteTree();
        leve::statusScope(was);
    }
    return *s_masterTree;
}

const PaletteCell* leve::paletteCell(size_t palette, size_t cell, bool master)
{
    const PaletteTree& tree = master ? masterPaletteTree() : paletteTree();
    if (palette >= tree.palettes.size() || cell >= tree.palettes[palette]->cells().size()) {
        return nullptr;
    }
    return tree.palettes[palette]->cells()[cell].get();
}

//! PaletteCellIconEngine::paintCell, with PaletteConfiguration's paletteSpatium (1.764 mm at 96 DPI) and the palette's
//! scaling 1 (Preferences' default). An ActionIcon is drawn in the icons' font as the desktop's (UiConfiguration::
//! iconsFontFamily, "MusescoreIcon": here the engraving's configuration has none, as the score shows no icons), and its
//! text where QPainter::drawText puts it in its box (the page draws a text at a point).
void leve::paintPaletteCell(muse::draw::Painter& painter, const PaletteCell& cell, double paletteMag, const muse::RectF& rect,
                            const Color& color)
{
    EngravingItem* element = cell.element.get();
    if (!element) {
        return;
    }
    static constexpr double DPI_DISPLAY = 96.0;
    static constexpr double DPMM_DISPLAY = DPI_DISPLAY / 25.4;
    static constexpr double PALETTE_SPATIUM = 1.764 * DPMM_DISPLAY;

    mu::notation::EngravingItemPreviewPainter::PaintParams params;
    params.painter = &painter;
    params.color = color;
    params.mag = paletteMag * cell.mag;
    params.xoffset = cell.xoffset;
    params.yoffset = cell.yoffset;
    params.rect = rect;
    params.spatium = PALETTE_SPATIUM * params.mag;
    params.numStaffLines = cell.drawStaff ? 5 : 0;

    if (!element->isActionIcon()) {
        mu::notation::EngravingItemPreviewPainter::paintPreview(std::make_shared<rendering::single::SingleRenderer>(), element, params);
        return;
    }

    //! paintPreview of the ActionIcon (no staff): TLayout::layoutActionIcon and TDraw::draw(ActionIcon)
    const ActionIcon* icon = toActionIcon(element);
    muse::draw::Font font(u"MusescoreIcon", muse::draw::Font::Type::Icon);
    font.setPointSizeF(UI_ICONS_DEFAULT_FONT_SIZE);
    const muse::draw::FontMetrics metrics(font);
    const muse::String text = muse::String(muse::Char(icon->icon()));
    const RectF bbox = metrics.boundingRect(muse::Char(icon->icon()));
    painter.save();
    painter.setPen(params.color);
    painter.translate(rect.center());
    painter.translate(params.xoffset * params.spatium, params.yoffset * params.spatium);
    const double sizeRatio = params.spatium / gpaletteScore->style().spatium();
    painter.scale(sizeRatio, sizeRatio);
    painter.translate(-bbox.center());
    painter.setFont(font);
    //! drawText(bbox, AlignCenter): the advance centred, and the line (ascent and descent) centred
    const double x = bbox.center().x() - metrics.horizontalAdvance(text) / 2;
    const double y = bbox.top() + (bbox.height() - (metrics.ascent() + metrics.descent())) / 2 + metrics.ascent();
    painter.drawText(PointF(x, y), text);
    painter.restore();
}
