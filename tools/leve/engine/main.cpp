/*
 * SPDX-License-Identifier: GPL-3.0-only
 *
 * The light version's engine: MuseScore Studio's engraving code, without Qt.
 * It opens a score, lays it out and returns what to draw on each page, as JSON draw commands.
 * The page is drawn by the web page, in TypeScript.
 */
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <emscripten.h>
#include <malloc.h>
#include <map>
#include <set>
#include <sstream>
#include <memory>
#include <optional>
#include <string>
#include <tuple>
#include <unordered_set>
#include <vector>

#include "global/containers.h"
#include "global/modularity/ioc.h"
#include "global/io/buffer.h"
#include "global/io/file.h"
#include "global/io/path.h"
#include "global/serialization/json.h"
#include "global/stringutils.h"

#include "draw/bufferedpaintprovider.h"
#include "draw/painter.h"
#include "draw/fontmetrics.h"
#include "draw/utils/drawdatajson.h"
#include "draw/internal/fontsdatabase.h"

#include "engraving/engravingmodule.h"
#include "engraving/engravingproject.h"
#include "engraving/compat/engravingcompat.h"
#include "engraving/dom/accidental.h"
#include "engraving/dom/arpeggio.h"
#include "engraving/dom/articulation.h"
#include "engraving/dom/barline.h"
#include "engraving/dom/bracketItem.h"
#include "engraving/dom/breath.h"
#include "engraving/dom/chord.h"
#include "engraving/dom/chordline.h"
#include "engraving/dom/clef.h"
#include "engraving/dom/excerpt.h"
#include "engraving/dom/chordlist.h"
#include "engraving/dom/fermata.h"
#include "engraving/dom/glissando.h"
#include "engraving/dom/harmony.h"
#include "engraving/dom/pitchspelling.h"
#include "engraving/dom/note.h"
#include "engraving/dom/shadownote.h"
#include "engraving/dom/symbol.h"
#include "engraving/dom/trill.h"
#include "engraving/dom/tuplet.h"
#include "engraving/dom/layoutbreak.h"
#include "engraving/dom/box.h"
#include "engraving/dom/text.h"
#include "engraving/dom/vibrato.h"
#include "engraving/dom/drumset.h"
#include "engraving/dom/dynamic.h"
#include "engraving/dom/fret.h"
#include "engraving/dom/guitarbend.h"
#include "engraving/dom/imageStore.h"
#include "engraving/dom/instrument.h"
#include "engraving/dom/keysig.h"
#include "engraving/dom/lyrics.h"
#include "engraving/dom/ornament.h"
#include "engraving/dom/tapping.h"
#include "engraving/dom/tempotext.h"
#include "engraving/dom/sig.h"
#include "engraving/dom/tie.h"
#include "engraving/dom/timesig.h"
#include "engraving/types/symnames.h"
#include "engraving/dom/instrtemplate.h"
#include "engraving/dom/masterscore.h"
#include "engraving/dom/measure.h"
#include "engraving/dom/mscore.h"
#include "engraving/dom/page.h"
#include "engraving/dom/segment.h"
#include "engraving/dom/part.h"
#include "engraving/dom/staff.h"
#include "engraving/dom/stafflines.h"
#include "engraving/dom/stafftypechange.h"
#include "engraving/dom/soundflag.h"
#include "engraving/dom/stafftext.h"
#include "engraving/dom/system.h"
#include "engraving/dom/textbase.h"
#include "engraving/dom/textlinebase.h"
#include "engraving/dom/utils.h"
#include "engraving/dom/factory.h"
#include "engraving/editing/addremoveelement.h"
#include "engraving/editing/editexcerpt.h"
#include "engraving/editing/editpart.h"
#include "engraving/editing/editstaff.h"
#include "engraving/editing/editsystemlocks.h"
#include "engraving/editing/transpose.h"
#include "engraving/editing/undo.h"
#include "engraving/style/textstyle.h"
#include "engraving/infrastructure/localfileinfoprovider.h"
#include "engraving/infrastructure/messagebox.h"
#include "engraving/infrastructure/mscio.h"
#include "engraving/infrastructure/mscreader.h"
#include "engraving/infrastructure/mscwriter.h"
#include "engraving/rw/inoutdata.h"
#include "engraving/rw/xmlreader.h"
#include "engraving/rw/write/writecontext.h"
#include "engraving/rw/xmlwriter.h"
#include "engraving/types/constants.h"
#include "engraving/infrastructure/smufl.h"
#include "engraving/internal/engravingfontsprovider.h"
#include "engraving/rendering/iscorerenderer.h"
#include "engraving/rendering/single/singlerenderer.h"
#include "engraving/rendering/score/layoutcontext.h"
#include "engraving/rendering/score/tlayout.h"
#include "engraving/dom/stem.h"
#include "engraving/style/defaultstyle.h"
#include "engraving/style/pagestyle.h"
#include "global/types/datetime.h"
#include "engraving/dom/stafftype.h"
#include "engraving/types/typesconv.h"

#include "project/inotationreader.h"
#include "importexport/musicxml/internal/export/exportmusicxml.h"
#include "importexport/musicxml/internal/musicxmlreader.h"
#include "importexport/guitarpro/internal/guitarproconfiguration.h"
#include "importexport/guitarpro/internal/guitarproreader.h"
#include "importexport/tabledit/internal/tableditreader.h"
#include "importexport/mei/internal/meiimporter.h"
#include "importexport/mei/internal/meiexporter.h"
#include "importexport/lyricsexport/internal/lrcwriter.h"
#include "importexport/mnx/internal/notationmnxreader.h"
#include "importexport/midi/internal/midiexport/exportmidi.h"
#include "importexport/midi/internal/midiimport/importmidi_operations.h"
#include "importexport/midi/internal/notationmidireader.h"
#include "importexport/bb/internal/notationbbreader.h"
#include "importexport/musedata/internal/musedatareader.h"
#include "importexport/bww/internal/notationbwwreader.h"
#include "importexport/capella/internal/capellareader.h"
#include "importexport/ove/internal/overeader.h"
#include "braille/internal/braille.h"

#include "leveapplication.h"
#include "leveaudiosettings.h"
#include "leveconfiguration.h"
#include "leveengravingfonts.h"
#include "leveimages.h"
#include "levefontprovider.h"
#include "leveimportconfiguration.h"
#include "leveplayback.h"
#include "leveselection.h"
#include "levetimeline.h"
#include "levebraille.h"
#include "leveedit.h"
#include "levedialogs.h"
#include "leveinspector.h"
#include "leveplugins.h"
#include "levepalette.h"
#include "levenoteinput.h"
#include "levemusicxmlconfiguration.h"
#include "posixfilesystem.h"

using namespace muse;
using namespace muse::draw;
using namespace mu::engraving;

static const std::string MODULE = "leve";

static std::shared_ptr<leve::LeveConfiguration> s_configuration;
static std::shared_ptr<leve::LeveEngravingFontsProvider> s_engravingFonts;
static std::shared_ptr<leve::LeveFontProvider> s_fontProvider;
static EngravingModule* s_engravingModule = nullptr;
static std::shared_ptr<EngravingProject> s_project;
static MasterScore* s_score = nullptr;
//! The notation shown (item L7): one of the open score's parts (an excerpt), or null for the score itself. The pages
//! (leve_page_count, leve_page_json, leve_page_svg_json) are its, as the desktop draws the current notation.
static Excerpt* s_viewPart = nullptr;
//! The notation File > Export writes (item L7b, ExportProjectScenario::exportScores): the score itself or one of its
//! parts (made, or not made yet), chosen by leve_export_notation; null while none is. Meanwhile its are the pages, what
//! the writers write, the mute and solo of an audio export and the video's score.
static Score* s_exportScore = nullptr;
//! Its part (the key of its mute and solo), null for the score itself.
static const Excerpt* s_exportPart = nullptr;
//! Item L10m2: the notations File > Export laid out in the page view, with the view mode each was in (ExportProjectScenario::
//! exportScores: "Backup view modes", then setViewModes(notations, ViewMode::PAGE)), until leve_export_end
static std::map<Score*, LayoutMode> s_exportViewModes;
//! Each part's folder in the file it was opened from (Excerpts/<name>/), which a save renames, for its view settings.
static std::map<const Excerpt*, String> s_partFolders;
//! The score's parts as the desktop's MasterNotation holds them (its m_excerpts, item L7a): the order of the tabs and
//! of leve_parts' "excerpts". Mostly the score's own order (MasterScore::excerpts, the order of the saved file), but
//! a part reset goes to the end of the score's and stays in its place here, as in the desktop.
static std::vector<Excerpt*> s_notation;
//! The parts not made yet, one for each instrument no part was made from (MasterNotation::m_potentialExcerpts): kept,
//! as the desktop keeps them, so a name given to one in File > Parts stays until it is made. Owned here.
static std::vector<Excerpt*> s_potential;
//! The rows of File > Parts (PartListModel::m_excerpts): its parts and the ones not made yet, sorted when the dialog
//! opens (leve_parts_load), then in the order the dialog's actions leave them.
static std::vector<Excerpt*> s_rows;
//! The MuseScore file the open score was read from (empty for an imported one), for leve_export.
static io::path_t s_openedFile;
static std::shared_ptr<leve::LeveMusicXmlConfiguration> s_musicXmlConfiguration;
static std::shared_ptr<leve::LeveMeiConfiguration> s_meiConfiguration;
static std::shared_ptr<leve::LeveMidiConfiguration> s_midiConfiguration;
static std::shared_ptr<leve::LeveOveConfiguration> s_oveConfiguration;
static std::shared_ptr<leve::LeveMnxConfiguration> s_mnxConfiguration;
//! Each music font's file, by its name in lower case (the style's musicalSymbolFont), for leve_wanted_files.
static std::map<std::string, std::string> s_musicFonts;

//! MEI's reader as the desktop app's (MeiReader::import), but without its dialog: when the file has problems,
//! the desktop asks whether to load it anyway, with "Yes" as the default answer; here it always loads.
class LeveMeiReader : public mu::project::INotationReader
{
public:
    Ret read(MasterScore* score, const io::path_t& path, const Options&) override
    {
        mu::iex::mei::MeiImporter importer(score);
        return importer.read(path) ? make_ok() : make_ret(Err::FileCriticallyCorrupted, path);
    }
};

//! Test only (leve_set_midi_test_operations): the MIDI import operations MuseScore's tests set for a file.
static std::string s_midiTestOperations;

//! MIDI's reader as the desktop app's (NotationMidiReader, item L4a), with the app's options (LeveMidiConfiguration).
//! The importer keeps what it learnt of each file by its name for the whole session (midiImportOperations: the
//! tracks, the lyrics, the chord names), and a second import of the same name reuses it and skips steps
//! (processingsOfOpenedFile). Here every opening is the file's first, as when the desktop opens it in a new session:
//! the page writes every score to the same path, and a tab that comes back opens its file again.
class LeveMidiReader : public mu::project::INotationReader
{
public:
    Ret read(MasterScore* score, const io::path_t& path, const Options& options) override
    {
        using namespace mu::iex::midi;
        const String name = path.toString();
        midiImportOperations.excludeMidiFile(name);
        if (!s_midiTestOperations.empty()) {
            midiImportOperations.addNewMidiFile(name);
            MidiOperations::CurrentMidiFileSetter setCurrentMidiFile(midiImportOperations, name);
            applyTestOperations(midiImportOperations.data()->trackOpers);
        }
        Ret ret = m_reader.read(score, path, options);
        //! Only the import dialog's table, which the engine has not got, reads the file's data afterwards: freed.
        midiImportOperations.excludeMidiFile(name);
        return ret;
    }

private:
    //! As MuseScore's tests set them (src/importexport/midi/tests/midiimport_tests.cpp): "name=value", and
    //! "name=value!" for setDefaultValue(value, false), which no later step may change; in order, by commas.
    static void applyTestOperations(mu::iex::midi::MidiOperations::Opers& opers)
    {
        using namespace mu::iex::midi::MidiOperations;
        for (const String& item : String::fromStdString(s_midiTestOperations).split(u',')) {
            const StringList nameValue = item.split(u'=');
            if (nameValue.size() != 2) {
                continue;
            }
            const String& name = nameValue.at(0);
            const bool canRedefine = !nameValue.at(1).endsWith(u'!');
            const int value = (canRedefine ? nameValue.at(1) : nameValue.at(1).left(nameValue.at(1).size() - 1)).toInt();
            if (name == u"simplifyDurations") {
                opers.simplifyDurations.setDefaultValue(value != 0, canRedefine);
            } else if (name == u"maxVoiceCount") {
                opers.maxVoiceCount.setDefaultValue(VoiceCount(value), canRedefine);
            } else if (name == u"doStaffSplit") {
                opers.doStaffSplit.setDefaultValue(value != 0, canRedefine);
            } else if (name == u"showTempoText") {
                opers.showTempoText.setDefaultValue(value != 0, canRedefine);
            } else if (name == u"quantValue") {
                opers.quantValue.setDefaultValue(QuantValue(value), canRedefine);
            } else if (name == u"changeClef") {
                opers.changeClef.setDefaultValue(value != 0, canRedefine);
            } else if (name == u"swing") {
                opers.swing.setDefaultValue(Swing(value), canRedefine);
            }
        }
    }

    mu::iex::midi::NotationMidiReader m_reader;
};

//! The importers, by file suffix, as each module registers them in the desktop app (src/importexport/*/*module.cpp).
//! The formats missing here are listed in docs/LEVE.md (their importers still use Qt).
static std::map<std::string, std::shared_ptr<mu::project::INotationReader> > s_readers;

static void initReaders()
{
    auto reg = [](const std::vector<std::string>& suffixes, std::shared_ptr<mu::project::INotationReader> reader) {
        for (const std::string& suffix : suffixes) {
            s_readers[suffix] = reader;
        }
    };
    reg({ "xml", "musicxml", "mxl" }, std::make_shared<mu::iex::musicxml::MusicXmlReader>());
    reg({ "gtp", "gp3", "gp4", "gp5", "gpx", "gp", "ptb" }, std::make_shared<mu::iex::guitarpro::GuitarProReader>(nullptr));
    reg({ "mei" }, std::make_shared<LeveMeiReader>());
    reg({ "tef" }, std::make_shared<mu::iex::tabledit::TablEditReader>());
    reg({ "mid", "midi", "kar" }, std::make_shared<LeveMidiReader>());
    reg({ "mgu", "sgu" }, std::make_shared<mu::iex::bb::NotationBBReader>());
    reg({ "md" }, std::make_shared<mu::iex::musedata::MuseDataReader>());
    reg({ "bmw", "bww" }, std::make_shared<mu::iex::bww::NotationBwwReader>());
    reg({ "cap", "capx" }, std::make_shared<mu::iex::capella::CapellaReader>());
    reg({ "ove", "scw" }, std::make_shared<mu::iex::ove::OveReader>());
    reg({ "mnx", "json" }, std::make_shared<mu::iex::mnxio::NotationMnxReader>(nullptr));
}

//! The writers of the formats leve_export writes besides MuseScore's own, as each module registers them in the
//! desktop app. Each takes the score to write (the notation's, INotationWriter::write: the score itself or a part's,
//! item L7b), the export dialog's two options (leve_export) and where to write.
//! leve_export calls them only through s_writers, never directly, so each stays a function of its own in the
//! engine's .wasm, which goes with its format's part when the engine is split (tools/leve/split-engine.mjs,
//! item L4d): nothing of a writer gets inlined into leve_export, which saving a .mscz runs.
using Writer = bool (*)(Score* score, const std::string& format, io::IODevice* out, int option, int option2);
static std::map<std::string, Writer> s_writers;

namespace leve {
//! MusicXML ("musicxml" or "xml", and "mxl" compressed). The options are the export dialog's "Layout" choice as the
//! desktop stores it: export the layout (1 or 0), and which breaks (0 all, 1 manually added only, 2 none) when the
//! layout is not exported.
static bool writeMusicXml(Score* score, const std::string& format, io::IODevice* out, int option, int option2)
{
    using Breaks = mu::iex::musicxml::IMusicXmlConfiguration::MusicXmlExportBreaksType;
    s_musicXmlConfiguration->setExportLayout(option != 0);
    s_musicXmlConfiguration->setExportBreaksType(option2 == 1 ? Breaks::Manual : option2 == 2 ? Breaks::No : Breaks::All);
    return format == "mxl" ? mu::iex::musicxml::saveMxl(score, out) : mu::iex::musicxml::saveXml(score, out);
}

//! MIDI: "Expand repeats" and "Export RPNs" (1 or 0). As NotationMidiWriter::write: the score's synthesizer state,
//! which says which controller dynamics use.
static bool writeMidi(Score* score, const std::string&, io::IODevice* out, int option, int option2)
{
    mu::iex::midi::ExportMidi exportMidi(score);
    return exportMidi.write(out, option != 0, option2 != 0, score->synthesizerState());
}

//! MEI (MeiWriter::write): "Include page and system breaks" and "Use MuseScore element IDs" (1 or 0).
static bool writeMei(Score* score, const std::string&, io::IODevice* out, int option, int option2)
{
    s_meiConfiguration->setMeiExportLayout(option != 0);
    s_meiConfiguration->setMeiUseMuseScoreIds(option2 != 0);
    mu::iex::mei::MeiExporter exporter(score);
    std::string mei;
    if (!exporter.write(mei)) {
        return false;
    }
    out->write(ByteArray::fromRawData(mei.c_str(), mei.size()));
    return true;
}

//! MNX's JSON (NotationMnxWriter::write), in levemnx.cpp: it is built with the MNX module's C++ exceptions (item L4c).
bool writeMnx(Score* score, const std::string& format, io::IODevice* out, int option, int option2);

//! The lyrics with their times (LRCWriter::write): "LRC enhanced format" (1 or 0).
static bool writeLrc(Score* score, const std::string&, io::IODevice* out, int option, int)
{
    return bool(mu::iex::lrcexport::LRCWriter().doWrite(score, out, option != 0));
}

//! Braille, as .brf (BrailleWriter::write). The export uses neither liblouis nor its tables: in MuseScore 4.7.6
//! only the Braille panel translates text with them (the lyrics' line that Braille::write keeps is never filled).
static bool writeBraille(Score* score, const std::string&, io::IODevice* out, int, int)
{
    return mu::engraving::Braille(score).write(*out);
}
}

static void initWriters()
{
    for (const char* format : { "musicxml", "xml", "mxl" }) {
        s_writers[format] = leve::writeMusicXml;
    }
    s_writers["mid"] = leve::writeMidi;
    s_writers["mei"] = leve::writeMei;
    s_writers["mnx"] = leve::writeMnx;
    s_writers["lrc"] = leve::writeLrc;
    s_writers["brf"] = leve::writeBraille;
}

//! The same fonts, in the same order, as EngravingModule::onInit registers in the desktop app.
static void initFonts()
{
    std::shared_ptr<IFontsDatabase> fdb = modularity::globalIoc()->resolve<IFontsDatabase>(MODULE);

    fdb->addFont(FontDataKey(u"Edwin", false, false), ":/fonts/edwin/Edwin-Roman.otf");
    fdb->addFont(FontDataKey(u"Edwin", false, true), ":/fonts/edwin/Edwin-Italic.otf");
    fdb->addFont(FontDataKey(u"Edwin", true, false), ":/fonts/edwin/Edwin-Bold.otf");
    fdb->addFont(FontDataKey(u"Edwin", true, true), ":/fonts/edwin/Edwin-BdIta.otf");

    auto addMusicFont = [fdb](const std::string& name, const FontDataKey& key, const io::path_t& filePath) {
        fdb->addFont(FontDataKey(key), filePath);
        s_engravingFonts->addInternalFont(name, key.family().id().toStdString(), filePath);
        s_musicFonts[muse::strings::toLower(name)] = filePath.toStdString();
    };
    //! Item L2p: the music text fonts but the fallback one (Bravura Text), for the table of the codes each has not got
    std::vector<std::string> musicTextFonts;
    auto addMusicTextFont = [fdb, &musicTextFonts](const char16_t* family, const io::path_t& filePath) {
        fdb->addFont(FontDataKey(family), filePath);
        musicTextFonts.push_back(String(family).toStdString());
    };

    addMusicFont("Bravura", FontDataKey(u"Bravura"), ":/fonts/bravura/Bravura.otf");
    fdb->addFont(FontDataKey(u"Bravura Text"), ":/fonts/bravura/BravuraText.otf");
    addMusicFont("Leland", FontDataKey(u"Leland"), ":/fonts/leland/Leland.otf");
    addMusicTextFont(u"Leland Text", ":/fonts/leland/LelandText.otf");
    addMusicFont("Emmentaler", FontDataKey(u"MScore"), ":/fonts/mscore/MScore.otf");
    addMusicTextFont(u"MScore Text", ":/fonts/mscore/MScoreText.otf");
    addMusicFont("Gonville", FontDataKey(u"Gootville"), ":/fonts/gootville/Gootville.otf");
    addMusicTextFont(u"Gootville Text", ":/fonts/gootville/GootvilleText.otf");
    addMusicFont("MuseJazz", FontDataKey(u"MuseJazz"), ":/fonts/musejazz/MuseJazz.otf");
    addMusicTextFont(u"MuseJazz Text", ":/fonts/musejazz/MuseJazzText.otf");
    addMusicFont("Petaluma", FontDataKey(u"Petaluma"), ":/fonts/petaluma/Petaluma.otf");
    addMusicTextFont(u"Petaluma Text", ":/fonts/petaluma/PetalumaText.otf");
    addMusicFont("Finale Maestro", FontDataKey(u"Finale Maestro"), ":/fonts/finalemaestro/FinaleMaestro.otf");
    addMusicTextFont(u"Finale Maestro Text", ":/fonts/finalemaestro/FinaleMaestroText.otf");
    addMusicFont("Finale Broadway", FontDataKey(u"Finale Broadway"), ":/fonts/finalebroadway/FinaleBroadway.otf");
    addMusicTextFont(u"Finale Broadway Text", ":/fonts/finalebroadway/FinaleBroadwayText.otf");
    s_engravingFonts->setMusicTextFonts(musicTextFonts);

    fdb->addFont(FontDataKey(u"FreeSerif"), ":/fonts/FreeSerif.ttf");
    fdb->addFont(FontDataKey(u"FreeSerif", true, false), ":/fonts/FreeSerifBold.ttf");
    fdb->addFont(FontDataKey(u"FreeSerif", false, true), ":/fonts/FreeSerifItalic.ttf");
    fdb->addFont(FontDataKey(u"FreeSerif", true, true), ":/fonts/FreeSerifBoldItalic.ttf");
    fdb->addFont(FontDataKey(u"FreeSans"), ":/fonts/FreeSans.ttf");
    fdb->addFont(FontDataKey(u"MScoreTabulature"), ":/fonts/mscoreTab.ttf");
    fdb->addFont(FontDataKey(u"MscoreBC"), ":/fonts/mscore-BC.ttf");
    fdb->addFont(FontDataKey(u"Campania"), ":/fonts/campania/Campania.otf");
    //! Item L9r14: the desktop's icon font (UiModule's, UiConfiguration::iconsFontFamily), for the DURATION_CURSOR of
    //! the note input by duration's ruler (leve_action_ruler); a score's texts do not ask for it. Item L10i11: and the
    //! score's icons the screen shows (LeveConfiguration::iconsFontFamily), downloaded with the first one laid out
    fdb->addFont(FontDataKey(u"MusescoreIcon"), ":/fonts/musescoreicon/MusescoreIcon.ttf");

    //! Not in the desktop app, which finds these in Windows (item L2j): Arial and Times New Roman, which the app
    //! can't bring, measured and drawn with Liberation Sans and Liberation Serif (SIL OFL, made with the same
    //! widths and line spacing; fontconfig's metric aliases, what the app finds on Linux). Downloaded only when
    //! a text asks for them.
    //! Item L2k: the same for Courier New (Liberation Mono), Calibri (Carlito) and Cambria (Caladea), fontconfig's
    //! other metric aliases of Windows fonts, and Segoe UI, a Capella text's font when it names none, with
    //! Selawik, Microsoft's free font with Segoe UI's widths and line spacing. Selawik has no italic: the italic
    //! is imitated, as Qt does for a family without one. Checked against the desktop app with
    //! tests/fixtures/open-formats/edge-windows-fonts.capx.
    //! Item L2l: Arial Narrow with Liberation Sans Narrow (1.07, GPL-2 with a font exception; the user's decision),
    //! checked with tests/fixtures/open-formats/edge-arial-narrow.capx.
    const char* const styles[] = { "Regular", "Italic", "Bold", "BoldItalic" };
    const std::pair<const char16_t*, std::string> families[] = {
        { u"Arial", "liberation/LiberationSans-" },
        { u"Arial Narrow", "liberation-narrow/LiberationSansNarrow-" },
        { u"Times New Roman", "liberation/LiberationSerif-" },
        { u"Courier New", "liberation/LiberationMono-" },
        { u"Calibri", "crosextra/Carlito-" },
        { u"Cambria", "crosextra/Caladea-" },
    };
    for (const auto& [family, file] : families) {
        for (int style = 0; style < 4; ++style) {
            fdb->addFont(FontDataKey(family, style >= 2, style % 2 == 1), ":/fonts/" + file + styles[style] + ".ttf");
        }
    }
    fdb->addFont(FontDataKey(u"Segoe UI", false, false), ":/fonts/selawik/selawk.ttf");
    fdb->addFont(FontDataKey(u"Segoe UI", true, false), ":/fonts/selawik/selawkb.ttf");
    fdb->addFont(FontDataKey(u"Segoe UI Light", false, false), ":/fonts/selawik/selawkl.ttf");

    fdb->setDefaultFont(Font::Type::Unknown, FontDataKey(u"Edwin"));
    fdb->setDefaultFont(Font::Type::Text, FontDataKey(u"Edwin"));
    fdb->setDefaultFont(Font::Type::Tablature, FontDataKey(u"FreeSerif"));
    fdb->setDefaultFont(Font::Type::MusicSymbolText, FontDataKey(u"Bravura Text"));
    fdb->setDefaultFont(Font::Type::MusicSymbol, FontDataKey(u"Bravura"));
    s_engravingFonts->setFallbackFont("Bravura");

    //! No loadAllFonts(), which the desktop calls here: each music font is read when a score first asks for it
    //! (EngravingFontsProvider::fontByName), so a page only has to download the fonts of the score it shows.
    Smufl::init();
}

//! MasterNotation::initNotationSoloMuteState: in a part, the tracks of every part of the score that the part does not
//! have, or has hidden, are muted, and the others play (none in solo).
static void initPartSoloMute(const MasterScore* master, const Excerpt* excerpt)
{
    leve::LeveAudioSettings& settings = leve::playbackAudioSettings();
    settings.clearPart(excerpt);
    const Score* partScore = excerpt->excerptScore();
    for (const Part* masterPart : master->parts()) {
        const Part* excerptPart = partScore ? partScore->partById(masterPart->id()) : nullptr;
        const bool shouldMute = !excerptPart || !excerptPart->isVisible();
        const leve::LeveAudioSettings::SoloMuteState state { shouldMute, /*solo*/ false };
        //! masterPart->instrumentTrackIdSet(), in the order of the part's instruments
        for (const auto& pair : masterPart->instruments()) {
            settings.setPartTrackSoloMuteState(excerpt, { masterPart->id(), pair.second->id() }, state);
        }
        if (masterPart->hasChordSymbol()) {
            //! PlaybackModel::chordSymbolsTrackId
            settings.setPartTrackSoloMuteState(excerpt, { masterPart->id(), u"chord_symbols" }, state);
        }
    }
}

//! The parts' own mute and solo, as NotationProject::doLoad reads them (item L7): each part's file
//! (Excerpts/<name>/audiosettings.json) in a file of 4.4 or newer whose parts have their own folders, and otherwise
//! MasterNotation::initNotationSoloMuteState. `reader` is null for a score imported from another format, whose parts
//! (a Guitar Pro file's) start with none (NotationProject::doImport reads nothing, and makes nothing, for them).
static void readPartsSoloMute(const MasterScore* master, const MscReader* reader)
{
    leve::LeveAudioSettings& settings = leve::playbackAudioSettings();
    for (const Excerpt* excerpt : master->excerpts()) {
        if (!reader) {
            settings.addPart(excerpt);
            continue;
        }
        if (!excerpt->hasFileName() || master->mscVersion() < 440) {
            initPartSoloMute(master, excerpt);
            continue;
        }
        settings.addPart(excerpt);
        settings.readPart(excerpt, reader->readAudioSettingsJsonFile(u"Excerpts/" + excerpt->fileName() + u"/"));
    }
}

//! The score whose pages are drawn: the notation File > Export writes while one is chosen, else the notation shown.
static Score* drawnScore()
{
    if (!s_score) {
        return nullptr;
    }
    if (s_exportScore) {
        return s_exportScore;
    }
    return s_viewPart && s_viewPart->excerptScore() ? s_viewPart->excerptScore() : s_score;
}

//! The score the writers write: the notation chosen for File > Export, else the score itself.
static Score* exportedScore()
{
    return s_exportScore ? s_exportScore : s_score;
}

static char* copyText(const std::string& text)
{
    char* out = static_cast<char*>(std::malloc(text.size() + 1));
    std::memcpy(out, text.c_str(), text.size() + 1);
    return out;
}

static std::string jsonText(const String& text)
{
    std::string out = "\"";
    for (const char c : text.toStdString()) {
        if (c == '"' || c == '\\') {
            out += '\\';
            out += c;
        } else if (static_cast<unsigned char>(c) < 0x20) {
            char buf[8];
            std::snprintf(buf, sizeof(buf), "\\u%04x", c);
            out += buf;
        } else {
            out += c;
        }
    }
    return out + "\"";
}

// --- Making and editing parts (item L7a): MasterNotation and PartListModel, without the notations around them.

//! The parts not made yet are let go with the score (the ones made belong to it, or to its undo stack).
static void dropParts()
{
    for (Excerpt* excerpt : s_potential) {
        if (!s_score || !muse::contains(s_score->excerpts(), excerpt)) {
            //! the mute and solo an export gave it (item L7b) go with it
            leve::playbackAudioSettings().removePart(excerpt);
            delete excerpt;
        }
    }
    s_potential.clear();
    s_notation.clear();
    s_rows.clear();
}

//! MasterNotation::updatePotentialExcerpts: a part not made yet for each instrument no part was made from (the one
//! kept before, or a new one), the kept ones first.
static void updatePotential()
{
    auto byPart = [](const std::vector<Excerpt*>& list, const Part* part) {
        return std::find_if(list.cbegin(), list.cend(), [part](const Excerpt* e) { return e->initialPartId() == part->id(); });
    };
    std::vector<Excerpt*> potential;
    std::vector<Part*> partsWithoutExcerpt;
    for (Part* part : s_score->parts()) {
        if (byPart(s_notation, part) != s_notation.cend()) {
            continue;
        }
        auto it = byPart(s_potential, part);
        if (it != s_potential.cend()) {
            potential.push_back(*it);
            continue;
        }
        partsWithoutExcerpt.push_back(part);
    }
    for (Excerpt* excerpt : Excerpt::createExcerptsFromParts(partsWithoutExcerpt, s_score)) {
        potential.push_back(excerpt);
    }
    //! One left out was made (it is the score's now)
    s_potential = std::move(potential);
}

//! MasterNotation::sortExcerpts
static void sortRows(std::vector<Excerpt*>& rows)
{
    std::vector<ID> partIdList;
    for (const Part* part : s_score->parts()) {
        partIdList.push_back(part->id());
    }
    std::sort(rows.begin(), rows.end(), [&partIdList](const Excerpt* f, const Excerpt* s) {
        //! NOTE: excertps created by users are always at the end of the list in alphabetical order
        if (f->custom() && !s->custom()) {
            return false;
        } else if (!f->custom() && s->custom()) {
            return true;
        } else if (f->custom() && s->custom()) {
            return f->name() < s->name();
        }
        //! NOTE: sort standard excerpts in the order of their initial parts in the main score
        return muse::indexOf(partIdList, f->initialPartId()) < muse::indexOf(partIdList, s->initialPartId());
    });
}

//! PartListModel::load: the score's parts and the ones not made yet, sorted by MasterNotation::sortExcerpts.
static void loadRows()
{
    updatePotential();
    s_rows = s_notation;
    s_rows.insert(s_rows.end(), s_potential.begin(), s_potential.end());
    sortRows(s_rows);
}

//! After a score is read: its parts, in its order, and the dialog's rows.
static void startParts()
{
    s_notation = s_score->excerpts();
    loadRows();
}

//! Whether opening the score changed the mixer of a file that had one (leve_open_mixer_changed, item L5q)
static bool s_openMixerChanged = false;
//! Whether opening the score marked it open (leve_open_marked_open, item L5l13)
static bool s_openMarkedOpen = false;
//! Whether the score open was made by File > New (leve_new_score, item L10a), not read from a file
static bool s_newScore = false;

//! GlobalContext::setCurrentProject, after the desktop reads a file: the notation shown is the score's, which becomes
//! open (doSetCurrentNotation, Notation::setIsOpen), so the saved file has its <open>1</open> and a change in a part
//! lays the score out too (Score::update skips a score not open). A score not open before (an imported file, one from
//! before version 4, a 4.x file saved without it) is then marked not saved: NotationProject listens already
//! (Notation::openChanged, listenIfNeedSaveChanges).
static void showScoreFirst()
{
    s_openMarkedOpen = !s_score->isOpen();
    s_score->setIsOpen(true);
}

//! Item L10m2: a notation's view mode as its view settings say it (NotationViewState::read, viewModeFromString of
//! "notation"/"viewMode": "continuous_v" is the horizontal continuous view, LayoutMode::LINE, and "continuous_h" the
//! vertical one, LayoutMode::SYSTEM, as the desktop names them); the page view for anything else and for none.
static LayoutMode viewModeOf(const ByteArray& json)
{
    if (json.empty()) {
        return LayoutMode::PAGE;
    }
    const String mode = JsonDocument::fromJson(json).rootObject().value("notation").toObject().value("viewMode").toString();
    if (mode == u"float") {
        return LayoutMode::FLOAT;
    }
    if (mode == u"continuous_v") {
        return LayoutMode::LINE;
    }
    if (mode == u"continuous_h") {
        return LayoutMode::SYSTEM;
    }
    if (mode == u"continuous_h_fixed") {
        return LayoutMode::HORIZONTAL_FIXED;
    }
    return LayoutMode::PAGE;
}

//! Item L10m2: a notation's view settings as the desktop writes them (NotationViewState::write, viewModeToString, in
//! QJsonDocument::toJson's indented form)
static ByteArray viewSettingsJson(LayoutMode mode)
{
    const char* name = mode == LayoutMode::FLOAT ? "float"
                       : mode == LayoutMode::LINE ? "continuous_v"
                       : mode == LayoutMode::SYSTEM ? "continuous_h"
                       : mode == LayoutMode::HORIZONTAL_FIXED ? "continuous_h_fixed" : "page";
    const std::string json = std::string("{\n    \"notation\": {\n        \"viewMode\": \"") + name + "\"\n    }\n}\n";
    return ByteArray(json.c_str());
}

//! Item L10m2: a notation laid out in a view mode (NotationPainting::setViewMode): nothing when it is in it already; a
//! score not open (a part never shown) takes it and is laid out in it when opened.
static void setViewMode(Score* score, LayoutMode mode)
{
    if (!score || score->layoutMode() == mode) {
        return;
    }
    score->setLayoutMode(mode);
    if (score->isOpen()) {
        score->doLayout();
    }
}

//! Item L10m2: NotationProject::doLoad reads each notation's view settings (the score's, and a part's from its folder
//! when the part has one and the file is of version 4.4 or later), and each notation is laid out in its view mode when
//! it is shown (AbstractNotationPaintView::onLoadNotation). Here at once, after the score was laid out in the page view
//! as the desktop lays it out first.
static void readViewModes(MscReader& reader)
{
    setViewMode(s_score, viewModeOf(reader.readViewSettingsJsonFile()));
    for (Excerpt* excerpt : s_score->excerpts()) {
        if (excerpt->hasFileName() && s_score->mscVersion() >= 440) {
            setViewMode(excerpt->excerptScore(), viewModeOf(reader.readViewSettingsJsonFile(u"Excerpts/" + excerpt->fileName() + u"/")));
        }
    }
}

//! Item L5l10: the score's mixer gains the tracks the score gained and loses the ones it lost, as the desktop's audio
//! engine, always on, leaves it (leve::playbackSyncTracks), after each change that can add or remove an instrument.
static bool syncTracks(bool opening = false)
{
    std::vector<std::pair<const void*, const Score*> > parts;
    for (const Excerpt* excerpt : s_notation) {
        parts.emplace_back(excerpt, excerpt->excerptScore());
    }
    return leve::playbackSyncTracks(s_score, parts, opening);
}

//! The notation of a part is open (Notation::isOpen): a part not made yet has none.
static bool isPartOpen(const Excerpt* excerpt)
{
    return excerpt->excerptScore() && excerpt->excerptScore()->isOpen();
}

//! The notation shown, and what plays, become a part's, or the score's with nullptr (GlobalContext::setCurrentNotation).
static void showPart(Excerpt* part)
{
    s_viewPart = part;
    leve::playbackSetNotation(part, part ? part->excerptScore() : nullptr);
}

//! MasterNotation::setExcerpts: the parts of the list not in the score yet are made (initAndAddExcerpt, with their
//! mute and solo, initNotationSoloMuteState), the ones not in the list are deleted, and the score's own order follows
//! the list's; one undoable change, "Add/remove parts".
static void setExcerpts(const std::vector<Excerpt*>& excerpts)
{
    if (s_notation == excerpts) {
        return;
    }
    MasterScore* score = s_score;
    score->startCmd(TranslatableString("undoableAction", "Add/remove parts"));

    // Delete old excerpts (that are not included in the new list)
    for (Excerpt* excerpt : s_notation) {
        if (!muse::contains(excerpts, excerpt)) {
            score->deleteExcerpt(excerpt);
        }
    }
    // Init new excerpts
    for (size_t i = 0; i < excerpts.size(); ++i) {
        Excerpt* excerpt = excerpts.at(i);
        if (muse::contains(s_notation, excerpt)) {
            std::vector<Excerpt*>& msExcerpts = score->excerpts();
            muse::moveItem(msExcerpts, muse::indexOf(msExcerpts, excerpt), i);
            continue;
        }
        score->initAndAddExcerpt(excerpt, false);
        initPartSoloMute(score, excerpt);
    }
    score->setExcerptsChanged(false);
    score->endCmd();

    //! MasterNotation::doSetExcerpts
    s_notation = excerpts;
    updatePotential();
    if (s_viewPart && !muse::contains(s_notation, s_viewPart)) {
        showPart(nullptr);
    }
}

//! PartListModel::openExcerpts: each part not open yet goes to the end of the score's parts (one not made yet is made
//! there), each is opened (MasterNotation::setExcerptIsOpen, laid out), and the last one is shown.
static void openExcerpts(const std::vector<Excerpt*>& rows)
{
    std::vector<Excerpt*> newExcerpts = s_notation;
    for (Excerpt* excerpt : rows) {
        if (isPartOpen(excerpt)) {
            continue;
        }
        size_t idx = muse::indexOf(newExcerpts, excerpt);
        if (idx == muse::nidx) {
            newExcerpts.push_back(excerpt);
        } else {
            // Move to the end of the list if already exists
            muse::moveItem(newExcerpts, idx, newExcerpts.size());
        }
    }
    setExcerpts(newExcerpts);
    for (Excerpt* excerpt : rows) {
        if (excerpt->excerptScore() && !excerpt->excerptScore()->isOpen()) {
            excerpt->excerptScore()->setIsOpen(true);
            excerpt->excerptScore()->doLayout();
        }
    }
    showPart(rows.back());
}

//! A list of numbers, comma separated ("0,2,3").
static std::vector<int> numbers(const char* list)
{
    std::vector<int> out;
    for (const char* at = list ? list : ""; *at;) {
        char* end = nullptr;
        const long value = std::strtol(at, &end, 10);
        if (end == at) {
            break;
        }
        out.push_back(static_cast<int>(value));
        at = *end == ',' ? end + 1 : end;
    }
    return out;
}

//! The rows' names in lower case, as collectExcerptLowerNames.
static StringList rowLowerNames()
{
    StringList names;
    for (const Excerpt* excerpt : s_rows) {
        names << excerpt->name().toLower();
    }
    return names;
}

//! PartListModel::insertNewExcerpt: the new part goes in the dialog at `at` and at the end of the score's parts.
static int insertNewExcerpt(size_t at, Excerpt* excerpt)
{
    s_rows.insert(s_rows.begin() + static_cast<std::ptrdiff_t>(at), excerpt);
    std::vector<Excerpt*> excerpts = s_notation;
    excerpts.push_back(excerpt);
    setExcerpts(excerpts);
    return static_cast<int>(at);
}

static bool isRow(int row)
{
    return s_score && row >= 0 && row < static_cast<int>(s_rows.size());
}

//! MasterNotation::updateExcerpts, which the score's changesChannel calls after each change (item L7c): after an undo
//! or a redo that added or removed parts (the score's excerptsChanged), the parts still in the score keep their place,
//! and each one back in it goes at the end, with a new notation (laid out when open, with its mute and solo as
//! initNotationSoloMuteState gives them); the parts not made yet follow (doSetExcerpts).
static void updateExcerpts()
{
    if (!s_score->excerptsChanged()) {
        return;
    }
    const std::vector<Excerpt*>& excerpts = s_score->excerpts();
    std::vector<Excerpt*> updated;
    // exclude notations for old excerpts
    for (Excerpt* excerpt : s_notation) {
        if (muse::contains(excerpts, excerpt)) {
            updated.push_back(excerpt);
        }
    }
    // create notations for new excerpts
    for (Excerpt* excerpt : excerpts) {
        if (muse::contains(s_notation, excerpt)) {
            continue;
        }
        //! A new notation: the desktop's first view settings (a new NotationViewState), not those of the file
        s_partFolders.erase(excerpt);
        if (excerpt->excerptScore()->isOpen()) {
            excerpt->excerptScore()->doLayout();
        }
        initPartSoloMute(s_score, excerpt);
        updated.push_back(excerpt);
    }
    s_notation = updated;
    updatePotential();
    s_score->setExcerptsChanged(false);
}

extern "C" {
//! Returns 1 when the engine is ready. The data files must already be under /res.
int leve_init()
{
    if (s_engravingModule) {
        return 1;
    }

    modularity::ModulesIoC* ioc = modularity::globalIoc();

    ioc->registerExport<io::IFileSystem>(MODULE, new leve::PosixFileSystem());
    ioc->registerExport<IApplication>(MODULE, new leve::LeveApplication());
    s_musicXmlConfiguration = std::make_shared<leve::LeveMusicXmlConfiguration>();
    ioc->registerExport<mu::iex::musicxml::IMusicXmlConfiguration>(MODULE, s_musicXmlConfiguration);
    ioc->registerExport<mu::iex::guitarpro::IGuitarProConfiguration>(MODULE, new mu::iex::guitarpro::GuitarProConfiguration());
    s_meiConfiguration = std::make_shared<leve::LeveMeiConfiguration>();
    ioc->registerExport<mu::iex::mei::IMeiConfiguration>(MODULE, s_meiConfiguration);
    s_midiConfiguration = std::make_shared<leve::LeveMidiConfiguration>();
    ioc->registerExport<mu::iex::midi::IMidiImportExportConfiguration>(MODULE, s_midiConfiguration);
    s_oveConfiguration = std::make_shared<leve::LeveOveConfiguration>();
    ioc->registerExport<mu::iex::ove::IOveConfiguration>(MODULE, s_oveConfiguration);
    s_mnxConfiguration = std::make_shared<leve::LeveMnxConfiguration>();
    ioc->registerExport<mu::iex::mnxio::IMnxConfiguration>(MODULE, s_mnxConfiguration);
    initReaders();
    initWriters();

    s_fontProvider = std::make_shared<leve::LeveFontProvider>();
    ioc->registerExport<IFontsDatabase>(MODULE, new FontsDatabase());
    ioc->registerExport<IFontProvider>(MODULE, s_fontProvider);
    //! Item L4g: a score's images (ImageStore names them by their MD4, Image draws them; leveimages.h)
    ioc->registerExport<ICryptographicHash>(MODULE, new leve::LeveCryptographicHash());
    ioc->registerExport<IImageProvider>(MODULE, new leve::LeveImageProvider());

    s_configuration = std::make_shared<leve::LeveConfiguration>();
    //! Item L2m: its fallback font gives the symbol codes from a table, without opening Bravura (leveengravingfonts.h)
    s_engravingFonts = std::make_shared<leve::LeveEngravingFontsProvider>();
    ioc->registerExport<IEngravingConfiguration>(MODULE, s_configuration);
    ioc->registerExport<IEngravingFontsProvider>(MODULE, s_engravingFonts);

    s_engravingModule = new EngravingModule();
    s_engravingModule->registerExports();

    initFonts();

    DefaultStyle::instance()->init(s_configuration->defaultStyleFilePath(),
                                   s_configuration->partStyleFilePath(),
                                   s_configuration->defaultPageSize());
    StaffType::initStaffTypes(s_configuration->defaultColor());

    s_engravingModule->onInit(IApplication::RunMode::ConsoleApp);
    //! Item L9r12: NotationConfiguration::init: the grid of View > "Configure grid" (ui/application/raster/horizontal
    //! and vertical, DEFAULT_GRID_SIZE_SPATIUM 2: a half spatium), which the keys on a grip edited move by at least
    //! (NotationInteraction::nudgeDistance); the app has no such dialog yet, the default it is
    MScore::setHRaster(2);
    MScore::setVRaster(2);

    return 1;
}

//! Preferences > Import's "Style used for import" (import/style/styleFile, item L4e): a style file in the engine's
//! files, or empty for "Built-in style", the app's default.
static io::path_t s_importStylePath;

//! The import style, loaded into a score before its importer reads it (NotationProject::doImport).
static void loadImportStyle(MasterScore* score)
{
    if (!s_importStylePath.empty()) {
        io::File styleFile(s_importStylePath);
        score->loadStyle(styleFile);
    }
}

//! What the importer said when a file did not open (its Ret's text, as ProjectActionsController::
//! warnProjectCannotBeOpened shows it), for leve_open_error; empty when it said nothing (item L4c).
static std::string s_openError;
//! ... and its code (engravingerrors.h's Err, or Ret::Code), for leve_open_error_code: the desktop picks its window by
//! it (ProjectActionsController::shouldRetryLoadAfterError), and the reader of .mscz files says Err::FileCriticallyCorrupted
//! with the XML's own error as the text (MscLoader::readMasterScore), item L4o3. 0 when the file opened.
static int s_openErrorCode = 0;

static void setOpenError(const Ret& ret)
{
    s_openError = ret.text();
    s_openErrorCode = ret.code();
}

//! A file in another format, with the importer the desktop app uses for its suffix.
//! The steps are the desktop app's (NotationProject::doImport): the import style (none by default),
//! the chord list, the importer, then EngravingProject::setupMasterScore, which lays the score out.
static int importScore(const io::path_t& filePath, const std::string& suffix)
{
    auto reader = s_readers.find(suffix);
    if (reader == s_readers.end()) {
        return -1;
    }

    std::shared_ptr<EngravingProject> project = EngravingProject::create(nullptr);
    project->setFileInfoProvider(std::make_shared<LocalFileInfoProvider>(filePath));
    MasterScore* score = project->masterScore();

    ScoreLoad sl;
    loadImportStyle(score);
    score->checkChordList();

    //! "Force mode", as the desktop does when the user accepts to open a file with problems.
    mu::project::INotationReader::Options options;
    options[mu::project::INotationReader::OptionKey::ForceMode] = Val(true);
    //! Only the warnings of this reading (leve_wanted_files read the file once before)
    MessageBox::shownWarnings().clear();
    if (Ret ret = reader->second->read(score, filePath, options); !ret) {
        setOpenError(ret);
        return 0;
    }
    project->setupMasterScore(true);
    //! MasterNotation::setMasterScore: the swing of the staff and system texts (item L5e)
    score->updateSwing();
    score->setMetaTag(u"originalFormat", String::fromStdString(suffix));
    readPartsSoloMute(score, nullptr);

    s_project = project;
    s_score = score;
    startParts();
    s_openMixerChanged = syncTracks(true);
    showScoreFirst();
    return 1;
}

//! The instrument list and the score orders, as the desktop app loads them at start
//! (InstrumentsRepository::load). Here at the first score, so starting the engine downloads neither.
//! Importers look instruments up in it (a MusicXML "Flute" becomes MuseScore's flute).
static bool s_instrumentsLoaded = false;
static void loadInstruments()
{
    if (!s_instrumentsLoaded) {
        s_instrumentsLoaded = true;
        clearInstrumentTemplates();
        loadInstrumentTemplates(":/engraving/instruments/instruments.xml");
        loadInstrumentTemplates(":/engraving/instruments/orders.xml");
    }
}

//! The app's language's translations of the instruments (item L5l11), by "context\x01disambiguation\x01source".
static std::map<std::string, std::string> s_translations;

//! muse::mtrc without Qt (patch 0034), as QTranslator finds a message in the app's .qm: the one with the disambiguation,
//! or else the one without it; else the source. Only what leve_instruments_translate gave is translated: every other
//! text of the engine stays in English, as the page translates it.
//! Item L5j2: the status bar's texts in the app's language (the engraving's own and NotationAccessibility's), by the
//! same keys, used only while the engine writes the selection's text (s_statusScope): every other text of the engine
//! stays as it was.
static std::map<std::string, std::string> s_statusTranslations;
static bool s_statusScope = false;

//! Item L10g: for the palettes' tree (levepalette.cpp), which translates its cells' texts as it is built (C++, in
//! the block of C functions)
extern "C++" {
bool leve::statusScope(bool on)
{
    const bool was = s_statusScope;
    s_statusScope = on;
    return was;
}
}

static const std::string* findTranslation(const std::map<std::string, std::string>& translations, const char* context, const char* key,
                                          const char* disambiguation)
{
    const std::string start = std::string(context) + '\x01';
    auto found = translations.find(start + (disambiguation ? disambiguation : "") + '\x01' + key);
    if (found == translations.end() && disambiguation && *disambiguation) {
        found = translations.find(start + '\x01' + key);
    }
    return found != translations.end() ? &found->second : nullptr;
}

//! A translation with plural forms (item L5j2: they are joined by \x05, the one for 1 first): the one for `n`, as
//! QTranslator picks it in the languages the app has (one form, or one for 1 and one for the others)
static String pluralForm(const std::string& forms, int n)
{
    const size_t split = forms.find('\x05');
    if (split == std::string::npos) {
        return String::fromStdString(forms);
    }
    if (n == 1 || n < 0) {
        return String::fromStdString(forms.substr(0, split));
    }
    const size_t next = forms.find('\x05', split + 1);
    return String::fromStdString(forms.substr(split + 1, next == std::string::npos ? std::string::npos : next - split - 1));
}

static String translateText(const char* context, const char* key, const char* disambiguation, int n)
{
    if (s_statusScope && !s_statusTranslations.empty() && context && key) {
        if (const std::string* found = findTranslation(s_statusTranslations, context, key, disambiguation)) {
            return pluralForm(*found, n);
        }
    }
    if (!s_translations.empty() && context && key) {
        if (const std::string* found = findTranslation(s_translations, context, key, disambiguation)) {
            return String::fromStdString(*found);
        }
    }
    return String::fromUtf8(key ? key : "");
}

//! Reads a file of translations as tools/leve/menus.mjs writes them (see leve_instruments_translate) into `out`
static void readTranslations(const char* path, std::map<std::string, std::string>& out)
{
    std::string text;
    if (FILE* file = path ? std::fopen(path, "rb") : nullptr) {
        char buffer[65536];
        size_t n;
        while ((n = std::fread(buffer, 1, sizeof(buffer), file)) > 0) {
            text.append(buffer, n);
        }
        std::fclose(file);
    }
    auto unescape = [](std::string field) {
        for (char& c : field) {
            c = c == '\x02' ? '\n' : c == '\x03' ? '\r' : c == '\x04' ? '\t' : c;
        }
        return field;
    };
    out.clear();
    std::string context;
    size_t start = 0;
    while (start < text.size()) {
        size_t end = text.find('\n', start);
        if (end == std::string::npos) {
            end = text.size();
        }
        const std::string line = text.substr(start, end - start);
        start = end + 1;
        if (!line.empty() && line[0] == '\x01') {
            context = line.substr(1);
            continue;
        }
        const size_t first = line.find('\t');
        const size_t second = first == std::string::npos ? std::string::npos : line.find('\t', first + 1);
        if (second == std::string::npos) {
            continue;
        }
        out[context + '\x01' + unescape(line.substr(0, first)) + '\x01' + unescape(line.substr(first + 1, second - first - 1))]
            = unescape(line.substr(second + 1));
    }
}

//! Item L5j2: the status bar's texts in the app's language (tools/leve/menus.mjs: locales/status.<code>.data.ts, in the
//! form leve_instruments_translate reads), for the selection's text. Returns how many translations it has.
int leve_status_translate(const char* path)
{
    readTranslations(path, s_statusTranslations);
    muse::setTranslator(translateText);
    return static_cast<int>(s_statusTranslations.size());
}

//! The instruments' names in the app's language (item L5l11): the file `path` holds MuseScore's translation of them
//! (instruments_<code>.ts and the formats of a new instrument's name, written by tools/leve/menus.mjs: lines
//! "disambiguation\tsource\ttranslation" under "\x01context" lines, a line end in a text as \x02, a carriage return \x03
//! and a tab \x04). As the desktop translates them while it reads instruments.xml and orders.xml at start, the list is
//! read again with them when it was read already (it holds no score's instruments: a score keeps the names it has). Then
//! the Instruments dialog's names (leve_instruments) and a new instrument's are in that language, as the desktop saves
//! them. Returns how many translations it has.
int leve_instruments_translate(const char* path)
{
    readTranslations(path, s_translations);
    muse::setTranslator(translateText);
    if (s_instrumentsLoaded) {
        s_instrumentsLoaded = false;
        loadInstruments();
    }
    return static_cast<int>(s_translations.size());
}

//! Opens and lays out a score file. Returns 1 on success, 0 when the file could not be read, and -1 when
//! the engine has no importer for the file's suffix.
//! For .mscz, .mscx, .mscs and .mscz~ the steps are the desktop app's (NotationProject::doLoad): read the file,
//! then EngravingProject::setupMasterScore, which connects ties and builds the spacing table, the compatibility
//! fixes, and the layout. It does not apply the style migration the desktop offers for scores from before version 4.
static void brailleChainForget();

//! The score open goes, before another is read or made (leve_open, leve_new_score): its playback, selection and parts,
//! with the instrument list loaded and the warnings and errors of the last reading cleared.
static void forgetOpenScore()
{
    //! (item L7i: keys pressed after it go on from no keys before)
    brailleChainForget();
    //! The playback of the score that goes away stops, and its tracks leave the audio engine.
    leve::playbackScoreClosing();
    //! and what the playback had not heard of its selection goes (item L5j)
    leve::selectionForget();
    dropParts();
    s_score = nullptr;
    s_project = nullptr;
    s_openedFile = io::path_t();
    s_viewPart = nullptr;
    s_exportScore = nullptr;
    s_exportPart = nullptr;
    s_exportViewModes.clear();
    s_partFolders.clear();
    s_openMixerChanged = false;
    s_openMarkedOpen = false;
    s_newScore = false;
    //! A score imported from another format has no mixer: the desktop's defaults (ProjectAudioSettings::makeDefault).
    leve::playbackSetAudioSettings(ByteArray(), nullptr);

    //! Never measure with the probe of leve_wanted_files on, even if that one stopped half way.
    s_fontProvider->stopProbe();
    loadInstruments();
    MessageBox::shownWarnings().clear();
    s_openError.clear();
    s_openErrorCode = 0;
}

static int readMuseScoreFile(const io::path_t& filePath, bool viewSettings = true);

int leve_open(const char* path)
{
    forgetOpenScore();

    io::path_t filePath(path);
    std::string suffix = io::suffix(filePath);
    if (!isMuseScoreFile(suffix)) {
        return importScore(filePath, suffix);
    }
    return readMuseScoreFile(filePath);
}

//! leve_open of a MuseScore file (NotationProject::load), also the template of File > New (item L10a2,
//! NotationProject::loadTemplate): it becomes the score open. Returns 1, or 0 with the reader's error.
static int readMuseScoreFile(const io::path_t& filePath, bool viewSettings)
{
    const std::string suffix = io::suffix(filePath);
    std::shared_ptr<EngravingProject> project = EngravingProject::create(nullptr);
    project->setFileInfoProvider(std::make_shared<LocalFileInfoProvider>(filePath));

    MscReader::Params params;
    params.filePath = filePath;
    params.mode = mscIoModeBySuffix(suffix);

    //! What the reader says when it does not open, for the desktop's window (NotationProject::doLoad returns it, item L4o3)
    MscReader reader(params);
    if (Ret ret = reader.open(); !ret) {
        setOpenError(ret);
        return 0;
    }

    //! As the desktop does when the user accepts to open a file with problems: the last argument
    //! of both calls lets a newer or damaged file open anyway.
    rw::ReadInOutData inOutData;
    if (Ret ret = project->loadMscz(reader, &inOutData, true); !ret) {
        setOpenError(ret);
        return 0;
    }
    //! Item L4t3: every SVG file of the score read as the layout reads it, also those only in a part not open, whose
    //! images are read when the part is first laid out (Image::init): one without a viewBox, width or height is then
    //! measured by the page with the others (leve_svg_unmeasured), and the part, opened later, finds its bounds.
    for (const ImageStoreItem* item : imageStore) {
        if (item->loaded() && (item->type() == "svg" || item->type() == "svgz")) {
            ByteArray drawn;
            SizeF size;
            leve::readSvg(item->buffer(), drawn, size);
        }
    }
    //! NotationProject::doLoad, in its order (item L6l4): setupMasterScore with the updates locked (so without a
    //! layout), the fixes for files of older versions (EngravingCompat: a pedal's end and a dynamic's voice before
    //! 4.4, a frame's padding before 4.6, texts and note parentheses before 4.7), the capos (without them a capo
    //! neither sounds nor changes the frets, item L5e), the layout, and the fixes that need it.
    MasterScore* masterScore = project->masterScore();
    masterScore->lockUpdates(true);
    project->setupMasterScore(true);
    compat::EngravingCompat::doPreLayoutCompatIfNeeded(masterScore);
    masterScore->updateCapo(/* ignoreNotationUpdate */ true);
    masterScore->lockUpdates(false);
    masterScore->setLayoutAll();
    masterScore->update();
    compat::EngravingCompat::doPostLayoutCompatIfNeeded(masterScore);
    //! MasterNotation::setMasterScore: the swing of the staff and system texts (item L5e)
    project->masterScore()->updateSwing();

    //! NotationProject::doLoad reads the cloud info with std::map's operator[], which adds the tags a file has
    //! not got, empty: so a saved file has them, as the desktop's (item L6n). An imported file does not
    //! (doImport has no such step).
    std::map<String, String>& metaTags = project->masterScore()->metaTags();
    for (const char16_t* tag : { u"source", u"sourceRevisionId", u"audioComUrl" }) {
        metaTags[String(tag)];
    }

    //! NotationProject::doLoad: the audio settings (mixer, mute and solo), or the older files' mute and solo
    leve::playbackSetAudioSettings(reader.readAudioSettingsJsonFile(), &inOutData.settingsCompat);
    //! ... and each part's mute and solo (item L7)
    readPartsSoloMute(project->masterScore(), &reader);
    for (const Excerpt* excerpt : project->masterScore()->excerpts()) {
        s_partFolders[excerpt] = excerpt->hasFileName() ? excerpt->fileName() : String();
    }

    s_project = project;
    s_score = project->masterScore();
    s_openedFile = filePath;
    startParts();
    //! PlaybackController::setupSequenceTracks, as the desktop's audio engine adds the tracks (item L5l10)
    s_openMixerChanged = syncTracks(true);
    showScoreFirst();
    //! Item L10m2: each notation in its view mode (a template's are not the new score's: NotationProject::createNew,
    //! viewState()->makeDefault)
    if (viewSettings) {
        readViewModes(reader);
    }
    return 1;
}

//! Item L2q: about the width a measure takes in the layout, its minimum width (HorizontalSpacing::computeMinMeasureWidth,
//! less for a measure shorter than its time signature) or, when more, 4 spaces for each of its chord and rest segments,
//! as MuseScore spaces whole and quarter notes (more than it gives shorter ones). With multimeasure rests, a measure of
//! rests may take none.
//! Item L2r: and half a space more; 6 spaces for a segment of a half note or longer; 2 more for a time signature, key
//! signature or clef after the first measure (with the courtesy one at the end of the system before); 1.5 for each
//! breath or caesura; 1 for each repeat barline. Adjusted on the sweep, as L2q's constants.
//! Item L3q3: the most accidentals the key signatures of the score's shown staves have at `tick` (0 for an open or
//! custom key)
static int keyAccidentals(const Measure* m, const Fraction& tick)
{
    int most = 0;
    for (const Staff* staff : m->score()->staves()) {
        if (!staff->show()) {
            continue;
        }
        const int key = int(staff->key(tick));
        if (key >= int(Key::MIN) && key <= int(Key::MAX)) {
            most = std::max(most, std::abs(key));
        }
    }
    return most;
}

static double measureWidthGuess(const Measure* m, const MStyle& style)
{
    const double sp = style.spatium();
    double width = style.styleMM(Sid::minMeasureWidth).val();
    if (m->ticks() < m->timesig()) {
        width *= (m->ticks() / m->timesig()).toDouble();
    }
    double segmentsWidth = 0.0;
    //! Item L3q4: before a long first note, the distance from the barline (Sid::barNoteDistance), which the 4 spaces
    //! of a short note already cover
    double lead = 0.0;
    bool chords = false;
    //! Item L3q3: a lyric widens its note's segment to its own width and the distance after it (the lyrics' shapes
    //! in HorizontalSpacing), each character 0.45 em as the names
    const double lyricsEm = style.styleD(Sid::lyricsOddFontSize) * mu::engraving::DPI / mu::engraving::PPI
                            * (style.styleB(Sid::lyricsOddFontSpatiumDependent) ? sp / (5.0 * mu::engraving::DPI / mu::engraving::PPI) : 1.0);
    for (const Segment* s = m->first(SegmentType::ChordRest); s; s = s->next(SegmentType::ChordRest)) {
        const Segment* next = s->next(SegmentType::ChordRest);
        const Fraction ticks = (next ? next->rtick() : m->ticks()) - s->rtick();
        double segmentWidth = (ticks >= Fraction(1, 2) ? 6.0 : 4.0) * sp;
        //! Item L3q4: a long note at least the room HorizontalSpacing gives its duration (chordRestSegmentNaturalWidth:
        //! 3.5 spaces for a quarter, times Sid::measureSpacing for each doubling), 7.9 spaces for a whole: the whole
        //! rests of barlineTypesOriginal.mnx made a second system the guess did not see, nor its measure number
        if (ticks >= Fraction(1, 2)) {
            const double stretch = std::clamp(m->userStretch(), 0.1, 10.0)
                                   * std::pow(style.styleD(Sid::measureSpacing), std::log2((ticks / Fraction(1, 4)).toDouble()));
            const double density = style.styleD(Sid::spacingDensity);
            segmentWidth = std::max(segmentWidth, 3.5 * sp * stretch / (density > 0.0 ? density : 1.0));
            if (s == m->first(SegmentType::ChordRest)) {
                lead = style.styleMM(Sid::barNoteDistance).val();
            }
        }
        for (const EngravingItem* e : s->elist()) {
            chords = chords || (e && e->isChord());
            if (e && e->isChordRest()) {
                for (const Lyrics* lyric : toChordRest(e)->lyrics()) {
                    segmentWidth = std::max(segmentWidth, double(lyric->plainText().size()) * 0.45 * lyricsEm
                                            + style.styleMM(Sid::lyricsMinDistance).val());
                }
            }
        }
        segmentsWidth += segmentWidth;
    }
    if (!chords && style.styleB(Sid::createMultiMeasureRests)) {
        return 0.0;
    }
    double extra = 0.5 * sp;
    const bool first = !m->prevMeasure();
    for (const Segment* s = m->first(); s; s = s->next()) {
        if (!first && (s->segmentType() & (SegmentType::TimeSig | SegmentType::KeySig | SegmentType::Clef))) {
            extra += 2.0 * sp;
            //! Item L3q3: a key signature of more than one accidental, a space for each other one (the naturals
            //! of the key before, for a change to none)
            if (s->segmentType() == SegmentType::KeySig) {
                const int now = keyAccidentals(m, m->tick());
                const int before = now ? 0 : keyAccidentals(m, m->prevMeasure()->tick());
                extra += std::max(0, std::max(now, before) - 1) * sp;
            }
        } else if (s->segmentType() == SegmentType::Breath) {
            extra += 1.5 * sp;
        } else if (s->segmentType() == SegmentType::BarLine) {
            //! Item L3q3: a barline inside the measure
            extra += 1.5 * sp;
        }
    }
    extra += (m->repeatStart() ? sp : 0.0) + (m->repeatEnd() ? sp : 0.0);
    return std::max(width, lead + segmentsWidth) + extra;
}

//! Item L2r: about the width of the instrument names a system shows (SystemLayout::instrumentNamesWidth): the longest
//! line of the parts' long or short names, 0.45 em for each character (Edwin's are about 0.4 to 0.5 em), and the
//! distance after them (Sid::instrumentNameOffset); 0 without names.
static double namesWidthGuess(const Score* score, bool longNames)
{
    const MStyle& style = score->style();
    double chars = 0.0;
    for (const Part* part : score->parts()) {
        if (!part->show()) {
            continue;
        }
        const std::string name = (longNames ? part->longName() : part->shortName()).toStdString();
        double line = 0.0;
        bool tag = false;
        for (const char c : name) {
            if (c == '<') {
                tag = true;
            } else if (c == '>') {
                tag = false;
            } else if (c == '\n') {
                chars = std::max(chars, line);
                line = 0.0;
            } else if (!tag && (static_cast<unsigned char>(c) & 0xC0) != 0x80) {
                line += 1.0;   // a character, not the continuation of one in UTF-8
            }
        }
        chars = std::max(chars, line);
    }
    if (chars == 0.0) {
        return 0.0;
    }
    using mu::engraving::DPI;
    using mu::engraving::PPI;
    const double size = style.styleD(longNames ? Sid::longInstrumentFontSize : Sid::shortInstrumentFontSize);
    const bool spatiumDependent = style.styleB(longNames ? Sid::longInstrumentFontSpatiumDependent
                                               : Sid::shortInstrumentFontSpatiumDependent);
    //! The point size in the engraving's units, scaled with the space as the text is (5 points at the default space)
    const double em = size * DPI / PPI * (spatiumDependent ? style.spatium() / (5.0 * DPI / PPI) : 1.0);
    return chars * 0.45 * em + style.styleMM(Sid::instrumentNameOffset).val();
}

//! Item L2q: what the layout of `score` will show that its reading cannot tell: a measure number
//! (Measure::showMeasureNumber) and a page past the first. From the breaks, the frames and the style, and from about
//! the room the score takes: each measure its width (measureWidthGuess) after a header of 5 spaces (the clef, key
//! and time signatures; the names, brackets and indent counted apart since L2r) in systems as wide as the page's
//! printable width; each system its staves, the distances between them (Sid::staffDistance and minSystemDistance, or the spread ones when larger) and 2 spaces for stems
//! and ledger lines, and the vertical frames their height, in pages as tall as the printable height. Only a guess,
//! which errs to more: a font guessed and not used costs a download beside the others, a font missed waits for its
//! own (the engine downloads it when it opens it).
static void layoutGuess(const Score* score, bool& measureNumber, bool& secondPage)
{
    const MStyle& style = score->style();
    const double sp = style.spatium();
    const double systemWidth = style.styleD(Sid::pagePrintableWidth) * mu::engraving::DPI;
    const double pageHeight = (style.styleD(Sid::pageHeight) - style.styleD(Sid::pageOddTopMargin)
                               - style.styleD(Sid::pageOddBottomMargin)) * mu::engraving::DPI;
    double staffHeights = 0.0;
    int staves = 0;
    for (const Staff* staff : score->staves()) {
        if (!staff->show()) {
            continue;
        }
        const double height = staff->staffHeight(Fraction(0, 1));
        if (style.styleB(Sid::hideEmptyStaves)) {
            //! Staves with nothing in them may be hidden: only the lowest counts
            staffHeights = staves ? std::min(staffHeights, height) : height;
            staves = 1;
        } else {
            staffHeights += height;
            ++staves;
        }
    }
    staffHeights += double(std::max(staves - 1, 0))
                    * std::max(style.styleMM(Sid::staffDistance).val(), style.styleMM(Sid::minStaffSpread).val());
    const double systemDistance = std::max(style.styleMM(Sid::minSystemDistance).val(), style.styleMM(Sid::minSystemSpread).val()) + 2.0 * sp;
    //! Item L2r: before the header of each system, the brackets (SystemLayout::totalBracketOffset), the instrument
    //! names, long or short as the style says for the first system and for the others, and the first system's indent
    //! (SystemLayout::layoutSystem); a section break starts a first system again.
    double brackets = 0.0;
    {
        std::vector<double> columns;
        for (const Staff* staff : score->staves()) {
            for (const BracketItem* bi : staff->brackets()) {
                if (bi->bracketType() == BracketType::NO_BRACKET || !bi->visible()) {
                    continue;
                }
                if (columns.size() <= bi->column()) {
                    columns.resize(bi->column() + 1, 0.0);
                }
                const double w = bi->bracketType() == BracketType::BRACE
                                 ? style.styleMM(Sid::akkoladeWidth).val() + style.styleMM(Sid::akkoladeBarDistance).val()
                                 : style.styleMM(Sid::bracketWidth).val() + style.styleMM(Sid::bracketDistance).val();
                columns[bi->column()] = std::max(columns[bi->column()], w);
            }
        }
        for (double w : columns) {
            brackets += w;
        }
    }
    auto names = [&](InstrumentLabelVisibility v) {
        return v == InstrumentLabelVisibility::HIDE ? 0.0 : namesWidthGuess(score, v == InstrumentLabelVisibility::LONG);
    };
    const double firstNames = names(style.styleV(Sid::firstSystemInstNameVisibility).value<InstrumentLabelVisibility>());
    const double otherNames = names(style.styleV(Sid::subsSystemInstNameVisibility).value<InstrumentLabelVisibility>());
    const double firstIndent = style.styleB(Sid::enableIndentationOnFirstSystem)
                               ? style.styleMM(Sid::firstSystemIndentationValue).val() : 0.0;
    const double header = 5.0 * sp + brackets;
    bool firstSystem = true;

    const bool showAny = style.styleB(Sid::showMeasureNumber);
    const bool showOne = style.styleB(Sid::showMeasureNumberOne);
    const bool bySystem = style.styleB(Sid::measureNumberSystem);
    const int interval = style.styleI(Sid::measureNumberInterval);
    double x = 0.0;              // the width of the system so far
    double y = 0.0;              // the height of the page so far
    bool empty = true;           // nothing on the pages yet
    bool newSystem = true;       // the next measure starts a system
    bool newPage = false;        // ... and a page
    bool firstOnPage = false;    // the system is the first of its page
    int no = 0;                  // MeasureLayout::adjustMeasureNo
    bool prevStarts = false;     // the measure before started a system
    //! Something of `height` under what is on the page, `distance` below it
    auto place = [&](double height, double distance) {
        firstOnPage = empty || newPage || y + distance + height > pageHeight;
        if (empty) {
            y = height;
        } else if (newPage || y + distance + height > pageHeight) {
            secondPage = true;
            y = height;
        } else {
            y += distance + height;
        }
        empty = newPage = false;
    };
    //! Item L3q2: the texts above a staff that autoplace stacks, each over the ones before it that it would overlap
    //! (autoplaceSegmentElement, against the skyline): edge-arial-narrow.capx has 16 in a staircase over each system,
    //! which push the fourth system to a second page. Each text from its place in the measure, as wide as its
    //! characters (0.45 em each, as the names), each row 1.1 em high; only the rows past the first count, which the
    //! distances above leave room for. The system's rows, by staff: its texts' left and right ends, and their tops.
    struct Stacked {
        double left;
        double right;
        double top;
    };
    std::map<staff_idx_t, std::vector<Stacked> > stacked;
    auto stackTexts = [&](const Measure* m, double measureX, double width) {
        for (const Segment* s = m->first(); s; s = s->next()) {
            for (const EngravingItem* e : s->annotations()) {
                if (!e || !e->isTextBase() || !e->autoplace() || !e->placeAbove()
                    || !(e->isStaffText() || e->isSystemText() || e->isExpression() || e->isTempoText() || e->isRehearsalMark())) {
                    continue;
                }
                const TextBase* text = toTextBase(e);
                const double em = text->size() * mu::engraving::DPI / mu::engraving::PPI
                                  * (text->sizeIsSpatiumDependent() ? sp / (5.0 * mu::engraving::DPI / mu::engraving::PPI) : 1.0);
                const double left = measureX + width * (s->rtick() / m->ticks()).toDouble();
                const double right = left + double(text->plainText().size()) * 0.45 * em;
                std::vector<Stacked>& rows = stacked[e->staffIdx()];
                double top = 0.0;
                for (const Stacked& r : rows) {
                    if (r.left < right && left < r.right) {
                        top = std::max(top, r.top);
                    }
                }
                rows.push_back({ left, right, top + 1.1 * em });
            }
        }
    };
    //! The system ended: its stacked texts push it down, to the next page when it is not the first of its own
    auto endSystem = [&]() {
        double height = 0.0;
        for (const auto& [staff, rows] : stacked) {
            double top = 0.0;
            double row = 0.0;
            for (const Stacked& r : rows) {
                top = std::max(top, r.top);
                row = row > 0.0 ? std::min(row, r.top) : r.top;
            }
            height += top - row;
        }
        stacked.clear();
        if (height <= 0.0) {
            return;
        }
        if (y + height > pageHeight && !firstOnPage) {
            secondPage = true;
            y = staffHeights + height;
            firstOnPage = true;
        } else {
            y += height;
        }
    };
    for (const MeasureBase* mb = score->first(); mb && !(measureNumber && secondPage); mb = mb->next()) {
        if (mb->isMeasure()) {
            const Measure* m = toMeasure(mb);
            const double width = measureWidthGuess(m, style);
            const double systemHeader = header + (firstSystem ? std::max(firstNames, firstIndent - brackets) : otherNames);
            const bool starts = newSystem || x + width > systemWidth;
            if (starts) {
                endSystem();
                place(staffHeights, systemDistance);
                newSystem = false;
                //! Item L3q3: and its key signature, a space for each accidental past the first
                x = systemHeader + std::max(0, keyAccidentals(m, m->tick()) - 1) * sp;
                firstSystem = false;
            }
            stackTexts(m, x, width);
            x += width;

            //! Measure::showMeasureNumber and showMeasureNumberInAutoMode, with the system's first measure guessed
            const int number = no + m->noOffset();
            const Measure* prev = m->prevMeasure();
            switch (m->measureNumberMode()) {
            case MeasureNumberMode::SHOW:
                measureNumber = true;
                break;
            case MeasureNumberMode::HIDE:
                break;
            case MeasureNumberMode::AUTO:
                if (!showAny || m->irregular()) {
                    break;
                }
                if (m->isFirstInSection() || (prev && prev->irregular() && prev->isFirstInSection() && interval != 1)) {
                    measureNumber = measureNumber || showOne;
                } else if (bySystem) {
                    measureNumber = measureNumber || starts || (prev && prev->irregular() && prevStarts);
                } else {
                    measureNumber = measureNumber || interval == 1 || (interval > 0 && ((number + 1) % interval) == (showOne ? 1 : 0));
                }
                break;
            }
            no = number + (m->irregular() ? 0 : 1);
            const LayoutBreak* sectionBreak = m->sectionBreakElement();
            if (sectionBreak && sectionBreak->startWithMeasureOne()) {
                no = 0;
            }
            prevStarts = starts;
        } else if (mb->isHBox()) {
            //! Item L3q3: a horizontal frame takes its width in the system
            x += toBox(mb)->boxWidth().val() * sp;
        } else {
            //! A vertical frame is a system of its own
            endSystem();
            place(mb->isVBox() ? toBox(mb)->boxHeight().val() * sp : 0.0, 0.0);
            newSystem = true;
        }
        if (mb->pageBreak()) {
            newSystem = true;
            newPage = !empty;
        } else if (mb->lineBreak() || mb->sectionBreak()) {
            newSystem = true;
        }
        if (mb->sectionBreak()) {
            firstSystem = true;
        }
    }
    endSystem();
}

//! Item L3q2: whether the page has the data file `file` (its path under /res) already, so that opening it waits for
//! nothing: Module.leveResReady, which the page's worker sets. Without it (the tools in Node) every file is here.
EM_JS(int, leve_res_ready, (const char* file), {
    return !Module.leveResReady || Module.leveResReady(UTF8ToString(file)) ? 1 : 0;
});

//! Item L3q2: the data files the last leve_wanted_files did not read because the page had not downloaded them yet.
static std::set<std::string> s_wantedMissed;

//! The data files that leve_open(path) will most likely read, as a JSON array of paths under /res, so the page
//! can download them all at once before it opens the score (the engine waits for each file it opens).
//! Item L3q2: what the reading itself opens, the page may not have yet: a style file (the defaults of the version the
//! score was written with, ReadStyleHook::setupDefaultStyle; a chord list, Score::checkChordList) and a music font
//! with its metadata (the style's, which Read302 asks for; the fallback one, for a symbol it has not got). Those are
//! not read (PosixFileSystem::setReadGate, LeveEngravingFontsProvider::startProbe) but noted (leve_wanted_missed),
//! and the reading goes on without them: the page downloads them together and asks again, and then the guess is the
//! score's. Before, the engine waited for each of them, one after the other (reunion.mscz, from MuseScore 3: six).
//! It reads the file a first time, as leve_open does but without laying it out and without opening any font
//! file it does not have yet (LeveFontProvider::startProbe): the text fonts the reading measures are noted.
//! Then, from what was read, the files the layout opens: the music font of the style (with its metadata), the
//! fonts of the score's texts and of the texts the layout makes (measure numbers, instrument names, header and
//! footer). Only a guess: the score read here is thrown away, and a file the guess misses is still downloaded
//! when the engine opens it. The caller frees the result with leve_free.
char* leve_wanted_files(const char* path)
{
    std::set<std::string> files;
    auto underRes = [](std::string file) {
        if (file.rfind(":/", 0) == 0) {
            file = file.substr(2);
        } else if (file.rfind("/res/", 0) == 0) {
            file = file.substr(5);
        }
        return file;
    };
    auto addPath = [&files, &underRes](const std::string& path) {
        const std::string file = underRes(path);
        if (!file.empty()) {
            files.insert(file);
        }
    };
    //! Item L2f: the copy of the font cut to the Latin, Greek and Cyrillic scripts, when it has one; or the whole font,
    //! when the engine has read the copy and `text` has a character it does not cover.
    auto add = [&addPath](const String& family, bool bold, bool italic, Font::Type type, const String& text = String()) {
        if (!family.isEmpty()) {
            const std::string path = s_fontProvider->resolve(family, bold, italic, type).path.toStdString();
            addPath(s_fontProvider->fileFor(path, text.toStdU32String()));
            //! Item L2k2: Segoe UI's kerning, which a file of Selawik reads with it
            addPath(leve::LeveFontProvider::kerningFileOf(path));
            //! Item L2d: the fonts the text falls back to for the characters its font has not got
            if (type != Font::Type::MusicSymbol && type != Font::Type::MusicSymbolText) {
                for (const std::string& file : s_fontProvider->fallbackFiles(path, bold, italic, text)) {
                    addPath(file);
                }
            }
        }
    };
    //! Item L2m: a <sym> in a text no longer asks for the fallback music font (Bravura), whose codes come from a table
    //! (leveengravingfonts.h); the font comes only as the score's music font, or when the layout measures or draws a
    //! symbol the score's music font has not got.
    //! Item L2p: the fallback music text font (Bravura Text), which a text laid out at the symbol size opens when the
    //! style's music text font has not got a <sym>'s code (TextFragment::resolveFallback): Leland Text, the default,
    //! has not got the segno nor the coda.
    bool fallbackSymbolText = false;
    //! Item L3q4: a character of a text's <font face="ScoreText"> (written as a character, not as a <sym>) that the
    //! music font or music text font `fontName` has not got, by the symbol the fallback font has at that code
    //! (TextFragment::resolveFallback asks the font for each character)
    auto scoreTextLacks = [](const std::u32string& chars, const std::string& fontName) {
        const IEngravingFontPtr fallback = s_engravingFonts->fallbackFont();
        for (char32_t c : chars) {
            const SymId id = fallback->fromCode(c);
            if (id != SymId::noSym && s_engravingFonts->lacks(fontName, id)) {
                return true;
            }
        }
        return false;
    };
    //! A text in MuseScore's text markup: its family and style, and, item L3q4, the font of each run of characters, as
    //! TextBase::createBlocks and prepareFormat make them (<b> and </b>, <i> and </i>, <font face>; a <sym> is in
    //! ScoreText). Before, each face with each style the text had anywhere: "<b></b><i>m</i>" in a bold style asked
    //! for Bold Italic, which nothing draws.
    auto addText = [&add, &fallbackSymbolText, &scoreTextLacks](const MStyle& style, const String& text, const String& family,
                                                                FontStyle fontStyle, bool symbolScale) {
        const bool bold = fontStyle & FontStyle::Bold;
        const bool italic = fontStyle & FontStyle::Italic;
        const std::string utf8 = text.toStdString();
        add(family, bold, italic, Font::Type::Text, text);
        std::map<std::tuple<std::string, bool, bool>, std::string> runs;
        {
            std::string face = family.toStdString();
            bool b = bold;
            bool i = italic;
            bool inSym = false;
            for (size_t k = 0; k < utf8.size();) {
                if (utf8[k] == '<') {
                    const size_t end = utf8.find('>', k);
                    if (end == std::string::npos) {
                        break;
                    }
                    const std::string tag = utf8.substr(k + 1, end - k - 1);
                    if (tag == "b" || tag == "/b") {
                        b = tag == "b";
                    } else if (tag == "i" || tag == "/i") {
                        i = tag == "i";
                    } else if (tag == "sym" || tag == "/sym") {
                        inSym = tag == "sym";
                    } else if (tag.rfind("font face=\"", 0) == 0) {
                        const size_t to = tag.find('"', 11);
                        face = tag.substr(11, to == std::string::npos ? std::string::npos : to - 11);
                    }
                    k = end + 1;
                    continue;
                }
                size_t len = 1;
                while (k + len < utf8.size() && (static_cast<unsigned char>(utf8[k + len]) & 0xC0) == 0x80) {
                    ++len;
                }
                if (!inSym) {
                    runs[{ face, b, i }] += utf8.substr(k, len);
                }
                k += len;
            }
        }
        bool symbols = utf8.find("<sym>") != std::string::npos;
        std::u32string scoreText;
        for (const auto& [key, chars] : runs) {
            const auto& [face, b, i] = key;
            //! Symbols written as characters in the music text font (TextFragment::font)
            if (face == "ScoreText") {
                symbols = true;
                scoreText += String::fromStdString(chars).toStdU32String();
                continue;
            }
            add(String::fromStdString(face), b, i, Font::Type::Text, String::fromStdString(chars));
        }
        if (!symbolScale && symbols) {
            const String textFont = style.styleSt(Sid::musicalTextFont);
            add(textFont, false, false, Font::Type::MusicSymbolText);
            const std::string textFontName = muse::strings::toLower(textFont.toStdString());
            for (size_t at = utf8.find("<sym>"); at != std::string::npos && !fallbackSymbolText; at = utf8.find("<sym>", at + 1)) {
                const size_t from = at + 5;
                const size_t to = utf8.find("</sym>", from);
                if (to == std::string::npos) {
                    break;
                }
                const SymId id = SymNames::symIdByName(String::fromStdString(utf8.substr(from, to - from)));
                fallbackSymbolText = id != SymId::noSym && s_engravingFonts->lacks(textFontName, id);
            }
            fallbackSymbolText = fallbackSymbolText || scoreTextLacks(scoreText, textFontName);
        }
    };
    auto addTextStyle = [&add](const MStyle& style, TextStyleType type) {
        String family;
        FontStyle fontStyle = FontStyle::Normal;
        for (const TextStyleProperty& property : *textStyle(type)) {
            if (property.type == TextStylePropertyType::FontFace) {
                family = style.styleSt(property.sid);
            } else if (property.type == TextStylePropertyType::FontStyle) {
                fontStyle = style.styleV(property.sid).value<FontStyle>();
            }
        }
        add(family, fontStyle & FontStyle::Bold, fontStyle & FontStyle::Italic, Font::Type::Text);
    };

    loadInstruments();

    io::path_t filePath(path);
    std::string suffix = io::suffix(filePath);
    std::shared_ptr<EngravingProject> project = EngravingProject::create(nullptr);
    project->setFileInfoProvider(std::make_shared<LocalFileInfoProvider>(filePath));
    MasterScore* master = project->masterScore();

    //! What the reading measures and keeps for good must be measured with the real font, not while probing:
    //! CompatUtils::convertChordExtModUnits measures Edwin at 10 pt when it reads a style or a chord list from
    //! before 4.6, and the result stays in the style. So Edwin is opened first (every score opens it anyway).
    {
        Font edwin(u"Edwin", Font::Type::Text);
        edwin.setPointSizeF(10);
        FontMetrics::capHeight(edwin);
    }
    //! Item L3q2: the style files and the music fonts the page has not got yet are noted, not read
    auto musicReady = [&underRes](const std::string& path) {
        return s_fontProvider->fileData(path) != nullptr || leve_res_ready(underRes(path).c_str()) == 1;
    };
    s_fontProvider->startProbe(musicReady);
    s_wantedMissed.clear();
    leve::PosixFileSystem::setReadGate([](const std::string& file) {
        if (file.rfind("engraving/styles/", 0) != 0 || leve_res_ready(file.c_str()) == 1) {
            return true;
        }
        s_wantedMissed.insert(file);
        return false;
    });
    s_engravingFonts->startProbe(musicReady);
    bool read = false;
    if (isMuseScoreFile(suffix)) {
        MscReader::Params params;
        params.filePath = filePath;
        params.mode = mscIoModeBySuffix(suffix);
        MscReader reader(params);
        read = reader.open() && project->loadMscz(reader, nullptr, true);
    } else if (auto reader = s_readers.find(suffix); reader != s_readers.end()) {
        ScoreLoad sl;
        loadImportStyle(master);
        master->checkChordList();
        mu::project::INotationReader::Options options;
        options[mu::project::INotationReader::OptionKey::ForceMode] = Val(true);
        read = bool(reader->second->read(master, filePath, options));
    }
    for (const std::string& file : s_fontProvider->stopProbe()) {
        addPath(file);
    }

    //! Item L2e: the tablature fonts are opened when a tablature is laid out (patch 0025), no longer by every score:
    //! the fret marks' font, and the duration symbols' when the tablature shows them (ChordLayout::layoutTablature).
    auto addTablature = [&add](const StaffType* type) {
        if (type && type->isTabStaff()) {
            const Font& fret = type->fretFont();
            add(fret.family().id(), fret.bold(), fret.italic(), Font::Type::Tablature);
            if (type->genDurations()) {
                const Font& duration = type->durationFont();
                add(duration.family().id(), duration.bold(), duration.italic(), Font::Type::Tablature);
            }
        }
    };

    //! Item L2o: the fallback music font (Bravura), which the layout opens when it measures or draws a symbol the
    //! score's music font has not got (EngravingFont::useFallbackFont: the font and its metadata), or a character of
    //! a text in musical symbols that the font has not got (TextFragment::resolveFallback: the font alone). Guessed
    //! from what was read, against the table of the symbols each font has not got (leveengravingfonts.h): the
    //! symbols of the noteheads, accidentals, articulations and ornaments, fermatas, breaths, clefs, symbols,
    //! arpeggios, wavy chord lines and glissandos, trills and vibratos, and the <sym> of the texts drawn in the music font (dynamics,
    //! the texts of pedal and ottava lines). Not the symbols the layout adds (tuplet numbers, for one), which the
    //! engine still downloads when it opens the font. Item L3q3: also some the layout adds or changes: a drum's head,
    //! a scoop, a tapping's dot or plus, a time signature's, a trill's ornament, a dynamic's optical center, a tie's
    //! end on a tablature.
    bool fallbackMeasured = false;
    bool fallbackText = false;

    //! Item L2p: whether a chord symbol draws a symbol of its chord list's <font family="ScoreText">, which is the
    //! style's music text font (HarmonyLayout::render): the accidentals of its root and bass, the symbols its
    //! extension sets (ChordDescription::renderList) and the bass's own (renderListBass, the slash). Standard and
    //! Nashville chord symbols; the Nashville accidentals taken as the standard ones (they depend on the key).
    auto inMusicText = [](const ChordList* list, const String& name) {
        const ChordSymbol cs = list->symbol(name);
        return cs.isValid() && cs.fontIdx >= 0 && static_cast<size_t>(cs.fontIdx) < list->fonts.size()
               && list->fonts[cs.fontIdx].musicSymbolText;
    };
    auto setsMusicText = [&inMusicText](const ChordList* list, const std::vector<RenderActionPtr>& actions) {
        for (const RenderActionPtr& action : actions) {
            if (action->actionType() == RenderAction::RenderActionType::SET
                && inMusicText(list, std::static_pointer_cast<RenderActionSet>(action)->text())) {
                return true;
            }
        }
        return false;
    };
    //! HarmonyLayout::renderActionAcc: the accidental's token, or else its symbol
    auto accidentalInMusicText = [&](const ChordList* list, int tpc, NoteSpellingType spelling) {
        if (!tpcIsValid(tpc)) {
            return false;
        }
        String name;
        String accidental;
        tpc2name(tpc, spelling, NoteCaseType::AUTO, name, accidental);
        if (accidental.isEmpty()) {
            return false;
        }
        const ChordToken token = list->token(accidental, ChordTokenClass::ACCIDENTAL);
        return token.isValid() ? setsMusicText(list, token.renderList) : inMusicText(list, accidental);
    };

    for (Score* score : read ? master->scoreList() : std::list<Score*>()) {
        const MStyle& style = score->style();
        const std::string musicFontName = muse::strings::toLower(style.styleSt(Sid::musicalSymbolFont).toStdString());
        auto musicFont = s_musicFonts.find(musicFontName);
        if (musicFont != s_musicFonts.end()) {
            addPath(musicFont->second);
            addPath(io::dirpath(musicFont->second).toStdString() + "/metadata.json");
        } else {
            //! EngravingFontsProvider::fontByName: a font it has not got is the fallback font
            fallbackMeasured = true;
        }

        //! Item L2o: a symbol the score's music font has not got, measured or drawn
        auto checkSym = [&](SymId id) {
            if (id != SymId::noSym && s_engravingFonts->lacks(musicFontName, id)) {
                fallbackMeasured = true;
            }
        };
        //! Item L3q3: a symbol the layout measures even when it is none (SymId::noSym, which no music font but the
        //! fallback one "has", EngravingFont::useFallbackFont): a trill's ornament made by the MusicXML import, a dynamic
        //! of no standard type, a note on a tablature (its cachedNoteheadSym)
        auto checkAnySym = [&](SymId id) {
            if (s_engravingFonts->lacks(musicFontName, id)) {
                fallbackMeasured = true;
            }
        };
        //! Item L3q3: a tie's end on a tablature, where the layout asks the note's head (none there) for its optical
        //! center (SlurTieLayout::layoutTieFor and computeDefaultStartOrEndPoint, noteOpticalCenterForTie): unless the
        //! tie is not laid out (tieSegmentShouldBeSkipped) or goes inside a fret mark it shows (calculateIsInside)
        auto checkTabTie = [&](const Tie* tie) {
            const Note* start = tie->startNote();
            if (!start || !tie->staff() || style.styleV(Sid::tabShowTiedFret).value<ShowTiedFret>() == ShowTiedFret::NONE
                || start->isContinuationOfBend()) {
                return;
            }
            const StaffType* st = tie->staff()->staffType(start->tick());
            if (!st || !st->isTabStaff()) {
                return;
            }
            bool inside = false;
            if (tie->tiePlacement() != TiePlacement::AUTO) {
                inside = tie->tiePlacement() == TiePlacement::INSIDE;
            } else {
                const Chord* startChord = start->chord();
                const Chord* endChord = tie->endNote() ? tie->endNote()->chord() : nullptr;
                const bool startSingle = startChord && startChord->notes().size() <= 1;
                const bool endSingle = endChord && endChord->notes().size() <= 1;
                const bool single = startChord && endChord ? startSingle && endSingle : startSingle || endSingle;
                inside = style.styleV(single ? Sid::tiePlacementSingleNote : Sid::tiePlacementChord).value<TiePlacement>()
                         == TiePlacement::INSIDE;
            }
            for (const Note* note : std::initializer_list<const Note*> { start, tie->endNote() }) {
                if (note && note->headGroup() != NoteHeadGroup::HEAD_SLASH && (!inside || note->shouldHideFret())
                    && note->staffType() && note->staffType()->isTabStaff()) {
                    checkAnySym(SymId::noSym);
                }
            }
        };
        //! An articulation's or a fermata's symbol, and the one for the other side of the staff, which the layout
        //! may put in its place (Articulation::setUp, the fermata's placement)
        auto checkPlacedSym = [&](SymId id) {
            checkSym(id);
            static const std::pair<const char*, const char*> SIDES[] = { { "Above", "Below" }, { "Below", "Above" } };
            std::string name(SymNames::nameForSymId(id).ascii());
            for (const auto& [from, to] : SIDES) {
                const size_t at = name.rfind(from);
                if (at != std::string::npos) {
                    checkSym(SymNames::symIdByName(String::fromStdString(name.replace(at, 5, to))));
                    break;
                }
            }
        };
        //! The <sym> of a text drawn in this music font (TextFragment::font, hasSymbolScale)
        auto checkTextSyms = [&](const String& xmlText, const std::string& fontName) {
            const std::string utf8 = xmlText.toStdString();
            for (size_t at = utf8.find("<sym>"); at != std::string::npos; at = utf8.find("<sym>", at + 1)) {
                const size_t from = at + 5;
                const size_t to = utf8.find("</sym>", from);
                if (to == std::string::npos) {
                    break;
                }
                const SymId id = SymNames::symIdByName(String::fromStdString(utf8.substr(from, to - from)));
                if (id != SymId::noSym && s_engravingFonts->lacks(fontName, id)) {
                    fallbackText = true;
                }
            }
            //! Item L3q4: and its characters in ScoreText, up to the next face
            for (size_t at = utf8.find("<font face=\"ScoreText\""); at != std::string::npos && !fallbackText;
                 at = utf8.find("<font face=\"ScoreText\"", at + 1)) {
                const size_t from = utf8.find('>', at);
                const size_t to = from == std::string::npos ? from : utf8.find("<font face=", from);
                std::string chars;
                bool tag = false;
                for (size_t k = from == std::string::npos ? utf8.size() : from + 1; k < std::min(to, utf8.size()); ++k) {
                    if (utf8[k] == '<' || utf8[k] == '>') {
                        tag = utf8[k] == '<';
                    } else if (!tag) {
                        chars += utf8[k];
                    }
                }
                fallbackText = scoreTextLacks(String::fromStdString(chars).toStdU32String(), fontName);
            }
        };
        //! Dynamics in their own font, when the style says so (TextFragment::font)
        const std::string dynamicsFontName = style.styleB(Sid::dynamicsOverrideFont)
                                             ? muse::strings::toLower(style.styleSt(Sid::dynamicsFont).toStdString())
                                             : musicFontName;
        //! A glissando's symbols (L2o) and, item L2r, its text's font, which TDraw measures when it shows the text
        auto checkGlissando = [&](const Spanner* spanner) {
            const Glissando* glissando = toGlissando(spanner);
            if (glissando->glissandoType() == GlissandoType::WAVY) {
                checkSym(SymId::wiggleGlissando);
            }
            if (glissando->showText()) {
                add(glissando->fontFace(), glissando->fontStyle() & FontStyle::Bold, glissando->fontStyle() & FontStyle::Italic,
                    Font::Type::Text);
            }
        };

        for (const Staff* staff : score->staves()) {
            addTablature(staff->staffType(Fraction(0, 1)));
        }
        //! Item L10i13: the icon font (MusescoreIcon, 81 KB with Brotli), which the layout opens for the icons at a
        //! system's end (item L10i11, LeveConfiguration::canLayoutIcons): a system lock's (layoutSystemLockIndicators),
        //! and the staff visibility indicator of a system that hides a staff or has a system's own setting
        //! (SystemLayout::hideEmptyStaves, computeHideMode). Guessed, with more than one staff: a measure's own setting
        //! for a staff (always an indicator), or a staff that may hide (its own "hide when empty", its part's, or the
        //! style's "hide empty staves") with an empty measure (Measure::isEmpty), since a staff hides only when it is
        //! empty in a whole system.
        bool icons = !score->systemLocks()->allLocks().empty();
        const staff_idx_t nstaves = score->nstaves();
        if (!icons && nstaves > 1) {
            const bool global = style.styleB(Sid::hideEmptyStaves);
            std::vector<bool> mayHide(nstaves, false);
            for (staff_idx_t i = 0; i < nstaves; ++i) {
                const Staff* staff = score->staff(i);
                const AutoOnOff part = staff->part() ? staff->part()->hideWhenEmpty() : AutoOnOff::AUTO;
                mayHide[i] = staff->show() && staff->hideWhenEmpty() != AutoOnOff::OFF
                             && (staff->hideWhenEmpty() == AutoOnOff::ON || part == AutoOnOff::ON
                                 || (part == AutoOnOff::AUTO && global));
            }
            for (const Measure* m = score->firstMeasure(); m && !icons; m = m->nextMeasure()) {
                for (staff_idx_t i = 0; i < nstaves && !icons; ++i) {
                    icons = m->hideStaffIfEmpty(i) != AutoOnOff::AUTO || (mayHide[i] && m->isEmpty(i));
                }
            }
        }
        //! Item L10m3: its copy cut to the icons the canvas shows (fonts/musescoreicon/cut, tools/leve/text-subsets.mjs,
        //! 5 KB with Brotli), unless the engine has read the whole font already (a palette's icons)
        auto addIcons = [&addPath]() {
            addPath(s_fontProvider->fileFor(":/fonts/musescoreicon/MusescoreIcon.ttf", U""));
        };
        if (icons) {
            addIcons();
        }
        //! Item L10m: the canvas marks an irregular measure (View > Mark irregular measures) with a "+" or "-" in Edwin
        //! Bold, measured as it is drawn (TDraw::draw of a bar line)
        if (score->markIrregularMeasures()) {
            for (const Measure* m = score->firstMeasure(); m; m = m->nextMeasure()) {
                if (m->isIrregular()) {
                    addPath(":/fonts/edwin/Edwin-Bold.otf");
                    break;
                }
            }
        }
        std::set<const Tuplet*> tuplets;
        score->scanElements([&](EngravingItem* item) {
            if (item->isChordRest() || item->isNote()) {
                const ChordRest* chordRest = item->isNote() ? toNote(item)->chord() : toChordRest(item);
                for (const Tuplet* tuplet = chordRest ? chordRest->tuplet() : nullptr; tuplet; tuplet = tuplet->tuplet()) {
                    tuplets.insert(tuplet);
                }
            }
            //! Item L10i12: and for a sound flag the canvas shows without a selection (SoundFlag::shouldHide: one with a
            //! preset or a playing technique)
            //! Item L10m: and for a layout break, which the layout gives its icon (TLayout::layoutLayoutBreak) and the
            //! canvas shows (View > Show formatting)
            if (!icons && item->isLayoutBreak()) {
                icons = true;
                addIcons();
            }
            if (!icons && item->isStaffText() && toStaffText(item)->hasSoundFlag()) {
                const SoundFlag* flag = toStaffText(item)->soundFlag();
                if (score->showSoundFlags() && (!flag->soundPresets().empty() || !flag->playingTechnique().empty())) {
                    icons = true;
                    addIcons();
                }
            }
            if (item->isTextBase()) {
                const TextBase* text = toTextBase(item);
                addText(style, text->xmlText(), text->family(), text->fontStyle(), text->hasSymbolScale());
                if (text->hasSymbolScale()) {
                    checkTextSyms(text->xmlText(), text->isDynamic() ? dynamicsFontName : musicFontName);
                }
            } else if (item->isStaffTypeChange()) {
                addTablature(toStaffTypeChange(item)->staffType());
            }

            switch (item->type()) {
            case ElementType::NOTE: {
                //! Not on a tablature, which shows fret numbers (Note::noteHead, as ChordLayout asks it)
                Note* note = toNote(item);
                if (note->chord() && note->staff() && !note->staffType()->isTabStaff()) {
                    //! Item L3q3: the head the layout gives it first (this score is thrown away): a drum's from the
                    //! drumset (SegmentLayout::layoutChordDrumset), a dead note's cross, a harmonic's diamond
                    //! (TLayout::layoutNote)
                    const Instrument* instrument = note->part() ? note->part()->instrument(note->tick()) : nullptr;
                    const Drumset* drumset = instrument && instrument->useDrumset() ? instrument->drumset() : nullptr;
                    if (drumset && drumset->isValid(note->pitch()) && !note->fixed()) {
                        note->setHeadGroup(drumset->noteHead(note->pitch()));
                    }
                    if (note->deadNote()) {
                        note->setHeadGroup(NoteHeadGroup::HEAD_CROSS);
                    } else if (note->harmonic()) {
                        note->setHeadGroup(NoteHeadGroup::HEAD_DIAMOND);
                    }
                    checkSym(note->noteHead());
                }
                //! Item L3q3: its tie, on a tablature
                if (note->tieFor()) {
                    checkTabTie(note->tieFor());
                }
                //! A glissando from it, which an import may not have put in the score's spanners yet (MEI)
                for (const Spanner* spanner : note->spannerFor()) {
                    if (spanner->isGlissando()) {
                        checkGlissando(spanner);
                    } else if (spanner->isGuitarBend()) {
                        //! Item L3q3: a scoop's symbol (GuitarDiveLayout::layoutScoop) and the vibrato of a dip's
                        //! hold line (GuitarBendLayout)
                        const GuitarBend* bend = toGuitarBend(spanner);
                        if (bend->bendType() == GuitarBendType::SCOOP) {
                            checkSym(SymId::guitarVibratoBarScoop);
                        }
                        if (bend->dipVibratoType() == VibratoType::GUITAR_VIBRATO) {
                            checkSym(SymId::guitarVibratoStroke);
                        } else if (bend->dipVibratoType() == VibratoType::GUITAR_VIBRATO_WIDE) {
                            checkSym(SymId::guitarWideVibratoStroke);
                        }
                    }
                }
            } break;
            case ElementType::CHORDLINE:
                //! TLayout::layoutChordLine: a wavy fall, doit, plop or scoop is a symbol
                if (toChordLine(item)->isWavy()) {
                    checkSym(toChordLine(item)->waveSym());
                }
                break;
            case ElementType::ACCIDENTAL: {
                //! TLayout::layoutAccidental: the symbol, and its brackets
                const Accidental* accidental = toAccidental(item);
                checkSym(accidental->symId());
                switch (accidental->bracket()) {
                case AccidentalBracket::PARENTHESIS:
                    checkSym(SymId::accidentalParensLeft);
                    checkSym(SymId::accidentalParensRight);
                    break;
                case AccidentalBracket::BRACKET:
                    checkSym(SymId::accidentalBracketLeft);
                    checkSym(SymId::accidentalBracketRight);
                    break;
                case AccidentalBracket::BRACE:
                    checkSym(SymId::accidentalCombiningOpenCurlyBrace);
                    checkSym(SymId::accidentalCombiningCloseCurlyBrace);
                    break;
                case AccidentalBracket::NONE:
                    break;
                }
            } break;
            case ElementType::ARTICULATION:
            case ElementType::ORNAMENT:
                checkPlacedSym(toArticulation(item)->symId());
                break;
            case ElementType::TAPPING: {
                //! Item L3q3: a tapping's symbol is the style's (TappingLayout::layoutTapping): a dot for the left hand,
                //! a plus for the right
                const Tapping* tapping = toTapping(item);
                const bool tab = tapping->staffType() && tapping->staffType()->isTabStaff();
                if (tapping->hand() == TappingHand::LEFT) {
                    const LHTappingSymbol sym = style.styleV(tab ? Sid::lhTappingSymbolTab : Sid::lhTappingSymbolNormalStave)
                                                .value<LHTappingSymbol>();
                    if (sym == LHTappingSymbol::DOT && tapping->lhShowItems() != LHTappingShowItems::HALF_SLUR) {
                        checkSym(SymId::windClosedHole);
                    }
                } else if (tapping->hand() == TappingHand::RIGHT
                           && style.styleV(tab ? Sid::rhTappingSymbolTab : Sid::rhTappingSymbolNormalStave)
                           .value<RHTappingSymbol>() == RHTappingSymbol::PLUS) {
                    checkSym(SymId::pluckedLeftHandPizzicato);
                }
            } break;
            case ElementType::FRET_DIAGRAM: {
                //! Item L3q3: a fret diagram's fret number and fingering, in the style's fonts (TLayout::layoutFretDiagram)
                const FretDiagram* fret = toFretDiagram(item);
                if (fret->fretOffset() > 0) {
                    const Font font = fret->fretNumFont();
                    add(font.family().id(), font.bold(), font.italic(), Font::Type::Text, String::number(fret->fretOffset() + 1));
                }
                if (fret->showFingering()) {
                    for (int finger : fret->fingering()) {
                        if (finger != 0) {
                            const Font font = fret->fingeringFont();
                            add(font.family().id(), font.bold(), font.italic(), Font::Type::Text, u"12345");
                            break;
                        }
                    }
                }
            } break;
            case ElementType::DYNAMIC: {
                //! Item L3q3: a dynamic centered on its note takes the optical center of its type's symbol, in the
                //! score's music font (DynamicsLayout::doLayoutDynamic): none for a dynamic of no standard type
                const Dynamic* dynamic = toDynamic(item);
                const StaffType* st = dynamic->staffType();
                if (dynamic->segment() && dynamic->centerOnNotehead() && !dynamic->anchorToEndOfPrevious()
                    && !(st && st->isHiddenElementOnTab(Sid::dynamicsShowTabCommon, Sid::dynamicsShowTabSimple))) {
                    checkAnySym(TConv::symId(dynamic->dynamicType()));
                }
            } break;
            case ElementType::TIMESIG: {
                //! Item L3q3: a time signature's symbols (TLayout::layoutTimeSig, TDraw: its large parentheses), on a
                //! staff that shows it
                const TimeSig* ts = toTimeSig(item);
                const StaffType* st = ts->staff() ? ts->staff()->staffType(ts->tick()) : nullptr;
                if (st && !st->genTimesig()) {
                    break;
                }
                const TimeSigStyle tsStyle = ts->timeSigStyle();
                const bool large = tsStyle == TimeSigStyle::LARGE;
                const bool narrow = tsStyle == TimeSigStyle::NARROW;
                switch (ts->timeSigType()) {
                case TimeSigType::FOUR_FOUR:
                    checkSym(large ? SymId::timeSigCommonLarge : narrow ? SymId::timeSigCommonNarrow : SymId::timeSigCommon);
                    break;
                case TimeSigType::ALLA_BREVE:
                    checkSym(large ? SymId::timeSigCutCommonLarge : narrow ? SymId::timeSigCutCommonNarrow : SymId::timeSigCutCommon);
                    break;
                case TimeSigType::CUT_BACH:
                    checkSym(large ? SymId::timeSigCut2Large : narrow ? SymId::timeSigCut2Narrow : SymId::timeSigCut2);
                    break;
                case TimeSigType::CUT_TRIPLE:
                    checkSym(large ? SymId::timeSigCut3Large : narrow ? SymId::timeSigCut3Narrow : SymId::timeSigCut3);
                    break;
                default: {
                    const bool strings = !ts->numeratorString().isEmpty();
                    const String n = strings ? ts->numeratorString() : String::number(ts->sig().numerator());
                    const String d = strings ? ts->denominatorString()
                                     : ts->denominatorString().isEmpty() ? String::number(ts->sig().denominator()) : ts->denominatorString();
                    for (const String& s : { n, d }) {
                        for (SymId id : timeSigSymIdsFromString(s, tsStyle)) {
                            checkSym(id);
                        }
                    }
                    if (ts->largeParentheses()) {
                        checkSym(SymId::timeSigParensLeft);
                        checkSym(SymId::timeSigParensRight);
                    }
                } break;
                }
            } break;
            case ElementType::FERMATA:
                checkPlacedSym(toFermata(item)->symId());
                break;
            case ElementType::BREATH:
                checkSym(toBreath(item)->symId());
                break;
            case ElementType::CLEF:
                for (ClefType type : { toClef(item)->concertClef(), toClef(item)->transposingClef() }) {
                    if (type > ClefType::INVALID && type < ClefType::MAX) {
                        checkSym(ClefInfo::symId(type));
                    }
                }
                break;
            case ElementType::SYMBOL:
                checkSym(toSymbol(item)->sym());
                break;
            case ElementType::ARPEGGIO:
                //! TLayout::layoutArpeggio
                switch (toArpeggio(item)->arpeggioType()) {
                case ArpeggioType::UP:
                case ArpeggioType::DOWN:
                    checkSym(SymId::wiggleArpeggiatoUpArrow);
                    [[fallthrough]];
                case ArpeggioType::NORMAL:
                    checkSym(SymId::wiggleArpeggiatoUp);
                    break;
                case ArpeggioType::UP_STRAIGHT:
                    checkSym(SymId::arrowheadBlackUp);
                    break;
                case ArpeggioType::DOWN_STRAIGHT:
                    checkSym(SymId::arrowheadBlackDown);
                    break;
                case ArpeggioType::BRACKET:
                    break;
                }
                break;
            case ElementType::HARMONY: {
                //! Item L2p: a chord symbol drawing a symbol in the music text font
                Harmony* harmony = toHarmony(item);
                if (harmony->harmonyType() == HarmonyType::ROMAN) {
                    break;
                }
                const NoteSpellingType spelling = style.styleV(Sid::chordSymbolSpelling).value<NoteSpellingType>();
                for (HarmonyInfo* info : harmony->chords()) {
                    const ChordList* list = info->chordList();
                    if (!list) {
                        continue;
                    }
                    const ChordDescription* description = info->getDescription();
                    const bool bass = tpcIsValid(info->bassTpc());
                    if (accidentalInMusicText(list, info->rootTpc(), spelling) || accidentalInMusicText(list, info->bassTpc(), spelling)
                        || (description && (setsMusicText(list, description->renderList) || setsMusicText(list, description->renderListStacked)))
                        || (bass && setsMusicText(list, style.styleB(Sid::chordBassNoteStagger) ? list->renderListBassOffset : list->renderListBass))) {
                        add(style.styleSt(Sid::musicalTextFont), false, false, Font::Type::MusicSymbolText);
                        break;
                    }
                }
            } break;
            default:
                break;
            }
        });
        for (const auto& [tick, spanner] : score->spanner()) {
            //! Item L2o: the lines drawn with symbols (TDraw's glissando, TLayout::layoutTrillSegment and
            //! layoutVibratoSegment), and the texts of pedal and ottava lines, in the music font (hasSymbolScale)
            if (spanner->isGlissando()) {
                checkGlissando(spanner);
            } else if (spanner->isTrill()) {
                //! Item L3q3: its ornament, which the layout measures (TLayout::layoutTrillSegment, layoutOrnament):
                //! none when the MusicXML import made it, and its accidentals
                if (const Ornament* ornament = toTrill(spanner)->ornament()) {
                    checkAnySym(ornament->symId());
                    for (const Accidental* accidental : ornament->accidentalsAboveAndBelow()) {
                        if (accidental) {
                            checkSym(accidental->symId());
                        }
                    }
                }
                switch (toTrill(spanner)->trillType()) {
                case TrillType::TRILL_LINE:
                    checkSym(SymId::ornamentTrill);
                    [[fallthrough]];
                case TrillType::PRALLPRALL_LINE:
                    checkSym(SymId::wiggleTrill);
                    break;
                case TrillType::UPPRALL_LINE:
                case TrillType::DOWNPRALL_LINE:
                    checkSym(toTrill(spanner)->trillType() == TrillType::UPPRALL_LINE ? SymId::ornamentBottomLeftConcaveStroke
                             : SymId::ornamentLeftVerticalStroke);
                    checkSym(SymId::ornamentZigZagLineNoRightEnd);
                    checkSym(SymId::ornamentZigZagLineWithRightEnd);
                    break;
                }
            } else if (spanner->isVibrato()) {
                switch (toVibrato(spanner)->vibratoType()) {
                case VibratoType::GUITAR_VIBRATO:
                    checkSym(SymId::guitarVibratoStroke);
                    break;
                case VibratoType::GUITAR_VIBRATO_WIDE:
                    checkSym(SymId::guitarWideVibratoStroke);
                    break;
                case VibratoType::VIBRATO_SAWTOOTH:
                    checkSym(SymId::wiggleSawtooth);
                    break;
                case VibratoType::VIBRATO_SAWTOOTH_WIDE:
                    checkSym(SymId::wiggleSawtoothWide);
                    break;
                default:
                    break;
                }
            }
            if (!spanner->isTextLineBase()) {
                continue;
            }
            const TextLineBase* line = toTextLineBase(spanner);
            //! Item L2p: these lines' texts are at the symbol scale, in the music font (TextBase::hasSymbolScale), not
            //! in the music text font
            const bool symbolScale = spanner->isPedal() || spanner->isOttava();
            if (symbolScale) {
                for (const String& text : { line->beginText(), line->continueText(), line->endText() }) {
                    checkTextSyms(text, musicFontName);
                }
            }
            //! Item L2r: each segment lays out its texts even when empty (TLayout::layoutTextLineBaseSegment), and so measures
            //! their fonts: a hairpin's, Edwin Italic in the default style
            for (const auto& [family, fontStyle] : { std::pair { line->beginFontFamily(), line->beginFontStyle() },
                                                     std::pair { line->continueFontFamily(), line->continueFontStyle() },
                                                     std::pair { line->endFontFamily(), line->endFontStyle() } }) {
                add(family, fontStyle & FontStyle::Bold, fontStyle & FontStyle::Italic, Font::Type::Text);
            }
            if (!line->beginText().isEmpty()) {
                addText(style, line->beginText(), line->beginFontFamily(), line->beginFontStyle(), symbolScale);
            }
            if (!line->continueText().isEmpty()) {
                addText(style, line->continueText(), line->continueFontFamily(), line->continueFontStyle(), symbolScale);
            }
            if (!line->endText().isEmpty()) {
                addText(style, line->endText(), line->endFontFamily(), line->endFontStyle(), symbolScale);
            }
        }
        //! Item L2q: the measure numbers (Edwin Italic) and the page numbers (Edwin Bold) only when the layout will
        //! show them; before, in 525 and 524 of 527 files, most with one system and one page.
        bool measureNumber = false;
        bool secondPage = false;
        layoutGuess(score, measureNumber, secondPage);
        if (measureNumber) {
            addTextStyle(style, TextStyleType::MEASURE_NUMBER);
        }
        //! The tuplets' numbers, which the layout makes (TupletLayout::createNumber)
        std::set<std::pair<String, int> > tupletFonts;
        for (const Tuplet* tuplet : tuplets) {
            if (tuplet->score() != score || tuplet->numberType() == TupletNumberType::NO_TEXT) {
                continue;
            }
            //! Its font properties are the number's (Tuplet::propertyDelegate), or the style's before it exists
            const Text* text = tuplet->number();
            const String family = text ? text->family() : tuplet->propertyDefault(Pid::FONT_FACE).value<String>();
            const int fontStyle = text ? int(text->fontStyle()) : tuplet->propertyDefault(Pid::FONT_STYLE).toInt();
            String number = String::number(tuplet->ratio().numerator());
            if (tuplet->numberType() != TupletNumberType::SHOW_NUMBER) {
                number += u":" + String::number(tuplet->ratio().denominator());
            }
            if (style.styleB(Sid::tupletUseSymbols)) {
                String symbols;
                for (size_t i = 0; i < number.size(); ++i) {
                    symbols += u"<sym>tuplet" + (number.at(i) == u':' ? String(u"Colon") : String(number.at(i))) + u"</sym>";
                }
                number = symbols;
            } else if (!tupletFonts.insert({ family, fontStyle }).second) {
                continue;
            }
            addText(style, number, family, FontStyle(fontStyle), false);
        }
        for (const Part* part : score->parts()) {
            if (!part->longName().isEmpty()) {
                addTextStyle(style, TextStyleType::INSTRUMENT_LONG);
                break;
            }
        }
        auto anyText = [&style](std::initializer_list<Sid> sids) {
            for (Sid sid : sids) {
                if (!style.styleSt(sid).isEmpty()) {
                    return true;
                }
            }
            return false;
        };
        if (style.styleB(Sid::showHeader)
            && anyText({ Sid::evenHeaderL, Sid::evenHeaderC, Sid::evenHeaderR, Sid::oddHeaderL, Sid::oddHeaderC, Sid::oddHeaderR })) {
            addTextStyle(style, TextStyleType::HEADER);
        }
        if (style.styleB(Sid::showFooter)
            && anyText({ Sid::evenFooterL, Sid::evenFooterC, Sid::evenFooterR, Sid::oddFooterL, Sid::oddFooterC, Sid::oddFooterR })) {
            addTextStyle(style, TextStyleType::FOOTER);
        }
        //! The page number ($p, $P, $n, $N) and the copyright ($c, $C, $:copyright:) in them have their own
        //! fonts (HeaderFooterLayout::formatForMacro).
        if (style.styleB(Sid::showHeader) || style.styleB(Sid::showFooter)) {
            bool pageNumber = false;
            bool copyright = false;
            for (Sid sid : { Sid::evenHeaderL, Sid::evenHeaderC, Sid::evenHeaderR, Sid::oddHeaderL, Sid::oddHeaderC, Sid::oddHeaderR,
                             Sid::evenFooterL, Sid::evenFooterC, Sid::evenFooterR, Sid::oddFooterL, Sid::oddFooterC, Sid::oddFooterR }) {
                const String text = style.styleSt(sid);
                const bool header = sid == Sid::evenHeaderL || sid == Sid::evenHeaderC || sid == Sid::evenHeaderR || sid == Sid::oddHeaderL
                                    || sid == Sid::oddHeaderC || sid == Sid::oddHeaderR;
                //! Item L2q: a number on the pages past the first (HeaderFooterLayout::replaceTextMacros)
                pageNumber = pageNumber || (secondPage && style.styleB(header ? Sid::showHeader : Sid::showFooter) && (text.contains(u"$p") || text.contains(u"$P") || text.contains(u"$n")
                                                           || text.contains(u"$N")));
                copyright = copyright || text.toLower().contains(u"$c") || text.contains(u"$:copyright:");
            }
            //! ... and on the first, the header or footer it shows (layoutHeaderFooter): $P and $n always, $N with more pages
            const bool odd = (1 + score->pageNumberOffset()) & 1;
            auto firstPage = [&](Sid show, Sid onFirst, Sid oddEven, std::initializer_list<Sid> odds, std::initializer_list<Sid> evens) {
                if (!style.styleB(show) || !style.styleB(onFirst)) {
                    return;
                }
                for (Sid sid : (odd || !style.styleB(oddEven)) ? odds : evens) {
                    const String text = style.styleSt(sid);
                    pageNumber = pageNumber || text.contains(u"$P") || text.contains(u"$n") || (secondPage && text.contains(u"$N"));
                }
            };
            firstPage(Sid::showHeader, Sid::headerFirstPage, Sid::headerOddEven, { Sid::oddHeaderL, Sid::oddHeaderC, Sid::oddHeaderR },
                      { Sid::evenHeaderL, Sid::evenHeaderC, Sid::evenHeaderR });
            firstPage(Sid::showFooter, Sid::footerFirstPage, Sid::footerOddEven, { Sid::oddFooterL, Sid::oddFooterC, Sid::oddFooterR },
                      { Sid::evenFooterL, Sid::evenFooterC, Sid::evenFooterR });
            if (pageNumber) {
                addTextStyle(style, TextStyleType::PAGE_NUMBER);
            }
            if (copyright) {
                addTextStyle(style, TextStyleType::COPYRIGHT);
            }
        }
    }
    if (fallbackMeasured || fallbackText) {
        const std::string& bravura = s_musicFonts["bravura"];
        addPath(bravura);
        if (fallbackMeasured) {
            addPath(io::dirpath(bravura).toStdString() + "/metadata.json");
        }
    }
    if (fallbackSymbolText) {
        add(u"Bravura Text", false, false, Font::Type::MusicSymbolText);
    }
    //! Item L2t: a font with a text its cut copy does not cover comes whole, without the copy, which the engine then
    //! never reads (LeveFontProvider::openFile).
    for (const std::string& whole : s_fontProvider->wholeWanted()) {
        const std::string copy = leve::LeveFontProvider::cutCopy(whole);
        if (!copy.empty()) {
            files.erase(underRes(copy));
            addPath(whole);
        }
    }
    leve::PosixFileSystem::setReadGate(nullptr);
    for (const std::string& file : s_engravingFonts->stopProbe()) {
        s_wantedMissed.insert(underRes(file));
    }

    std::string json = "[";
    for (const std::string& file : files) {
        json += (json.size() > 1 ? ", \"" : "\"") + file + "\"";
    }
    json += "]";
    char* out = static_cast<char*>(std::malloc(json.size() + 1));
    std::memcpy(out, json.c_str(), json.size() + 1);
    return out;
}

//! Item L3q2: the data files the last leve_wanted_files did not read because the page had not got them (its
//! Module.leveResReady said so), as a JSON array of paths under /res: when there is any, the guess was made without
//! them, and the page downloads them and asks again. The caller frees the result with leve_free.
char* leve_wanted_missed()
{
    std::string json = "[";
    for (const std::string& file : s_wantedMissed) {
        json += (json.size() > 1 ? ", \"" : "\"") + file + "\"";
    }
    json += "]";
    return copyText(json);
}

//! The pages of the notation shown (the score's, or a part's: leve_view), or of the notation chosen for File > Export
//! (leve_export_notation).
int leve_page_count()
{
    const Score* score = drawnScore();
    return score ? static_cast<int>(score->npages()) : 0;
}

//! Item L10m5: the size of page `page` of the notation shown, as JSON [width, height] in the units of leve_page_json
//! (its "a_viewport", Paint::paintScore's viewport, without drawing it: the one page of a continuous view of a long
//! score has hundreds of KB of draw commands). Null without that page. Freed with leve_free.
char* leve_page_size(int page)
{
    const Score* score = drawnScore();
    if (!score || page < 0 || page >= static_cast<int>(score->npages())) {
        return nullptr;
    }
    const SizeF size = score->pages().at(static_cast<size_t>(page))->ldata()->bbox().size() / mu::engraving::DPI;
    return copyText("[" + std::to_string(std::lrint(size.width() * DrawData::CANVAS_DPI)) + ", "
                    + std::to_string(std::lrint(size.height() * DrawData::CANVAS_DPI)) + "]");
}

//! Item L2f: tells the font provider each text a page draws and its font (LeveFontProvider::textDrawn), so that a
//! text the copy of a font cut to the Latin, Greek and Cyrillic scripts does not cover is drawn with the whole font.
static void textsDrawn(const DrawData& data, const DrawData::Item& item)
{
    for (const DrawData::Data& d : item.datas) {
        auto state = data.states.find(d.state);
        if (state == data.states.end()) {
            continue;
        }
        for (const DrawText& t : d.texts) {
            s_fontProvider->textDrawn(state->second.font, t.text);
        }
    }
    for (const DrawData::Item& child : item.chilren) {
        textsDrawn(data, child);
    }
}

//! Item L2d: the pieces of each text a page draws with another font than its own, or as the .notdef glyph (Qt's font
//! merging, LeveFontProvider::textRuns), or of more than one script (item L2u2), bidi level or with an emoji sequence
//! (item L2u3), in the order DrawDataJson writes the texts: each item's datas but the empty ones, each data's texts,
//! then its children.
static void textRunsOf(const DrawData& data, const DrawData::Item& item, std::vector<std::vector<leve::LeveFontProvider::TextRun> >& out)
{
    for (const DrawData::Data& d : item.datas) {
        if (d.empty()) {
            continue;
        }
        auto state = data.states.find(d.state);
        for (const DrawText& t : d.texts) {
            out.push_back(state == data.states.end() ? std::vector<leve::LeveFontProvider::TextRun>()
                          : s_fontProvider->textRuns(state->second.font, t.text));
        }
    }
    for (const DrawData::Item& child : item.chilren) {
        textRunsOf(data, child, out);
    }
}

//! Puts each text's pieces (textRunsOf) in its object as "runs": [[start, length, file], ...], UTF-16 units of the text
//! drawn with the font file (its own font when ""), and a fourth 1 for a piece drawn as the .notdef glyph. Item L2u3: and
//! a fifth 1 (the fourth then 0 or 1) for a piece shaped right to left; the pieces in the order they are drawn. Item
//! L2k5: and a sixth (the fourth and fifth then 0 or 1), 1 for a piece the engine measured as Segoe UI's glyphs (drawn
//! in another font at their advances) plus 2 for a piece of the same run of the text's own font as the piece before.
static JsonObject withTextRuns(JsonObject item, const DrawData::Item& drawn,
                               const std::vector<std::vector<leve::LeveFontProvider::TextRun> >& runs, size_t& at)
{
    JsonArray datas = item.value("datas").toArray();
    size_t index = 0;
    for (const DrawData::Data& d : drawn.datas) {
        if (d.empty()) {
            continue;
        }
        if (!d.texts.empty()) {
            JsonObject data = datas.at(index).toObject();
            JsonArray texts = data.value("texts").toArray();
            bool changed = false;
            for (size_t t = 0; t < d.texts.size(); ++t, ++at) {
                if (runs[at].empty()) {
                    continue;
                }
                JsonArray list;
                for (const leve::LeveFontProvider::TextRun& run : runs[at]) {
                    JsonArray piece;
                    piece.append(JsonValue(static_cast<int>(run.start)));
                    piece.append(JsonValue(static_cast<int>(run.length)));
                    piece.append(JsonValue(run.file));
                    const int segoe = (run.segoe ? 1 : 0) | (run.joined ? 2 : 0);
                    if (run.notdef || run.rtl || segoe) {
                        piece.append(JsonValue(run.notdef ? 1 : 0));
                    }
                    if (run.rtl || segoe) {
                        piece.append(JsonValue(run.rtl ? 1 : 0));
                    }
                    if (segoe) {
                        piece.append(JsonValue(segoe));
                    }
                    list.append(piece);
                }
                JsonObject text = texts.at(t).toObject();
                text.set("runs", list);
                texts.set(t, text);
                changed = true;
            }
            if (changed) {
                data.set("texts", texts);
                datas.set(index, data);
            }
        }
        ++index;
    }
    item.set("datas", datas);
    JsonArray children = item.value("children").toArray();
    for (size_t c = 0; c < drawn.chilren.size(); ++c) {
        children.set(c, withTextRuns(children.at(c).toObject(), drawn.chilren[c], runs, at));
    }
    item.set("children", children);
    return item;
}

//! Item L2d: a page's JSON with the pieces of its texts that another font draws (textRunsOf); the same JSON, untouched,
//! when there are none.
static ByteArray withTextRuns(const ByteArray& json, const DrawData& data)
{
    std::vector<std::vector<leve::LeveFontProvider::TextRun> > runs;
    textRunsOf(data, data.item, runs);
    if (std::all_of(runs.begin(), runs.end(), [](const auto& r) { return r.empty(); })) {
        return json;
    }
    JsonObject root = JsonDocument::fromJson(json).rootObject();
    size_t at = 0;
    root.set("item", withTextRuns(root.value("item").toObject(), data.item, runs, at));
    return JsonDocument(root).toJson(JsonDocument::Format::Compact);
}

//! One page's draw commands as JSON (UTF-8). The caller frees the result with leve_free. Item L9b: `canvas` 1 for the
//! page's canvas, which draws the page as if nothing were selected: the selection is drawn over it apart
//! (leve_selection_page_json), and a page the layouts did not lay out keeps its drawing whatever is selected after.
//! Painted with a selection, its elements come after the others of the same stacking (elementLessThan), as in an
//! export (0, the desktop's: a page exported is painted with the selection there is). Item L10m5: with `region` (x, y,
//! width, height on the page, in its units), only the page's elements in it (Page::items, as the desktop's view paints
//! the part of the canvas in view: ScorePaintOptions::frameRect), each painted as when the page is painted whole.
static char* pageJsonOf(int page, int canvas, const RectF* region)
{
    if (!s_score || page < 0 || page >= leve_page_count()) {
        return nullptr;
    }
    Score* score = drawnScore();

    std::shared_ptr<rendering::IScoreRenderer> renderer
        = modularity::globalIoc()->resolve<rendering::IScoreRenderer>(MODULE);

    //! (the flag alone, put back after: setSelected also selects what an element holds, and lays some out; of the
    //! elements Paint::paintScore sorts, the page's in its rectangle, the invisible ones too, which it sorts with them)
    std::vector<EngravingItem*> selected;
    if (canvas) {
        Page* drawn = score->pages().at(static_cast<size_t>(page));
        for (EngravingItem* item : drawn->items(drawn->ldata()->bbox())) {
            if (item->selected()) {
                selected.push_back(item);
                item->setFlag(ElementFlag::SELECTED, false);
            }
        }
    }
    //! Item L10m5: the elements out of the region are skipped as Paint::paintItem skips one (isSkipDraw), and put back
    //! after. Not by the frameRect itself: Paint::paintItems sorts the elements it paints with std::sort, which is not
    //! stable, and sorted alone those of a region could come in another order than in the whole page among those of the
    //! same stacking (elementLessThan): here the page sorts them all, so the region's are in the whole page's order.
    std::vector<EngravingItem*> skipped;
    if (region) {
        Page* drawn = score->pages().at(static_cast<size_t>(page));
        const double toEngine = mu::engraving::DPI / DrawData::CANVAS_DPI;
        const RectF frame(region->x() * toEngine, region->y() * toEngine, region->width() * toEngine, region->height() * toEngine);
        std::unordered_set<const EngravingItem*> inside;
        if (frame.isValid()) {
            for (const EngravingItem* item : drawn->items(frame)) {
                inside.insert(item);
            }
        }
        for (EngravingItem* item : drawn->items(drawn->ldata()->bbox())) {
            if (!inside.count(item) && !item->ldata()->isSkipDraw()) {
                item->mutldata()->setIsSkipDraw(true);
                skipped.push_back(item);
            }
        }
    }
    std::shared_ptr<BufferedPaintProvider> provider = std::make_shared<BufferedPaintProvider>();
    {
        Painter painter(provider, "leve");

        rendering::IScoreRenderer::ScorePaintOptions opt;
        opt.fromPage = page;
        opt.toPage = page;
        opt.deviceDpi = DrawData::CANVAS_DPI;
        opt.printPageBackground = false;
        opt.isSetViewport = true;
        opt.isMultiPage = false;
        opt.isPrinting = true;
        //! Item L9r15: the canvas has the warning colors of the desktop's (notes outside of the range, guitar bends;
        //! Preferences > Note input); an export has none. Item L10m: and what the desktop's screen shows of the score
        //! by View > Show (patch 0053: the invisible elements, the formatting, the frames, the irregular measures)
        opt.showWarnings = canvas != 0;
        //! Item L10m: View > Show page margins, as NotationPainting::paintPageSheet draws them under the page's
        //! elements in the page view (isPaintPageBorder): the margins' rectangle in scoreGreyColor, 0.07 mm wide, and
        //! the line at the right of an even page's (the page's own border and background are the page's)
        if (canvas && score->showPageborders()
            && (score->layoutMode() == LayoutMode::PAGE || score->layoutMode() == LayoutMode::FLOAT)) {
            opt.onPaintPageSheet = [](Painter* p, const Page* sheet, const RectF&) {
                const double strokeWidth = 0.07 * DPMM;
                const RectF content = sheet->ldata()->bbox().adjusted(sheet->lm(), sheet->tm(), -sheet->rm(), -sheet->bm());
                p->setBrush(BrushStyle::NoBrush);
                p->setPen(Pen(sheet->configuration()->scoreGreyColor(), strokeWidth));
                p->drawRect(content);
                if (!sheet->isOdd()) {
                    p->drawLine(content.right(), 0.0, content.right(), content.bottom());
                }
            };
        }

        renderer->paintScore(&painter, score, opt);
    }
    for (EngravingItem* item : selected) {
        item->setFlag(ElementFlag::SELECTED, true);
    }
    for (EngravingItem* item : skipped) {
        item->mutldata()->setIsSkipDraw(false);
    }

    textsDrawn(*provider->drawData(), provider->drawData()->item);
    ByteArray json = withTextRuns(DrawDataJson::toJson(provider->drawData(), false), *provider->drawData());
    char* out = static_cast<char*>(std::malloc(json.size() + 1));
    std::memcpy(out, json.constData(), json.size());
    out[json.size()] = 0;
    return out;
}

char* leve_page_json(int page, int canvas)
{
    return pageJsonOf(page, canvas, nullptr);
}

//! Item L10m5: the part of page `page` at (x, y), `width` by `height` in the units of leve_page_json, drawn for the
//! page's canvas (leve_page_json's `canvas`): the elements in it, as the whole page draws them, in its form ("a_viewport"
//! the whole page's). The page asks for only what is near the view of a page of hundreds of KB of draw commands (the one
//! page of a continuous view of a long score), as the desktop's view paints only what it shows. Freed with leve_free.
//! Item L10n: `canvas` as leve_page_json's: 0 draws the part as the desktop's Navigator paints the score (its view is
//! read-only, so NotationPainting::paintView paints as printing: no invisible elements, no selection colors).
char* leve_page_region_json(int page, double x, double y, double width, double height, int canvas)
{
    const RectF region(x, y, width, height);
    return pageJsonOf(page, canvas, &region);
}

//! std::sort as the Microsoft STL has it (item L6l3), the one the desktop app on Windows sorts with: introsort with
//! Tukey's ninther, its own partition and insertion sort below 33 elements (stl/inc/algorithm: _Sort_unchecked).
//! std::sort is not stable, and libc++'s leaves the elements the comparison finds equal in another order: SvgWriter's
//! sort of the page's elements by elementLessThan writes those of the same stacking in this order.
extern "C++" {
namespace msvc {
template<class T, class Pred>
static void insertionSort(T* first, T* last, Pred pred)
{
    if (first == last) {
        return;
    }
    for (T* mid = first; ++mid != last;) {
        T* hole = mid;
        T val = std::move(*mid);
        if (pred(val, *first)) {
            std::move_backward(first, mid, ++hole);
            *first = std::move(val);
        } else {
            for (T* prev = hole; pred(val, *--prev); hole = prev) {
                *hole = std::move(*prev);
            }
            *hole = std::move(val);
        }
    }
}

template<class T, class Pred>
static void med3(T* first, T* mid, T* last, Pred pred)
{
    if (pred(*mid, *first)) {
        std::swap(*mid, *first);
    }
    if (pred(*last, *mid)) {
        std::swap(*last, *mid);
        if (pred(*mid, *first)) {
            std::swap(*mid, *first);
        }
    }
}

template<class T, class Pred>
static void guessMedian(T* first, T* mid, T* last, Pred pred)
{
    const ptrdiff_t count = last - first;
    if (40 < count) {
        const ptrdiff_t step = (count + 1) >> 3;
        const ptrdiff_t twoStep = step << 1;
        med3(first, first + step, first + twoStep, pred);
        med3(mid - step, mid, mid + step, pred);
        med3(last - twoStep, last - step, last, pred);
        med3(first + step, mid, last - step, pred);
    } else {
        med3(first, mid, last, pred);
    }
}

template<class T, class Pred>
static std::pair<T*, T*> partitionByMedianGuess(T* first, T* last, Pred pred)
{
    T* mid = first + ((last - first) >> 1);
    guessMedian(first, mid, last - 1, pred);
    T* pfirst = mid;
    T* plast = pfirst + 1;
    while (first < pfirst && !pred(*(pfirst - 1), *pfirst) && !pred(*pfirst, *(pfirst - 1))) {
        --pfirst;
    }
    while (plast < last && !pred(*plast, *pfirst) && !pred(*pfirst, *plast)) {
        ++plast;
    }
    T* gfirst = plast;
    T* glast = pfirst;
    for (;;) {
        for (; gfirst < last; ++gfirst) {
            if (pred(*pfirst, *gfirst)) {
                continue;
            } else if (pred(*gfirst, *pfirst)) {
                break;
            } else if (plast != gfirst) {
                std::swap(*plast, *gfirst);
                ++plast;
            } else {
                ++plast;
            }
        }
        for (; first < glast; --glast) {
            T* glastPrev = glast - 1;
            if (pred(*glastPrev, *pfirst)) {
                continue;
            } else if (pred(*pfirst, *glastPrev)) {
                break;
            } else if (--pfirst != glastPrev) {
                std::swap(*pfirst, *glastPrev);
            }
        }
        if (glast == first && gfirst == last) {
            return { pfirst, plast };
        }
        if (glast == first) {
            if (plast != gfirst) {
                std::swap(*pfirst, *plast);
            }
            ++plast;
            std::swap(*pfirst, *gfirst);
            ++pfirst;
            ++gfirst;
        } else if (gfirst == last) {
            if (--glast != --pfirst) {
                std::swap(*glast, *pfirst);
            }
            std::swap(*pfirst, *--plast);
        } else {
            std::swap(*gfirst, *--glast);
            ++gfirst;
        }
    }
}

template<class T, class Pred>
static void pushHeapByIndex(T* first, ptrdiff_t hole, ptrdiff_t top, T&& val, Pred pred)
{
    for (ptrdiff_t idx = (hole - 1) >> 1; top < hole && pred(*(first + idx), val); idx = (hole - 1) >> 1) {
        *(first + hole) = std::move(*(first + idx));
        hole = idx;
    }
    *(first + hole) = std::move(val);
}

template<class T, class Pred>
static void popHeapHoleByIndex(T* first, ptrdiff_t hole, ptrdiff_t bottom, T&& val, Pred pred)
{
    const ptrdiff_t top = hole;
    ptrdiff_t idx = hole;
    const ptrdiff_t maxNonLeaf = (bottom - 1) >> 1;
    while (idx < maxNonLeaf) {
        idx = 2 * idx + 2;
        if (pred(*(first + idx), *(first + (idx - 1)))) {
            --idx;
        }
        *(first + hole) = std::move(*(first + idx));
        hole = idx;
    }
    if (idx == maxNonLeaf && bottom % 2 == 0) {
        *(first + hole) = std::move(*(first + (bottom - 1)));
        hole = bottom - 1;
    }
    pushHeapByIndex(first, hole, top, std::move(val), pred);
}

template<class T, class Pred>
static void heapSort(T* first, T* last, Pred pred)
{
    const ptrdiff_t bottom = last - first;
    for (ptrdiff_t hole = bottom >> 1; hole > 0;) {
        --hole;
        T val = std::move(*(first + hole));
        popHeapHoleByIndex(first, hole, bottom, std::move(val), pred);
    }
    for (; last - first >= 2; --last) {
        T* end = last - 1;
        T val = std::move(*end);
        *end = std::move(*first);
        popHeapHoleByIndex(first, 0, end - first, std::move(val), pred);
    }
}

template<class T, class Pred>
static void sortUnchecked(T* first, T* last, ptrdiff_t ideal, Pred pred)
{
    for (;;) {
        if (last - first <= 32) {
            insertionSort(first, last, pred);
            return;
        }
        if (ideal <= 0) {
            heapSort(first, last, pred);
            return;
        }
        std::pair<T*, T*> mid = partitionByMedianGuess(first, last, pred);
        ideal = (ideal >> 1) + (ideal >> 2);
        if (mid.first - first < last - mid.second) {
            sortUnchecked(first, mid.first, ideal, pred);
            first = mid.second;
        } else {
            sortUnchecked(mid.second, last, ideal, pred);
            last = mid.first;
        }
    }
}

template<class T, class Pred>
static void sort(std::vector<T>& v, Pred pred)
{
    sortUnchecked(v.data(), v.data() + v.size(), static_cast<ptrdiff_t>(v.size()), pred);
}
}
}

//! One page's draw commands for File > Export > SVG (item L6f), as JSON (UTF-8), painted as the desktop's SvgWriter
//! paints it (src/importexport/imagesexport/internal/svgwriter.cpp): the staff lines first, each staff's joined into
//! one per system, then the page's other elements in their drawing order. Each element is an object of its own,
//! named after its type (EngravingObject::typeName), which the SVG writes as its class (SvgGenerator's getClass).
//! The units are those of leve_page_json. The caller frees the result with leve_free.
char* leve_page_svg_json(int page)
{
    if (!s_score || page < 0 || page >= leve_page_count()) {
        return nullptr;
    }

    std::shared_ptr<rendering::IScoreRenderer> renderer
        = modularity::globalIoc()->resolve<rendering::IScoreRenderer>(MODULE);
    Score* score = drawnScore();
    Page* p = score->pages().at(page);

    const bool wasPrinting = score->printing();
    const bool wasPdfPrinting = MScore::pdfPrinting;
    const bool wasSvgPrinting = MScore::svgPrinting;
    score->setPrinting(true); // don't print page break symbols etc.
    MScore::pdfPrinting = true;
    MScore::svgPrinting = true;

    std::shared_ptr<BufferedPaintProvider> provider = std::make_shared<BufferedPaintProvider>();
    {
        //! Named "svg" (the commands' a_name), in the desktop SVG's own units (item L6l): the engraving's 1200 dpi, the
        //! viewport the page's box as SvgWriter's viewBox, so each transform is the desktop painter's.
        Painter painter(provider, "svg");
        painter.setAntialiasing(true);
        const RectF pageRect = p->ldata()->bbox();
        painter.setViewport(RectF(0.0, 0.0, pageRect.width(), pageRect.height()));
        painter.setWindow(RectF(0.0, 0.0, pageRect.width(), pageRect.height()));

        rendering::PaintOptions eopt;
        eopt.isPrinting = true;
        auto paint = [&](const EngravingItem* item) {
            painter.beginObject(item->typeName());
            renderer->paintItem(painter, item, eopt);
            painter.endObject();
        };

        // 1st pass: the staff lines, joined
        for (const System* system : p->systems()) {
            const size_t stavesCount = system->staves().size();
            for (size_t staffIndex = 0; staffIndex < stavesCount; ++staffIndex) {
                if (!score->staff(staffIndex)->show()) {
                    continue; // ignore invisible staves
                }
                if (system->staves().empty() || !system->staff(staffIndex)->show()) {
                    continue;
                }
                Measure* firstMeasure = system->firstMeasure();
                if (!firstMeasure) { // only boxes, hence no staff lines
                    continue;
                }

                StaffLines* concatenatedSL = nullptr;
                Shape concatenatedShape;
                Shape concatenatedMask;
                StaffType* prevStaffType = nullptr;
                auto flush = [&]() {
                    paint(concatenatedSL);
                    delete concatenatedSL; // SvgWriter leaves the clone; here it goes
                    concatenatedSL = nullptr;
                    prevStaffType = nullptr;
                };
                for (MeasureBase* measure = firstMeasure; measure; measure = system->nextMeasure(measure)) {
                    if (!measure->isMeasure()) {
                        if (concatenatedSL) {
                            flush();
                        }
                        continue;
                    }
                    Measure* m = toMeasure(measure);
                    StaffLines* sl = m->staffLines(static_cast<int>(staffIndex));
                    if ((!m->visible(staffIndex) && !m->isCutawayClef(staffIndex)) || !sl->visible()
                        || (score->staff(staffIndex)->staffType(m->tick()) != prevStaffType)) {
                        if (concatenatedSL) {
                            flush();
                        }
                    }
                    if (!concatenatedSL) {
                        if ((m->visible(staffIndex) || m->isCutawayClef(staffIndex)) && sl->visible()) {
                            concatenatedSL = sl->clone();
                            concatenatedShape.add(sl->ldata()->shape());
                            concatenatedMask.add(sl->ldata()->mask());
                            prevStaffType = score->staff(staffIndex)->staffType(m->tick());
                        }
                    } else {
                        const double lastX = sl->ldata()->bbox().right() + sl->pagePos().x() - concatenatedSL->pagePos().x();
                        std::vector<LineF> lines = concatenatedSL->lines();
                        for (LineF& line : lines) {
                            line.setP2(PointF(lastX, line.p2().y()));
                        }
                        concatenatedSL->setLines(lines);
                        concatenatedShape.add(sl->ldata()->shape().translated(sl->pagePos() - concatenatedSL->pagePos()));
                        concatenatedMask.add(sl->ldata()->mask().translated(sl->pagePos() - concatenatedSL->pagePos()));
                    }
                }
                if (concatenatedSL) {
                    concatenatedSL->mutldata()->setShape(concatenatedShape);
                    concatenatedSL->mutldata()->setMask(concatenatedMask);
                    flush();
                }
            }
        }

        // (SvgWriter's 2nd pass colours the notes of chosen beats, an option of its command line only.)

        // 3rd pass: the rest of the elements
        std::vector<EngravingItem*> elements = p->elements();
        msvc::sort(elements, elementLessThan); // the order of those of the same stacking: the app's (item L6l3)
        for (const EngravingItem* element : elements) {
            if (!element->collectForDrawing() || element->ldata()->bbox().isEmpty() || element->isStaffLines()) {
                continue;
            }
            paint(element);
        }
    }

    score->setPrinting(wasPrinting);
    MScore::pdfPrinting = wasPdfPrinting;
    MScore::svgPrinting = wasSvgPrinting;

    textsDrawn(*provider->drawData(), provider->drawData()->item);
    //! The coordinates with their decimals (patch 0031): the SVG writes six significant digits
    DrawDataJson::exactNumbers = true;
    ByteArray json = withTextRuns(DrawDataJson::toJson(provider->drawData(), false), *provider->drawData());
    DrawDataJson::exactNumbers = false;
    char* out = static_cast<char*>(std::malloc(json.size() + 1));
    std::memcpy(out, json.constData(), json.size());
    out[json.size()] = 0;
    return out;
}

// --- The selection (item L5j): a click on a page selects what it hits, as the desktop's view does (leveselection.cpp).
// The selection is the notation shown's (each part has its own, as each desktop notation has its interaction).

//! The page a selected element is drawn on, or null
static const Page* pageOf(const EngravingItem* item)
{
    const EngravingItem* page = item ? item->findAncestor(ElementType::PAGE) : nullptr;
    return page ? toPage(page) : nullptr;
}

//! Item L9k: the keys the piano keyboard marks for `notes` (PianoKeyboardController::updateNotesKeys: the notes, and the
//! other notes of their chords), as [[the notes' written pitches], [their chords' written pitches], [the notes' sounding
//! pitches], [their chords' sounding pitches]]: the page takes the written or the sounding ones by "MIDI input pitch"
//! (midiUseWrittenPitch). Pitches outside the 128 keys are left out.
static std::string pianoKeysJson(const std::vector<const Note*>& notes)
{
    std::set<int> keys[4];
    for (const Note* note : notes) {
        keys[0].insert(note->epitch());
        keys[2].insert(note->ppitch());
        if (const Chord* chord = note->chord()) {
            for (const Note* other : chord->notes()) {
                keys[1].insert(other->epitch());
                keys[3].insert(other->ppitch());
            }
        }
    }
    std::string json = "[";
    for (int k = 0; k < 4; ++k) {
        json += k ? ", [" : "[";
        bool first = true;
        for (const int key : keys[k]) {
            if (key < 0 || key > 127) {
                continue;
            }
            json += (first ? "" : ", ") + std::to_string(key);
            first = false;
        }
        json += "]";
    }
    return json + "]";
}

//! The selection of the notation shown, as JSON: {"none", "range", "count", "pages": the pages with a selected
//! element or a piece of the range, "rects": [[page, x, y, w, h], ...] the range's area (NotationSelectionRange::
//! boundingArea), "pen": the least width of its outline (NotationInteraction::drawSelectionRange: 0.2 spatium)}, in
//! the units of leve_page_json. The playback hears of a change of kind (leve::selectionTell).
static std::string selectionJson(leve::SelectionClick click)
{
    const Score* score = drawnScore();
    if (!score) {
        return "{\"none\": true, \"range\": false, \"count\": 0, \"pages\": [], \"rects\": [], \"pen\": 0}";
    }
    const Selection& selection = score->selection();
    leve::selectionTell(click, selection.isRange());

    std::set<int> pages;
    for (const EngravingItem* item : selection.elements()) {
        if (const Page* page = pageOf(item)) {
            pages.insert(static_cast<int>(page->pageNumber()));
        }
    }
    const double scale = DrawData::CANVAS_DPI / mu::engraving::DPI;
    std::string rects;
    for (const RectF& rect : leve::selectionRangeArea(score)) {
        //! the page the rectangle is on: its top left corner's
        for (const Page* page : score->pages()) {
            const RectF box = page->ldata()->bbox().translated(page->pos());
            if (!box.contains(rect.topLeft())) {
                continue;
            }
            const int index = static_cast<int>(page->pageNumber());
            pages.insert(index);
            rects += std::string(rects.empty() ? "" : ", ") + "[" + std::to_string(index) + ", "
                     + std::to_string((rect.x() - page->pos().x()) * scale) + ", " + std::to_string((rect.y() - page->pos().y()) * scale)
                     + ", " + std::to_string(rect.width() * scale) + ", " + std::to_string(rect.height() * scale) + "]";
            break;
        }
    }
    double pen = 0.0;
    if (selection.isRange()) {
        Measure* start = nullptr;
        Measure* end = nullptr;
        selection.measureRange(&start, &end);
        if (start) {
            pen = 0.20 * start->spatium() * scale;
        }
    }
    std::string pageList;
    for (int page : pages) {
        pageList += std::string(pageList.empty() ? "" : ", ") + std::to_string(page);
    }
    //! Item L5j2: where the view goes to show an element (NotationInteraction::showItem), the page its rectangle's
    //! middle is on
    std::string show = "null";
    const RectF showRect = leve::selectionShowRect(score, click.show, click.showStaff);
    if (!showRect.isEmpty()) {
        for (const Page* page : score->pages()) {
            if (!page->ldata()->bbox().translated(page->pos()).contains(showRect.center())) {
                continue;
            }
            show = "[" + std::to_string(page->pageNumber()) + ", " + std::to_string((showRect.x() - page->pos().x()) * scale) + ", "
                   + std::to_string((showRect.y() - page->pos().y()) * scale) + ", " + std::to_string(showRect.width() * scale) + ", "
                   + std::to_string(showRect.height() * scale) + "]";
            break;
        }
    }
    //! Item L5j2: the status bar's text (NotationAccessibility), in the app's language when the page gave it
    s_statusScope = true;
    const std::string info = leve::selectionInfo(score);
    s_statusScope = false;
    //! Item L3f2: the note input cursor (NoteInputCursor::paint), [page, x, y, w, h, voice, line], or null out of note input;
    //! item L26g: and its place, track, tick, measure's number
    std::string input = "null";
    const leve::NoteInputCursor cursor = leve::noteInputCursor(score);
    if (cursor.page && !cursor.rect.isEmpty()) {
        input = "[" + std::to_string(cursor.page->pageNumber()) + ", " + std::to_string(cursor.rect.x() * scale) + ", "
                + std::to_string(cursor.rect.y() * scale) + ", " + std::to_string(cursor.rect.width() * scale) + ", "
                + std::to_string(cursor.rect.height() * scale) + ", " + std::to_string(cursor.voice) + ", "
                + std::to_string(cursor.line * scale) + ", " + std::to_string(cursor.track) + ", " + std::to_string(cursor.tick) + ", "
                + std::to_string(cursor.measure) + "]";
    }
    //! Item L9k: the keys the piano keyboard marks for the selection's notes (NotationSelection::notes: Selection::
    //! noteList); null with nothing selected (the keyboard keeps the keys it marked)
    std::string piano = "null";
    if (!selection.isNone()) {
        const std::vector<Note*> list = selection.noteList();
        piano = pianoKeysJson(std::vector<const Note*>(list.begin(), list.end()));
    }
    //! Item L10c5: the DynamicPopup's place (NotationViewInputController shows it for a dynamic selected alone or edited;
    //! DynamicPopupModel::updateItemRect: its canvasBoundingRect, above it when placeAbove or without a staff), [page, x,
    //! y, w, h, above, the music font's name (the popup's icons are in it)], or null
    std::string dynamic = "null";
    if (const EngravingItem* item = selection.element(); item && item->isDynamic()) {
        if (const Page* page = pageOf(item)) {
            const RectF box = item->canvasBoundingRect();
            dynamic = "[" + std::to_string(page->pageNumber()) + ", " + std::to_string((box.x() - page->pos().x()) * scale) + ", "
                      + std::to_string((box.y() - page->pos().y()) * scale)
                      + ", " + std::to_string(box.width() * scale) + ", " + std::to_string(box.height() * scale) + ", "
                      + (item->placeAbove() || !item->hasStaff() ? "true" : "false") + ", "
                      + jsonText(String::fromStdString(item->score()->engravingFont()->name())) + "]";
        }
    }
    //! Item L9a: the note input toolbar's buttons marked (NoteInputBarModel::updateState, which follows the selection and
    //! the note input), {"allowed", "checked"}
    return std::string("{\"none\": ") + (selection.isNone() ? "true" : "false") + ", \"range\": " + (selection.isRange() ? "true" : "false")
           + ", \"count\": " + std::to_string(selection.elements().size()) + ", \"changed\": " + (click.changed ? "true" : "false")
           + ", \"pages\": [" + pageList + "], \"rects\": [" + rects + "], \"pen\": " + std::to_string(pen) + ", \"play\": "
           + (click.play ? "true" : "false") + ", \"show\": " + show + ", \"info\": " + jsonText(String::fromStdString(info))
           + ", \"input\": " + input + ", \"bar\": " + leve::noteInputBarJson(score)
           //! Item L9r12: the grips of the element edited (NotationInteraction::drawGripPoints)
           + ", \"grips\": " + leve::editGripsJson(const_cast<Score*>(score))
           //! Item L10c: the text edited (EditModeRenderer::drawTextBase)
           + ", \"text\": " + leve::editTextJson(const_cast<Score*>(score))
           //! (and whether the element selected alone is one whose text is edited: the page opens the keyboard of a phone with
           //! the tap that may start its editing)
           + ", \"textEditable\": " + (leve::textEditingAllowed(score->selection().element()) ? "true" : "false") + ", \"piano\": " + piano
           + ", \"dynamic\": " + dynamic
           //! Item L10i8: the other popups' (the harp pedal diagram's and the capo's), and a click again on their element
           + ", \"popup\": " + leve::elementPopupJson(score) + ", \"togglePopup\": " + (click.togglePopup ? "true" : "false") + "}";
}

//! A left click on page `page` at (x, y), in the units of leve_page_json, `width` the hit width in the same units
//! (NotationViewInputController::hitWidth), `modifiers` 1 Shift, 2 Ctrl; `playing` while the score plays (the click
//! only moves the playback). Returns the selection as selectionJson gives it. The caller frees it with leve_free.
char* leve_select(int page, double x, double y, double width, int modifiers, int playing)
{
    Score* score = drawnScore();
    if (!score || page < 0 || page >= static_cast<int>(score->npages())) {
        return nullptr;
    }
    const Page* p = score->pages().at(page);
    const double scale = mu::engraving::DPI / DrawData::CANVAS_DPI;
    const PointF pos = p->pos() + PointF(x * scale, y * scale);
    //! Item L3f2: a click on the page in note input puts a note there in the desktop (NotationNoteInput::putNote), which
    //! the app has not got: it ends the note input, and selects
    //! Item L10g8: 8 in `modifiers`, the press of Ctrl+Shift (leve::selectionOutgoingPress): with "outgoing": true when
    //! the element hit was selected to be dragged out; nothing else changes when it was not
    if (modifiers & 8) {
        leve::SelectionClick click;
        const bool outgoing = !playing && !leve::noteInputMode(score) && leve::selectionOutgoingPress(score, pos, width * scale, click);
        std::string json = selectionJson(click);
        json.insert(json.size() - 1, std::string(", \"outgoing\": ") + (outgoing ? "true" : "false"));
        return copyText(json);
    }
    //! Item L10i: 16 in `modifiers`, the right button (leve::selectionRightClick; while the score plays it only moves the
    //! playback, as the left one), with "context": what the context menu shows then (leve::contextMenuJson)
    if (modifiers & 16) {
        if (!playing) {
            leve::noteInputEnd(score);
        }
        leve::SelectionClick click = playing ? leve::selectionClick(score, pos, width * scale, 0, true)
                                     : leve::selectionRightClick(score, pos, width * scale, modifiers & 3);
        std::string json = selectionJson(click);
        json.insert(json.size() - 1, ", \"context\": " + leve::contextMenuJson(score, 1.0 / scale));
        return copyText(json);
    }
    if (!playing) {
        leve::noteInputEnd(score);
    }
    return copyText(selectionJson(leve::selectionClick(score, pos, width * scale, modifiers, playing != 0)));
}

//! Item L10i: what the score's context menu shows now ("notation-context-menu", Shift+F10 and the menu key: the
//! element hit last or the selection's), as leve::contextMenuJson gives it, in the units of leve_page_json. With
//! `press`, after a press of the right button off the pages, which hits nothing (leve::selectionPressNothing).
char* leve_context_menu(int press)
{
    Score* score = drawnScore();
    if (!score) {
        return nullptr;
    }
    if (press) {
        leve::selectionPressNothing(score);
    }
    return copyText(leve::contextMenuJson(score, DrawData::CANVAS_DPI / mu::engraving::DPI));
}

//! For the tools: the same click on the measure `measure` (from 0) of the staff `staff` of the notation shown, as a
//! click on the empty part of the staff hits it; with 4 added to `modifiers`, on the measure's first note or rest of
//! that staff (a chord's top note)
char* leve_select_measure(int measure, int staff, int modifiers)
{
    Score* score = drawnScore();
    Measure* m = score ? score->crMeasure(measure) : nullptr;
    if (!m || staff < 0 || staff >= static_cast<int>(score->nstaves())) {
        return nullptr;
    }
    EngravingItem* hit = m;
    if (modifiers & 4) {
        Segment* segment = m->first(SegmentType::ChordRest);
        EngravingItem* e = segment ? segment->element(static_cast<track_idx_t>(staff) * VOICES) : nullptr;
        if (e && e->isChord()) {
            e = toChord(e)->upNote();
        }
        if (e) {
            hit = e;
        }
        modifiers &= ~4;
    }
    return copyText(selectionJson(leve::selectionClickOn(score, hit, static_cast<size_t>(staff), modifiers, m->canvasPos())));
}

//! The "escape" action with a selection (NotationInteraction::clearSelection). Returns the selection. Item L3f2: in
//! note input, it ends the note input instead (NotationActionController::resetState), as does a click on nothing.
char* leve_select_clear()
{
    leve::SelectionClick click;
    Score* score = drawnScore();
    if (score && leve::noteInputMode(score)) {
        click.isRange = click.wasRange = score->selection().isRange();
        leve::noteInputEnd(score);
    } else if (score) {
        click.wasRange = score->selection().isRange();
        click.changed = leve::selectionClear(score);
    }
    return copyText(selectionJson(click));
}

//! The selection of the notation shown, as it is (after an undo, or another notation shown)
char* leve_selection()
{
    leve::SelectionClick click;
    return copyText(selectionJson(click));
}

//! Item L10n2: View > Timeline's rows for the notation shown, as leve::timelineJson gives them (the key signatures' and
//! barlines' names in the app's language, as the status bar's), or null without a score
char* leve_timeline_json()
{
    Score* score = drawnScore();
    if (!score) {
        return nullptr;
    }
    s_statusScope = true;
    const std::string json = leve::timelineJson(score);
    s_statusScope = false;
    return copyText(json);
}

//! Item L5j2: a selection action by its code, as the keyboard runs it (leve::selectionAction). Returns the selection,
//! with "play" when the page is to make the element heard (leve_play_element) and "show" where the view goes; null
//! for a code it does not know. Item L10i2: "find " and a text, Find / Go to (Ctrl+F) searching it.
char* leve_select_action(const char* code)
{
    Score* score = drawnScore();
    leve::SelectionClick click;
    if (!score || !code) {
        return nullptr;
    }
    //! Item L10i2: "find <text>", Find / Go to's text changed (leve::selectionFind), with "found"
    if (std::strncmp(code, "find ", 5) == 0) {
        const bool found = leve::selectionFind(score, code + 5, click);
        std::string json = selectionJson(click);
        json.insert(json.size() - 1, std::string(", \"found\": ") + (found ? "true" : "false"));
        return copyText(json);
    }
    //! Item L10i4: "filter <what>", a button of the Selection filter panel (leve::selectionFilterSet)
    if (std::strncmp(code, "filter ", 7) == 0) {
        return leve::selectionFilterSet(score, code + 7, click) ? copyText(selectionJson(click)) : nullptr;
    }
    //! Item L10i5: "more <what>", Select > More…'s OK (leve::selectDialogApply)
    if (std::strncmp(code, "more ", 5) == 0) {
        return leve::selectDialogApply(score, code + 5, click) ? copyText(selectionJson(click)) : nullptr;
    }
    //! Item L10n2: "timeline <modifiers> <what>", a press on View > Timeline (leve::selectionTimeline)
    if (std::strncmp(code, "timeline ", 9) == 0) {
        char* end = nullptr;
        const int modifiers = static_cast<int>(std::strtol(code + 9, &end, 10));
        const std::string what = end && *end == ' ' ? std::string(end + 1) : std::string();
        return leve::selectionTimeline(score, what, modifiers, click) ? copyText(selectionJson(click)) : nullptr;
    }
    //! Item L26g: "input <where>", the note input taken to another place (leve::selectionInputGo), with "found"
    if (std::strncmp(code, "input ", 6) == 0) {
        const bool found = leve::selectionInputGo(score, code + 6, click);
        std::string json = selectionJson(click);
        json.insert(json.size() - 1, std::string(", \"found\": ") + (found ? "true" : "false"));
        return copyText(json);
    }
    //! Item L10i6: "page-end" (NotationViewInputController::endOfScore) changes no selection: the rectangle of the last
    //! measure (lastMeasureMM's canvasBoundingRect) and 5 spaces of the score's, as "end": [page, x, y, w, h, space], in
    //! the units of leve_page_json, for the view to go to
    if (std::strcmp(code, "page-end") == 0) {
        std::string end = "null";
        const MeasureBase* last = score->lastMeasureMM();
        const Page* page = last ? pageOf(last) : nullptr;
        if (page) {
            const double scale = DrawData::CANVAS_DPI / mu::engraving::DPI;
            const RectF box = last->canvasBoundingRect();
            end = "[" + std::to_string(page->pageNumber()) + ", " + std::to_string((box.x() - page->pos().x()) * scale) + ", "
                  + std::to_string((box.y() - page->pos().y()) * scale) + ", " + std::to_string(box.width() * scale) + ", "
                  + std::to_string(box.height() * scale) + ", " + std::to_string(last->score()->style().styleD(Sid::spatium) * 5 * scale)
                  + "]";
        }
        std::string json = selectionJson(click);
        json.insert(json.size() - 1, ", \"end\": " + end);
        return copyText(json);
    }
    if (!leve::selectionAction(score, code, click)) {
        return nullptr;
    }
    return copyText(selectionJson(click));
}

//! Item L5j2: a double click on page `page` at (x, y), as leve_select takes a click (leve::selectionDoubleClick)
char* leve_select_double(int page, double x, double y, double width, int modifiers)
{
    Score* score = drawnScore();
    if (!score || page < 0 || page >= static_cast<int>(score->npages())) {
        return nullptr;
    }
    const Page* p = score->pages().at(page);
    const double scale = mu::engraving::DPI / DrawData::CANVAS_DPI;
    const PointF pos = p->pos() + PointF(x * scale, y * scale);
    leve::noteInputEnd(score);
    return copyText(selectionJson(leve::selectionDoubleClick(score, pos, width * scale, modifiers)));
}

//! Item L5j2: Shift and a drag (leve::selectionLasso): `start` on its first step (null when it started on an element:
//! no lasso), `end` on release. Item L5j3: `rects` is where the drag started, "page x y", then the lasso on each page
//! it covers, in the page order, as groups "page x1 y1 x2 y2" (the view lays the pages out its own way), all in the
//! units of leve_page_json.
char* leve_select_lasso(const char* rects, double width, int start, int end)
{
    Score* score = drawnScore();
    if (!score || !rects) {
        return nullptr;
    }
    const double scale = mu::engraving::DPI / DrawData::CANVAS_DPI;
    std::vector<leve::LassoPage> pages;
    PointF startPoint;
    std::istringstream in(rects);
    int page = 0;
    double x = 0;
    double y = 0;
    if (!(in >> page >> x >> y) || page < 0 || page >= static_cast<int>(score->npages())) {
        return nullptr;
    }
    startPoint = score->pages().at(page)->pos() + PointF(x * scale, y * scale);
    double x1 = 0;
    double y1 = 0;
    double x2 = 0;
    double y2 = 0;
    while (in >> page >> x1 >> y1 >> x2 >> y2) {
        if (page < 0 || page >= static_cast<int>(score->npages())) {
            return nullptr;
        }
        leve::LassoPage on;
        on.page = score->pages().at(page);
        on.rect.setCoords(x1 * scale, y1 * scale, x2 * scale, y2 * scale);
        pages.push_back(on);
    }
    leve::SelectionClick click;
    if (!leve::selectionLasso(score, pages, startPoint, start != 0, end != 0, width * scale, click)) {
        return nullptr;
    }
    leve::noteInputEnd(score);
    return copyText(selectionJson(click));
}

//! Item L10i4: the Selection filter panel of the notation shown (leve::selectionFilterJson). The caller frees it.
char* leve_selection_filter()
{
    return copyText(leve::selectionFilterJson(drawnScore()));
}

//! Item L10i5: what Select > More…'s dialog shows (leve::selectDialogJson), its texts in the app's language as the
//! status bar's are. The caller frees it.
char* leve_select_dialog()
{
    s_statusScope = true;
    const std::string json = leve::selectDialogJson(drawnScore());
    s_statusScope = false;
    return copyText(json);
}

//! Item L5j2: the selection as text, for the page to give back when the score opens again (leve_selection_restore);
//! "" without one. The caller frees it with leve_free. Item L5j3: of each notation, not only the one shown (the score
//! and each of its parts made, as the desktop keeps a selection in each open notation): a line "<notation> <saved>"
//! for each one with a selection, the notation -1 for the score and otherwise its place in leve_parts' "excerpts".
char* leve_selection_save()
{
    std::string out;
    const auto add = [&out](int index, Score* score) {
        //! Item L10i4: and its selection filter, "<notation> F <filter>", before the selection it filters
        const std::string filter = leve::selectionFilterSave(score);
        if (!filter.empty()) {
            out += std::to_string(index) + " F " + filter + "\n";
        }
        const std::string one = leve::selectionSave(score);
        if (!one.empty()) {
            out += std::to_string(index) + " " + one + "\n";
        }
    };
    if (s_score) {
        add(-1, s_score);
        for (size_t i = 0; i < s_notation.size(); ++i) {
            if (s_notation[i]->excerptScore()) {
                add(static_cast<int>(i), s_notation[i]->excerptScore());
            }
        }
    }
    return copyText(out);
}

//! Item L5j2: the selections leve_selection_save gave, put back once the score opened again the same way (its parts
//! too, item L5j3). 1 when one was.
int leve_selection_restore(const char* saved)
{
    if (!saved || !s_score) {
        return 0;
    }
    bool any = false;
    std::istringstream lines(saved);
    for (std::string line; std::getline(lines, line);) {
        const size_t space = line.find(' ');
        if (space == std::string::npos) {
            continue;
        }
        const int index = std::atoi(line.substr(0, space).c_str());
        Score* score = index < 0 ? static_cast<Score*>(s_score)
                       : index < static_cast<int>(s_notation.size()) ? s_notation[index]->excerptScore() : nullptr;
        if (score && line.compare(space + 1, 2, "F ") == 0) {
            leve::selectionFilterRestore(score, line.substr(space + 3));
        } else if (score && leve::selectionRestore(score, line.substr(space + 1))) {
            any = true;
        }
    }
    return any ? 1 : 0;
}

// --- The Braille panel (item L3f, levebraille.cpp), in the engine's braille part, downloaded when the panel opens.

static std::string brailleJson(const leve::BrailleText& braille)
{
    return "{\"text\": " + jsonText(String::fromStdString(braille.text)) + ", \"start\": " + std::to_string(braille.start)
           + ", \"end\": " + std::to_string(braille.end) + ", \"mode\": " + std::to_string(braille.mode) + "}";
}

//! The panel's text and, when the selection was asked to change, the selection as selectionJson gives it
static std::string brailleReply(bool selected, const leve::SelectionClick& click)
{
    return "{\"braille\": " + brailleJson(leve::brailleText()) + ", \"selection\": " + (selected ? selectionJson(click) : "null") + "}";
}

//! Starts the panel (NotationBraille::init): liblouis reads its tables in `tablesDir`, and translates the lyrics and
//! texts with `table`, the preference "Braille table for lyrics" as the desktop keeps it. Returns the panel's text as
//! leve_braille does. The caller frees it with leve_free.
char* leve_braille_init(const char* tablesDir, const char* table)
{
    leve::brailleInit(tablesDir ? tablesDir : "", table ? table : "");
    return copyText(brailleJson(leve::brailleText()));
}

//! Item L3f3: Preferences > Braille, for the panel started: `table` the "Braille table for lyrics" (as leve_braille_init
//! takes it; empty keeps the one before) and `direction` the "Interval direction" (0 Auto, 1 Up, 2 Down), as the
//! desktop's NotationBraille hears of each change. The text shown stays as it is.
void leve_braille_preferences(const char* table, int direction)
{
    if (table && *table) {
        leve::brailleSetTable(table);
    }
    leve::brailleSetIntervalDirection(direction);
}

//! The panel's text, {"text", "start", "end"} (leve::BrailleText), after `change`: 0 the selection changed, 1 the
//! notation changed (an edit, an undo), 2 another notation is shown or the score opened again, 3 none (the panel opened).
//! An element's text (accessibleInfo) is in the app's language, as the status bar's.
char* leve_braille(int change)
{
    const leve::BrailleChange changes[] = { leve::BrailleChange::Selection, leve::BrailleChange::Notation, leve::BrailleChange::Other,
                                            leve::BrailleChange::Show };
    if (change < 0 || change > 3) {
        return nullptr;
    }
    s_statusScope = true;
    const leve::BrailleText braille = leve::brailleUpdate(drawnScore(), changes[change]);
    s_statusScope = false;
    return copyText(brailleJson(braille));
}

//! The cursor moved to `pos` in the panel's text (leve::brailleCursor). Returns {"braille", "selection"}: the panel's
//! text, and the selection when one was asked for (with "play" when the page is to make the element heard), or null.
char* leve_braille_cursor(int pos)
{
    leve::SelectionClick click;
    s_statusScope = true;
    const bool selected = leve::brailleCursor(drawnScore(), pos, click);
    s_statusScope = false;
    return copyText(brailleReply(selected, click));
}

//! Item L3f2: where the score's undo stack is: an edit, an undo and a redo each move it
static std::pair<size_t, const void*> undoPlace()
{
    const UndoStack* stack = s_score ? s_score->undoStack() : nullptr;
    return stack ? std::make_pair(stack->currentIndex(), static_cast<const void*>(stack->last())) : std::make_pair(size_t(0), nullptr);
}

// --- Item L9b: the pages each layout laid out (patch 0048), so that the page draws again only those after an edit. A
// layout of the page view starts at the system of the measure before the change and collects page after page until it
// is stable (ScorePageViewLayout::doLayout); the pages it did not collect are as they were.

namespace {
//! What the layouts laid out of a score since the page was last told: all of its pages, or these
struct PagesLaidOut {
    bool all = false;
    std::set<size_t> pages;
};
std::map<const Score*, PagesLaidOut> s_laidOut;

//! The notation the page was last told of, and its pages' number and size then, and its view (item L10m5)
struct PagesTold {
    const Score* score = nullptr;
    size_t count = 0;
    double width = 0;
    double height = 0;
    LayoutMode mode = LayoutMode::PAGE;
};
PagesTold s_pagesTold;
}

extern "C++" {
namespace mu::engraving {
//! Patch 0048: ScoreLayout::layoutRange and ScorePageViewLayout tell of each layout's pages: those of `score` from
//! `first` to before `end`, or all of them. With each page, those of the other segments of the spanners it has a
//! segment of: a spanner laid out with one of its systems may lay out its segments in the others too (a glissando, a
//! guitar bend or a note line is laid out whole with its end chord, ChordLayout::updateLineAttachPoints: from one page
//! to the next, its segment on the page not collected moves too).
void levePagesLaidOut(const Score* score, size_t first, size_t end, bool all)
{
    PagesLaidOut& laidOut = s_laidOut[score];
    if (all || laidOut.all) {
        laidOut.all = true;
        laidOut.pages.clear();
        return;
    }
    const std::vector<Page*>& pages = score->pages();
    for (size_t page = first; page < end; ++page) {
        laidOut.pages.insert(page);
        if (page >= pages.size()) {
            continue;
        }
        for (const System* system : pages[page]->systems()) {
            for (const SpannerSegment* segment : system->spannerSegments()) {
                for (const SpannerSegment* other : segment->spanner()->spannerSegments()) {
                    const System* on = other->system();
                    if (on && on != system && on->page()) {
                        laidOut.pages.insert(on->page()->pageNumber());
                    }
                }
            }
        }
    }
}
}
}

//! Item L9b: the pages of the notation shown that the layouts laid out since the page was last told, as JSON: their
//! indices in order, or "all" when the page is to draw them all again: a layout laid out all of them (the whole score,
//! or the headers and footers of every page again, ScorePageViewLayout::layoutFinished), or another notation is shown
//! than the one the page was told of, or its pages are not as many or as large as then. The notation as it is now is
//! then the one the page was told of, with nothing laid out since. Item L10m5: in the continuous views (one page, as
//! large as its music, which every layout lays out whole), the page laid out when the notation and its view are the
//! same and its pages as many: the page then takes the size it has now (leve_page_size), and asks for only the part
//! of it in view.
static std::string pagesLaidOutJson()
{
    const Score* score = drawnScore();
    PagesTold now;
    if (score) {
        now = { score, score->npages(), score->style().styleD(Sid::pageWidth), score->style().styleD(Sid::pageHeight),
                score->layoutMode() };
    }
    const bool continuous = score && (now.mode == LayoutMode::LINE || now.mode == LayoutMode::HORIZONTAL_FIXED
                                      || now.mode == LayoutMode::SYSTEM);
    const auto laidOut = s_laidOut.find(score);
    std::string json;
    if (continuous && now.score == s_pagesTold.score && now.count == s_pagesTold.count && now.mode == s_pagesTold.mode) {
        if (laidOut != s_laidOut.end()) {
            for (size_t page = 0; page < now.count; ++page) {
                json += (json.empty() ? "" : ", ") + std::to_string(page);
            }
        }
        json = "[" + json + "]";
    } else if (!score || now.score != s_pagesTold.score || now.count != s_pagesTold.count || now.width != s_pagesTold.width
               || now.height != s_pagesTold.height || now.mode != s_pagesTold.mode
               || (laidOut != s_laidOut.end() && laidOut->second.all)) {
        json = "\"all\"";
    } else {
        if (laidOut != s_laidOut.end()) {
            for (size_t page : laidOut->second.pages) {
                if (page < now.count) {
                    json += (json.empty() ? "" : ", ") + std::to_string(page);
                }
            }
        }
        json = "[" + json + "]";
    }
    s_laidOut.clear();
    s_pagesTold = now;
    return json;
}

//! Item L9b: the pages of the notation shown that the layouts laid out since the page was last told (by this, by
//! leve_action or by leve_braille_keys), as JSON: [the indices], or "all" (pagesLaidOutJson). The page asks after a
//! change it does not get them with (Edit > Undo and Redo by leve_undo, item L7c), and when it shows the notation
//! whole (its pages drawn anew): from then on, only what is laid out after. The caller frees it with leve_free.
char* leve_pages_laid_out()
{
    return copyText(pagesLaidOutJson());
}

//! Item L7i: what the last keys that changed the score left: their notation, where the undo stack was after them and
//! what the panel and the note input kept then (leve::brailleSave). Keys that find it so go on from them when done
//! again (leve_braille_keys's "chained"). Forgotten when the engine opens, keeps or lets go of a score.
struct BrailleChain {
    const Score* score = nullptr;
    std::pair<size_t, const void*> place { 0, nullptr };
    std::string after;
};
static BrailleChain* s_brailleChain = nullptr;

static void brailleChainForget()
{
    if (s_brailleChain) {
        *s_brailleChain = BrailleChain();
    }
}

//! Keys pressed together in the panel, as it joins them ("Ctrl+Left", leve::brailleKeys). Returns {"braille",
//! "selection"} as leve_braille_cursor, or null for keys that do nothing. Item L3f2: with "announce" (what the screen
//! reader is told: "input", "navigation", "tuplet <n>" or ""), and "edited" when the keys changed the score; then
//! "saved" is what the panel and the note input kept before them (leve::brailleSave), for the page to do them again
//! when the engine opens the score again (leve_braille_replay). Item L7i: and "chained" when that is what the keys
//! that changed the score before them left (nothing changed the score, the selection, the panel or the note input
//! in between): done again after them, they go on from there. Item L7n: and "beamsKept", true when their layouts
//! changed no stem's beamCorrection (leve::brailleBeamsKept): done again with one layout, they wait near beams too;
//! false, they are laid out as pressed. Item L7o: and "scoreKept", true when their layouts wrote nothing in the score
//! that no later layout puts back (leve::brailleScoreKept: a note's parentheses property, a guitar bend's or dive's
//! notes): done again with one layout, they wait in a score with a tablature too; false, they are laid out as pressed.
//! Item L7p: "layoutsKept" in its place, the same counted at the end of each layout and with the size of each symbol
//! on a note (patch 0044): true, they wait with small symbols too. And "layouts" when their layouts wrote in the undo
//! stack the fretting of a note tied or bent back on a tablature (leve::brailleLayouts): done again, the commands that
//! wait write it as those layouts did (and a layout that laid out measures not one after another makes "layoutsKept"
//! false). Item L9b: and "pages", what the page draws again: the pages the layouts laid out since it was last told
//! (pagesLaidOutJson), also when the keys did not change the score.
//! Item L3f4: `view` is the view where the note input starts without a selection ("<page> <x> <y> <w> <h>", the part
//! of the view on the page the desktop would choose, in that page's units, as leve_select_lasso takes them; "" for
//! none, leve::NoteInputView), and `errors` what the page shows of the edits' errors ("<the dialog open, or ->
//! <the errors not to show again>…", MScore::errorToString's names). The reply has "errors": the ones to show now.
//! Item L3f4: the view where the note input starts without a selection, as the page gives it ("<page> <x> <y> <w> <h>",
//! leve_braille_keys and leve_action)
static leve::NoteInputView noteInputViewOf(Score* score, const char* view)
{
    leve::NoteInputView onPage;
    std::istringstream in(view ? view : "");
    int page = -1;
    double x = 0;
    double y = 0;
    double w = 0;
    double h = 0;
    if (in >> page >> x >> y >> w >> h && page >= 0 && page < static_cast<int>(score->npages())) {
        const double scale = mu::engraving::DPI / DrawData::CANVAS_DPI;
        onPage.page = score->pages().at(page);
        onPage.rect = RectF(x * scale, y * scale, w * scale, h * scale);
    }
    return onPage;
}

//! Item L3f4: what the page shows of the edits' errors ("<the dialog open, or -> <the errors not to show again>…"),
//! before the edits (leve::errorsBegin); and after them, the ones to show now, as a JSON list's items
static void errorsBeginOf(const char* errors)
{
    std::istringstream in(errors ? errors : "");
    std::string open;
    in >> open;
    std::set<std::string> hidden;
    for (std::string name; in >> name;) {
        hidden.insert(name);
    }
    leve::errorsBegin(open == "-" ? std::string() : open, hidden);
}

static std::string errorsShown()
{
    std::string shown;
    for (const std::string& name : leve::errorsTake()) {
        shown += (shown.empty() ? "" : ", ") + jsonText(String::fromStdString(name));
    }
    return shown;
}

char* leve_braille_keys(const char* keys, const char* view, const char* errors)
{
    //! (item L7i: no keys are being done again now; were they, their layout is done first)
    leve::brailleReplayEnd();
    Score* score = drawnScore();
    if (!score || !keys) {
        return nullptr;
    }
    const leve::NoteInputView onPage = noteInputViewOf(score, view);
    errorsBeginOf(errors);
    leve::BrailleKeysOut out;
    //! (only Delete and the six-key input mode change the score)
    const std::string seq(keys);
    const bool mayEdit = seq == "Delete" || leve::noteInputMode(score);
    const std::string saved = mayEdit ? leve::brailleSave(score) : std::string();
    const auto before = undoPlace();
    s_statusScope = true;
    leve::noteInputSetView(onPage);
    leve::brailleBeamsWatch();
    leve::brailleScoreWatch();
    const bool done = leve::brailleKeys(score, seq, out);
    const bool beamsKept = leve::brailleBeamsKept();
    const std::string layouts = leve::brailleLayouts();
    const bool scoreKept = leve::brailleScoreKept() && layouts != "-";
    leve::noteInputSetView({});
    s_statusScope = false;
    const std::string shown = errorsShown();
    if (!done) {
        return nullptr;
    }
    const bool edited = mayEdit && undoPlace() != before;
    std::string reply = brailleReply(out.selected, out.click);
    reply.pop_back();
    reply += ", \"announce\": " + jsonText(String::fromStdString(out.announce)) + ", \"edited\": " + (edited ? "true" : "false")
             + ", \"errors\": [" + shown + "], \"pages\": " + pagesLaidOutJson();
    if (edited) {
        reply += ", \"saved\": " + jsonText(String::fromStdString(saved));
        if (!s_brailleChain) {
            s_brailleChain = new BrailleChain();
        }
        if (s_brailleChain->score == score && s_brailleChain->place == before && s_brailleChain->after == saved) {
            reply += ", \"chained\": true";
        }
        reply += std::string(", \"beamsKept\": ") + (beamsKept ? "true" : "false");
        reply += std::string(", \"layoutsKept\": ") + (scoreKept ? "true" : "false");
        if (scoreKept && !layouts.empty()) {
            reply += ", \"layouts\": " + jsonText(String::fromStdString(layouts));
        }
        s_brailleChain->score = score;
        s_brailleChain->place = undoPlace();
        s_brailleChain->after = leve::brailleSave(score);
    }
    return copyText(reply + "}");
}

//! Item L3f2: keys of the Braille panel that changed the score, done again in the score opened anew the same way (its
//! changes before them done again): `saved` is what leve_braille_keys gave with them. Returns 1, 0 when it could not.
//! Item L7i: `mode` 0 lays out each key, as each was pressed; 1 and 2 do a sequence of keys with one layout, at
//! leve_braille_replay_end: 1 for its first key (or one that was not "chained"), 2 for a key leve_braille_keys said was
//! "chained" to the one before it (leve::ReplayMode). Item L7n: `beamsKept` as leve_braille_keys said, 1 true and 0
//! false, or -1 for keys kept by an engine before the item (leve::ReplayBeams). Item L7o: `scoreKept` the same, with
//! leve_braille_keys's "scoreKept" (leve::ReplayScore); and 2 in place of 1 when the key's layout waited (with mode 1
//! or 2: leve::brailleReplayWaited). Item L7p: `scoreKept` 2 for its "layoutsKept" true, and 0 false; `layouts` its
//! "layouts" ("" or null for none).
int leve_braille_replay(const char* saved, const char* keys, int mode, int beamsKept, int scoreKept, const char* layouts)
{
    Score* score = drawnScore();
    if (!score || !saved || !keys) {
        return 0;
    }
    const leve::ReplayMode modes[] = { leve::ReplayMode::Alone, leve::ReplayMode::Put, leve::ReplayMode::GoOn };
    const leve::ReplayBeams beams
        = beamsKept == 1 ? leve::ReplayBeams::Kept : beamsKept == 0 ? leve::ReplayBeams::Changed : leve::ReplayBeams::Unknown;
    const leve::ReplayScore written
        = scoreKept == 2 ? leve::ReplayScore::KeptAtEnd : scoreKept == 1 ? leve::ReplayScore::Kept
          : scoreKept == 0 ? leve::ReplayScore::Changed : leve::ReplayScore::Unknown;
    if (!leve::brailleReplay(score, saved, keys, modes[mode == 1 || mode == 2 ? mode : 0], beams, written,
                             layouts ? std::string(layouts) : std::string())) {
        return 0;
    }
    return leve::brailleReplayWaited() ? 2 : 1;
}

//! Item L7i: the end of keys done again with one layout (leve_braille_replay with mode 1 or 2): the layout done.
//! Returns 1, or 0 when a key did not change the undo stack as when it was pressed: the page opens the score again and
//! does them again with mode 0.
int leve_braille_replay_end()
{
    return leve::brailleReplayEnd() ? 1 : 0;
}

//! Item L7g: what the panel and the note input of the notation shown keep (leve::brailleSave), while it is in note
//! input; "" when it is not. The page keeps it when the engine opens another score, for when the engine lets this one
//! go and opens it again (leve_braille_resume).
char* leve_braille_state()
{
    Score* score = drawnScore();
    return copyText(score && leve::noteInputMode(score) ? leve::brailleSave(score) : std::string());
}

//! Item L7g: the notation shown, opened again with its changes done again, back in the note input it was in, with the
//! panel and the six-key input as they were (`saved`: leve_braille_state). Returns 1, 0 when it could not.
int leve_braille_resume(const char* saved)
{
    Score* score = drawnScore();
    return score && saved && leve::brailleResume(score, saved) ? 1 : 0;
}

//! Item L3f2: the note input of each notation of the score ended (NotationNoteInput::endNoteInput), as after the
//! Braille panel's keys were done again: a score that opens again is not in note input
void leve_note_input_end_all()
{
    if (!s_score) {
        return;
    }
    leve::noteInputEnd(s_score);
    for (Excerpt* excerpt : s_score->excerpts()) {
        if (excerpt->excerptScore()) {
            leve::noteInputEnd(excerpt->excerptScore());
        }
    }
}

//! Item L7e: the panel's elements forgotten, its text kept, before the engine lets a score go (leve::brailleForget).
//! Only once the panel started (the braille part is there).
void leve_braille_forget()
{
    leve::brailleForget();
}

//! Item L7f: the Braille panel and six-key input of the score kept under `key` (leve::brailleKeep, brailleBack and
//! brailleDrop): put aside with it, after leve_score_park; put back after leve_score_resume; let go with it, before
//! leve_score_drop. Only once the panel started (the braille part is there): no note input before.
void leve_braille_keep(int key)
{
    leve::brailleKeep(key);
}

void leve_braille_back(int key)
{
    leve::brailleBack(key);
}

void leve_braille_drop(int key)
{
    leve::brailleDrop(key);
}

// --- Item L7e: more than one score open in the engine. The page shows one tab at a time; the engine keeps the scores
// of the other tabs as they are (each its project, with its undo stack, parts, selections, mixer and loop), so a tab
// that comes back is the same score, with nothing read again nor done again. The page names each score by a key; a
// score it lets go (a tab closed, or past its limit) opens again from its file with its changes done again, as before.

namespace {
//! What the engine holds of an open score, which the globals above hold while it is the one open
struct KeptScore {
    std::shared_ptr<EngravingProject> project;
    MasterScore* score = nullptr;
    Excerpt* viewPart = nullptr;
    std::map<const Excerpt*, String> partFolders;
    std::vector<Excerpt*> notation;
    std::vector<Excerpt*> potential;
    std::vector<Excerpt*> rows;
    io::path_t openedFile;
    bool newScore = false;
    std::shared_ptr<leve::PlaybackKept> playback;
};
std::map<int, KeptScore> s_kept;
}

//! The open score is kept under `key`, as it is, and no score is open after it. As when another score opens, what plays
//! stops (its sequence goes) and what the playback had not heard of its selection goes. Item L7f: each notation of it
//! stays in note input or out of it, with its input state, as each desktop window keeps its own (the Braille panel's
//! six-key input goes aside with it: leve_braille_keep). Its file stays where it was opened from (the page moves it
//! aside, and back with it). Returns 1; 0 with no score open or a key kept already.
int leve_score_park(int key)
{
    if (!s_score || s_kept.count(key)) {
        return 0;
    }
    brailleChainForget();
    leve::selectionForget();
    KeptScore& kept = s_kept[key];
    kept.playback = leve::playbackKeep();
    kept.project = std::move(s_project);
    s_project = nullptr;
    kept.score = s_score;
    s_score = nullptr;
    kept.viewPart = s_viewPart;
    s_viewPart = nullptr;
    kept.partFolders = std::move(s_partFolders);
    s_partFolders.clear();
    kept.notation = std::move(s_notation);
    s_notation.clear();
    kept.potential = std::move(s_potential);
    s_potential.clear();
    kept.rows = std::move(s_rows);
    s_rows.clear();
    kept.openedFile = s_openedFile;
    s_openedFile = io::path_t();
    kept.newScore = s_newScore;
    s_newScore = false;
    s_exportScore = nullptr;
    s_exportPart = nullptr;
    s_openMixerChanged = false;
    s_openMarkedOpen = false;
    return 1;
}

//! The score kept under `key` is the open one again, as it was kept. Returns 1; 0 when a score is open (keep it first)
//! or none is kept under `key`.
int leve_score_resume(int key)
{
    auto it = s_kept.find(key);
    if (s_score || it == s_kept.end()) {
        return 0;
    }
    brailleChainForget();
    KeptScore& kept = it->second;
    s_project = std::move(kept.project);
    s_score = kept.score;
    s_viewPart = kept.viewPart;
    s_partFolders = std::move(kept.partFolders);
    s_notation = std::move(kept.notation);
    s_potential = std::move(kept.potential);
    s_rows = std::move(kept.rows);
    s_openedFile = kept.openedFile;
    s_newScore = kept.newScore;
    leve::playbackPutBack(kept.playback);
    s_kept.erase(it);
    return 1;
}

//! The score kept under `key` goes, with its parts not made yet, as leve_open lets the open score go. Returns 1; 0 when
//! none is kept under `key`.
int leve_score_drop(int key)
{
    auto it = s_kept.find(key);
    if (it == s_kept.end()) {
        return 0;
    }
    brailleChainForget();
    KeptScore& kept = it->second;
    for (Excerpt* excerpt : kept.potential) {
        if (!kept.score || !muse::contains(kept.score->excerpts(), excerpt)) {
            delete excerpt;
        }
    }
    kept.potential.clear();
    kept.score = nullptr;
    kept.project = nullptr;
    s_kept.erase(it);
    return 1;
}

//! Item L7e: what the engine has allocated now, in KB (malloc's in-use bytes): the page keeps scores while it is low.
//! (The WebAssembly memory itself only grows; what is let go is used again.)
int leve_heap_used_kb()
{
    return static_cast<int>(mallinfo().uordblks / 1024);
}

//! The selected elements of page `page`, drawn in their selection color as the desktop's view draws them
//! (EngravingItem::curColor out of printing), in the units and the form of leve_page_json: the page draws them over
//! itself. Null when the page has none. The caller frees the result with leve_free. Item L10m6: with `region` (x, y,
//! width, height on the page, in its units), only the selected elements in it (Page::items, as leve_page_region_json).
static char* selectionJsonOf(int page, const RectF* region)
{
    Score* score = drawnScore();
    if (!score || page < 0 || page >= static_cast<int>(score->npages())) {
        return nullptr;
    }
    Page* p = score->pages().at(page);
    std::vector<EngravingItem*> items;
    for (EngravingItem* item : p->items(p->ldata()->bbox())) {
        if (item->selected() && item->isInteractionAvailable()) {
            items.push_back(item);
        }
    }
    //! Paint::paintItems' order. Item L10m6: all the page's selected elements sorted, then those out of the region left
    //! out, so that the region's come in the whole page's order (std::sort is not stable: as leve_page_region_json).
    std::sort(items.begin(), items.end(), elementLessThan);
    if (region && !items.empty()) {
        const double toEngine = mu::engraving::DPI / DrawData::CANVAS_DPI;
        const RectF frame(region->x() * toEngine, region->y() * toEngine, region->width() * toEngine, region->height() * toEngine);
        std::unordered_set<const EngravingItem*> inside;
        if (frame.isValid()) {
            for (const EngravingItem* item : p->items(frame)) {
                inside.insert(item);
            }
        }
        items.erase(std::remove_if(items.begin(), items.end(), [&inside](const EngravingItem* item) { return !inside.count(item); }),
                    items.end());
    }
    if (items.empty()) {
        return nullptr;
    }

    std::shared_ptr<rendering::IScoreRenderer> renderer
        = modularity::globalIoc()->resolve<rendering::IScoreRenderer>(MODULE);
    std::shared_ptr<BufferedPaintProvider> provider = std::make_shared<BufferedPaintProvider>();
    const bool wasPrinting = score->printing();
    score->setPrinting(false);
    {
        //! As Paint::paintScore sets the painter up for leve_page_json (isSetViewport, one page)
        Painter painter(provider, "leve");
        painter.setAntialiasing(true);
        const SizeF size = p->ldata()->bbox().size() / mu::engraving::DPI;
        painter.setViewport(RectF(0.0, 0.0, std::lrint(size.width() * DrawData::CANVAS_DPI), std::lrint(size.height() * DrawData::CANVAS_DPI)));
        painter.setWindow(RectF(0.0, 0.0, std::lrint(size.width() * mu::engraving::DPI), std::lrint(size.height() * mu::engraving::DPI)));
        painter.beginObject("page_" + std::to_string(page));
        rendering::PaintOptions opt;
        opt.isPrinting = false;
        for (const EngravingItem* item : items) {
            renderer->paintItem(painter, item, opt);
        }
        painter.endObject();
    }
    score->setPrinting(wasPrinting);

    textsDrawn(*provider->drawData(), provider->drawData()->item);
    ByteArray json = withTextRuns(DrawDataJson::toJson(provider->drawData(), false), *provider->drawData());
    char* out = static_cast<char*>(std::malloc(json.size() + 1));
    std::memcpy(out, json.constData(), json.size());
    out[json.size()] = 0;
    return out;
}

char* leve_selection_page_json(int page)
{
    return selectionJsonOf(page, nullptr);
}

//! Item L10m6: the selected elements of the part of page `page` at (x, y), `width` by `height` in the units of
//! leve_page_json, drawn as leve_selection_page_json draws them: the page asks for the selection of only the part it
//! asks for of the one page of a continuous view (leve_page_region_json). Null when that part has none. Freed with
//! leve_free.
char* leve_selection_region_json(int page, double x, double y, double width, double height)
{
    const RectF region(x, y, width, height);
    return selectionJsonOf(page, &region);
}

//! Item L10m4: the panel of the horizontal continuous view, which the desktop paints over the score at the left of the
//! view (ContinuousPanel::paint, src/notationscene/qml/MuseScore/NotationScene/continuouspanel.cpp): the staff lines,
//! the barline, the instruments' names, the clef, key and time signature of the measure there, and its number, in the
//! invisible color. `x` is where the view's left edge is on the page and `width` the panel's width the call before gave
//! (0 at first: ContinuousPanel::m_width), both in the units of leve_page_json. Gives "width", the width to give the
//! next call, and "keep": [from, to], the `x` from which and up to which (not included) the next call gives the same
//! (null: unknown). With the panel shown, "rect" and "bg", [x, y, w, h], what it covers and its background (which the
//! page fills in its paper's color: NotationConfiguration::foregroundColor), and its draw commands in the form of
//! leve_page_json, their x from the view's left edge; otherwise "none": true. Null out of the horizontal continuous
//! view. Freed with leve_free.
char* leve_continuous_panel(double x, double width)
{
    Score* score = drawnScore();
    if (!score || score->layoutMode() != LayoutMode::LINE || score->pages().empty()) {
        return nullptr;
    }
    const double toEngine = mu::engraving::DPI / DrawData::CANVAS_DPI;
    const double scale = DrawData::CANVAS_DPI / mu::engraving::DPI;
    //! (the view's left edge on the canvas: the one page of the horizontal view is at its origin)
    const double offsetPanel = x * toEngine;
    double panelWidth = width * toEngine;
    const auto number = [scale](double value) { return std::to_string(value * scale); };
    const auto range = [&number](double from, double to) { return "[" + number(from) + ", " + number(to) + "]"; };
    const auto none = [&](const std::string& keep) {
        return copyText("{\"none\": true, \"width\": " + number(panelWidth) + ", \"keep\": " + keep + "}");
    };

    Measure* measure = score->firstMeasure();
    measure = measure ? measure->coveringMMRestOrThis() : nullptr;
    System* system = measure ? measure->system() : nullptr;
    if (!system) {
        return none(range(-1e9, 1e9));
    }
    const double spatium = score->style().spatium();
    if (panelWidth <= 0) {
        panelWidth = measure->first()->x();
    }

    //! The panel's height, for the whole system
    double height = 6 * spatium;
    double y = system->staffYpage(0) + system->page()->pos().y();
    double y2 = 0.0;
    const size_t staffCount = score->nstaves();
    for (staff_idx_t i = 0; i < staffCount; ++i) {
        SysStaff* ss = system->staff(i);
        if (!ss->show() || !score->staff(i)->show()) {
            continue;
        }
        y2 = ss->y() + ss->bbox().height();
    }
    height += y2 + 6 * spatium;
    y -= 6 * spatium;

    //! The measure at the panel's right edge: the first staff lines there
    Page* page = score->pages().front();
    std::vector<EngravingItem*> el = page->items(RectF(offsetPanel + panelWidth, y, 1, height));
    if (el.empty()) {
        return none("null");
    }
    std::stable_sort(el.begin(), el.end(), elementLessThan);
    const bool showInvisible = score->isShowInvisible();
    const StaffLines* found = nullptr;
    for (const EngravingItem* e : el) {
        if (!e->visible() && !showInvisible) {
            continue;
        }
        if (e->isStaffLines()) {
            found = toStaffLines(e);
            break;
        }
    }
    Segment* seg = found ? score->tick2segmentMM(found->measure()->tick()) : nullptr;
    if (!seg) {
        return none("null");
    }
    const Measure* currentMeasure = found->measure();
    //! (Page::items finds the staff lines whose rectangle the 1 wide one at the panel's edge meets: one unit kept off
    //! each end, where the next measure's may be found first)
    const RectF lines = found->pageBoundingRect();
    const bool first = currentMeasure == score->firstMeasure();
    //! Not shown while the first measure starts in the view (the names on the page are in view)
    if (first && currentMeasure->canvasX() > offsetPanel) {
        return none(range(lines.left() + 1 - panelWidth, std::min(lines.right() - 2 - panelWidth, currentMeasure->canvasX())));
    }

    const Fraction tick = currentMeasure->tick();
    const Fraction currentTimeSigFraction = currentMeasure->timesig();
    const std::shared_ptr<rendering::IScoreRenderer>& renderer = score->renderer();

    //! The first pass: each element's widest
    double lineWidthName = 0;
    double widthClef = 0;
    double widthKeySig = 0;
    double widthTimeSig = 0;
    const double xPosTimeSig = 0;
    std::vector<Text*> names(staffCount, nullptr);
    std::vector<Clef*> clefs(staffCount, nullptr);
    std::vector<KeySig*> keySigs(staffCount, nullptr);
    std::vector<TimeSig*> timeSigs(staffCount, nullptr);
    std::vector<BarLine*> barLines(staffCount, nullptr);
    Text* measureNumber = Factory::createText(seg, TextStyleType::DEFAULT, false);
    measureNumber->setFlag(ElementFlag::MOVABLE, false);
    measureNumber->setFamily(u"FreeSans");
    measureNumber->setSizeIsSpatiumDependent(true);

    for (const EngravingItem* e : el) {
        if ((!e->visible() && !showInvisible) || !e->isStaffLines()) {
            continue;
        }
        const staff_idx_t staffIdx = e->staffIdx();
        const Staff* currentStaff = score->staff(staffIdx);
        const Instrument* instrument = currentStaff->part()->instrument(tick);

        // Staff name
        const StaffNameList& staffNamesLong = instrument->longNames();
        String staffName = staffNamesLong.empty() ? String() : staffNamesLong.front().name();
        if (staffName.empty()) {
            const StaffNameList& staffNamesShort = instrument->shortNames();
            staffName = staffNamesShort.empty() ? String() : staffNamesShort.front().name();
        }
        Text*& nameText = names[staffIdx];
        if (!nameText) {
            nameText = Factory::createText(seg, TextStyleType::DEFAULT, false);
            nameText->setFlag(ElementFlag::MOVABLE, false);
            nameText->setFamily(u"FreeSans");
            nameText->setSizeIsSpatiumDependent(true);
        }
        nameText->setParent(seg);
        nameText->setXmlText(staffName);
        nameText->setTrack(e->track());
        nameText->mutldata()->reset();
        renderer->layoutItem(nameText);
        nameText->setPlainText(nameText->plainText());
        nameText->mutldata()->reset();
        renderer->layoutItem(nameText);
        if (nameText->width() > lineWidthName && !nameText->xmlText().empty()) {
            lineWidthName = nameText->width();
        }

        // Clef
        Clef*& clef = clefs[staffIdx];
        if (!clef) {
            clef = Factory::createClef(seg, false);
            clef->setTrack(e->track());
        }
        clef->setParent(seg);
        clef->setClefType(currentStaff->clef(tick));
        clef->mutldata()->reset();
        renderer->layoutItem(clef);
        widthClef = std::max(widthClef, clef->width());

        // Key signature
        KeySig*& keySig = keySigs[staffIdx];
        if (!keySig) {
            keySig = Factory::createKeySig(seg, false);
            keySig->setHideNaturals(true);
            keySig->setTrack(e->track());
        }
        keySig->setParent(seg);
        keySig->setKeySigEvent(currentStaff->keySigEvent(tick));
        keySig->mutldata()->reset();
        renderer->layoutItem(keySig);
        widthKeySig = std::max(widthKeySig, keySig->width());

        // Time signature: the staff's own, or the measure's
        TimeSig*& timeSig = timeSigs[staffIdx];
        if (!timeSig) {
            timeSig = Factory::createTimeSig(seg, false);
            timeSig->setTrack(e->track());
        }
        timeSig->setParent(seg);
        if (TimeSig* currentTimeSig = currentStaff->timeSig(tick)) {
            timeSig->setFrom(currentTimeSig);
        } else {
            timeSig->setSig(currentTimeSigFraction, TimeSigType::NORMAL);
        }
        timeSig->mutldata()->reset();
        renderer->layoutItem(timeSig);
        widthTimeSig = std::max(widthTimeSig, timeSig->width());

        // Barline
        BarLine*& barLine = barLines[staffIdx];
        if (!barLine) {
            barLine = Factory::createBarLine(seg, false);
            barLine->setBarLineType(BarLineType::NORMAL);
            barLine->setTrack(e->track());
        }
        barLine->setParent(seg);
        barLine->setSpanStaff(currentStaff->barLineSpan());
        barLine->setSpanFrom(currentStaff->barLineFrom());
        barLine->setSpanTo(currentStaff->barLineTo());
        barLine->mutldata()->reset();
        renderer->layoutItem(barLine);
    }

    const double clefLeftMargin = score->style().styleMM(Sid::clefLeftMargin);
    const double keySigLeftMargin = score->style().styleMM(Sid::keysigLeftMargin);
    const double timeSigLeftMargin = score->style().styleMM(Sid::timesigLeftMargin);
    const double leftMarginTotal = clefLeftMargin + keySigLeftMargin + timeSigLeftMargin;
    const double panelRightPadding = 5;

    //! The new width (the desktop's oldWidth starts at 0 on each paint: the width is always the new one)
    double newWidth = widthClef + widthKeySig + widthTimeSig + leftMarginTotal + panelRightPadding;
    lineWidthName += spatium + clefLeftMargin + widthClef;
    if (newWidth < lineWidthName) {
        newWidth = lineWidthName;
    }
    panelWidth = newWidth;
    RectF bg(0, y, panelWidth, height);
    bg.setWidth(widthClef + widthKeySig + widthTimeSig + leftMarginTotal + panelRightPadding);

    const Color color = currentMeasure->configuration()->invisibleColor();
    measureNumber->setXmlText(String(u"#%1").arg(currentMeasure->no() + 1));
    measureNumber->setColor(color);
    measureNumber->mutldata()->reset();
    renderer->layoutText1(measureNumber);
    //! What it covers: the desktop paints on the whole view, and the measure number may reach past the panel's width
    //! (as a long name may past its background)
    const RectF rect(0, y, std::max(panelWidth, clefLeftMargin + widthClef + measureNumber->ldata()->bbox().right() + spatium), height);

    std::shared_ptr<BufferedPaintProvider> provider = std::make_shared<BufferedPaintProvider>();
    const bool wasPrinting = score->printing();
    score->setPrinting(false);
    {
        //! As leve_selection_page_json sets the painter up, the view's left edge at the page's
        Painter painter(provider, "leve");
        painter.setAntialiasing(true);
        const SizeF size = page->ldata()->bbox().size() / mu::engraving::DPI;
        painter.setViewport(RectF(0.0, 0.0, std::lrint(size.width() * DrawData::CANVAS_DPI), std::lrint(size.height() * DrawData::CANVAS_DPI)));
        painter.setWindow(RectF(0.0, 0.0, std::lrint(size.width() * mu::engraving::DPI), std::lrint(size.height() * mu::engraving::DPI)));
        painter.beginObject("page_0");
        rendering::PaintOptions opt;
        opt.isPrinting = false;

        // Measure number (laid out above)
        PointF pos(clefLeftMargin + widthClef, y + measureNumber->height());
        painter.translate(pos);
        renderer->drawItem(measureNumber, &painter, opt);
        painter.translate(-pos);

        //! The second pass draws them
        for (const EngravingItem* e : el) {
            if ((!e->visible() && !showInvisible) || !e->isStaffLines()) {
                continue;
            }
            painter.save();
            const staff_idx_t staffIdx = e->staffIdx();
            const Staff* currentStaff = score->staff(staffIdx);
            pos = PointF(0.0, e->pagePos().y());
            painter.translate(pos);

            // Staff lines
            StaffLines newStaffLines(*toStaffLines(e));
            newStaffLines.setParent(seg->measure());
            newStaffLines.setTrack(e->track());
            {
                rendering::score::LayoutContext cntx(newStaffLines.score());
                rendering::score::TLayout::layoutForWidth(&newStaffLines, bg.width(), cntx);
            }
            newStaffLines.setColor(color);
            renderer->drawItem(&newStaffLines, &painter, opt);

            // Barline
            BarLine* barLine = barLines[staffIdx];
            barLine->setColor(color);
            renderer->drawItem(barLine, &painter, opt);

            // Staff name
            if (currentStaff->part()->staff(0) == currentStaff) {
                pos = PointF(clefLeftMargin + widthClef, -spatium * 2);
                painter.translate(pos);
                names[staffIdx]->setColor(color);
                renderer->drawItem(names[staffIdx], &painter, opt);
                painter.translate(-pos);
            }

            double posX = 0.0;

            // Clef
            Clef* clef = clefs[staffIdx];
            clef->setColor(color);
            posX += clefLeftMargin;
            const PointF clefPos(posX, clef->pos().y());
            painter.translate(clefPos);
            renderer->drawItem(clef, &painter, opt);
            painter.translate(-clefPos);
            posX += widthClef;

            // Key signature
            KeySig* keySig = keySigs[staffIdx];
            keySig->setColor(color);
            posX += keySigLeftMargin;
            const PointF ksPos(posX, 0.0);
            painter.translate(ksPos);
            renderer->drawItem(keySig, &painter, opt);
            painter.translate(-ksPos);

            posX += widthKeySig + xPosTimeSig;

            // Time signature
            TimeSig* timeSig = timeSigs[staffIdx];
            timeSig->setColor(color);
            posX += timeSigLeftMargin;
            const PointF tsPos(posX, 0.0);
            painter.translate(tsPos);
            renderer->drawItem(timeSig, &painter, opt);
            painter.translate(-tsPos);

            painter.restore();
        }
        painter.endObject();
    }
    score->setPrinting(wasPrinting);
    delete measureNumber;
    muse::DeleteAll(names);
    muse::DeleteAll(clefs);
    muse::DeleteAll(keySigs);
    muse::DeleteAll(timeSigs);
    muse::DeleteAll(barLines);

    double from = lines.left() + 1 - panelWidth;
    if (first) {
        from = std::max(from, currentMeasure->canvasX());
    }
    textsDrawn(*provider->drawData(), provider->drawData()->item);
    ByteArray json = withTextRuns(DrawDataJson::toJson(provider->drawData(), false), *provider->drawData());
    const std::string head = "{\"width\": " + number(panelWidth) + ", \"keep\": " + range(from, lines.right() - 2 - panelWidth)
                             + ", \"rect\": [" + number(rect.x()) + ", " + number(rect.y()) + ", " + number(rect.width()) + ", "
                             + number(rect.height()) + "], \"bg\": [" + number(bg.x()) + ", " + number(bg.y()) + ", "
                             + number(bg.width()) + ", " + number(bg.height()) + "], ";
    const std::string drawn(reinterpret_cast<const char*>(json.constData()), json.size());
    return copyText(head + (drawn.size() > 1 && drawn[0] == '{' ? drawn.substr(1) : "}"));
}

//! A tag of the score's information (File > Project properties), such as workTitle, in UTF-8; empty when it has
//! none. The caller frees the result with leve_free.
char* leve_meta_tag(const char* tag)
{
    std::string value = s_score && tag ? s_score->metaTag(String::fromUtf8(tag)).toStdString() : std::string();
    char* out = static_cast<char*>(std::malloc(value.size() + 1));
    std::memcpy(out, value.c_str(), value.size() + 1);
    return out;
}

//! The warnings the desktop app shows in a window while it opens the score the last leve_open opened, in order, as
//! JSON: [{"title", "text"}] (item L4l). The importers show them with MessageBox::warning, which the engine has
//! without its window (patch 0022): a Capella file with an error says "Import failed: <error>", and the app opens
//! what was read once the user answers OK. In English, as the engine has no translations. Freed with leve_free.
char* leve_open_warnings()
{
    std::string json = "[";
    for (const auto& [title, text] : MessageBox::shownWarnings()) {
        if (json.size() > 1) {
            json += ',';
        }
        json += "{\"title\":" + jsonText(String::fromStdString(title)) + ",\"text\":" + jsonText(String::fromStdString(text)) + "}";
    }
    return copyText(json + "]");
}

//! When the last leve_open did not open its file (0): what the importer said, which the desktop app writes in its
//! window for a file it cannot read (ProjectActionsController::warnProjectCannotBeOpened), such as MNX's "File is not
//! a valid MNX document."; empty when it said nothing, where the app writes its default text (item L4c). In English,
//! as the engine has no translations. Freed with leve_free.
char* leve_open_error()
{
    return copyText(s_openError);
}

//! ... and the code it said that with (item L4o3): engravingerrors.h's Err (2002 FileNotFound, 2003 FileOpenError,
//! 2010 FileCriticallyCorrupted...) or Ret::Code (1, an unknown error); 0 when the last leve_open opened its file.
int leve_open_error_code()
{
    return s_openErrorCode;
}

//! The open score's parts (items L7 and L7a), as JSON: {"view": the part shown (its index in "excerpts", or -1 for the
//! score), "excerpts": [{"name", "open", "file"}] (the score's parts in the desktop's MasterNotation order: the tabs
//! are the score and the open ones, in this order, as NotationSwitchListModel::loadNotations; "file" is the part's
//! place in the score's own order, the saved file's), "dialog": [{"name", "excerpt", "inited", "custom", "empty"}]
//! (the rows of File > Parts, PartListModel: the parts and, with "excerpt" -1, the ones not made yet; "inited": made,
//! so it can be reset; "custom": made by the user, so it can be deleted; "empty": without instruments, so deleting or
//! resetting it asks nothing), "potential": [{"part", "name"}] (each part not made yet, by the index of its
//! instrument in the score, for leve_parts_names)}. The caller frees the result with leve_free.
char* leve_parts()
{
    std::string json = "{\"view\": ";
    auto viewAt = std::find(s_notation.begin(), s_notation.end(), s_viewPart);
    json += std::to_string(s_viewPart && viewAt != s_notation.end() ? static_cast<int>(viewAt - s_notation.begin()) : -1);
    json += ", \"excerpts\": [";
    for (size_t i = 0; i < s_notation.size(); ++i) {
        const size_t file = s_score ? muse::indexOf(s_score->excerpts(), s_notation[i]) : muse::nidx;
        json += std::string(i ? ", " : "") + "{\"name\": " + jsonText(s_notation[i]->name()) + ", \"open\": "
                + (isPartOpen(s_notation[i]) ? "true" : "false") + ", \"file\": "
                + std::to_string(file == muse::nidx ? -1 : static_cast<int>(file)) + "}";
    }
    json += "], \"dialog\": [";
    for (size_t i = 0; i < s_rows.size(); ++i) {
        const Excerpt* row = s_rows[i];
        auto at = std::find(s_notation.begin(), s_notation.end(), row);
        json += std::string(i ? ", " : "") + "{\"name\": " + jsonText(row->name()) + ", \"excerpt\": "
                + std::to_string(at != s_notation.end() ? static_cast<int>(at - s_notation.begin()) : -1)
                + ", \"inited\": " + (at != s_notation.end() ? "true" : "false")
                + ", \"custom\": " + (row->custom() ? "true" : "false")
                + ", \"empty\": " + (row->parts().empty() ? "true" : "false") + "}";
    }
    json += "], \"potential\": [";
    for (size_t i = 0; i < s_potential.size(); ++i) {
        const size_t part = muse::indexOf(s_score->parts(), s_score->partById(s_potential[i]->initialPartId()));
        json += std::string(i ? ", " : "") + "{\"part\": " + std::to_string(part == muse::nidx ? -1 : static_cast<int>(part))
                + ", \"name\": " + jsonText(s_potential[i]->name()) + "}";
    }
    json += "]";
    //! The undo stack (item L7c): the name of the change Undo and Redo would undo and redo (null when there is
    //! none: the item is off), its place ("index", UndoStack::currentIndex: it moves with every change, undo and
    //! redo), and whether it is back where the score was opened (UndoStack::isClean: NotationProject's needSave)
    const UndoStack* stack = s_score ? s_score->undoStack() : nullptr;
    //! The name with its arguments put in ("Hide voice 2", item L5l4): the engine has no translations, so the English.
    //! Item L10b: a name with a count ("Add %Ln measure(s)") has it put in, as Qt's tr does for a text it has no
    //! translation of ("Add 3 measure(s)"); the page translates it by its plural forms
    auto actionName = [](const UndoMacro* macro) {
        if (!macro) {
            return std::string("null");
        }
        String name = macro->actionName().translated();
        if (macro->actionName().defaultN >= 0) {
            name.replace(u"%Ln", String::number(macro->actionName().defaultN));
        }
        return jsonText(name);
    };
    json += ", \"undo\": " + actionName(stack ? stack->last() : nullptr) + ", \"redo\": "
            + actionName(stack ? stack->next() : nullptr) + ", \"index\": "
            + std::to_string(stack ? static_cast<int>(stack->currentIndex()) : 0) + ", \"clean\": "
            + (!stack || stack->isClean() ? "true" : "false");
    //! Item L10m: of the notation shown, View > Show's settings (NotationInteraction::scoreConfig) as "show", the sum
    //! of 1 Show invisible, 2 Show formatting, 4 Show frames, 8 Show page margins, 16 Show sound flags and 32 Mark
    //! irregular measures, and the status bar's Concert pitch (the style's concertPitch)
    if (const Score* shown = drawnScore()) {
        const int show = (shown->isShowInvisible() ? 1 : 0) | (shown->showUnprintable() ? 2 : 0) | (shown->showFrames() ? 4 : 0)
                         | (shown->showPageborders() ? 8 : 0) | (shown->showSoundFlags() ? 16 : 0)
                         | (shown->markIrregularMeasures() ? 32 : 0);
        json += ", \"show\": " + std::to_string(show) + ", \"concertPitch\": "
                + (shown->style().styleB(Sid::concertPitch) ? "true" : "false");
        //! Item L10m2: its view mode (the status bar's: NotationStatusBarModel's ALL_VIEW_MODE_MAP, "page",
        //! "continuous" the horizontal continuous view, "single" the vertical one; "float" and "fixed" the views the
        //! status bar has not), and the size of its paper in the units of the pages (the style's page size, which the
        //! zoom's fits take: NotationViewInputController::doZoomToPageWidth)
        const LayoutMode mode = shown->layoutMode();
        json += std::string(", \"viewMode\": \"")
                + (mode == LayoutMode::LINE ? "continuous" : mode == LayoutMode::SYSTEM ? "single" : mode == LayoutMode::FLOAT ? "float"
                   : mode == LayoutMode::HORIZONTAL_FIXED ? "fixed" : "page")
                + "\", \"paper\": [" + std::to_string(shown->style().styleD(Sid::pageWidth) * DrawData::CANVAS_DPI) + ", "
                + std::to_string(shown->style().styleD(Sid::pageHeight) * DrawData::CANVAS_DPI) + "]";
    }
    json += "}";
    return copyText(json);
}

//! The notation shown becomes the part `excerpt` (an index of leve_parts' "excerpts"), or the score itself with -1
//! (GlobalContext::setCurrentNotation: a part shown is open; PlaybackController::setNotation: its mute and solo play).
//! Returns 1, or 0 for a part the score does not have.
int leve_view(int excerpt)
{
    if (!s_score) {
        return 0;
    }
    if (excerpt >= static_cast<int>(s_notation.size()) || (excerpt < 0 && excerpt != -1)) {
        return 0;
    }
    Excerpt* part = excerpt >= 0 ? s_notation[static_cast<size_t>(excerpt)] : nullptr;
    if (part && !part->excerptScore()) {
        return 0;
    }
    if (part && !part->excerptScore()->isOpen()) {
        //! MasterNotation::setExcerptIsOpen
        part->excerptScore()->setIsOpen(true);
        part->excerptScore()->doLayout();
    }
    showPart(part);
    return 1;
}

//! Opens parts the score has, by their indices in leve_parts' "excerpts" (comma separated), as PartListModel::
//! openExcerpts (the tools use it; File > Parts opens its rows with leve_parts_open_rows). Returns 1.
int leve_parts_open(const char* list)
{
    if (!s_score) {
        return 0;
    }
    std::vector<Excerpt*> rows;
    for (const int index : numbers(list)) {
        if (index >= 0 && index < static_cast<int>(s_notation.size()) && s_notation[static_cast<size_t>(index)]->excerptScore()) {
            rows.push_back(s_notation[static_cast<size_t>(index)]);
        }
    }
    if (rows.empty()) {
        return 0;
    }
    openExcerpts(rows);
    return 1;
}

//! File > Parts opened (PartListModel::load): its rows, sorted anew. Returns 1.
int leve_parts_load()
{
    if (!s_score) {
        return 0;
    }
    loadRows();
    return 1;
}

//! File > Parts > Open selected (the rows chosen, in their order) or Open all (every row): `rows` are indices of
//! leve_parts' "dialog", comma separated. A row not made yet is made (MasterScore::initAndAddExcerpt), at the end of
//! the score's parts, as one not open yet (PartListModel::openExcerpts). Returns 1, or 0 for no row.
int leve_parts_open_rows(const char* rows)
{
    std::vector<Excerpt*> chosen;
    for (const int row : numbers(rows)) {
        if (isRow(row)) {
            chosen.push_back(s_rows[static_cast<size_t>(row)]);
        }
    }
    if (chosen.empty()) {
        return 0;
    }
    openExcerpts(chosen);
    return 1;
}

//! File > Parts > Create new part (PartListModel::createNewPart): a part without instruments, named `baseName`
//! ("Part", in the app's language) or "<baseName> (1)", "(2)"… when taken, made at once at the end of the score's
//! parts (MasterNotation::createEmptyExcerpt and setExcerpts) and as the last row. Returns its row.
int leve_part_create(const char* baseName)
{
    if (!s_score || !baseName) {
        return -1;
    }
    Excerpt* excerpt = new Excerpt(s_score);
    excerpt->setName(formatUniqueExcerptName(String::fromUtf8(baseName), rowLowerNames()));
    return insertNewExcerpt(s_rows.size(), excerpt);
}

//! A row's … > Duplicate (PartListModel::copyPart): a copy of the part (ExcerptNotation::clone: a part made by the
//! user), named "<name> <copyWord>" ("(copy)" in the app's language), made at once, as the row after it. Returns
//! its row.
int leve_part_duplicate(int row, const char* copyWord)
{
    if (!isRow(row) || !copyWord) {
        return -1;
    }
    Excerpt* copy = new Excerpt(*s_rows[static_cast<size_t>(row)]);
    copy->markAsCustom();
    const String baseName = copy->name() + u" " + String::fromUtf8(copyWord);
    copy->setName(formatUniqueExcerptName(baseName, rowLowerNames()));
    return insertNewExcerpt(static_cast<size_t>(row) + 1, copy);
}

//! A row's … > Rename (PartListModel::setPartTitle): a name not empty and no other row's (in any case). A part made
//! is renamed by an undoable change of the score, "Rename part" (ChangeExcerptTitle: also its name on its pages);
//! one not made yet only keeps the name for when it is made. Returns 1 for the first, 2 for the second, and 0 when
//! the name stays (the same, or not allowed).
int leve_part_rename(int row, const char* name)
{
    if (!isRow(row) || !name) {
        return 0;
    }
    Excerpt* excerpt = s_rows[static_cast<size_t>(row)];
    const String title = String::fromUtf8(name);
    if (excerpt->name() == title || title.empty()) {
        return 0;
    }
    const String lower = title.toLower();
    for (size_t i = 0; i < s_rows.size(); ++i) {
        if (static_cast<int>(i) != row && s_rows[i]->name().toLower() == lower) {
            return 0;
        }
    }
    //! ExcerptNotation::undoSetName: without a score of its own (not made yet), only the name
    Score* partScore = muse::contains(s_notation, excerpt) ? excerpt->excerptScore() : nullptr;
    if (!partScore) {
        excerpt->setName(title);
        return 2;
    }
    //: Means: "edit the name of a part score"
    partScore->startCmd(TranslatableString("undoableAction", "Rename part"));
    partScore->undo(new ChangeExcerptTitle(excerpt, title));
    partScore->endCmd();
    return 1;
}

//! A row's … > Reset, for a part made (MasterNotation::resetExcerpt): the part is made again from the score, in one
//! undoable change, "Reset part"; it goes to the end of the score's parts (the saved file's order) but keeps its
//! place in the tabs, open or not as it was, with its mute and solo. Returns 1.
int leve_part_reset(int row)
{
    if (!isRow(row)) {
        return 0;
    }
    Excerpt* oldExcerpt = s_rows[static_cast<size_t>(row)];
    auto at = std::find(s_notation.begin(), s_notation.end(), oldExcerpt);
    if (at == s_notation.end()) {
        return 0;
    }
    s_score->startCmd(TranslatableString("undoableAction", "Reset part"));

    s_score->deleteExcerpt(oldExcerpt);
    Excerpt* newExcerpt = new Excerpt(*oldExcerpt, false);
    s_score->initAndAddExcerpt(newExcerpt, false);
    newExcerpt->excerptScore()->setIsOpen(oldExcerpt->excerptScore()->isOpen());

    //! ExcerptNotation::reinit: the same notation (its place, its view and its mute and solo), with the new part
    *at = newExcerpt;
    s_rows[static_cast<size_t>(row)] = newExcerpt;
    auto folder = s_partFolders.find(oldExcerpt);
    if (folder != s_partFolders.end()) {
        s_partFolders[newExcerpt] = folder->second;
        s_partFolders.erase(folder);
    }
    leve::playbackAudioSettings().movePart(oldExcerpt, newExcerpt);

    s_score->setExcerptsChanged(false);
    s_score->endCmd();

    if (s_viewPart == oldExcerpt) {
        showPart(newExcerpt);
    }
    return 1;
}

//! A row's … > Delete, for a part the user made (PartListModel::doRemovePart): it leaves the score (setExcerpts) and
//! the dialog; when it was shown, the score is. Returns 1.
int leve_part_remove(int row)
{
    if (!isRow(row)) {
        return 0;
    }
    Excerpt* excerpt = s_rows[static_cast<size_t>(row)];
    const bool wasShown = s_viewPart == excerpt;
    std::vector<Excerpt*> excerpts = s_notation;
    if (muse::remove(excerpts, excerpt)) {
        setExcerpts(excerpts);
    }
    s_rows.erase(s_rows.begin() + row);
    if (wasShown) {
        showPart(nullptr);
    }
    return 1;
}

//! Edit > Undo (`undo` 1) or Redo (0) of the score's undo stack, the one its parts share (NotationUndoStack::undo
//! and redo: Score::undoRedo of the notation shown), item L7c. Then, as the desktop's listeners of the score's
//! changes: MasterNotation::updateExcerpts; File > Parts' rows sorted anew (PartListModel::load when it opens next:
//! a part gone may be deleted by a later change); and the score shown when the part shown is no longer a tab
//! (NotationSwitchListModel::loadNotations). Returns 1, or 0 when there is nothing to undo or redo.
//! Item L9a: and, as the undo stack's stackChanged does, NotationInteraction::notifyAboutSelectionChangedIfNeed (the
//! UndoMacro put back the selection and the input state it kept): out of note input the input state follows the
//! selection. `selectionChanged`, when given, is whether it notified.
static int undoRedo(bool undo, bool* selectionChanged)
{
    if (!s_score) {
        return 0;
    }
    const UndoStack* stack = s_score->undoStack();
    if (undo ? !stack->canUndo() : !stack->canRedo()) {
        return 0;
    }
    Score* shown = s_viewPart && s_viewPart->excerptScore() ? s_viewPart->excerptScore() : s_score;
    //! (item L10c: while a text is edited, with its edit data, m_undoStack->undo(&m_editData), the editing going on)
    shown->undoRedo(undo, leve::textEditData(shown));
    const bool notified = leve::noteInputSelectionNotify(shown);
    if (selectionChanged) {
        *selectionChanged = notified;
    }
    updateExcerpts();
    syncTracks();
    loadRows();
    if (s_viewPart && !muse::contains(s_notation, s_viewPart)) {
        showPart(nullptr);
    }
    return 1;
}

int leve_undo(int undo)
{
    //! Item L10c: done again, an Undo or Redo kept as ['undo'] or ['redo'] was done with no text edited (one done
    //! while a text was edited is kept with what it read, leve_action_replay): a text left edited by the action before it,
    //! whose editing ended by a click, ends here as it did then
    if (Score* shown = drawnScore()) {
        if (leve::textEditing(shown)) {
            leve::editEnd(shown);
        }
    }
    return undoRedo(undo != 0, nullptr);
}

//! Item L10i3: the History panel's list (UndoHistoryModel): the name of the change that led to each state of the undo
//! stack after the first ("File opened", which the page writes), as leve_parts names them (UndoStack::lastAtIndex), and
//! the state the score is in (UndoStack::currentIndex: the row with the tick).
char* leve_undo_history()
{
    const UndoStack* stack = s_score ? s_score->undoStack() : nullptr;
    std::string json = "{\"index\": " + std::to_string(stack ? static_cast<int>(stack->currentIndex()) : 0) + ", \"names\": [";
    for (size_t idx = 1; stack && idx <= stack->size(); ++idx) {
        const UndoMacro* macro = stack->lastAtIndex(idx);
        String name = macro ? macro->actionName().translated() : String();
        if (macro && macro->actionName().defaultN >= 0) {
            name.replace(u"%Ln", String::number(macro->actionName().defaultN));
        }
        json += std::string(idx > 1 ? ", " : "") + jsonText(name);
    }
    json += "]}";
    return copyText(json);
}

//! Item L10i3: a row of the History panel clicked (UndoHistoryModel::undoRedoToIndex): NotationInteraction::
//! undoRedoToIndex ends the element edited, then NotationUndoStack::undoRedoToIndex undoes or redoes, in the notation
//! shown, until the stack is at `index`, and tells of the change once (here: what undoRedo does after one undo or
//! redo). Returns 1, or 0 when the stack is already there or `index` is past it.
int leve_undo_to(int index)
{
    if (!s_score || index < 0) {
        return 0;
    }
    Score* shown = s_viewPart && s_viewPart->excerptScore() ? s_viewPart->excerptScore() : s_score;
    if (leve::editing(shown) || leve::textEditing(shown)) {
        leve::editEnd(shown);
    }
    const UndoStack* stack = s_score->undoStack();
    const size_t idx = static_cast<size_t>(index);
    if (idx > stack->size() || stack->currentIndex() == idx) {
        return 0;
    }
    while (stack->currentIndex() > idx && stack->canUndo()) {
        shown->undoRedo(true, nullptr);
    }
    while (stack->currentIndex() < idx && stack->canRedo()) {
        shown->undoRedo(false, nullptr);
    }
    leve::noteInputSelectionNotify(shown);
    updateExcerpts();
    syncTracks();
    loadRows();
    if (s_viewPart && !muse::contains(s_notation, s_viewPart)) {
        showPart(nullptr);
    }
    return 1;
}

// --- Item L9a: the actions that write the score, by MuseScore's codes (leveedit.cpp, the engine's part "edit").

//! Item L10h5: Staff/Part properties may replace the instrument: the parts' lists and the tracks again, as after Undo
static const char STAFF_PROPERTIES_CODE[] = "staff-properties";
static void partsChanged()
{
    updateExcerpts();
    syncTracks();
    loadRows();
}

static const char UNDO_CODE[] = "action://notation/undo";
static const char REDO_CODE[] = "action://notation/redo";

//! What an action reads besides the score, kept before it to do it again in the score opened anew the same way: "S "
//! the selection (leve::selectionSave), "I " the input state (leve::noteInputStateSave), and "V " the view where the
//! note input starts without a selection, when the page gave one
static std::string actionState(Score* score, const char* view)
{
    std::string state = "S " + leve::selectionSave(score) + "\nI " + leve::noteInputStateSave(score) + "\n";
    //! Item L10i4: "F " the selection filter, which the range selected and the action read, when it is not the default
    const std::string filter = leve::selectionFilterSave(score);
    if (!filter.empty()) {
        state += "F " + filter + "\n";
    }
    if (view && *view) {
        state += std::string("V ") + view + "\n";
    }
    //! Item L9r12: "G " the grip of the element edited (leve::editSave)
    leve::editSave(score, state);
    //! Item L10b: "C " the measure or frame the last click hit (leve::hitContextSave), which Add > Image reads
    const std::string hit = leve::hitContextSave(score);
    if (!hit.empty()) {
        state += "C " + hit + "\n";
    }
    //! Item L5r2: "M " the MIDI keys held (Score::activeMidiPitches: "pitch:velocity:chord" by spaces), which the MIDI
    //! keys and the real-time advance read
    const std::list<MidiInputEvent>& held = score->activeMidiPitches();
    if (!held.empty()) {
        state += "M";
        for (const MidiInputEvent& ev : held) {
            state += " " + std::to_string(ev.pitch) + ":" + std::to_string(ev.velocity) + ":" + (ev.chord ? "1" : "0");
        }
        state += "\n";
    }
    return state;
}

//! Item L5r2: the MIDI keys held as actionState keeps them ("" for none)
static void midiPitchesRestore(Score* score, const std::string& saved)
{
    std::list<MidiInputEvent>& held = score->activeMidiPitches();
    held.clear();
    std::istringstream in(saved);
    for (std::string key; in >> key;) {
        MidiInputEvent ev;
        int chord = 0;
        if (std::sscanf(key.c_str(), "%d:%d:%d", &ev.pitch, &ev.velocity, &chord) == 3) {
            ev.chord = chord != 0;
            held.push_back(ev);
        }
    }
}

//! Item L9a: an action of MuseScore by its code, on the notation shown, as NotationActionController does it when the
//! dispatcher sends it (leve::action; Undo and Redo, "action://notation/undo" and "redo", here, as leve_undo). `args`
//! its arguments (none yet), `view` and `errors` as leve_braille_keys takes them. Returns null for a code not here;
//! else {"done": it was enabled and done (leve::actionEnabled), "edited": the undo stack moved, "selection": the
//! selection as leve_selection gives it (with the note input's cursor and the toolbar's buttons marked, "bar"),
//! "errors": the errors to show now, "announce": what the desktop tells the screen reader (MuseScore's English text,
//! "Input by note name mode" or "Normal mode"; "" for nothing), "error": the error the desktop shows in a dialog of its
//! own (item L9f: interactive()->error, by its English title, "Cannot create tuplet"; "" for none), "dialog": the dialog
//! the desktop opens (item L9f2: "othertupletdialog <number> <bracket>"; "" for none), "warnings": the windows it
//! showed with MessageBox::warning ([{"title", "text"}]), "pages": what the
//! page draws again (item L9b: the pages the layouts laid out since it was last told, or "all", pagesLaidOutJson)},
//! and when an action other than Undo and
//! Redo edited, "saved": what it read besides the score. The page keeps that action as ['edit', saved, code, args] in
//! the changes done again when the score opens again (leve_action_replay), and Undo and Redo as ['undo'] and ['redo'].
//! Item L9g: when the action copied (copy and cut), "clipboard": what it put on MuseScore's clipboard, which the page's
//! worker keeps and gives "action://notation/paste" as its `args` (so the paste kept to be done again has its data).
//! Item L9r8: "playInput": true when the input state's notes are to be heard (leve_play_input_notes), and "metronome":
//! the raw tick of the metronome's click (leve_play_metronome), when the action asks for them.
char* leve_action(const char* code, const char* args, const char* view, const char* errors)
{
    Score* score = drawnScore();
    if (!score || !code || !leve::actionKnown(code)) {
        return nullptr;
    }
    const std::string action(code);
    const bool undoOrRedo = action == UNDO_CODE || action == REDO_CODE;
    const leve::NoteInputView onPage = noteInputViewOf(score, view);
    errorsBeginOf(errors);
    //! (item L10c: and any action while a text is edited, which may end its editing, its changes made one)
    const bool mayEdit = leve::actionMayEdit(action) || leve::textEditing(score);
    const std::string saved = mayEdit ? actionState(score, view) : std::string();
    const auto before = undoPlace();
    const size_t endings = leve::editEndings();
    const size_t warned = MessageBox::shownWarnings().size();
    leve::ActionOut out;
    bool done = false;
    if (undoOrRedo) {
        out.click.wasRange = score->selection().isRange();
        done = leve::actionEnabled(score, action) && undoRedo(action == UNDO_CODE, &out.click.changed) == 1;
        if (const Score* shown = drawnScore()) {
            out.click.isRange = shown->selection().isRange();
        }
    } else {
        leve::noteInputSetView(onPage);
        done = leve::action(score, action, args ? args : "", out);
        leve::noteInputSetView({});
        if (action == STAFF_PROPERTIES_CODE && undoPlace() != before) {
            partsChanged();
        }
    }
    const std::string shown = errorsShown();
    //! (item L9r11: or it changed the score outside the undo stack)
    //! (item L10f: or an editing's end moved the stack, which the action then left at the same place)
    //! (item L10m: or it changed what the notation shows, which is kept: View > Show)
    const bool edited = undoPlace() != before || out.outsideStack || out.kept || leve::editEndings() != endings;
    // Item L9f2: the windows the edit showed with MessageBox::warning ("Cannot create tuplet with ratio 7/6 for duration
    // 1/2": Score::addTuplet), as the ones at opening (leve_open_warnings): [{"title", "text"}], in English
    std::string warnings;
    const auto& shownWarnings = MessageBox::shownWarnings();
    for (size_t k = warned; k < shownWarnings.size(); ++k) {
        warnings += (warnings.empty() ? "" : ",") + std::string("{\"title\": ") + jsonText(String::fromStdString(shownWarnings[k].first))
                    + ", \"text\": " + jsonText(String::fromStdString(shownWarnings[k].second)) + "}";
    }
    std::string reply = std::string("{\"done\": ") + (done ? "true" : "false") + ", \"edited\": " + (edited ? "true" : "false")
                        + ", \"selection\": " + selectionJson(out.click) + ", \"errors\": [" + shown + "], \"announce\": "
                        + jsonText(String::fromStdString(out.announce)) + ", \"error\": " + jsonText(String::fromStdString(out.error))
                        + ", \"dialog\": " + jsonText(String::fromStdString(out.dialog)) + ", \"warnings\": [" + warnings
                        + "], \"pages\": " + pagesLaidOutJson();
    if (edited && mayEdit) {
        reply += ", \"saved\": " + jsonText(String::fromStdString(saved));
    }
    if (out.copied) {
        reply += ", \"clipboard\": " + jsonText(String::fromStdString(out.clipboard));
    }
    //! Item L10c: a copy of the text edited, its plain text for the system clipboard (QMimeData::setText)
    if (out.textCopied) {
        reply += ", \"plainText\": " + jsonText(String::fromStdString(out.plainText));
    }
    //! Item L10e: the text the system clipboard takes alone (Copy lyrics to clipboard, a lyric's paste)
    if (out.systemTextSet) {
        reply += ", \"systemText\": " + jsonText(String::fromStdString(out.systemText));
    }
    //! Item L9r8: the input's notes to hear (leve_play_input_notes) and the metronome's click (leve_play_metronome)
    if (out.playInput) {
        reply += ", \"playInput\": true";
    }
    if (out.metronomeTick >= 0) {
        reply += ", \"metronome\": " + std::to_string(out.metronomeTick);
    }
    //! Item L9k: the notes a MIDI key entered (NotationMidiInput's notesReceived), which the piano keyboard marks
    if (done && action == "midi-input" && !leve::midiNotesEntered().empty()) {
        std::vector<const Note*> notes;
        for (const auto& [note, velocity] : leve::midiNotesEntered()) {
            notes.push_back(note);
        }
        reply += ", \"midiKeys\": " + pianoKeysJson(notes);
    }
    //! Item L9r11: the change is not on the undo stack (the page marks the score not saved itself)
    if (out.outsideStack) {
        reply += ", \"outsideStack\": true";
    }
    return copyText(reply + "}");
}

//! Item L9a: an action that edited, done again in the score opened anew the same way (its changes before it done
//! again): `saved`, `code` and `args` as leve_action gave and took them. It is done with its own layout, as pressed,
//! without its errors (they were shown then). Returns 1, or 0 when it could not, or did not edit. With `code` "", only
//! what it read is put back (the selection and the input state, in note input or not), and it returns 1.
int leve_action_replay(const char* saved, const char* code, const char* args)
{
    Score* score = drawnScore();
    if (!score || !saved || !code) {
        return 0;
    }
    std::istringstream lines(saved);
    std::string selection;
    std::string input;
    std::string view;
    std::string grip;
    std::string held;
    std::string hit;
    std::string filter;
    for (std::string line; std::getline(lines, line);) {
        if (line.rfind("F ", 0) == 0) {
            filter = line.substr(2);
        } else if (line.rfind("C ", 0) == 0) {
            hit = line.substr(2);
        } else if (line.rfind("M ", 0) == 0) {
            held = line.substr(2);
        } else if (line.rfind("S ", 0) == 0) {
            selection = line.substr(2);
        } else if (line.rfind("I ", 0) == 0) {
            input = line.substr(2);
        } else if (line.rfind("V ", 0) == 0) {
            view = line.substr(2);
        } else if (line.rfind("G ", 0) == 0) {
            grip = line.substr(2);
        }
    }
    //! Item L10c: a text left edited by the action done again before this one, whose editing ended then by what is not
    //! kept (a click elsewhere), ends here, its changes made one as they were then
    if (leve::textEditing(score) && (grip.rfind("T ", 0) != 0 || selection != leve::selectionSave(score))) {
        leve::editEnd(score);
    }
    //! Item L10i4: the selection filter then (the default when none was kept), before the range it filters
    leve::selectionFilterRestore(score, filter);
    if (selection.empty()) {
        score->deselectAll();
        score->setSelectionChanged(false);
    } else if (!leve::selectionRestore(score, selection)) {
        return 0;
    }
    leve::noteInputStateRestore(score, input);
    //! Item L9r12: the element edited, by its grip, or none
    leve::editRestore(score, grip);
    //! Item L5r2: the MIDI keys held then
    midiPitchesRestore(score, held);
    //! Item L10b: the measure or frame the last click hit then
    leve::hitContextRestore(score, hit);
    if (!*code) {
        return 1;
    }
    const auto before = undoPlace();
    const size_t endings = leve::editEndings();
    leve::errorsBegin(std::string(), {});
    leve::noteInputSetView(noteInputViewOf(score, view.c_str()));
    leve::ActionOut out;
    //! (item L10c: Undo and Redo done while a text was edited)
    const std::string action(code);
    const bool done = action == UNDO_CODE || action == REDO_CODE ? undoRedo(action == UNDO_CODE, nullptr) == 1
                      : leve::action(score, code, args ? args : "", out);
    leve::noteInputSetView({});
    if (action == STAFF_PROPERTIES_CODE && undoPlace() != before) {
        partsChanged();
    }
    leve::errorsTake();
    return done && (undoPlace() != before || out.outsideStack || out.kept || leve::editEndings() != endings) ? 1 : 0;
}

//! Item L9a: whether each action of `codes` (separated by spaces) is enabled on the notation shown, as the desktop's
//! menus and buttons ask (leve::actionEnabled; the page adds what it knows, the focus): {"<code>": true or false, or
//! null for a code the app has not got yet}
char* leve_actions_enabled(const char* codes)
{
    Score* score = drawnScore();
    std::istringstream in(codes ? codes : "");
    std::string reply;
    for (std::string code; in >> code;) {
        reply += (reply.empty() ? "" : ", ") + jsonText(String::fromStdString(code)) + ": "
                 + (!leve::actionKnown(code) ? "null" : leve::actionEnabled(score, code) ? "true" : "false");
    }
    return copyText("{" + reply + "}");
}

//! Item L9c: what the notation shown keeps of its note input, as leve_action keeps it before an action (the selection
//! and the input state), while it is in note input; "" when it is not. The page keeps it when the engine opens another
//! score, for when the engine lets this one go and opens it again: leve_action_replay with it and the code "" puts the
//! note input back as it was (item L7g does the same for the Braille panel's, leve_braille_state).
char* leve_action_state()
{
    Score* score = drawnScore();
    return copyText(score && leve::noteInputMode(score) ? actionState(score, nullptr) : std::string());
}

//! Item L9h: the score's shadow note, shown, drawn on the page `p` (index `page`) of the notation shown in the form of
//! leve_page_json, with leve_action_shadow's "shadow", "at", "sym" and "drum" (item L9k2: shared by
//! leve_action_shadow_pitch, which puts `first` before them).
static char* shadowNoteJson(Score* score, const Page* p, int page, const std::string& first)
{
    ShadowNote* shadow = score->shadowNote();

    std::shared_ptr<BufferedPaintProvider> provider = std::make_shared<BufferedPaintProvider>();
    {
        //! As leve_selection_page_json: the page's painter (Paint::paintScore for leve_page_json), and the canvas's
        //! point the shadow note is at taken to the page's
        Painter painter(provider, "leve");
        painter.setAntialiasing(true);
        const SizeF size = p->ldata()->bbox().size() / mu::engraving::DPI;
        painter.setViewport(RectF(0.0, 0.0, std::lrint(size.width() * DrawData::CANVAS_DPI), std::lrint(size.height() * DrawData::CANVAS_DPI)));
        painter.setWindow(RectF(0.0, 0.0, std::lrint(size.width() * mu::engraving::DPI), std::lrint(size.height() * mu::engraving::DPI)));
        painter.beginObject("page_" + std::to_string(page));
        painter.translate(-p->pos());
        rendering::PaintOptions opt;
        opt.isPrinting = false;
        score->renderer()->drawItem(shadow, &painter, opt);
        painter.endObject();
    }

    //! NotationInteraction::shadowNoteRect
    RectF rect = shadow->canvasBoundingRect();
    double penWidth = shadow->style().styleMM(Sid::stemWidth);
    if (shadow->ledgerLinesVisible()) {
        penWidth = std::max(penWidth, double(shadow->style().styleMM(Sid::ledgerLineWidth)));
    }
    penWidth *= shadow->mag();
    rect.adjust(-penWidth, -penWidth, penWidth, penWidth);
    rect.translate(-p->pos());
    const PointF at = shadow->pos() - p->pos();
    const double scale = DrawData::CANVAS_DPI / mu::engraving::DPI;

    //! Item L9r22: what the shadow note's popup shows on an unpitched percussion staff (ShadowNotePopupModel::canOpen,
    //! PercussionNotePopupContentModel): "drum", with the drum's pitch (currentDrumPitch), its name (Drumset::name, not
    //! translated, as there) and key ("" for none), the pitches the popup's previous and next buttons choose
    //! (prevDrumNote and nextDrumNote: the drums on the same line, wrapping around; -1 when there is no other one,
    //! shouldShowButtons), and "head", the notehead's rectangle (updateItemRect: symBbox of the notehead at the shadow
    //! note), which the popup is placed beside. Null on another staff.
    std::string drum = "null";
    const Instrument* drumInstrument = shadow->staff() && shadow->staff()->isDrumStaff(shadow->tick()) && shadow->part()
                                       ? shadow->part()->instrument(shadow->tick()) : nullptr;
    if (const Drumset* ds = drumInstrument ? drumInstrument->drumset() : nullptr) {
        const int line = shadow->lineIndex();
        const int inputPitch = score->inputState().drumNote();
        const int pitch = ds->isValid(inputPitch) && ds->line(inputPitch) == line ? inputPitch : ds->defaultPitchForLine(line);
        if (pitch >= 0 && pitch < DRUM_INSTRUMENTS) {
            const int drumLine = ds->line(pitch);
            int prev = -1;
            int next = -1;
            for (int step = 1; step < DRUM_INSTRUMENTS; ++step) {
                const int down = (pitch - step + DRUM_INSTRUMENTS) % DRUM_INSTRUMENTS;
                if (prev < 0 && ds->isValid(down) && ds->line(down) == drumLine) {
                    prev = down;
                }
                const int up = (pitch + step) % DRUM_INSTRUMENTS;
                if (next < 0 && ds->isValid(up) && ds->line(up) == drumLine) {
                    next = up;
                }
            }
            RectF head = shadow->symBbox(shadow->noteheadSymbol());
            head.translate(shadow->canvasPos() - p->pos());
            drum = "{\"pitch\": " + std::to_string(pitch) + ", \"name\": " + jsonText(ds->name(pitch)) + ", \"shortcut\": "
                   + jsonText(ds->shortcut(pitch)) + ", \"prev\": " + std::to_string(prev) + ", \"next\": " + std::to_string(next)
                   + ", \"head\": [" + std::to_string(head.x() * scale) + ", " + std::to_string(head.y() * scale) + ", "
                   + std::to_string(head.width() * scale) + ", " + std::to_string(head.height() * scale) + "]}";
        }
    }

    textsDrawn(*provider->drawData(), provider->drawData()->item);
    ByteArray json = withTextRuns(DrawDataJson::toJson(provider->drawData(), false), *provider->drawData());
    const std::string head = "{" + first + "\"shadow\": [" + std::to_string(rect.x() * scale) + ", " + std::to_string(rect.y() * scale) + ", "
                             + std::to_string(rect.width() * scale) + ", " + std::to_string(rect.height() * scale) + "], \"at\": ["
                             + std::to_string(at.x() * scale) + ", " + std::to_string(at.y() * scale) + "], \"sym\": "
                             + std::to_string(static_cast<int>(shadow->noteheadSymbol())) + ", \"drum\": " + drum + ", ";
    const std::string drawn(reinterpret_cast<const char*>(json.constData()), json.size());
    return copyText(head + (drawn.size() > 1 && drawn[0] == '{' ? drawn.substr(1) : "}"));
}

//! Item L9h: the shadow note of the note input with the mouse at (x, y) on page `page` of the notation shown, in the
//! units of leve_page_json (NotationViewInputController::hoverMoveEvent: NotationInteraction::showShadowNoteForPosition),
//! drawn as NotationInteraction::paint draws it over the score (TDraw's ShadowNote), in the form of leve_page_json on
//! that page, with "shadow": [x, y, w, h], the rectangle it is drawn in (NotationInteraction::shadowNoteRect), "at":
//! [x, y], where its notehead is drawn, and "sym", the notehead's symbol (SymId), all in that page's units. Null out
//! of note input, or where there is no place for a note. In the part "edit" (leve_action). Freed with leve_free.
char* leve_action_shadow(int page, double x, double y)
{
    Score* score = drawnScore();
    if (!score || page < 0 || page >= static_cast<int>(score->npages())) {
        return nullptr;
    }
    ShadowNote* shadow = score->shadowNote();
    if (!leve::noteInputMode(score)) {
        shadow->setVisible(false);
        return nullptr;
    }
    const Page* p = score->pages().at(page);
    const double toEngine = mu::engraving::DPI / DrawData::CANVAS_DPI;
    if (!leve::shadowNoteShow(score, p->pos() + PointF(x * toEngine, y * toEngine)) || !shadow->isValid()) {
        return nullptr;
    }
    return shadowNoteJson(score, p, page, "");
}

//! Item L9k2: the shadow note of the note input for the MIDI pitch `pitch`, as the mouse passes over a key of the
//! piano keyboard in note input (PianoKeyboardController::setHoveredKey: NotationInteraction::showShadowNoteForMidiPitch:
//! at the input's segment and staff, the pitch's line by the clef), drawn as leve_action_shadow draws it, with "page":
//! the index of the page it is on first. Null out of note input, without an input segment, or on a drum or tablature
//! staff (where the desktop hides it). In the part "edit". Freed with leve_free.
char* leve_action_shadow_pitch(int pitch)
{
    Score* score = drawnScore();
    if (!score) {
        return nullptr;
    }
    ShadowNote* shadow = score->shadowNote();
    if (!leve::noteInputMode(score)) {
        shadow->setVisible(false);
        return nullptr;
    }
    if (!leve::shadowNoteShowForMidiPitch(score, pitch) || !shadow->isValid()) {
        return nullptr;
    }
    const Segment* segment = score->inputState().segment();
    const Page* p = segment && segment->system() ? segment->system()->page() : nullptr;
    const std::vector<Page*>& pages = score->pages();
    const auto found = p ? std::find(pages.begin(), pages.end(), p) : pages.end();
    if (found == pages.end()) {
        shadow->setVisible(false);
        return nullptr;
    }
    const int page = static_cast<int>(found - pages.begin());
    return shadowNoteJson(score, p, page, "\"page\": " + std::to_string(page) + ", ");
}

//! Item L9r8: the note input's preview by duration (NotationInteraction::drawInputPreview, leve::inputPreviewNotes),
//! drawn as NotationInteraction::paint draws it over the score, in the form of leve_page_json on the page of the input
//! segment, with "page": that page's index, "preview": [x, y, w, h], the rectangle the notes are drawn in (each one's
//! NotationInteraction::shadowNoteRect, together), and "notes": [{"at": [x, y], "sym", "line"}], where each notehead (or
//! rest) is drawn, its symbol (SymId) and its line, in the order drawn, all in that page's units. Null out of the note
//! input by duration, or with nothing to draw. In the part "edit". Freed with leve_free.
char* leve_action_preview()
{
    Score* score = drawnScore();
    if (!score) {
        return nullptr;
    }
    std::vector<ShadowNote*> notes = leve::inputPreviewNotes(score);
    const Segment* segment = score->inputState().segment();
    const Page* p = segment && segment->system() ? segment->system()->page() : nullptr;
    const std::vector<Page*>& pages = score->pages();
    const auto found = p ? std::find(pages.begin(), pages.end(), p) : pages.end();
    if (notes.empty() || found == pages.end()) {
        muse::DeleteAll(notes);
        return nullptr;
    }
    const int page = static_cast<int>(found - pages.begin());

    std::shared_ptr<BufferedPaintProvider> provider = std::make_shared<BufferedPaintProvider>();
    {
        //! As leve_action_shadow
        Painter painter(provider, "leve");
        painter.setAntialiasing(true);
        const SizeF size = p->ldata()->bbox().size() / mu::engraving::DPI;
        painter.setViewport(RectF(0.0, 0.0, std::lrint(size.width() * DrawData::CANVAS_DPI), std::lrint(size.height() * DrawData::CANVAS_DPI)));
        painter.setWindow(RectF(0.0, 0.0, std::lrint(size.width() * mu::engraving::DPI), std::lrint(size.height() * mu::engraving::DPI)));
        painter.beginObject("page_" + std::to_string(page));
        painter.translate(-p->pos());
        rendering::PaintOptions opt;
        opt.isPrinting = false;
        for (ShadowNote* note : notes) {
            score->renderer()->drawItem(note, &painter, opt);
        }
        painter.endObject();
    }

    const double scale = DrawData::CANVAS_DPI / mu::engraving::DPI;
    RectF area;
    std::string list;
    for (const ShadowNote* note : notes) {
        //! NotationInteraction::shadowNoteRect
        RectF rect = note->canvasBoundingRect();
        double penWidth = note->style().styleMM(Sid::stemWidth);
        if (note->ledgerLinesVisible()) {
            penWidth = std::max(penWidth, double(note->style().styleMM(Sid::ledgerLineWidth)));
        }
        penWidth *= note->mag();
        rect.adjust(-penWidth, -penWidth, penWidth, penWidth);
        area = area.united(rect);
        const PointF at = note->pos() - p->pos();
        list += (list.empty() ? "" : ", ") + std::string("{\"at\": [") + std::to_string(at.x() * scale) + ", "
                + std::to_string(at.y() * scale) + "], \"sym\": " + std::to_string(static_cast<int>(note->noteheadSymbol()))
                + ", \"line\": " + std::to_string(note->lineIndex()) + "}";
    }
    area.translate(-p->pos());
    muse::DeleteAll(notes);

    textsDrawn(*provider->drawData(), provider->drawData()->item);
    ByteArray json = withTextRuns(DrawDataJson::toJson(provider->drawData(), false), *provider->drawData());
    const std::string head = "{\"page\": " + std::to_string(page) + ", \"preview\": [" + std::to_string(area.x() * scale) + ", "
                             + std::to_string(area.y() * scale) + ", " + std::to_string(area.width() * scale) + ", "
                             + std::to_string(area.height() * scale) + "], \"notes\": [" + list + "], ";
    const std::string drawn(reinterpret_cast<const char*>(json.constData()), json.size());
    return copyText(head + (drawn.size() > 1 && drawn[0] == '{' ? drawn.substr(1) : "}"));
}

//! Item L9r14: the ruler of the note input by duration (NotationRuler::paint, leve::paintInputRuler), which the page
//! draws instead of the note input cursor while "Input by duration cursor" is "Above staff", drawn as
//! AbstractNotationPaintView::paint draws it over the score, in the form of leve_page_json on the page of the input
//! segment, with "page": that page's index and "ruler": [x, y, w, h], the rectangle it is drawn in, in that page's
//! units. Null out of the note input by duration, or with nothing to draw. In the part "edit". Freed with leve_free.
char* leve_action_ruler()
{
    Score* score = drawnScore();
    if (!score) {
        return nullptr;
    }
    const Segment* segment = score->inputState().segment();
    const Page* p = segment && segment->system() ? segment->system()->page() : nullptr;
    const std::vector<Page*>& pages = score->pages();
    const auto found = p ? std::find(pages.begin(), pages.end(), p) : pages.end();
    if (found == pages.end()) {
        return nullptr;
    }
    const int page = static_cast<int>(found - pages.begin());

    std::shared_ptr<BufferedPaintProvider> provider = std::make_shared<BufferedPaintProvider>();
    RectF area;
    {
        //! As leve_action_shadow
        Painter painter(provider, "leve");
        painter.setAntialiasing(true);
        const SizeF size = p->ldata()->bbox().size() / mu::engraving::DPI;
        painter.setViewport(RectF(0.0, 0.0, std::lrint(size.width() * DrawData::CANVAS_DPI), std::lrint(size.height() * DrawData::CANVAS_DPI)));
        painter.setWindow(RectF(0.0, 0.0, std::lrint(size.width() * mu::engraving::DPI), std::lrint(size.height() * mu::engraving::DPI)));
        painter.beginObject("page_" + std::to_string(page));
        painter.translate(-p->pos());
        area = leve::paintInputRuler(score, painter);
        painter.endObject();
    }
    if (area.isEmpty()) {
        return nullptr;
    }
    //! The page draws the ruler cut to this rectangle (its canvas), whose bottom is the marks' and the icon's: as Qt cuts
    //! a text drawn in a rectangle to it (qt_format_text, without Qt::TextDontClip), the icon's stem, which passes its
    //! baseline by 0.13 em, ends with the marks there
    area.translate(-p->pos());

    textsDrawn(*provider->drawData(), provider->drawData()->item);
    ByteArray json = withTextRuns(DrawDataJson::toJson(provider->drawData(), false), *provider->drawData());
    const double scale = DrawData::CANVAS_DPI / mu::engraving::DPI;
    const std::string head = "{\"page\": " + std::to_string(page) + ", \"ruler\": [" + std::to_string(area.x() * scale) + ", "
                             + std::to_string(area.y() * scale) + ", " + std::to_string(area.width() * scale) + ", "
                             + std::to_string(area.height() * scale) + "], ";
    const std::string drawn(reinterpret_cast<const char*>(json.constData()), json.size());
    return copyText(head + (drawn.size() > 1 && drawn[0] == '{' ? drawn.substr(1) : "}"));
}

//! Item L10g4: what the desktop shows while a palette's cell (`source`, as "palette-drop" takes it) is dragged over the
//! score with the pointer at (x, y) on page `page`, in the units of leve_page_json, the keys `keys` held (1 Shift, 2
//! Ctrl), and `pixel` a pixel of the screen in those units (leve::paletteDropPaint): {"accepted": whether it would be
//! taken there}, and when something is drawn "page": `page`, "drop": [x, y, w, h], the rectangle it is drawn in, and
//! the drawing, in the form of leve_page_json on that page. Nothing of the score changes. In the part "edit". Freed
//! with leve_free.
char* leve_action_drop_target(int page, double x, double y, int keys, double pixel, const char* source)
{
    Score* score = drawnScore();
    if (!score || !source || page < 0 || page >= static_cast<int>(score->npages())) {
        return nullptr;
    }
    const Page* p = score->pages().at(page);
    const double toEngine = mu::engraving::DPI / DrawData::CANVAS_DPI;
    std::shared_ptr<BufferedPaintProvider> provider = std::make_shared<BufferedPaintProvider>();
    RectF area;
    bool accepted = false;
    const bool wasPrinting = score->printing();
    score->setPrinting(false);
    {
        //! As leve_action_shadow
        Painter painter(provider, "leve");
        painter.setAntialiasing(true);
        const SizeF size = p->ldata()->bbox().size() / mu::engraving::DPI;
        painter.setViewport(RectF(0.0, 0.0, std::lrint(size.width() * DrawData::CANVAS_DPI), std::lrint(size.height() * DrawData::CANVAS_DPI)));
        painter.setWindow(RectF(0.0, 0.0, std::lrint(size.width() * mu::engraving::DPI), std::lrint(size.height() * mu::engraving::DPI)));
        painter.beginObject("page_" + std::to_string(page));
        painter.translate(-p->pos());
        accepted = leve::paletteDropPaint(score, source, p->pos() + PointF(x * toEngine, y * toEngine), keys, pixel * toEngine, painter, area);
        painter.endObject();
    }
    score->setPrinting(wasPrinting);
    const std::string head = std::string("{\"accepted\": ") + (accepted ? "true" : "false");
    if (area.isEmpty()) {
        return copyText(head + "}");
    }
    area.translate(-p->pos());
    textsDrawn(*provider->drawData(), provider->drawData()->item);
    ByteArray json = withTextRuns(DrawDataJson::toJson(provider->drawData(), false), *provider->drawData());
    const double scale = DrawData::CANVAS_DPI / mu::engraving::DPI;
    const std::string drawnHead = head + ", \"page\": " + std::to_string(page) + ", \"drop\": [" + std::to_string(area.x() * scale) + ", "
                                  + std::to_string(area.y() * scale) + ", " + std::to_string(area.width() * scale) + ", "
                                  + std::to_string(area.height() * scale) + "], ";
    const std::string drawn(reinterpret_cast<const char*>(json.constData()), json.size());
    return copyText(drawnHead + (drawn.size() > 1 && drawn[0] == '{' ? drawn.substr(1) : "}"));
}

//! Item L10g8: the picture of an element dragged out of the score with Ctrl+Shift (the one selected alone by the press,
//! leve::selectionOutgoingPress), as NotationInteraction::startOutgoingDragElement draws it: the element alone, in its
//! bounding box grown by 4 on each side. As leve_action_drop_target's drawing, with "drop" that box; null with no such
//! element. In the part "edit". Freed with leve_free.
char* leve_action_drag_picture()
{
    Score* score = drawnScore();
    EngravingItem* element = score ? score->selection().element() : nullptr;
    if (!element || !leve::outgoingDragAllowed(element)) {
        return nullptr;
    }
    EngravingItem* ancestor = element->findAncestor(ElementType::PAGE);
    const Page* p = ancestor ? toPage(ancestor) : nullptr;
    const page_idx_t index = p ? score->pageIdx(p) : muse::nidx;
    if (index == muse::nidx) {
        return nullptr;
    }
    const int page = static_cast<int>(index);
    std::shared_ptr<BufferedPaintProvider> provider = std::make_shared<BufferedPaintProvider>();
    const bool wasPrinting = score->printing();
    score->setPrinting(false);
    {
        Painter painter(provider, "leve");
        painter.setAntialiasing(true);
        const SizeF size = p->ldata()->bbox().size() / mu::engraving::DPI;
        painter.setViewport(RectF(0.0, 0.0, std::lrint(size.width() * DrawData::CANVAS_DPI), std::lrint(size.height() * DrawData::CANVAS_DPI)));
        painter.setWindow(RectF(0.0, 0.0, std::lrint(size.width() * mu::engraving::DPI), std::lrint(size.height() * mu::engraving::DPI)));
        painter.beginObject("page_" + std::to_string(page));
        painter.translate(-p->pos());
        //! (drawn as the score draws it, unselected: the desktop's drawItem of the element, outside the score's paint)
        const bool selected = element->selected();
        element->setSelected(false);
        rendering::PaintOptions opt;
        opt.isPrinting = false;
        painter.save();
        painter.translate(element->canvasPos() - element->pagePos());
        score->renderer()->paintItem(painter, element, opt);
        painter.restore();
        element->setSelected(selected);
        painter.endObject();
    }
    score->setPrinting(wasPrinting);
    RectF area = element->canvasBoundingRect().adjusted(-4.0, -4.0, 4.0, 4.0);
    area.translate(-p->pos());
    textsDrawn(*provider->drawData(), provider->drawData()->item);
    ByteArray json = withTextRuns(DrawDataJson::toJson(provider->drawData(), false), *provider->drawData());
    const double scale = DrawData::CANVAS_DPI / mu::engraving::DPI;
    const std::string head = "{\"accepted\": true, \"page\": " + std::to_string(page) + ", \"drop\": [" + std::to_string(area.x() * scale) + ", "
                             + std::to_string(area.y() * scale) + ", " + std::to_string(area.width() * scale) + ", "
                             + std::to_string(area.height() * scale) + "], ";
    const std::string drawn(reinterpret_cast<const char*>(json.constData()), json.size());
    return copyText(head + (drawn.size() > 1 && drawn[0] == '{' ? drawn.substr(1) : "}"));
}

//! Item L9h, for the tools: the notes of the notation shown, as JSON: [{"page", "x", "y": the middle of its notehead,
//! "at": [x, y] where the notehead is drawn, "sym": its symbol (SymId), "pad": the action of its duration ("pad-note-4",
//! "note-breve"…), "dots", "voice", "staff", "why": "" for a note alone in its chord with nothing a click that
//! replaces its chord would not put back (no accidental, tie, tuplet, grace note, articulation, other notehead, stem
//! direction, line from or to it, lyrics or other element on it, or beam mode), else what it has}], in the units of leve_page_json. In the part "edit".
char* leve_action_heads()
{
    Score* score = drawnScore();
    if (!score) {
        return nullptr;
    }
    const double scale = DrawData::CANVAS_DPI / mu::engraving::DPI;
    static const std::pair<DurationType, const char*> pads[] = {
        { DurationType::V_LONG, "note-longa" }, { DurationType::V_BREVE, "note-breve" }, { DurationType::V_WHOLE, "pad-note-1" },
        { DurationType::V_HALF, "pad-note-2" }, { DurationType::V_QUARTER, "pad-note-4" }, { DurationType::V_EIGHTH, "pad-note-8" },
        { DurationType::V_16TH, "pad-note-16" }, { DurationType::V_32ND, "pad-note-32" }, { DurationType::V_64TH, "pad-note-64" },
        { DurationType::V_128TH, "pad-note-128" }, { DurationType::V_256TH, "pad-note-256" }, { DurationType::V_512TH, "pad-note-512" },
        { DurationType::V_1024TH, "pad-note-1024" },
    };
    std::string reply;
    for (const Page* page : score->pages()) {
        for (const System* system : page->systems()) {
            for (const MeasureBase* mb : system->measures()) {
                if (!mb->isMeasure()) {
                    continue;
                }
                for (const Segment* s = toMeasure(mb)->first(SegmentType::ChordRest); s; s = s->next(SegmentType::ChordRest)) {
                    for (EngravingItem* e : s->elist()) {
                        if (!e || !e->isChord()) {
                            continue;
                        }
                        const Chord* chord = toChord(e);
                        const char* pad = "";
                        for (const auto& [type, code] : pads) {
                            if (chord->durationType().type() == type) {
                                pad = code;
                            }
                        }
                        for (const Note* note : chord->notes()) {
                            std::string why;
                            const auto add = [&why](const char* what) { why += why.empty() ? what : std::string(" ") + what; };
                            if (chord->notes().size() > 1) {
                                add("chord");
                            }
                            if (note->accidental()) {
                                add("accidental");
                            }
                            if (note->tieFor() || note->tieBack()) {
                                add("tie");
                            }
                            if (chord->tuplet()) {
                                add("tuplet");
                            }
                            if (chord->isGrace() || !chord->graceNotes().empty()) {
                                add("grace");
                            }
                            if (!chord->articulations().empty()) {
                                add("articulation");
                            }
                            if (note->headGroup() != NoteHeadGroup::HEAD_NORMAL || note->headType() != NoteHeadType::HEAD_AUTO) {
                                add("notehead");
                            }
                            if (chord->stemDirection() != DirectionV::AUTO) {
                                add("stem");
                            }
                            if (!*pad) {
                                add("duration");
                            }
                            // What hangs on the chord or the note: a slur, glissando or other line from or to it,
                            // lyrics, fingering, a chord line…, a beam mode of its own
                            bool spanner = !note->spannerFor().empty() || !note->spannerBack().empty();
                            for (const auto& [tick, sp] : score->spanner()) {
                                spanner = spanner || sp->startElement() == chord || sp->endElement() == chord;
                            }
                            if (spanner) {
                                add("spanner");
                            }
                            if (!chord->lyrics().empty() || !chord->el().empty() || !note->el().empty()) {
                                add("element");
                            }
                            if (chord->beamMode() != BeamMode::AUTO) {
                                add("beam");
                            }
                            const RectF box = note->pageBoundingRect();
                            const PointF at = note->pagePos();
                            reply += std::string(reply.empty() ? "" : ", ") + "{\"page\": " + std::to_string(page->pageNumber()) + ", \"x\": "
                                     + std::to_string(box.center().x() * scale) + ", \"y\": " + std::to_string(box.center().y() * scale)
                                     + ", \"at\": [" + std::to_string(at.x() * scale) + ", " + std::to_string(at.y() * scale) + "], \"sym\": "
                                     + std::to_string(static_cast<int>(note->noteHead())) + ", \"pad\": \"" + pad + "\", \"dots\": "
                                     + std::to_string(chord->dots()) + ", \"voice\": " + std::to_string(chord->voice()) + ", \"staff\": "
                                     + std::to_string(chord->staffIdx()) + ", \"why\": \"" + why + "\"}";
                        }
                    }
                }
            }
        }
    }
    return copyText("[" + reply + "]");
}

//! Item L9r10: the Percussion panel's pads (PercussionPanelModel and PercussionPanelPadListModel), for the drumset of
//! the note input's state (NoteInputState::drumset: the input staff's instrument at the input segment), as JSON:
//! {"columns": the drumset's percussionPanelColumns, "pads": [null for an empty pad, or {"pitch", "name": the drum's
//! translatedName, "shortcut"}], one for each place of the grid, row by row}; null without a drumset (the panel is
//! disabled). The places are PercussionPanelPadListModel::load's (a drum without a row and column, or with a column out
//! of the grid, goes after the last one; two drums at one place, the higher pitch stays) and then removeEmptyRows; as
//! PercussionPanelModel::setDrumset, the drums placed by load are written back to the instrument (Instrument::
//! setDrumset, outside the undo stack). In the part "edit". Freed with leve_free.
char* leve_action_percussion()
{
    Score* score = drawnScore();
    if (!score) {
        return nullptr;
    }
    const InputState& is = score->inputState();
    Drumset drumset;
    std::vector<int> pads;
    if (!leve::percussionPads(score, drumset, pads)) {
        return nullptr;
    }
    const int columns = static_cast<int>(drumset.percussionPanelColumns());

    //! PercussionPanelModel::setDrumset: the instrument takes the places load gave
    const Staff* staff = is.staff();
    Part* part = staff ? staff->part() : nullptr;
    Instrument* instrument = part && is.segment() ? part->instrument(is.segment()->tick()) : nullptr;
    if (instrument && instrument->drumset() && *instrument->drumset() != drumset) {
        instrument->setDrumset(&drumset);
    }

    //! (the drums' names with the status bar's translation, which has the context "engraving/drumset")
    s_statusScope = true;
    std::string list;
    for (int pitch : pads) {
        list += list.empty() ? "" : ", ";
        if (pitch < 0) {
            list += "null";
            continue;
        }
        //! (item L9r20: "look", what the notation preview is drawn from, so the page knows when to ask for it again)
        const std::string look = std::to_string(drumset.line(pitch)) + " " + std::to_string(static_cast<int>(drumset.noteHead(pitch))) + " "
                                 + std::to_string(drumset.voice(pitch)) + " " + std::to_string(static_cast<int>(drumset.stemDirection(pitch)))
                                 + " " + std::to_string(static_cast<int>(drumset.noteHeads(pitch, NoteHeadType::HEAD_QUARTER)));
        list += "{\"pitch\": " + std::to_string(pitch) + ", \"name\": " + jsonText(drumset.translatedName(pitch)) + ", \"shortcut\": "
                + jsonText(drumset.shortcut(pitch)) + ", \"look\": \"" + look + "\"}";
    }
    s_statusScope = false;
    //! Item L9r20: the staff lines of the notation preview (notationPreviewNumStaffLines: the input staff's at the
    //! input's tick) and the sound title (updateSoundTitle, for the instrument's track: currentTrackId)
    const int lines = staff ? staff->lines(is.tick()) : 0;
    const std::string sound = is.segment() ? leve::playbackSoundTitle(part, is.segment()->tick().ticks()) : std::string();
    return copyText("{\"columns\": " + std::to_string(columns) + ", \"lines\": " + std::to_string(lines) + ", \"sound\": "
                    + jsonText(String::fromStdString(sound)) + ", \"pads\": [" + list + "]}");
}

//! Item L9r20: the Percussion panel's notation preview of the drum `pitch` of the note input's drumset, drawn as the
//! desktop draws it in the pad (PercussionPanelPadContent's PaintedEngravingItem): the chord of
//! PercussionUtilities::getDrumNoteForPreview, painted by EngravingItemPreviewPainter::paintPreview with the spatium
//! 6.25, the staff lines of the input staff (`lines`) and the default color (black) in a rectangle of `width` by
//! `height` of the desktop's pixels, which are the units of the drawing (as leve_page_json's: the page draws it with 1
//! unit to 1 pixel). In the form of leve_page_json, with "preview": [width, height]. Null without the drum. In the part
//! "edit". Freed with leve_free.
char* leve_action_drum_preview(int pitch, double width, double height, int lines)
{
    Score* score = drawnScore();
    const Drumset* drumset = score ? score->inputState().drumset() : nullptr;
    if (!drumset || !drumset->isValid(pitch) || width <= 0 || height <= 0 || !gpaletteScore) {
        return nullptr;
    }
    rendering::single::SingleRenderer render;

    //! PercussionUtilities::getDrumNoteForPreview
    const double paletteSpatium = gpaletteScore->style().spatium();
    const int line = drumset->line(pitch);
    const NoteHeadGroup noteHead = drumset->noteHead(pitch);
    const int voice = drumset->voice(pitch);
    const DirectionV dir = drumset->stemDirection(pitch);
    const bool up = dir == DirectionV::UP ? true : dir == DirectionV::DOWN ? false : line > 4;

    std::shared_ptr<Chord> chord = Factory::makeChord(gpaletteScore->dummy()->segment());
    chord->setDurationType(DurationType::V_QUARTER);
    chord->setStemDirection(dir);
    chord->setIsUiItem(true);
    chord->setTrack(voice);

    Note* note = Factory::createNote(chord.get());
    note->setMark(true);
    note->setParent(chord.get());
    note->setTrack(voice);
    note->setPitch(pitch);
    note->setTpcFromPitch();
    note->setLine(line);
    note->setPos(0.0, paletteSpatium * .5 * line);
    note->setHeadGroup(noteHead);
    const SymId noteheadSym = noteHead == NoteHeadGroup::HEAD_CUSTOM
                              ? drumset->noteHeads(pitch, NoteHeadType::HEAD_QUARTER)
                              : note->noteHead(true, noteHead, NoteHeadType::HEAD_QUARTER);
    note->mutldata()->cachedNoteheadSym.set_value(noteheadSym);
    chord->add(note);

    Stem* stem = Factory::createStem(chord.get());
    stem->setParent(chord.get());
    stem->setBaseLength(up ? -3.0_sp : 3.0_sp);
    render.layoutItem(stem);
    chord->add(stem);

    std::shared_ptr<BufferedPaintProvider> provider = std::make_shared<BufferedPaintProvider>();
    {
        //! The pixels to the page's units as leve_page_json draws a page (its viewport in the canvas's units, its window
        //! in the engraving's), and then the desktop's painter in its pixels
        Painter painter(provider, "leve");
        painter.setAntialiasing(true);
        const double toEngine = mu::engraving::DPI / DrawData::CANVAS_DPI;
        painter.setViewport(RectF(0.0, 0.0, width, height));
        painter.setWindow(RectF(0.0, 0.0, width * toEngine, height * toEngine));
        painter.beginObject("drum_" + std::to_string(pitch));
        painter.scale(toEngine, toEngine);

        //! EngravingItemPreviewPainter::paintPreview (PaintedEngravingItem::paintNotationPreview's parameters)
        const double spatium = 6.25;
        const Color color = Color::BLACK;
        const RectF rect(0.0, 0.0, width, height);
        painter.save();
        painter.setPen(color);
        PointF rectOrigin = rect.center();
        if (lines > 0) {
            //! paintStaff
            painter.save();
            Color staffLinesColor(color);
            staffLinesColor.setAlpha(127);
            Pen pen(staffLinesColor);
            pen.setWidthF(DefaultStyle::defaultStyle().styleS(Sid::staffLineWidth).val() * spatium);
            painter.setPen(pen);
            const double staffHeight = spatium * (lines - 1);
            const double topLineDist = rect.center().y() - (staffHeight / 2.0);
            constexpr double margin = 3.0;
            const double x1 = rect.left() + margin;
            const double x2 = rect.right() - margin;
            double y = topLineDist;
            for (int i = 0; i < lines; ++i) {
                painter.drawLine(LineF(x1, y, x2, y));
                y += spatium;
            }
            painter.restore();
            rectOrigin.setY(topLineDist);
        }
        painter.translate(rectOrigin);
        const double sizeRatio = spatium / paletteSpatium;
        painter.scale(sizeRatio, sizeRatio);
        render.layoutItem(chord.get());
        PointF elementOrigin = chord->ldata()->bbox().center();
        if (lines > 0) {
            elementOrigin.setY(0.0);
        }
        painter.translate(-elementOrigin);

        //! paintItem: each element of the chord in the color
        chord->scanElements([&](EngravingItem* item) {
            painter.save();
            painter.translate(item->pos());
            const Color colorBackup = item->getProperty(Pid::COLOR).value<Color>();
            const Color frameColorBackup = item->getProperty(Pid::FRAME_FG_COLOR).value<Color>();
            item->setProperty(Pid::COLOR, color);
            item->setProperty(Pid::FRAME_FG_COLOR, color);
            rendering::PaintOptions opt;
            render.drawItem(item, &painter, opt);
            item->setProperty(Pid::COLOR, colorBackup);
            item->setProperty(Pid::FRAME_FG_COLOR, frameColorBackup);
            painter.restore();
        });
        painter.restore();
        painter.endObject();
    }

    textsDrawn(*provider->drawData(), provider->drawData()->item);
    ByteArray json = withTextRuns(DrawDataJson::toJson(provider->drawData(), false), *provider->drawData());
    const std::string head = "{\"preview\": [" + std::to_string(width) + ", " + std::to_string(height) + "], ";
    const std::string drawn(reinterpret_cast<const char*>(json.constData()), json.size());
    return copyText(head + (drawn.size() > 1 && drawn[0] == '{' ? drawn.substr(1) : "}"));
}

//! Item L9r23: a cell of the legacy percussion panel (Drumset tools, DrumsetPalette::updateDrumset) for the drum `pitch`
//! of the note input's drumset: the chord of PercussionUtilities::getDrumNoteForPreview, drawn as PaletteWidget::
//! paintEvent draws a cell of that palette (mag 0.8, the palette's spatium and scaling 1, no staff, centred in the cell
//! of `width` by `height` pixels, with the elements' own colors: DrumsetPanelView::updateColors' useElementColors, so
//! the marked note is in its voice's color), with its name (translatedName, as the status bar's texts), shortcut (the
//! cell's tag), voice and "look" (what the drawing is made of: line, notehead group, stem direction and notehead, so the
//! page knows when the drumset changed). In the form of leve_page_json, with "cell": [width, height]. Null without the
//! drum. In the
//! part "edit". Freed with leve_free.
char* leve_action_drum_cell(int pitch, double width, double height)
{
    Score* score = drawnScore();
    const Drumset* drumset = score ? score->inputState().drumset() : nullptr;
    if (!drumset || pitch < 0 || pitch >= DRUM_INSTRUMENTS || !drumset->isValid(pitch) || width <= 0 || height <= 0 || !gpaletteScore) {
        return nullptr;
    }
    rendering::single::SingleRenderer render;

    //! PercussionUtilities::getDrumNoteForPreview
    const double paletteSpatium = gpaletteScore->style().spatium();
    const int line = drumset->line(pitch);
    const NoteHeadGroup noteHead = drumset->noteHead(pitch);
    const int voice = drumset->voice(pitch);
    const DirectionV dir = drumset->stemDirection(pitch);
    const bool up = dir == DirectionV::UP ? true : dir == DirectionV::DOWN ? false : line > 4;

    std::shared_ptr<Chord> chord = Factory::makeChord(gpaletteScore->dummy()->segment());
    chord->setDurationType(DurationType::V_QUARTER);
    chord->setStemDirection(dir);
    chord->setIsUiItem(true);
    chord->setTrack(voice);

    Note* note = Factory::createNote(chord.get());
    note->setMark(true);
    note->setParent(chord.get());
    note->setTrack(voice);
    note->setPitch(pitch);
    note->setTpcFromPitch();
    note->setLine(line);
    note->setPos(0.0, paletteSpatium * .5 * line);
    note->setHeadGroup(noteHead);
    const SymId noteheadSym = noteHead == NoteHeadGroup::HEAD_CUSTOM
                              ? drumset->noteHeads(pitch, NoteHeadType::HEAD_QUARTER)
                              : note->noteHead(true, noteHead, NoteHeadType::HEAD_QUARTER);
    note->mutldata()->cachedNoteheadSym.set_value(noteheadSym);
    chord->add(note);

    Stem* stem = Factory::createStem(chord.get());
    stem->setParent(chord.get());
    stem->setBaseLength(up ? -3.0_sp : 3.0_sp);
    render.layoutItem(stem);
    chord->add(stem);

    std::shared_ptr<BufferedPaintProvider> provider = std::make_shared<BufferedPaintProvider>();
    {
        Painter painter(provider, "leve");
        painter.setAntialiasing(true);
        const double toEngine = mu::engraving::DPI / DrawData::CANVAS_DPI;
        painter.setViewport(RectF(0.0, 0.0, width, height));
        painter.setWindow(RectF(0.0, 0.0, width * toEngine, height * toEngine));
        painter.beginObject("drum_cell_" + std::to_string(pitch));
        painter.scale(toEngine, toEngine);

        //! PaletteWidget::paintEvent, one cell: magS is PaletteConfiguration::paletteSpatium (1.764 mm at 96 DPI) times
        //! the palette's mag (DrumsetPalette: 0.8) and scaling (1); the cell's mag 1.0
        constexpr double DPMM_DISPLAY = 96.0 / 25.4;
        const double magS = 1.764 * DPMM_DISPLAY * 0.8;
        const double cellMag = magS / paletteSpatium;
        render.layoutItem(chord.get());
        painter.save();
        painter.scale(cellMag, cellMag);
        const double gw = width / cellMag;
        const double gh = height / cellMag;
        const double sy = (gh - chord->height()) * .5 - chord->ldata()->bbox().y();
        const double sx = (gw - chord->width()) * .5 - chord->ldata()->bbox().x();
        painter.translate(sx, sy);
        //! EngravingItemPreviewPainter::paintItem with useElementColors: each element in its own color
        chord->scanElements([&](EngravingItem* item) {
            painter.save();
            painter.translate(item->pos());
            rendering::PaintOptions opt;
            render.drawItem(item, &painter, opt);
            painter.restore();
        });
        painter.restore();
        painter.endObject();
    }

    s_statusScope = true;
    const std::string name = jsonText(drumset->translatedName(pitch));
    s_statusScope = false;
    textsDrawn(*provider->drawData(), provider->drawData()->item);
    ByteArray json = withTextRuns(DrawDataJson::toJson(provider->drawData(), false), *provider->drawData());
    const std::string head = "{\"cell\": [" + std::to_string(width) + ", " + std::to_string(height) + "], \"name\": " + name
                             + ", \"shortcut\": " + jsonText(drumset->shortcut(pitch)) + ", \"voice\": " + std::to_string(voice)
                             + ", \"look\": \"" + std::to_string(line) + " " + std::to_string(static_cast<int>(noteHead)) + " "
                             + std::to_string(static_cast<int>(dir)) + " " + std::to_string(static_cast<int>(noteheadSym)) + "\", ";
    const std::string drawn(reinterpret_cast<const char*>(json.constData()), json.size());
    return copyText(head + (drawn.size() > 1 && drawn[0] == '{' ? drawn.substr(1) : "}"));
}

//! Item L9r18: what Customize kit (CustomizeKitDialog) starts from: the drumset of the instrument of the hit context or
//! else of the note input's state (initDrumsetAndKey; the hit context since item L10i9), as JSON:
//! {"pitch": the pitch of the note selected (loadPitchesList's contextItem), or -1, "drums": [one for each of the 128
//! pitches, valid or not: [name, translatedName, the notehead group's XML tag ("" for none, "custom" for its own
//! noteheads), line, voice, stem direction (0 auto, 1 up, 2 down), shortcut]]}; null without a drumset. In the part
//! "edit". Freed with leve_free.
//! Item L9r21: each drum also has its noteheads of the four types (whole, half, quarter, double whole; their SMuFL
//! names), and the drumset is kept as m_originDrumset (leve::kitKeep).
static std::string kitDrumsJson(const Drumset& drumset)
{
    //! (the names translated as the Percussion panel's, with the context "engraving/drumset")
    s_statusScope = true;
    std::string drums;
    for (int p = 0; p < DRUM_INSTRUMENTS; ++p) {
        const DrumInstrument& drum = drumset.drum(p);
        const std::string head = drum.notehead == NoteHeadGroup::HEAD_INVALID ? std::string() : std::string(TConv::toXml(drum.notehead).ascii());
        std::string heads;
        for (int type = 0; type < int(NoteHeadType::HEAD_TYPES); ++type) {
            heads += std::string(type ? ", \"" : "\"") + SymNames::nameForSymId(drum.noteheads[type]).ascii() + "\"";
        }
        drums += std::string(drums.empty() ? "" : ", ") + "[" + jsonText(drum.name) + ", " + jsonText(drumset.translatedName(p)) + ", \""
                 + head + "\", " + std::to_string(drum.line) + ", " + std::to_string(drum.voice) + ", "
                 + std::to_string(static_cast<int>(drum.stemDirection)) + ", " + jsonText(drum.shortcut) + ", [" + heads + "]]";
    }
    s_statusScope = false;
    return "[" + drums + "]";
}

//! Item L10i9: CustomizeKitDialog::initDrumsetAndKey: the instrument of the hit context (the element and the staff the
//! last press hit: a measure right-clicked on the drumset's staff of a range on more staves) or else of the note input's
//! state, kept as the dialog's m_instrumentKey (leve::kitKeep). The desktop asserts when the instrument hit has no
//! drumset; here the note input's is taken then, as the Percussion panel's.
static const Drumset* initDrumsetAndKey(Score* score)
{
    const auto drumsetOf = [score](const Part* part, const Fraction& tick) -> const Drumset* {
        const Instrument* instrument = part ? part->instrument(tick) : nullptr;
        if (!instrument || !instrument->useDrumset() || !instrument->drumset()) {
            return nullptr;
        }
        leve::kitKeep(*instrument->drumset(), score, part, tick.ticks());
        return instrument->drumset();
    };
    const Staff* hitStaff = nullptr;
    if (const EngravingItem* hit = leve::hitElementContext(score, &hitStaff)) {
        if (const Drumset* drumset = drumsetOf(hitStaff->part(), hit->tick())) {
            return drumset;
        }
    }
    const InputState& is = score->inputState();
    return is.staff() && is.segment() ? drumsetOf(is.staff()->part(), is.segment()->tick()) : nullptr;
}

char* leve_action_kit()
{
    Score* score = drawnScore();
    const Drumset* drumset = score ? initDrumsetAndKey(score) : nullptr;
    if (!drumset) {
        return nullptr;
    }
    const EngravingItem* context = score->selection().element();
    const int pitch = context && context->isNote() ? toNote(context)->pitch() : -1;
    return copyText("{\"pitch\": " + std::to_string(pitch) + ", \"drums\": " + kitDrumsJson(*drumset) + "}");
}

//! Item L9r21: Customize kit's Load… (CustomizeKitDialog::load) of the drumset file `xml` (.drm), on the dialog's
//! m_editedDrumset, which `args` gives as leve::kitDrumset reads them: it is cleared (Drumset::clear), and the file's
//! drums and panel columns read into it. A file of another version than this app's (Constants::MSC_VERSION_STR) stops
//! there unless `force` (the desktop's warning "Drumset file too old", answered with Ignore), with the drumset left
//! cleared, as the desktop leaves it. The drumset is kept (leve::kitKeepLoaded) for "kit loaded". As JSON: {"old": true
//! when it stopped, "version": the file's, "drums": as leve_action_kit's (the drumset cleared when it stopped)}; null
//! for args that are not the dialog's. In the part "edit". Freed with leve_free.
char* leve_action_kit_load(const char* args, const char* xml, int force)
{
    Score* score = drawnScore();
    Drumset edited;
    if (!score || !args || !xml || !leve::kitDrumset(score, args, edited)) {
        return nullptr;
    }
    edited.clear();
    XmlReader e(ByteArray(xml, std::strlen(xml)));
    std::string version;
    bool old = false;
    while (!old && e.readNextStartElement()) {
        if (e.name() == "museScore") {
            version = e.attribute("version").toStdString();
            if (e.attribute("version") != Constants::MSC_VERSION_STR && !force) {
                old = true;
                break;
            }
            while (e.readNextStartElement()) {
                if (e.name() == "Drum") {
                    edited.loadDrum(e);
                } else if (e.name() == "percussionPanelColumns") {
                    edited.setPercussionPanelColumns(e.readInt());
                } else {
                    e.unknown();
                }
            }
        }
    }
    leve::kitKeepLoaded(edited);
    return copyText(std::string("{\"old\": ") + (old ? "true" : "false") + ", \"version\": " + jsonText(String::fromStdString(version))
                    + ", \"drums\": " + kitDrumsJson(edited) + "}");
}

//! Item L9r21: Customize kit's Save as… (CustomizeKitDialog::save): the drumset file (.drm) of the instrument's drumset,
//! which the page has just made the dialog's m_editedDrumset (valueChanged). Null without it. In the part "edit".
//! Freed with leve_free.
char* leve_action_kit_save()
{
    Score* score = drawnScore();
    const Instrument* inst = score ? leve::kitInstrument(score, nullptr) : nullptr;
    const Drumset* drumset = inst ? inst->drumset() : nullptr;
    if (!drumset) {
        return nullptr;
    }
    muse::io::Buffer buffer;
    buffer.open(muse::io::IODevice::WriteOnly);
    XmlWriter xml(&buffer);
    xml.startDocument();
    xml.startElement("museScore", { { "version", Constants::MSC_VERSION_STR } });
    drumset->save(xml);
    xml.endElement();
    xml.flush();
    const ByteArray data = buffer.data();
    return copyText(std::string(reinterpret_cast<const char*>(data.constData()), data.size()));
}

//! Item L9r21: the noteheads of Customize kit's "Edit noteheads" (the lists of the four types: wholeCmb, halfCmb,
//! quarterCmb and doubleWholeCmb), in the dialog's order (primaryNoteheads, then the SMuFL ranges validNoteheadRanges
//! without the parentheses, the null notehead and those already there), each with its icon as SymbolIcon::generateIcon
//! draws it: the symbol of the fallback music font in `color` (the theme's FONT_PRIMARY_COLOR), centred in `size` by
//! `size` pixels at the scale 0.3 or less, the icons one under the other. In the form of leve_page_json, with "icons":
//! [size, the number of icons] and "syms": [[SMuFL name, SymNames::translatedUserNameForSymId], …];
//! also "groups": {the XML tag of each notehead group of the dialog: the SMuFL names of its four noteheads (whole, half,
//! quarter, double whole), Note::noteHead(0, group, type)}. In the part "edit". Freed with leve_free.
char* leve_action_kit_noteheads(double size, const char* color)
{
    if (size <= 0 || !color) {
        return nullptr;
    }
    static const std::vector<String> validNoteheadRanges = {
        u"Noteheads", u"Round and square noteheads", u"Slash noteheads", u"Shape note noteheads", u"Shape note noteheads supplement",
        u"Techniques noteheads"
    };
    static const std::set<SymId> excludedSyms = {
        SymId::noteheadParenthesisLeft, SymId::noteheadParenthesisRight, SymId::noteheadParenthesis, SymId::noteheadNull,
    };
    static const std::vector<SymId> primaryNoteheads = {
        SymId::noteheadXOrnate, SymId::noteheadXBlack, SymId::noteheadXHalf, SymId::noteheadXWhole, SymId::noteheadXDoubleWhole,
        SymId::noteheadSlashedBlack1, SymId::noteheadSlashedHalf1, SymId::noteheadSlashedWhole1, SymId::noteheadSlashedDoubleWhole1,
        SymId::noteheadSlashedBlack2, SymId::noteheadSlashedHalf2, SymId::noteheadSlashedWhole2, SymId::noteheadSlashedDoubleWhole2,
        SymId::noteheadSquareBlack, SymId::noteheadMoonBlack, SymId::noteheadTriangleUpRightBlack, SymId::noteheadTriangleDownBlack,
        SymId::noteheadTriangleUpBlack, SymId::noteheadTriangleLeftBlack, SymId::noteheadTriangleRoundDownBlack, SymId::noteheadDiamondBlack,
        SymId::noteheadDiamondHalf, SymId::noteheadDiamondWhole, SymId::noteheadDiamondDoubleWhole, SymId::noteheadRoundWhiteWithDot,
        SymId::noteheadVoidWithX, SymId::noteheadHalfWithX, SymId::noteheadWholeWithX, SymId::noteheadDoubleWholeWithX,
        SymId::noteheadLargeArrowUpBlack, SymId::noteheadLargeArrowUpHalf, SymId::noteheadLargeArrowUpWhole,
        SymId::noteheadLargeArrowUpDoubleWhole
    };
    std::vector<SymId> syms = primaryNoteheads;
    for (const String& range : validNoteheadRanges) {
        auto found = Smufl::smuflRanges().find(range);
        if (found == Smufl::smuflRanges().end()) {
            continue;
        }
        for (SymId symId : found->second) {
            if (!excludedSyms.count(symId) && std::find(primaryNoteheads.begin(), primaryNoteheads.end(), symId) == primaryNoteheads.end()) {
                syms.push_back(symId);
            }
        }
    }

    const IEngravingFontPtr font = s_engravingFonts->fallbackFont();
    const double count = static_cast<double>(syms.size());
    std::shared_ptr<BufferedPaintProvider> provider = std::make_shared<BufferedPaintProvider>();
    {
        Painter painter(provider, "leve");
        painter.setAntialiasing(true);
        const double toEngine = mu::engraving::DPI / DrawData::CANVAS_DPI;
        painter.setViewport(RectF(0.0, 0.0, size, size * count));
        painter.setWindow(RectF(0.0, 0.0, size * toEngine, size * count * toEngine));
        painter.beginObject("kit_noteheads");
        painter.scale(toEngine, toEngine);
        const double defaultScale = 0.3;
        for (size_t i = 0; i < syms.size(); ++i) {
            //! SymbolIcon::generateIcon
            painter.save();
            painter.translate(0.0, size * static_cast<double>(i));
            const RectF bbox = font->bbox(syms[i], 1);
            const double actualSymbolScale = std::min(size / bbox.width(), size / bbox.height());
            const double mag = std::min(defaultScale, actualSymbolScale);
            const double xStShift = (size - mag * bbox.width()) / 2 - mag * bbox.left();
            const double yStShift = (size - mag * bbox.height()) / 2 - mag * bbox.top();
            painter.setPen(Color::fromString(color));
            painter.setBrush(Color::transparent);
            font->draw(syms[i], &painter, mag, PointF(xStShift, yStShift));
            painter.restore();
        }
        painter.endObject();
    }

    //! (the names as the lists show them, SymNames::translatedUserNameForSymId: in the app's language, with the status
    //! bar's texts, which have the context "engraving/sym")
    std::string list;
    s_statusScope = true;
    for (SymId id : syms) {
        list += std::string(list.empty() ? "[" : ", [") + "\"" + SymNames::nameForSymId(id).ascii() + "\", "
                + jsonText(SymNames::translatedUserNameForSymId(id)) + "]";
    }
    s_statusScope = false;
    std::string groups;
    static const NoteHeadGroup dialogGroups[] = {
        NoteHeadGroup::HEAD_NORMAL, NoteHeadGroup::HEAD_CROSS, NoteHeadGroup::HEAD_PLUS, NoteHeadGroup::HEAD_XCIRCLE,
        NoteHeadGroup::HEAD_WITHX, NoteHeadGroup::HEAD_TRIANGLE_UP, NoteHeadGroup::HEAD_TRIANGLE_DOWN, NoteHeadGroup::HEAD_SLASH,
        NoteHeadGroup::HEAD_SLASHED1, NoteHeadGroup::HEAD_SLASHED2, NoteHeadGroup::HEAD_DIAMOND, NoteHeadGroup::HEAD_DIAMOND_OLD,
        NoteHeadGroup::HEAD_CIRCLED, NoteHeadGroup::HEAD_CIRCLED_LARGE, NoteHeadGroup::HEAD_LARGE_ARROW, NoteHeadGroup::HEAD_DO,
        NoteHeadGroup::HEAD_RE, NoteHeadGroup::HEAD_MI, NoteHeadGroup::HEAD_FA, NoteHeadGroup::HEAD_LA, NoteHeadGroup::HEAD_TI,
        NoteHeadGroup::HEAD_SWISS_RUDIMENTS_FLAM, NoteHeadGroup::HEAD_SWISS_RUDIMENTS_DOUBLE
    };
    for (NoteHeadGroup group : dialogGroups) {
        std::string heads;
        for (int type = 0; type < int(NoteHeadType::HEAD_TYPES); ++type) {
            heads += std::string(type ? ", \"" : "\"") + SymNames::nameForSymId(Note::noteHead(0, group, NoteHeadType(type))).ascii() + "\"";
        }
        groups += std::string(groups.empty() ? "" : ", ") + "\"" + TConv::toXml(group).ascii() + "\": [" + heads + "]";
    }

    textsDrawn(*provider->drawData(), provider->drawData()->item);
    ByteArray json = withTextRuns(DrawDataJson::toJson(provider->drawData(), false), *provider->drawData());
    const std::string head = "{\"icons\": [" + std::to_string(size) + ", " + std::to_string(syms.size()) + "], \"syms\": [" + list
                             + "], \"groups\": {" + groups + "}, ";
    const std::string drawn(reinterpret_cast<const char*>(json.constData()), json.size());
    return copyText(head + (drawn.size() > 1 && drawn[0] == '{' ? drawn.substr(1) : "}"));
}

//! Item L10c4: Insert special characters' "Musical symbols" list (SpecialCharactersDialog: Smufl::smuflRanges, the
//! names of ranges.json in its order, "All symbols" among them), as JSON: [[name, the number of symbols], …]. In the part
//! "edit" (the page downloads ranges.json first). Freed with leve_free.
char* leve_action_symbol_ranges()
{
    std::string list;
    for (const auto& [name, ids] : Smufl::smuflRanges()) {
        list += std::string(list.empty() ? "[" : ", [") + jsonText(name) + ", " + std::to_string(ids.size()) + "]";
    }
    return copyText("[" + list + "]");
}

//! Item L10c4: the symbols of Insert special characters (SpecialCharactersDialog::populateCommon's commonScoreSymbols
//! for `range` -1, populateSmufl's range number `range` of leve_action_symbol_ranges otherwise), from `first`, at most
//! `count` of them, each in the palette score's music font (gpaletteScore->engravingFont()) in `color`, centred in
//! `size` by `size` pixels at the scale 0.25 or less (as SymbolIcon::generateIcon; the palette's cells are about that size), one under the other. In the form of
//! leve_page_json, with "icons": [size, the number drawn] and "syms": [[SMuFL name, SymNames::translatedUserNameForSymId],
//! …]. In the part "edit". Freed with leve_free.
char* leve_action_symbol_icons(int range, int first, int count, double size, const char* color)
{
    static const std::vector<SymId> commonScoreSymbols = {
        SymId::accidentalFlat, SymId::accidentalNatural, SymId::accidentalSharp, SymId::accidentalDoubleFlat,
        SymId::accidentalDoubleSharp, SymId::metNoteWhole, SymId::metNoteHalfUp, SymId::metNoteQuarterUp, SymId::metNote8thUp,
        SymId::metNote16thUp, SymId::metNote32ndUp, SymId::metNote64thUp, SymId::metNote128thUp, SymId::metAugmentationDot,
        SymId::tuplet3, SymId::restWholeLegerLine, SymId::restHalfLegerLine, SymId::restQuarter, SymId::rest8th, SymId::rest16th,
        SymId::rest32nd, SymId::rest64th, SymId::rest128th, SymId::segno, SymId::coda, SymId::segnoSerpent1, SymId::codaSquare,
        SymId::repeat1Bar, SymId::repeat2Bars, SymId::repeat4Bars, SymId::gClef, SymId::fClef, SymId::cClef,
        SymId::lyricsElisionNarrow, SymId::lyricsElision, SymId::lyricsElisionWide, SymId::dynamicPiano, SymId::dynamicMezzo,
        SymId::dynamicForte, SymId::dynamicNiente, SymId::dynamicRinforzando, SymId::dynamicSforzando, SymId::dynamicZ, SymId::space
    };
    if (!gpaletteScore || !color || size <= 0 || first < 0 || count <= 0 || range < -1) {
        return nullptr;
    }
    const std::vector<SymId>* all = &commonScoreSymbols;
    if (range >= 0) {
        const auto& ranges = Smufl::smuflRanges();
        if (static_cast<size_t>(range) >= ranges.size()) {
            return nullptr;
        }
        all = &std::next(ranges.begin(), range)->second;
    }
    const size_t from = std::min(static_cast<size_t>(first), all->size());
    const size_t to = std::min(all->size(), from + static_cast<size_t>(count));
    const std::vector<SymId> syms(all->begin() + from, all->begin() + to);

    const IEngravingFontPtr font = gpaletteScore->engravingFont();
    std::shared_ptr<BufferedPaintProvider> provider = std::make_shared<BufferedPaintProvider>();
    {
        Painter painter(provider, "leve");
        painter.setAntialiasing(true);
        const double toEngine = mu::engraving::DPI / DrawData::CANVAS_DPI;
        const double n = std::max<double>(1.0, static_cast<double>(syms.size()));
        painter.setViewport(RectF(0.0, 0.0, size, size * n));
        painter.setWindow(RectF(0.0, 0.0, size * toEngine, size * n * toEngine));
        painter.beginObject("symbol_icons");
        painter.scale(toEngine, toEngine);
        const double defaultScale = 0.25;
        for (size_t i = 0; i < syms.size(); ++i) {
            const RectF bbox = font->bbox(syms[i], 1);
            if (bbox.width() <= 0 || bbox.height() <= 0) {
                continue;
            }
            painter.save();
            painter.translate(0.0, size * static_cast<double>(i));
            const double actualSymbolScale = std::min(size / bbox.width(), size / bbox.height());
            const double mag = std::min(defaultScale, actualSymbolScale);
            const double xStShift = (size - mag * bbox.width()) / 2 - mag * bbox.left();
            const double yStShift = (size - mag * bbox.height()) / 2 - mag * bbox.top();
            painter.setPen(Color::fromString(color));
            painter.setBrush(Color::transparent);
            font->draw(syms[i], &painter, mag, PointF(xStShift, yStShift));
            painter.restore();
        }
        painter.endObject();
    }

    std::string list;
    s_statusScope = true;
    for (SymId id : syms) {
        list += std::string(list.empty() ? "[" : ", [") + "\"" + SymNames::nameForSymId(id).ascii() + "\", "
                + jsonText(SymNames::translatedUserNameForSymId(id)) + "]";
    }
    s_statusScope = false;
    textsDrawn(*provider->drawData(), provider->drawData()->item);
    ByteArray json = withTextRuns(DrawDataJson::toJson(provider->drawData(), false), *provider->drawData());
    const std::string head = "{\"icons\": [" + std::to_string(size) + ", " + std::to_string(syms.size()) + "], \"syms\": [" + list + "], ";
    const std::string drawn(reinterpret_cast<const char*>(json.constData()), json.size());
    return copyText(head + (drawn.size() > 1 && drawn[0] == '{' ? drawn.substr(1) : "}"));
}

//! Item L10c5: the DynamicPopup's buttons (DynamicPopupModel::init, DYN_POPUP_PAGES): for each, [page, width, name] (the
//! name TConv::userName's, in the app's language; the hairpins' that of their HairpinType), and the dynamics' icons one
//! under the other, `height` pixels each, left-aligned in rows as wide as the widest button: each dynamic's text in the
//! shown score's music font (fontFamily: engravingFont) at 30 pixels the em (the label's font.pixelSize), centred on the
//! button moved by its offset, on one baseline for all. In `color`. In the form of leve_page_json, with "icons": [width,
//! height, the number drawn] and "buttons". In the part "edit". Freed with leve_free.
static Score* shownScore();
char* leve_action_dynamic_icons(const char* color)
{
    struct Item {
        DynamicType type;
        double width;
        double offset;
    };
    static const std::vector<std::vector<Item> > pages = {
        { { DynamicType::PP, 30, 1.5 }, { DynamicType::P, 21, 1.0 }, { DynamicType::MP, 29, 0.5 }, { DynamicType::MF, 30, 0.5 },
          { DynamicType::F, 23, 2.5 }, { DynamicType::FF, 30, 2.5 } },
        { { DynamicType::FFF, 38, 2.5 }, { DynamicType::FFFF, 45, 2.5 }, { DynamicType::FFFFF, 53, 2.5 } },
        { { DynamicType::FP, 30, 2.5 }, { DynamicType::PF, 32, 2.0 }, { DynamicType::SF, 25, 0.5 }, { DynamicType::SFZ, 29, 0.5 },
          { DynamicType::SFF, 33, 0.5 } },
        { { DynamicType::SFFZ, 37, 0.5 }, { DynamicType::SFP, 33, 0.5 }, { DynamicType::RFZ, 30, 0.5 }, { DynamicType::RF, 26, 0.5 },
          { DynamicType::FZ, 26, 2.5 } },
        { { DynamicType::PPPPPP, 74, 2.0 }, { DynamicType::FFFFFF, 60, 2.5 } },
        { { DynamicType::OTHER, 62, 0.0 }, { DynamicType::OTHER, 62, 0.0 } },
        { { DynamicType::PPPPP, 64, 2.0 }, { DynamicType::PPPP, 52, 2.0 }, { DynamicType::PPP, 44, 2.0 } },
    };
    const Score* score = s_score ? shownScore() : nullptr;
    if (!score || !color) {
        return nullptr;
    }
    const IEngravingFontPtr font = score->engravingFont();
    //! (the symbols of DynamicPopupModel::xmlTextToQString)
    const auto symsOf = [](DynamicType type) {
        SymIdList ids;
        const std::string text = Dynamic::dynamicText(type).toStdString();
        for (size_t pos = text.find("<sym>"); pos != std::string::npos; pos = text.find("<sym>", pos)) {
            const size_t start = pos + 5;
            const size_t end = text.find("</sym>", start);
            if (end == std::string::npos) {
                break;
            }
            ids.push_back(SymNames::symIdByName(text.substr(start, end - start)));
            pos = end + 6;
        }
        return ids;
    };

    constexpr double HEIGHT = 30.0;
    constexpr double WIDTH = 74.0;
    //! The em at the magnification 1: a five-line staff is 4 spaces, the em, and a line thick (SMuFL's 0.13 space)
    const double em = font->bbox(SymId::staff5LinesWide, 1.0).height() / (1.0 + 0.13 / 4.0);
    const double mag = em > 0 ? 30.0 / em : 1.0;
    const RectF forte = font->bbox(SymId::dynamicForte, mag);
    const RectF piano = font->bbox(SymId::dynamicPiano, mag);
    const double baseline = HEIGHT / 2 - (std::min(forte.top(), piano.top()) + std::max(forte.bottom(), piano.bottom())) / 2;

    std::string buttons;
    std::vector<std::pair<SymIdList, double> > drawn;
    s_statusScope = true;
    for (size_t page = 0; page < pages.size(); ++page) {
        for (size_t index = 0; index < pages[page].size(); ++index) {
            const Item& item = pages[page][index];
            String name;
            if (item.type == DynamicType::OTHER) {
                //! (Hairpin::subtypeUserName's)
                name = TranslatableString("engraving/hairpintype", index == 0 ? "Crescendo hairpin" : "Diminuendo hairpin").translated();
            } else {
                name = TConv::userName(item.type).translated();
                const SymIdList ids = symsOf(item.type);
                double advance = 0.0;
                for (SymId id : ids) {
                    advance += font->advance(id, mag);
                }
                drawn.emplace_back(ids, (item.width - advance) / 2 + item.offset);
            }
            buttons += std::string(buttons.empty() ? "[" : ", [") + std::to_string(page) + ", " + std::to_string(item.width) + ", "
                       + jsonText(name) + "]";
        }
    }
    s_statusScope = false;

    std::shared_ptr<BufferedPaintProvider> provider = std::make_shared<BufferedPaintProvider>();
    {
        Painter painter(provider, "leve");
        painter.setAntialiasing(true);
        const double toEngine = mu::engraving::DPI / DrawData::CANVAS_DPI;
        const double rows = std::max<double>(1.0, static_cast<double>(drawn.size()));
        painter.setViewport(RectF(0.0, 0.0, WIDTH, HEIGHT * rows));
        painter.setWindow(RectF(0.0, 0.0, WIDTH * toEngine, HEIGHT * rows * toEngine));
        painter.beginObject("dynamic_icons");
        painter.scale(toEngine, toEngine);
        painter.setPen(Color::fromString(color));
        painter.setBrush(Color::transparent);
        for (size_t i = 0; i < drawn.size(); ++i) {
            font->draw(drawn[i].first, &painter, mag, PointF(drawn[i].second, HEIGHT * static_cast<double>(i) + baseline));
        }
        painter.endObject();
    }
    textsDrawn(*provider->drawData(), provider->drawData()->item);
    ByteArray json = withTextRuns(DrawDataJson::toJson(provider->drawData(), false), *provider->drawData());
    const std::string head = "{\"icons\": [" + std::to_string(WIDTH) + ", " + std::to_string(HEIGHT) + ", "
                             + std::to_string(drawn.size()) + "], \"buttons\": [" + buttons + "], ";
    const std::string text(reinterpret_cast<const char*>(json.constData()), json.size());
    return copyText(head + (text.size() > 1 && text[0] == '{' ? text.substr(1) : "}"));
}

//! Item L10g: the Palettes panel's tree (leve::paletteTree, PaletteCreator::newDefaultPaletteTree), made again with
//! `actions` (levepalette.h) and the texts of the app's language (the status bar's, with the context "palette"), as
//! JSON: {"palettes": [{"name", "visible" (Palette::isVisible), "mag", "grid": [width, height] (setGridSize), "drawGrid",
//! "cells": [{"name" (PaletteCell::translatedName), "type" (the element's), "action" (an ActionIcon's code, else "")}]}]}.
//! Item L10g2: with `master`, the master palette tree (leve::masterPaletteTree, which the panel's search filters); an
//! empty `actions` keeps the tree made with the last ones. Item L10g6: `master` 2, the Master palette's editors' palettes
//! (leve::editorPaletteTree); each palette with its "type" and each cell with "readOnly". In the part "edit". Freed with
//! leve_free.
char* leve_action_palettes(const char* actions, int master)
{
    if (!gpaletteScore || !actions) {
        return nullptr;
    }
    s_statusScope = true;
    const std::string given(actions);
    if (!given.empty()) {
        leve::paletteTree(&given);
    }
    const mu::palette::PaletteTree& tree = leve::paletteTreeOf(master);
    std::string list;
    for (const mu::palette::PalettePtr& palette : tree.palettes) {
        std::string cells;
        for (const mu::palette::PaletteCellPtr& cell : palette->cells()) {
            cells += std::string(cells.empty() ? "" : ", ") + "{\"name\": " + jsonText(cell->translatedName()) + ", \"type\": \""
                     + (cell->element ? std::string(cell->element->typeName()) : std::string()) + "\", \"action\": "
                     + jsonText(String::fromStdString(cell->action)) + ", \"visible\": " + (cell->visible ? "true" : "false")
                     + ", \"custom\": " + (cell->custom ? "true" : "false") + ", \"mag\": " + std::to_string(cell->mag)
                     + ", \"x\": " + std::to_string(cell->xoffset) + ", \"y\": " + std::to_string(cell->yoffset) + ", \"staff\": "
                     + (cell->drawStaff ? "true" : "false") + ", \"readOnly\": " + (cell->readOnly ? "true" : "false") + "}";
        }
        list += std::string(list.empty() ? "" : ", ") + "{\"name\": " + jsonText(muse::mtrc("palette", palette->name())) + ", \"visible\": "
                + (palette->isVisible() ? "true" : "false") + ", \"mag\": " + std::to_string(palette->mag()) + ", \"grid\": ["
                + std::to_string(palette->gridWidth()) + ", " + std::to_string(palette->gridHeight()) + "], \"drawGrid\": "
                + (palette->drawGrid() ? "true" : "false") + ", \"custom\": " + (palette->isCustom() ? "true" : "false")
                + ", \"editable\": " + (palette->isEditable() ? "true" : "false") + ", \"yOffset\": "
                + std::to_string(palette->yOffset()) + ", \"type\": \"" + leve::paletteTypeName(static_cast<int>(palette->type()))
                + "\", \"cells\": [" + cells + "]}";
    }
    s_statusScope = false;
    return copyText("{\"palettes\": [" + list + "]}");
}

//! Item L10g5: an edit of the user's palette tree (leve::paletteEdit, its commands in levepalette.cpp), which the engine
//! then keeps in leve::USER_PALETTES. 1 when it was done. In the part "edit".
int leve_action_palette_edit(const char* command)
{
    if (!gpaletteScore || !command) {
        return 0;
    }
    s_statusScope = true;
    const bool done = leve::paletteEdit(command, s_score ? drawnScore() : nullptr);
    s_statusScope = false;
    return done ? 1 : 0;
}

//! Item L10g5: the "More" popup of the palette `palette` (leve::palettePool), with the master palette `master` (-1: of
//! the palette's type). In the part "edit". Freed with leve_free.
char* leve_action_palette_pool(int palette, int master)
{
    if (!gpaletteScore || palette < 0) {
        return nullptr;
    }
    s_statusScope = true;
    const std::string pool = leve::palettePool(size_t(palette), master);
    s_statusScope = false;
    return pool.empty() ? nullptr : copyText(pool);
}

//! Item L10g5: the user's palette tree as the workspace keeps it (PaletteTree::write's XML). In the part "edit". Freed
//! with leve_free.
char* leve_action_palette_xml()
{
    return gpaletteScore ? copyText(leve::paletteTreeXml()) : nullptr;
}

//! Item L10g: the cells of the palette number `palette` of leve_action_palettes' tree, each `width` by `height` pixels
//! (the panel's cell, PaletteGridView's cellWidth and cellHeight), one under the other, drawn as PaletteCellIconEngine
//! paints them (leve::paintPaletteCell) in `color` (the theme's elementsColor), at the palettes' scale `scale`
//! (PaletteConfiguration::paletteScaling, the extraMag of PaletteTreeModel's DecorationRole). In the form of leve_page_json, with
//! "cells": [width, height, the number drawn]. Item L10g2: with `master`, of the master palette tree (item L10g6: 2, of the
//! Master palette's editors' palettes; item L10g9: 3, of its Symbols). Item L10g9: only the cells from `first`, at most
//! `most` of them (`most` 0: all). In the part "edit". Freed with leve_free.
char* leve_action_palette_cells(int palette, double width, double height, double scale, const char* color, int master, int first,
                                int most)
{
    const mu::palette::PaletteTree& tree = leve::paletteTreeOf(master);
    if (!gpaletteScore || !color || width <= 0 || height <= 0 || scale <= 0 || palette < 0 || first < 0 || most < 0
        || static_cast<size_t>(palette) >= tree.palettes.size()) {
        return nullptr;
    }
    const mu::palette::Palette& pal = *tree.palettes[palette];
    const size_t from = std::min(static_cast<size_t>(first), pal.cells().size());
    const size_t count = most ? std::min(pal.cells().size() - from, static_cast<size_t>(most)) : pal.cells().size() - from;
    std::shared_ptr<BufferedPaintProvider> provider = std::make_shared<BufferedPaintProvider>();
    {
        Painter painter(provider, "leve");
        painter.setAntialiasing(true);
        const double toEngine = mu::engraving::DPI / DrawData::CANVAS_DPI;
        const double n = std::max<double>(1.0, static_cast<double>(count));
        painter.setViewport(RectF(0.0, 0.0, width, height * n));
        painter.setWindow(RectF(0.0, 0.0, width * toEngine, height * n * toEngine));
        painter.beginObject("palette_cells");
        painter.scale(toEngine, toEngine);
        const Color ink = Color::fromString(color);
        for (size_t i = 0; i < count; ++i) {
            painter.save();
            leve::paintPaletteCell(painter, *pal.cells()[from + i], pal.mag() * scale, RectF(0.0, height * static_cast<double>(i), width, height),
                                   ink);
            painter.restore();
        }
        painter.endObject();
    }
    textsDrawn(*provider->drawData(), provider->drawData()->item);
    ByteArray json = withTextRuns(DrawDataJson::toJson(provider->drawData(), false), *provider->drawData());
    const std::string head = "{\"cells\": [" + std::to_string(width) + ", " + std::to_string(height) + ", " + std::to_string(count) + "], ";
    const std::string drawn(reinterpret_cast<const char*>(json.constData()), json.size());
    return copyText(head + (drawn.size() > 1 && drawn[0] == '{' ? drawn.substr(1) : "}"));
}

static Score* shownScore();

//! Item L10g9: the Master palette's Symbols' music fonts (SymbolDialog's fontList: engravingFonts()->fonts(), in their
//! order), as JSON {"fonts": [[name, file], …], "score": the index of the shown score's musicalSymbolFont, else 0}; each
//! file as the page downloads it (its metadata.json is next to it). In the part "edit". Freed with leve_free.
char* leve_action_symbol_fonts()
{
    if (!s_engravingFonts) {
        return nullptr;
    }
    const Score* score = s_score ? shownScore() : nullptr;
    const std::string styleFont = score ? score->style().styleSt(Sid::musicalSymbolFont).toStdString() : "";
    std::string list;
    int index = 0;
    int chosen = -1;
    for (const IEngravingFontPtr& font : s_engravingFonts->fonts()) {
        if (chosen < 0 && !styleFont.empty() && font->name() == styleFont) {
            chosen = index;
        }
        const auto file = s_musicFonts.find(muse::strings::toLower(font->name()));
        std::string path = file != s_musicFonts.end() ? file->second : "";
        if (path.rfind(":/", 0) == 0) {
            path = path.substr(2);
        }
        list += std::string(list.empty() ? "[" : ", [") + jsonText(String::fromStdString(font->name())) + ", "
                + jsonText(String::fromStdString(path)) + "]";
        ++index;
    }
    return copyText("{\"fonts\": [" + list + "], \"score\": " + std::to_string(std::max(chosen, 0)) + "}");
}

//! Item L10g9: the Master palette's Symbols (SymbolDialog::createSymbols): the symbols of the SMuFL range number `range`
//! of leve_action_symbol_ranges, in the music font number `font` of leve_action_symbol_fonts (loaded now, as
//! engravingFonts()->fontByName does), those whose names contain `search` in any case, with the system flag `system`
//! (leve::symbolPalette; the palette 0 of leve_action_palette_cells' tree 3). As JSON {"grid": [width, height], "cells":
//! [[SMuFL name, name in the app's language], …]}; a cell is applied and dropped as "msym <SMuFL name> <font> <system>"
//! ("palette-apply", "palette-drop"). In the part "edit". Freed with leve_free.
char* leve_action_symbol_palette(int range, int font, const char* search, int system)
{
    if (!gpaletteScore || !s_engravingFonts || !search || range < 0 || font < 0) {
        return nullptr;
    }
    const auto& ranges = Smufl::smuflRanges();
    const std::vector<IEngravingFontPtr> fonts = s_engravingFonts->fonts();
    if (static_cast<size_t>(range) >= ranges.size() || static_cast<size_t>(font) >= fonts.size()) {
        return nullptr;
    }
    //! (init the font if not done yet)
    s_engravingFonts->fontByName(fonts[font]->name());
    leve::symbolPalette(std::next(ranges.begin(), range)->second, fonts[font], String::fromUtf8(search), system != 0);
    const mu::palette::Palette& palette = *leve::paletteTreeOf(3).palettes.front();
    std::string cells;
    for (const mu::palette::PaletteCellPtr& cell : palette.cells()) {
        cells += std::string(cells.empty() ? "[\"" : ", [\"") + SymNames::nameForSymId(toSymbol(cell->element.get())->sym()).ascii()
                 + "\", " + jsonText(cell->name) + "]";
    }
    return copyText("{\"grid\": [" + std::to_string(palette.gridWidth()) + ", " + std::to_string(palette.gridHeight()) + "], \"cells\": ["
                    + cells + "]}");
}

//! Item L10g6: a command of the Master palette's editors, "Create key signature" and "Create time signature"
//! (leve::sigEditor, its commands in levepalette.cpp), answered as JSON; null when it was not done. In the part "edit".
//! Freed with leve_free.
char* leve_action_sig_editor(const char* command)
{
    if (!gpaletteScore || !command) {
        return nullptr;
    }
    s_statusScope = true;
    const std::string answer = leve::sigEditor(command);
    s_statusScope = false;
    return answer.empty() ? nullptr : copyText(answer);
}

//! Item L10g6: an event of the key signature's canvas `canvas` of "Create key signature" (leve::keyCanvas, KeyCanvas'
//! events: 0 the Master palette's, 1 the one a palette's "More" opens), of `width` by `height` pixels, then the canvas
//! drawn as KeyCanvas::paintEvent draws it (leve::paintKeyCanvas). In the form of leve_page_json, with "keyCanvas" (the
//! accidentals: leve::keyCanvasState) and "done". In the part "edit". Freed with leve_free.
char* leve_action_key_canvas(int canvas, const char* command, double width, double height)
{
    if (!gpaletteScore || !command || width <= 0 || height <= 0 || canvas < 0 || canvas > 1) {
        return nullptr;
    }
    s_statusScope = true;
    const bool done = leve::keyCanvas(canvas, command, width, height);
    std::shared_ptr<BufferedPaintProvider> provider = std::make_shared<BufferedPaintProvider>();
    {
        Painter painter(provider, "leve");
        painter.setAntialiasing(true);
        const double toEngine = mu::engraving::DPI / DrawData::CANVAS_DPI;
        painter.setViewport(RectF(0.0, 0.0, width, height));
        painter.setWindow(RectF(0.0, 0.0, width * toEngine, height * toEngine));
        painter.beginObject("key_canvas");
        painter.scale(toEngine, toEngine);
        leve::paintKeyCanvas(canvas, painter, width, height);
        painter.endObject();
    }
    s_statusScope = false;
    textsDrawn(*provider->drawData(), provider->drawData()->item);
    ByteArray json = withTextRuns(DrawDataJson::toJson(provider->drawData(), false), *provider->drawData());
    const std::string head = "{\"keyCanvas\": " + leve::keyCanvasState(canvas) + ", \"done\": " + (done ? "true" : "false") + ", ";
    const std::string drawn(reinterpret_cast<const char*>(json.constData()), json.size());
    return copyText(head + (drawn.size() > 1 && drawn[0] == '{' ? drawn.substr(1) : "}"));
}

//! Item L10g10: the example `view` (0 eighths, 1 16ths, 2 32nds) of the beam groups of "Create time signature"
//! `which` (NoteGroups: 0 the Master palette's, 1 the editor alone's), drawn as NoteGroupsExampleView draws it
//! (leve::paintNoteGroups) at `scale`, its chord `target` marked as the drop target (-1: none). In the form of
//! leve_page_json, with "noteGroups": {"size": [width, height] in pixels, "notes": the chords' notes [x, y, width,
//! height, beam mode]}. Null when that NoteGroups is not set. In the part "edit". Freed with leve_free.
char* leve_action_note_groups(int which, int view, double scale, int target)
{
    double width = 0.0;
    double height = 0.0;
    std::string notes;
    if (!gpaletteScore || !leve::noteGroupsView(which, view, scale, width, height, notes) || width <= 0 || height <= 0) {
        return nullptr;
    }
    s_statusScope = true;
    std::shared_ptr<BufferedPaintProvider> provider = std::make_shared<BufferedPaintProvider>();
    {
        Painter painter(provider, "leve");
        painter.setAntialiasing(true);
        const double toEngine = mu::engraving::DPI / DrawData::CANVAS_DPI;
        painter.setViewport(RectF(0.0, 0.0, width, height));
        painter.setWindow(RectF(0.0, 0.0, width * toEngine, height * toEngine));
        painter.beginObject("note_groups");
        painter.scale(toEngine, toEngine);
        leve::paintNoteGroups(which, view, scale, target, painter);
        painter.endObject();
    }
    s_statusScope = false;
    textsDrawn(*provider->drawData(), provider->drawData()->item);
    ByteArray json = withTextRuns(DrawDataJson::toJson(provider->drawData(), false), *provider->drawData());
    const std::string head = "{\"noteGroups\": {\"size\": [" + std::to_string(width) + ", " + std::to_string(height) + "], \"notes\": " + notes
                             + "}, ";
    const std::string drawn(reinterpret_cast<const char*>(json.constData()), json.size());
    return copyText(head + (drawn.size() > 1 && drawn[0] == '{' ? drawn.substr(1) : "}"));
}

//! Item L9r21: Customize kit's picture of the drum (drumNote, CustomizeKitDialog::updateExample) for the pitch `pitch`
//! with the dialog's fields (`line`, the notehead group's XML tag `head` or "custom", `voice`, `stem` 0 auto, 1 up, 2
//! down) and the quarter notehead of quarterCmb (`quarter`, a SMuFL name; "" for none): its chord, drawn as the
//! PaletteWidget draws its one cell (paintEvent: no staff, centred in the cell of `width` by `height` pixels at the
//! palette's spatium, in `color`, the theme's FONT_PRIMARY_COLOR). In the form of leve_page_json, with "example":
//! [width, height]. In the part "edit". Freed with leve_free.
char* leve_action_kit_example(int pitch, int line, const char* head, int voice, int stem, const char* quarter, double width, double height,
                              const char* color)
{
    if (!gpaletteScore || !head || !quarter || !color || width <= 0 || height <= 0 || pitch < 0 || pitch >= DRUM_INSTRUMENTS
        || voice < 0 || voice >= static_cast<int>(VOICES) || stem < 0 || stem > 2) {
        return nullptr;
    }
    rendering::single::SingleRenderer render;
    const NoteHeadGroup nh = std::string(head) == "custom" ? NoteHeadGroup::HEAD_CUSTOM
                             : TConv::fromXml(AsciiStringView(head), NoteHeadGroup::HEAD_NORMAL);
    const DirectionV dir = DirectionV(stem);
    const bool up = (DirectionV::UP == dir) || (DirectionV::AUTO == dir && line > 4);
    std::shared_ptr<Chord> chord = Factory::makeChord(gpaletteScore->dummy()->segment());
    chord->setDurationType(DurationType::V_QUARTER);
    chord->setStemDirection(dir);
    chord->setTrack(voice);
    chord->setIsUiItem(true);
    Note* note = Factory::createNote(chord.get());
    note->setParent(chord.get());
    note->setTrack(voice);
    note->setPitch(pitch);
    note->setTpcFromPitch();
    note->setLine(line);
    note->setPos(0.0, gpaletteScore->style().spatium() * .5 * line);
    note->setHeadType(NoteHeadType::HEAD_QUARTER);
    note->setHeadGroup(nh);
    //! (quarterCmb->currentData(): none, for an empty list, is 0, noSym)
    note->mutldata()->cachedNoteheadSym.set_value(*quarter ? SymNames::symIdByName(AsciiStringView(quarter)) : SymId::noSym);
    chord->add(note);
    Stem* stemItem = Factory::createStem(chord.get());
    stemItem->setParent(chord.get());
    stemItem->setBaseLength(up ? -3.0_sp : 3.0_sp);
    render.layoutItem(stemItem);
    chord->add(stemItem);

    std::shared_ptr<BufferedPaintProvider> provider = std::make_shared<BufferedPaintProvider>();
    {
        Painter painter(provider, "leve");
        painter.setAntialiasing(true);
        const double toEngine = mu::engraving::DPI / DrawData::CANVAS_DPI;
        painter.setViewport(RectF(0.0, 0.0, width, height));
        painter.setWindow(RectF(0.0, 0.0, width * toEngine, height * toEngine));
        painter.beginObject("kit_example");
        painter.scale(toEngine, toEngine);

        //! PaletteWidget::paintEvent, one cell: the palette's spatium (PaletteConfiguration::paletteSpatium, 1.764 mm at 96
        //! DPI), mag and scaling 1, no staff (drawStaff false) and no offsets
        constexpr double DPMM_DISPLAY = 96.0 / 25.4;
        const double spatium = gpaletteScore->style().spatium();
        const double magS = 1.764 * DPMM_DISPLAY;
        const double cellMag = magS / spatium;
        render.layoutItem(chord.get());
        painter.save();
        painter.scale(cellMag, cellMag);
        const double gw = width / cellMag;
        const double gh = height / cellMag;
        const double sy = (gh - chord->height()) * .5 - chord->ldata()->bbox().y();
        const double sx = (gw - chord->width()) * .5 - chord->ldata()->bbox().x();
        painter.translate(sx, sy);
        const Color paint = Color::fromString(color);
        painter.setPen(Pen(paint));
        //! EngravingItemPreviewPainter::paintItem, without the elements' colors
        chord->scanElements([&](EngravingItem* item) {
            painter.save();
            painter.translate(item->pos());
            const Color colorBackup = item->getProperty(Pid::COLOR).value<Color>();
            const Color frameColorBackup = item->getProperty(Pid::FRAME_FG_COLOR).value<Color>();
            item->setProperty(Pid::COLOR, paint);
            item->setProperty(Pid::FRAME_FG_COLOR, paint);
            rendering::PaintOptions opt;
            render.drawItem(item, &painter, opt);
            item->setProperty(Pid::COLOR, colorBackup);
            item->setProperty(Pid::FRAME_FG_COLOR, frameColorBackup);
            painter.restore();
        });
        painter.restore();
        painter.endObject();
    }

    textsDrawn(*provider->drawData(), provider->drawData()->item);
    ByteArray json = withTextRuns(DrawDataJson::toJson(provider->drawData(), false), *provider->drawData());
    const std::string drawnHead = "{\"example\": [" + std::to_string(width) + ", " + std::to_string(height) + "], ";
    const std::string drawn(reinterpret_cast<const char*>(json.constData()), json.size());
    return copyText(drawnHead + (drawn.size() > 1 && drawn[0] == '{' ? drawn.substr(1) : "}"));
}

//! Item L9r11: what Edit strings (EditStringData) starts from: the strings and frets of the instrument of the string
//! tunings selected, as leve::editStringsJson gives them ("null" without one). In the part "edit". Freed with leve_free.
char* leve_action_strings()
{
    return copyText(leve::editStringsJson(drawnScore()));
}

//! Item L10h: what the Properties panel shows for the selection (leve::inspectorJson: "null" with nothing selected). In
//! the part "edit". Freed with leve_free.
char* leve_action_inspector()
{
    return copyText(leve::inspectorJson(drawnScore()));
}

//! Item L10q: a request of the plugin running (leve::pluginRequest, leveplugins.h), which the worker's plugin runtime
//! makes while the action "plugin-run" runs it. In the part "edit". Freed with leve_free.
char* leve_action_plugin(const char* request)
{
    return copyText(leve::pluginRequest(request ? request : ""));
}

//! Item L10h5: what a properties dialog starts from (leve::dialogJson, levedialogs.h). In the part "edit". Freed with leve_free.
char* leve_action_dialog(const char* request)
{
    return copyText(leve::dialogJson(drawnScore(), request ? request : ""));
}

//! Item L10h5: the preview of Edit staff type (leve::staffPreview): the sample score in the file `path` with the staff type
//! of `args`, at `scale`. In the form of leve_page_json, with "example": its size in pixels. Null when it does not read. In
//! the part "edit". Freed with leve_free.
char* leve_action_staff_preview(const char* path, const char* args, double scale)
{
    double width = 0.0;
    double height = 0.0;
    if (!path || !args || scale <= 0 || !leve::staffPreview(drawnScore(), path, args, scale, width, height) || width <= 0 || height <= 0) {
        return nullptr;
    }
    s_statusScope = true;
    std::shared_ptr<BufferedPaintProvider> provider = std::make_shared<BufferedPaintProvider>();
    {
        Painter painter(provider, "leve");
        painter.setAntialiasing(true);
        const double toEngine = mu::engraving::DPI / DrawData::CANVAS_DPI;
        painter.setViewport(RectF(0.0, 0.0, width, height));
        painter.setWindow(RectF(0.0, 0.0, width * toEngine, height * toEngine));
        painter.beginObject("staff_preview");
        painter.scale(toEngine, toEngine);
        leve::paintStaffPreview(path, scale, painter);
        painter.endObject();
    }
    s_statusScope = false;
    textsDrawn(*provider->drawData(), provider->drawData()->item);
    ByteArray json = withTextRuns(DrawDataJson::toJson(provider->drawData(), false), *provider->drawData());
    const std::string head = "{\"example\": [" + std::to_string(width) + ", " + std::to_string(height) + "], ";
    const std::string drawn(reinterpret_cast<const char*>(json.constData()), json.size());
    return copyText(head + (drawn.size() > 1 && drawn[0] == '{' ? drawn.substr(1) : "}"));
}

//! A group of system markings of one kind on a staff (item L5l5, layoutpanelutils.h's SystemObjectsGroup).
struct SystemGroup {
    ElementType type = ElementType::INVALID;
    std::vector<EngravingItem*> items;
    Staff* staff = nullptr;
};

//! collectSystemObjectGroups: the system markings on `staves`, by staff, in groups of one kind in the order they come
//! (collectSystemObjects); with the measure numbers on the system markings' staves (the style), a group of them last
//! on each staff, with no items.
static std::map<const Staff*, std::vector<SystemGroup>> systemGroups(const std::vector<Staff*>& staves)
{
    std::map<const Staff*, std::vector<SystemGroup>> result;
    if (staves.empty()) {
        return result;
    }
    for (EngravingItem* obj : collectSystemObjects(staves.front()->score(), staves)) {
        std::vector<SystemGroup>& groups = result[obj->staff()];
        auto it = std::find_if(groups.begin(), groups.end(), [obj](const SystemGroup& group) { return group.type == obj->type(); });
        if (it != groups.end()) {
            it->items.push_back(obj);
        } else {
            groups.push_back(SystemGroup { obj->type(), { obj }, obj->staff() });
        }
    }
    if (staves.front()->style().styleV(Sid::measureNumberPlacementMode).value<MeasureNumberPlacement>()
        == MeasureNumberPlacement::ON_SYSTEM_OBJECT_STAVES) {
        for (Staff* staff : staves) {
            result[staff].push_back(SystemGroup { ElementType::MEASURE_NUMBER, {}, staff });
        }
    }
    return result;
}

//! isSystemObjectsGroupVisible: the measure numbers when the staff shows them, another kind when one of them is visible.
static bool systemGroupVisible(const SystemGroup& group)
{
    if (group.type == ElementType::MEASURE_NUMBER) {
        return group.staff && group.staff->shouldShowMeasureNumbers();
    }
    for (const EngravingItem* item : group.items) {
        if (item->visible()) {
            return true;
        }
    }
    return false;
}

//! A staff's groups of system markings as JSON: [{"title": the English of TConv::capitalizedUserName ("Tempo(s)"),
//! "name": of TConv::userName ("tempo(s)"), both plural messages the page translates for "n", how many items the group
//! has (translatedSystemObjectsGroupName), "visible": systemGroupVisible}].
static std::string systemGroupsJson(const std::vector<SystemGroup>& groups)
{
    std::string json;
    for (const SystemGroup& group : groups) {
        json += std::string(json.empty() ? "" : ", ") + "{\"title\": " + jsonText(TConv::capitalizedUserName(group.type).str)
                + ", \"name\": " + jsonText(TConv::userName(group.type).str)
                + ", \"n\": " + std::to_string(group.items.size())
                + ", \"visible\": " + (systemGroupVisible(group) ? "true" : "false") + "}";
    }
    return "[" + json + "]";
}

//! The Layout panel (item L5l, LayoutPanelTreeModel::load and PartTreeItem::init) of the notation shown, as JSON:
//! {"parts": [{"part", "name", "visible", "exists"}]}: the score's instruments ("part": the index of the instrument
//! in the score), in the score's order, or in a part in the part's order with the instruments it has not at the end
//! (sortParts); "name" is the instrument's (nameAsPlainText, its blanks collapsed); "visible" whether the part has it
//! shown (Part::show); "exists" whether the notation has it (in a part, an instrument it has not is shown hidden).
//! "staves" (item L5l2, LayoutPanelTreeModel::buildMasterPartItem and StaffTreeItem::init): the instrument's staves in
//! the score, each {"staff": its index in the score, "name": the English of Staff::staffName (the user name of its
//! clef's transposing clef, translated by the page), "linked": whether it is linked to another staff of the score (the
//! panel says "[LINK] <name>"), "visible": whether the notation shown has it shown (Staff::show)}.
//! "id" (item L5l3): the instrument's or the staff's id, which stays when they move (the panel keeps its selection).
//! "layers" (item L5l5, only when the score is shown: LayoutPanelTreeModel::shouldShowSystemObjectLayers): the system
//! markings' rows of the instrument's staves (SystemObjectsLayerTreeItem), each {"staff": its staff's index, "id": the
//! staff's id, "below": whether it is listed after the instrument (Staff::hasSystemObjectsBelowBottomStaff), "top":
//! whether it is the score's first staff (that row is neither selectable nor removable), "groups": systemGroupsJson}.
//! The caller frees the result with leve_free.
char* leve_layout()
{
    std::string json = "{\"parts\": [";
    const Score* shown = s_viewPart && s_viewPart->excerptScore() ? s_viewPart->excerptScore() : s_score;
    std::vector<Staff*> systemStaves;
    std::map<const Staff*, std::vector<SystemGroup>> groups;
    if (s_score && shown == s_score) {
        systemStaves = s_score->systemObjectStavesWithTopStaff();
        groups = systemGroups(systemStaves);
    }
    if (s_score && shown) {
        std::vector<Part*> masterParts = s_score->parts();
        if (shown != s_score) {
            std::vector<ID> order;
            for (const Part* part : shown->parts()) {
                order.push_back(part->id());
            }
            auto rank = [&](const Part* part) { return std::distance(order.begin(), std::find(order.begin(), order.end(), part->id())); };
            std::stable_sort(masterParts.begin(), masterParts.end(), [&](const Part* a, const Part* b) { return rank(a) < rank(b); });
        }
        bool first = true;
        for (const Part* masterPart : masterParts) {
            const Part* part = shown->partById(masterPart->id());
            const Part* named = part ? part : masterPart;
            std::string staves;
            for (const Staff* masterStaff : masterPart->staves()) {
                const Staff* staff = shown->staffById(masterStaff->id());
                const Staff* nameFrom = staff ? staff : masterStaff;
                staves += std::string(staves.empty() ? "" : ", ") + "{\"staff\": " + std::to_string(masterStaff->idx())
                      + ", \"id\": \"" + std::to_string(masterStaff->id().toUint64()) + "\""
                          + ", \"name\": " + jsonText(TConv::userName(nameFrom->clefType(Fraction(0, 1)).transposingClef).str)
                          + ", \"linked\": " + (masterStaff->isLinked() ? "true" : "false")
                          + ", \"visible\": " + (staff && staff->show() ? "true" : "false") + "}";
            }
            std::string layers;
            for (Staff* masterStaff : masterPart->staves()) {
                if (!muse::contains(systemStaves, masterStaff)) {
                    continue;
                }
                layers += std::string(layers.empty() ? "" : ", ") + "{\"staff\": " + std::to_string(masterStaff->idx())
                          + ", \"id\": \"" + std::to_string(masterStaff->id().toUint64()) + "\""
                          + ", \"below\": " + (masterStaff->hasSystemObjectsBelowBottomStaff() ? "true" : "false")
                          + ", \"top\": " + (s_score->staff(0) == masterStaff ? "true" : "false")
                          + ", \"groups\": " + systemGroupsJson(groups[masterStaff]) + "}";
            }
            json += std::string(first ? "" : ", ") + "{\"part\": " + std::to_string(muse::indexOf(s_score->parts(), masterPart))
                    + ", \"id\": \"" + std::to_string(masterPart->id().toUint64()) + "\""
                    + ", \"name\": " + jsonText(named->instrument()->nameAsPlainText().simplified())
                    + ", \"visible\": " + (part && part->show() ? "true" : "false")
                    + ", \"exists\": " + (part ? "true" : "false")
                    + ", \"staves\": [" + staves + "]"
                    + ", \"layers\": [" + layers + "]}";
            first = false;
        }
    }
    return copyText(json + "]}");
}

//! NotationParts::setStaffVisible in `score`: the staff shown or hidden (doSetStaffConfig with the staff's config, its
//! visibility changed), in a change of its own, "Show staff" or "Hide staff". Returns whether it changed.
static bool setStaffShown(Score* score, Staff* staff, bool show)
{
    const StaffType* staffType = staff->staffType(Fraction(0, 1));
    if (!staffType || staff->visible() == show) {
        return false;
    }
    const StaffType type = *staffType;
    score->startCmd(show ? TranslatableString("undoableAction", "Show staff") : TranslatableString("undoableAction", "Hide staff"));
    score->undo(new ChangeStaff(staff, show, staff->defaultClefType(), staff->userDist(), staff->cutaway(), staff->hideSystemBarLine(),
                                staff->mergeMatchingRests(), staff->reflectTranspositionInLinkedTab()));
    score->undo(new ChangeStaffType(staff, type));
    if (show) {
        EditSystemLocks::removeSystemLocksContainingMMRests(score);
    }
    score->endCmd();
    return true;
}

//! NotationParts::setPartVisible in `score`: "Show instrument" or "Hide instrument" (EditPart::setPartVisible; shown
//! again, EditSystemLocks::removeSystemLocksContainingMMRests).
static void setPartShown(Score* score, Part* part, bool show)
{
    score->startCmd(show ? TranslatableString("undoableAction", "Show instrument") : TranslatableString("undoableAction", "Hide instrument"));
    EditPart::setPartVisible(score, part, show);
    if (show) {
        EditSystemLocks::removeSystemLocksContainingMMRests(score);
    }
    score->endCmd();
}

//! The Layout panel's eye of an instrument (`part`: its index in the score) in the notation shown (item L5l):
//! PartTreeItem::listenVisibilityChanged and NotationParts::setPartVisible, an undoable change of that notation, "Hide
//! instrument" or "Show instrument" (EditPart::setPartVisible; shown again, EditSystemLocks::
//! removeSystemLocksContainingMMRests). Returns 1, or 0 when nothing changed (the part already so, or not in the part
//! shown: adding an instrument to a part is not here yet). The page then calls leve_play_part_changed.
int leve_part_visible(int part, int visible)
{
    Score* shown = s_viewPart && s_viewPart->excerptScore() ? s_viewPart->excerptScore() : s_score;
    if (!s_score || !shown || part < 0 || part >= static_cast<int>(s_score->parts().size())) {
        return 0;
    }
    Part* target = shown->partById(s_score->parts()[static_cast<size_t>(part)]->id());
    const bool show = visible != 0;
    if (!target || target->show() == show) {
        return 0;
    }
    setPartShown(shown, target, show);
    //! Then the instrument's staves, the panel's items under it (AbstractLayoutPanelTreeItem::setIsVisible sets its
    //! children, and each StaffTreeItem calls NotationParts::setStaffVisible): each staff not so already, in a change of
    //! its own, "Hide staff" or "Show staff". So the desktop saves <isStaffVisible>0</isStaffVisible> for a hidden
    //! instrument's staff, and its first Undo shows the staff again.
    for (Staff* staff : target->staves()) {
        setStaffShown(shown, staff, show);
    }
    return 1;
}

//! Item L10n3: the eye of a staff's row in View > Timeline (Timeline::toggleShow): the instrument of the staff `staff`
//! of the notation shown, shown or hidden in one undoable change, "Show instrument" or "Hide instrument" (the part's
//! Pid::VISIBLE only: its staves stay as they are, unlike the Layout panel's eye). Returns the instrument's index in
//! the score plus 1 (the page then calls leve_play_part_changed), or 0 when there is no such staff.
int leve_timeline_show(int staff)
{
    Score* shown = drawnScore();
    if (!s_score || !shown || s_exportScore || staff < 0 || staff >= static_cast<int>(shown->nstaves())) {
        return 0;
    }
    Part* part = shown->staff(static_cast<size_t>(staff))->part();
    if (!part) {
        return 0;
    }
    const std::vector<Part*>& parts = s_score->parts();
    const auto master = std::find_if(parts.begin(), parts.end(), [part](const Part* p) { return p->id() == part->id(); });
    if (master == parts.end()) {
        return 0;
    }
    const bool show = !part->show();
    shown->startCmd(show ? TranslatableString("undoableAction", "Show instrument") : TranslatableString("undoableAction", "Hide instrument"));
    part->undoChangeProperty(Pid::VISIBLE, show);
    shown->endCmd();
    return static_cast<int>(master - parts.begin()) + 1;
}

//! The Layout panel's eye of a staff (`staff`: its index in the score) in the notation shown (item L5l2,
//! StaffTreeItem): shown while its instrument is hidden, the instrument is shown first, without its other staves
//! (setIsVisible(true, false) on the instrument's item: its PartTreeItem::listenVisibilityChanged, "Show instrument");
//! then NotationParts::setStaffVisible ("Show staff" or "Hide staff"). Returns 1 when the staff changed, plus 2 when
//! its instrument was shown (the page then calls leve_play_part_changed), or 0 when nothing changed.
int leve_staff_visible(int staff, int visible)
{
    Score* shown = s_viewPart && s_viewPart->excerptScore() ? s_viewPart->excerptScore() : s_score;
    if (!s_score || !shown || staff < 0 || staff >= static_cast<int>(s_score->nstaves())) {
        return 0;
    }
    Staff* target = shown->staffById(s_score->staff(static_cast<size_t>(staff))->id());
    if (!target || !target->part()) {
        return 0;
    }
    const bool show = visible != 0;
    int changed = 0;
    if (show && !target->part()->show()) {
        setPartShown(shown, target->part(), true);
        changed |= 2;
    }
    if (setStaffShown(shown, target, show)) {
        changed |= 1;
    }
    return changed;
}

//! NotationParts::doAppendStaff: `staff` added after the last staff of `part`, in `score`, with the key signatures of
//! that staff, and the braces, brackets and bar lines set again.
static void appendStaff(Score* score, Staff* staff, Part* part, bool createRests)
{
    const staff_idx_t local = part->nstaves();
    const KeyList keyList = *part->staff(local - 1)->keyList();
    staff->setScore(score);
    staff->setPart(part);
    score->undoInsertStaff(staff, local, createRests);
    const staff_idx_t global = staff->idx();
    score->adjustKeySigs(global, global + 1, keyList);
    score->updateBracesAndBarlines(part, local);
    score->setBracketsAndBarlines();
    part->instrument()->setClefType(local, staff->defaultClefType());
}

//! The Layout panel's "Add staff" under an instrument (`part`: its index in the score), item L5l2: StaffControlTreeItem::
//! appendNewItem, in the score whichever notation is shown: a new staff with the instrument's clef for it, by
//! MasterNotationParts::appendStaff, one undoable change "Add staff": the score's staff, and in each part that has the
//! instrument a staff linked to it, its contents cloned (NotationParts::appendStaffLinkedToMaster). Returns 1.
int leve_staff_add(int part)
{
    if (!s_score || part < 0 || part >= static_cast<int>(s_score->parts().size())) {
        return 0;
    }
    Part* masterPart = s_score->parts()[static_cast<size_t>(part)];
    if (!masterPart->nstaves()) {
        return 0;
    }
    Staff* staff = Factory::createStaff(masterPart);
    staff->setDefaultClefType(masterPart->instrument()->clefType(masterPart->nstaves()));

    s_score->startCmd(TranslatableString("undoableAction", "Add staff"));
    //! "will be generated later after adding to the score"
    staff->setId(INVALID_ID);
    appendStaff(s_score, staff, masterPart, true);
    for (Excerpt* excerpt : s_notation) {
        Score* score = excerpt->excerptScore();
        Part* excerptPart = score ? score->partById(masterPart->id()) : nullptr;
        if (!excerptPart || !excerptPart->nstaves()) {
            continue;
        }
        Staff* excerptStaff = staff->clone();
        appendStaff(score, excerptStaff, excerptPart, false);
        score->undo(new Link(excerptStaff, staff));
        Excerpt::cloneStaff2(staff, excerptStaff, Fraction(0, 1), score->endTick());
    }
    s_score->endCmd();
    return 1;
}

//! The notation shown: a part's score, or the score itself.
static Score* shownScore()
{
    return s_viewPart && s_viewPart->excerptScore() ? s_viewPart->excerptScore() : s_score;
}

//! The parts of `score` that are the score's instruments at the indices of `list` (as "0,2"), in `score`'s order
//! (NotationParts::parts). Each part of a part score has the id of the score's instrument it was made from.
static std::vector<Part*> partsByIndex(const Score* score, const char* list)
{
    std::vector<ID> ids;
    for (const int index : numbers(list)) {
        if (index >= 0 && index < static_cast<int>(s_score->parts().size())) {
            ids.push_back(s_score->parts()[static_cast<size_t>(index)]->id());
        }
    }
    std::vector<Part*> parts;
    for (Part* part : score->parts()) {
        if (muse::contains(ids, part->id())) {
            parts.push_back(part);
        }
    }
    return parts;
}

//! The staves of `score` that are the score's staves at the indices of `list`, in `score`'s order
//! (NotationParts::staves).
static std::vector<Staff*> stavesByIndex(const Score* score, const char* list)
{
    std::vector<ID> ids;
    for (const int index : numbers(list)) {
        if (index >= 0 && index < static_cast<int>(s_score->nstaves())) {
            ids.push_back(s_score->staff(static_cast<size_t>(index))->id());
        }
    }
    std::vector<Staff*> staves;
    for (Staff* staff : score->staves()) {
        if (muse::contains(ids, staff->id())) {
            staves.push_back(staff);
        }
    }
    return staves;
}

//! NotationParts::sortParts with the score's own parts, each an existing one: the staves sorted by the parts' order,
//! one SortStaves (NotationParts::removeParts does it after the parts are gone).
static void sortPartsAsTheyAre(Score* score)
{
    std::vector<staff_idx_t> staffMapping;
    for (const Part* part : score->parts()) {
        for (Staff* staff : part->staves()) {
            staffMapping.push_back(muse::indexOf(score->staves(), staff));
        }
    }
    score->undo(new SortStaves(score, staffMapping));
}

//! The Layout panel's Move up and Move down (item L5l3), as the panel's rows give them (RootTreeItem::
//! buildPartsMoveParams, PartTreeItem::buildMoveParams): in the notation shown, the instruments at `list` (indices in
//! the score) go before the instrument `destination`, or after it with `after` (NotationParts::moveParts: "Move
//! instruments", EditPart::moveParts); with `staves`, the staves at `list` (indices in the score) before or after the
//! staff `destination`, all of one instrument (NotationParts::moveStaves: "Move staves", EditPart::moveStaves). One
//! undoable change of that notation. Returns 1, or 0 when nothing moved.
//! NotationParts::endInteractionWithScore (item L5j): setParts, removeParts, removeStaves, moveParts and moveStaves
//! clear the selection of the notation shown first.
static void endInteractionWithScore()
{
    if (Score* score = shownScore()) {
        leve::selectionClear(score);
    }
}

int leve_layout_move(int staves, const char* list, int destination, int after)
{
    Score* score = shownScore();
    if (!s_score || !score || destination < 0) {
        return 0;
    }
    endInteractionWithScore();
    if (staves) {
        if (destination >= static_cast<int>(s_score->nstaves())) {
            return 0;
        }
        Staff* destinationStaff = score->staffById(s_score->staff(static_cast<size_t>(destination))->id());
        const std::vector<Staff*> sources = stavesByIndex(score, list);
        if (!destinationStaff || sources.empty()) {
            return 0;
        }
        for (const Staff* staff : sources) {
            //! "All staves must have the same part!"
            if (staff->part() != destinationStaff->part()) {
                return 0;
            }
        }
        score->startCmd(TranslatableString("undoableAction", "Move staves"));
        EditPart::moveStaves(score, sources, destinationStaff, after != 0);
        score->endCmd();
        return 1;
    }
    if (destination >= static_cast<int>(s_score->parts().size())) {
        return 0;
    }
    Part* destinationPart = score->partById(s_score->parts()[static_cast<size_t>(destination)]->id());
    const std::vector<Part*> sources = partsByIndex(score, list);
    if (!destinationPart || sources.empty()) {
        return 0;
    }
    score->startCmd(TranslatableString("undoableAction", "Move instruments"));
    EditPart::moveParts(score, sources, destinationPart, after != 0);
    score->endCmd();
    return 1;
}

//! The Layout panel's Remove (item L5l3), always on the score, whichever notation is shown (RootTreeItem::
//! removeChildren and PartTreeItem::removeChildren use the master notation): the instruments at `list` (indices in
//! the score) by MasterNotationParts::removeParts, one undoable change "Remove instruments": from the score
//! (EditPart::removeParts; each part made from one of them is deleted, onPartsRemoved; the staves sorted, sortParts),
//! then from each part that has them; or with `staves` the staves at `list` by MasterNotationParts::removeStaves,
//! "Remove staves", from the score and from each part. Then, as the desktop's listeners: the parts left
//! (MasterNotation::updateExcerpts; the score shown when the part shown was deleted), and each track of a removed
//! instrument leaves the mixer (PlaybackController::removeTrack, from the playback model's trackRemoved; here also
//! when the score has not played). Returns 1, or 0 when nothing was removed.
int leve_layout_remove(int staves, const char* list)
{
    if (!s_score) {
        return 0;
    }
    endInteractionWithScore();
    if (staves) {
        const std::vector<Staff*> masterStaves = stavesByIndex(s_score, list);
        if (masterStaves.empty()) {
            return 0;
        }
        std::vector<ID> ids;
        for (const Staff* staff : masterStaves) {
            ids.push_back(staff->id());
        }
        s_score->startCmd(TranslatableString("undoableAction", "Remove staves"));
        EditPart::removeStaves(s_score, masterStaves);
        for (Excerpt* excerpt : s_notation) {
            Score* score = excerpt->excerptScore();
            if (!score) {
                continue;
            }
            std::vector<Staff*> excerptStaves;
            for (Staff* staff : score->staves()) {
                if (muse::contains(ids, staff->id())) {
                    excerptStaves.push_back(staff);
                }
            }
            EditPart::removeStaves(score, excerptStaves);
        }
        s_score->endCmd();
    } else {
        const std::vector<Part*> masterParts = partsByIndex(s_score, list);
        if (masterParts.empty()) {
            return 0;
        }
        std::vector<ID> ids;
        for (const Part* part : masterParts) {
            ids.push_back(part->id());
        }
        s_score->startCmd(TranslatableString("undoableAction", "Remove instruments"));
        EditPart::removeParts(s_score, masterParts);
        //! MasterNotationParts::onPartsRemoved: a part made from a removed instrument is deleted
        const std::vector<Excerpt*> excerpts = s_score->excerpts();
        for (Excerpt* excerpt : excerpts) {
            if (excerpt->initialPartId().isValid() && muse::contains(ids, excerpt->initialPartId())) {
                s_score->deleteExcerpt(excerpt);
            }
        }
        sortPartsAsTheyAre(s_score);
        s_score->setBracketsAndBarlines();
        //! Each part notation the master notation had (its m_excerpts), the deleted ones too
        for (Excerpt* excerpt : s_notation) {
            Score* score = excerpt->excerptScore();
            if (!score) {
                continue;
            }
            std::vector<Part*> excerptParts;
            for (Part* part : score->parts()) {
                if (muse::contains(ids, part->id())) {
                    excerptParts.push_back(part);
                }
            }
            if (excerptParts.empty()) {
                continue;
            }
            EditPart::removeParts(score, excerptParts);
            sortPartsAsTheyAre(score);
            score->setBracketsAndBarlines();
        }
        s_score->endCmd();
    }
    updateExcerpts();
    syncTracks();
    loadRows();
    if (s_viewPart && !muse::contains(s_notation, s_viewPart)) {
        showPart(nullptr);
    }
    return 1;
}

//! NotationParts::doInsertPart in a part's score: `newPart` (a copy of the score's instrument, its staves the score's)
//! goes in at `index` (AddPartToExcerpt), with its instruments, and each staff a new one linked to the score's, its
//! contents cloned.
static void insertPartIntoExcerpt(Score* score, Excerpt* excerpt, Part* newPart, size_t index)
{
    std::vector<Staff*> stavesCopy(newPart->staves());
    newPart->clearStaves();
    InstrumentList instrumentsCopy = newPart->instruments();
    newPart->setInstruments({});
    score->undo(new AddPartToExcerpt(excerpt, newPart, index));
    for (auto it = instrumentsCopy.cbegin(); it != instrumentsCopy.cend(); ++it) {
        newPart->setInstrument(new Instrument(*it->second), it->first);
    }
    const Fraction startTick = score->firstMeasure()->tick();
    const Fraction endTick = score->lastMeasure()->endTick();
    for (size_t staffIndex = 0; staffIndex < stavesCopy.size(); ++staffIndex) {
        Staff* staff = stavesCopy[staffIndex];
        Staff* staffCopy = Factory::createStaff(newPart);
        staffCopy->setId(staff->id());
        staffCopy->setScore(score);
        staffCopy->setPart(newPart);
        staffCopy->init(staff);
        score->undoInsertStaff(staffCopy, staffIndex, false);
        score->undo(new Link(staffCopy, staff));
        Excerpt::cloneStaff2(staff, staffCopy, startTick, endTick);
    }
    score->remapBracketsAndBarlines();
}

//! In a part, the Layout panel's eye of an instrument the part has not (item L5l3, PartTreeItem::createAndAddPart):
//! the score's instrument `part` (its index in the score) is copied into the part shown at `index` (the panel gives
//! it: before the first instrument shown below it in the panel, resolveNewPartIndex), by NotationParts::insertPart,
//! one undoable change of the part, "Add instrument" (doInsertPart: AddPartToExcerpt, and each staff linked to the
//! score's, its contents cloned). The page then calls leve_play_part_changed, as for a part added to the notation
//! (PlaybackController's partList onItemAdded). Returns 1, or 0 when the score is shown or the part has it already.
int leve_part_add_to_view(int part, int index)
{
    Score* score = shownScore();
    Excerpt* excerpt = score ? score->excerpt() : nullptr;
    if (!s_score || !score || score == s_score || !excerpt || part < 0 || part >= static_cast<int>(s_score->parts().size()) || index < 0) {
        return 0;
    }
    const Part* masterPart = s_score->parts()[static_cast<size_t>(part)];
    if (score->partById(masterPart->id())) {
        return 0;
    }
    Part* newPart = masterPart->clone();

    score->startCmd(TranslatableString("undoableAction", "Add instrument"));
    EditSystemLocks::removeSystemLocksContainingMMRests(score);
    insertPartIntoExcerpt(score, excerpt, newPart, static_cast<size_t>(index));
    score->endCmd();
    return 1;
}

//! The settings of an instrument (item L5l4, InstrumentSettingsModel::load) in the notation shown: `part` is its index
//! in the score. As JSON: {"name", "abbreviation" (nameAsPlainText, abbreviatureAsPlainText), "hideWhenEmpty" (AutoOnOff:
//! 0 Auto, 1 Always hide, 2 Never hide), "hideStavesWhenIndividuallyEmpty", "multipleStaves", "mainScore"}, or {} when
//! the notation has not the instrument. The caller frees the result with leve_free.
char* leve_instrument_settings(int part)
{
    Score* score = shownScore();
    if (!s_score || !score || part < 0 || part >= static_cast<int>(s_score->parts().size())) {
        return copyText("{}");
    }
    const Part* target = score->partById(s_score->parts()[static_cast<size_t>(part)]->id());
    if (!target) {
        return copyText("{}");
    }
    return copyText(std::string("{\"name\": ") + jsonText(target->instrument()->nameAsPlainText())
                    + ", \"abbreviation\": " + jsonText(target->instrument()->abbreviatureAsPlainText())
                    + ", \"hideWhenEmpty\": " + std::to_string(static_cast<int>(target->hideWhenEmpty()))
                    + ", \"hideStavesWhenIndividuallyEmpty\": " + (target->hideStavesWhenIndividuallyEmpty() ? "true" : "false")
                    + ", \"multipleStaves\": " + (target->nstaves() > 1 ? "true" : "false")
                    + ", \"mainScore\": " + (score == s_score ? "true" : "false") + "}");
}

//! A field of the instrument settings (item L5l4, InstrumentSettingsModel) changed in the notation shown, each an undoable
//! change of that notation: `field` 0, the name (NotationParts::setInstrumentName, "Set instrument name"); 1, the
//! abbreviated name (setInstrumentAbbreviature, "Set abbreviated instrument name"); 2, "Hide empty staves" (`value` the
//! AutoOnOff) and 3, "Only hide staves on a system if the entire instrument is empty" (`value` "1" when staves are
//! hidden one by one), both "Change instrument settings" (Part::undoChangeProperty). Returns 1, or 0 when nothing changed.
int leve_instrument_set(int part, int field, const char* value)
{
    Score* score = shownScore();
    if (!s_score || !score || !value || part < 0 || part >= static_cast<int>(s_score->parts().size())) {
        return 0;
    }
    Part* target = score->partById(s_score->parts()[static_cast<size_t>(part)]->id());
    const Instrument* instrument = target ? target->instrument(Part::MAIN_INSTRUMENT_TICK) : nullptr;
    if (!instrument) {
        return 0;
    }
    const String text = String::fromUtf8(value);
    switch (field) {
    case 0: {
        const StaffNameList names { StaffName(text, 0) };
        if (target->instrument()->nameAsPlainText() == text || instrument->longNames() == names) {
            return 0;
        }
        score->startCmd(TranslatableString("undoableAction", "Set instrument name"));
        EditPart::setInstrumentName(score, target, Part::MAIN_INSTRUMENT_TICK, text);
        score->endCmd();
        return 1;
    }
    case 1:
        if (target->instrument()->abbreviatureAsPlainText() == text || instrument->abbreviatureAsPlainText() == text) {
            return 0;
        }
        score->startCmd(TranslatableString("undoableAction", "Set abbreviated instrument name"));
        EditPart::setInstrumentAbbreviature(score, target, Part::MAIN_INSTRUMENT_TICK, text);
        score->endCmd();
        return 1;
    case 2: {
        const int hide = std::atoi(value);
        if (hide < 0 || hide > 2 || static_cast<int>(target->hideWhenEmpty()) == hide) {
            return 0;
        }
        score->startCmd(TranslatableString("undoableAction", "Change instrument settings"));
        target->undoChangeProperty(Pid::HIDE_WHEN_EMPTY, PropertyValue(static_cast<AutoOnOff>(hide)));
        score->endCmd();
        return 1;
    }
    case 3: {
        const bool individually = std::atoi(value) != 0;
        if (target->hideStavesWhenIndividuallyEmpty() == individually) {
            return 0;
        }
        score->startCmd(TranslatableString("undoableAction", "Change instrument settings"));
        target->undoChangeProperty(Pid::HIDE_STAVES_WHEN_INDIVIDUALLY_EMPTY, PropertyValue(individually));
        score->endCmd();
        return 1;
    }
    default:
        return 0;
    }
}

//! In a part, the instrument settings' "Reset all formatting" (item L5l4, PartTreeItem::resetAllFormatting, after its
//! question): the part's instrument `part` (its index in the score) is replaced by a copy of the score's, at its place
//! (NotationParts::replacePart, one undoable change of the part, "Reset instrument formatting": Score::cmdRemovePart and
//! doInsertPart). Returns 1, or 0 when the score is shown or the part has not the instrument.
int leve_part_reset_formatting(int part)
{
    Score* score = shownScore();
    Excerpt* excerpt = score ? score->excerpt() : nullptr;
    if (!s_score || !score || score == s_score || !excerpt || part < 0 || part >= static_cast<int>(s_score->parts().size())) {
        return 0;
    }
    const Part* masterPart = s_score->parts()[static_cast<size_t>(part)];
    Part* old = score->partById(masterPart->id());
    if (!old) {
        return 0;
    }
    Part* newPart = masterPart->clone();
    score->startCmd(TranslatableString("undoableAction", "Reset instrument formatting"));
    const size_t index = muse::indexOf(score->parts(), old);
    score->cmdRemovePart(old);
    insertPartIntoExcerpt(score, excerpt, newPart, index);
    score->endCmd();
    return 1;
}

//! The settings of a staff (item L5l4, StaffSettingsModel::load) in the notation shown: `staff` is its index in the
//! score. As JSON: {"type" (its StaffTypes at the start), "types" (the StaffTypes the dropdown offers, allStaffTypes: the
//! standard ones, the percussion ones for an instrument with a drumset, the tablatures with no more lines than its
//! fretted strings), "small", "cutaway", "hideWhenEmpty" (AutoOnOff), "showIfEntireSystemEmpty", "voices" (each voice
//! visible in a part), "mainScore"}, or {} when the notation has not the staff. The caller frees the result with leve_free.
char* leve_staff_settings(int staff)
{
    Score* score = shownScore();
    if (!s_score || !score || staff < 0 || staff >= static_cast<int>(s_score->nstaves())) {
        return copyText("{}");
    }
    const Staff* target = score->staffById(s_score->staff(static_cast<size_t>(staff))->id());
    const StaffType* type = target ? target->staffType(Fraction(0, 1)) : nullptr;
    if (!type || !target->part()) {
        return copyText("{}");
    }
    int maxLines = 0;
    bool percussion = false;
    if (const Instrument* instrument = target->part()->instrument()) {
        if (const StringData* stringData = instrument->stringData()) {
            maxLines = stringData->frettedStrings();
        }
        percussion = instrument->useDrumset();
    }
    std::string types;
    for (const StaffType& preset : StaffType::presets()) {
        const bool allowed = preset.group() == StaffGroup::PERCUSSION ? percussion
                             : preset.group() == StaffGroup::TAB ? preset.lines() <= maxLines : true;
        if (allowed) {
            types += std::string(types.empty() ? "" : ", ") + std::to_string(static_cast<int>(preset.type()));
        }
    }
    std::string voices;
    for (const bool voice : target->visibilityVoices()) {
        voices += std::string(voices.empty() ? "" : ", ") + (voice ? "true" : "false");
    }
    return copyText(std::string("{\"type\": ") + std::to_string(static_cast<int>(type->type()))
                    + ", \"types\": [" + types + "]"
                    + ", \"small\": " + (type->isSmall() ? "true" : "false")
                    + ", \"cutaway\": " + (target->cutaway() ? "true" : "false")
                    + ", \"hideWhenEmpty\": " + std::to_string(static_cast<int>(target->hideWhenEmpty()))
                    + ", \"showIfEntireSystemEmpty\": " + (target->showIfEntireSystemEmpty() ? "true" : "false")
                    + ", \"voices\": [" + voices + "]"
                    + ", \"mainScore\": " + (score == s_score ? "true" : "false") + "}");
}

//! NotationParts::setStaffConfig with the staff's own config, its small flag or its cutaway changed: one undoable
//! change, "Edit staff properties" (doSetStaffConfig: ChangeStaff and ChangeStaffType).
static int setStaffConfigFlag(Score* score, Staff* staff, bool small, bool cutaway)
{
    const StaffType* staffType = staff->staffType(Fraction(0, 1));
    if (!staffType || (staffType->isSmall() == small && staff->cutaway() == cutaway)) {
        return 0;
    }
    StaffType type = *staffType;
    type.setSmall(small);
    score->startCmd(TranslatableString("undoableAction", "Edit staff properties"));
    score->undo(new ChangeStaff(staff, staff->visible(), staff->defaultClefType(), staff->userDist(), cutaway, staff->hideSystemBarLine(),
                                staff->mergeMatchingRests(), staff->reflectTranspositionInLinkedTab()));
    score->undo(new ChangeStaffType(staff, type));
    score->endCmd();
    return 1;
}

//! A field of the staff settings (item L5l4, StaffSettingsModel) changed in the notation shown, each an undoable change
//! of that notation: `field` 0, "Staff type" (`value` a StaffTypes; NotationParts::setStaffType, "Set staff type"); 1,
//! "Small staff", and 2, "Hide all measures that do not contain notation (cutaway)" (setStaffConfig, "Edit staff
//! properties"); 3, "Hide empty staves" (`value` the AutoOnOff) and 4, "If the entire system is empty, show this
//! staff", both "Change staff settings" (Staff::undoChangeProperty); 5 to 8, in a part, voice 1 to 4 visible or not
//! (NotationParts::setVoiceVisible, "Show voice %1" or "Hide voice %1": Excerpt::setVoiceVisible, not for the last
//! voice visible). Returns 1, or 0 when nothing changed.
int leve_staff_set(int staff, int field, int value)
{
    Score* score = shownScore();
    if (!s_score || !score || staff < 0 || staff >= static_cast<int>(s_score->nstaves())) {
        return 0;
    }
    Staff* target = score->staffById(s_score->staff(static_cast<size_t>(staff))->id());
    const StaffType* type = target ? target->staffType(Fraction(0, 1)) : nullptr;
    if (!type) {
        return 0;
    }
    switch (field) {
    case 0: {
        if (value < 0 || value >= static_cast<int>(StaffType::presets().size()) || static_cast<int>(type->type()) == value) {
            return 0;
        }
        score->startCmd(TranslatableString("undoableAction", "Set staff type"));
        EditPart::setStaffType(score, target, static_cast<StaffTypes>(value));
        score->endCmd();
        return 1;
    }
    case 1:
        return setStaffConfigFlag(score, target, value != 0, target->cutaway());
    case 2:
        return setStaffConfigFlag(score, target, type->isSmall(), value != 0);
    case 3:
        if (value < 0 || value > 2 || static_cast<int>(target->hideWhenEmpty()) == value) {
            return 0;
        }
        score->startCmd(TranslatableString("undoableAction", "Change staff settings"));
        target->undoChangeProperty(Pid::HIDE_WHEN_EMPTY, PropertyValue(static_cast<AutoOnOff>(value)));
        score->endCmd();
        return 1;
    case 4:
        if (target->showIfEntireSystemEmpty() == (value != 0)) {
            return 0;
        }
        score->startCmd(TranslatableString("undoableAction", "Change staff settings"));
        target->undoChangeProperty(Pid::SHOW_IF_ENTIRE_SYSTEM_EMPTY, PropertyValue(value != 0));
        score->endCmd();
        return 1;
    case 5:
    case 6:
    case 7:
    case 8: {
        const int voice = field - 5;
        const bool visible = value != 0;
        if (target->isVoiceVisible(static_cast<voice_idx_t>(voice)) == visible) {
            return 0;
        }
        score->startCmd(visible ? TranslatableString("undoableAction", "Show voice %1").arg(voice + 1)
                        : TranslatableString("undoableAction", "Hide voice %1").arg(voice + 1));
        if (!EditPart::setVoiceVisible(score, target, voice, visible)) {
            score->endCmd(true);
            return 0;
        }
        score->endCmd();
        return 1;
    }
    default:
        return 0;
    }
}

//! The staff settings' "Create a linked staff" (item L5l4, StaffSettingsModel::createLinkedStaff), on the score whichever
//! notation is shown: a copy of the score's staff `staff` (its index in the score) is added after the last staff of its
//! instrument, linked to it, by MasterNotationParts::appendLinkedStaff, one undoable change "Add linked staff": in the
//! score, and in each part that has the instrument a copy linked to the part's staff (NotationParts::appendLinkedStaff:
//! doAppendStaff without rests, then Excerpt::cloneStaff). Returns 1.
int leve_staff_add_linked(int staff)
{
    if (!s_score || staff < 0 || staff >= static_cast<int>(s_score->nstaves())) {
        return 0;
    }
    Staff* source = s_score->staff(static_cast<size_t>(staff));
    Part* masterPart = source->part();
    if (!masterPart) {
        return 0;
    }
    const ID sourceId = source->id();
    const ID partId = masterPart->id();
    Staff* linked = source->clone();

    s_score->startCmd(TranslatableString("undoableAction", "Add linked staff"));
    //! "will be generated later after adding to the score"
    linked->setId(INVALID_ID);
    appendStaff(s_score, linked, masterPart, false);
    //! "need to unlink before linking"
    linked->setLinks(nullptr);
    Excerpt::cloneStaff(source, linked);
    for (Excerpt* excerpt : s_notation) {
        Score* score = excerpt->excerptScore();
        Staff* excerptSource = score ? score->staffById(sourceId) : nullptr;
        Part* excerptPart = score ? score->partById(partId) : nullptr;
        Staff* excerptStaff = linked->clone();
        if (!excerptSource || !excerptPart) {
            excerptStaff->unlink();
            delete excerptStaff;
            continue;
        }
        appendStaff(score, excerptStaff, excerptPart, false);
        excerptStaff->setLinks(nullptr);
        Excerpt::cloneStaff(excerptSource, excerptStaff);
    }
    s_score->endCmd();
    return 1;
}

//! The score's staff at `index`, or null.
static Staff* scoreStaff(int index)
{
    return s_score && index >= 0 && index < static_cast<int>(s_score->nstaves()) ? s_score->staff(static_cast<size_t>(index)) : nullptr;
}

//! The Layout panel's Add > "System markings (tempo, rehearsal marks, etc.)" (item L5l5, LayoutPanelTreeModel::
//! addSystemMarkings), in the score: the staff `staff` (the page chooses it, as resolveNewSystemObjectStaff: the first
//! staff of the first instrument selected, or listed, without system markings) gets a copy of the system markings at
//! the top, by MasterNotationParts::addSystemObjects, one undoable change "Add system markings" (EditPart::
//! addSystemObjects). Returns 1, or 0 when the staff has them already.
int leve_system_add(int staff)
{
    Staff* target = scoreStaff(staff);
    if (!target || target->isSystemObjectStaff()) {
        return 0;
    }
    s_score->startCmd(TranslatableString("undoableAction", "Add system markings"));
    EditPart::addSystemObjects(s_score, { target });
    s_score->endCmd();
    return 1;
}

//! The Layout panel's Remove of system markings' rows (item L5l5, RootTreeItem::removeChildren), in the score: the
//! system markings of the staves at `list` (indices in the score) by MasterNotationParts::removeSystemObjects, one
//! undoable change "Remove system markings" (EditPart::removeSystemObjects). Returns 1, or 0 when there was none.
int leve_system_remove(const char* list)
{
    if (!s_score) {
        return 0;
    }
    const std::vector<Staff*> staves = stavesByIndex(s_score, list);
    if (staves.empty()) {
        return 0;
    }
    s_score->startCmd(TranslatableString("undoableAction", "Remove system markings"));
    EditPart::removeSystemObjects(s_score, staves);
    s_score->endCmd();
    return 1;
}

//! MasterNotationParts::moveSystemObjectLayerBelowBottomStaff (`below`) or moveSystemObjectLayerAboveBottomStaff: the
//! style's "system markings below the bottom staff", one undoable change; not with one staff.
static void systemLayerBelow(bool below)
{
    if (s_score->nstaves() <= 1) {
        return;
    }
    s_score->startCmd(below ? TranslatableString("undoableAction", "Add system object layer below the bottom staff")
                            : TranslatableString("undoableAction", "Remove system object layer below the bottom staff"));
    s_score->undoChangeStyleVal(Sid::systemObjectsBelowBottomStaff, below);
    s_score->endCmd();
}

//! The Layout panel's Move up and Move down of a system markings' row, or of instruments past one (item L5l5,
//! RootTreeItem::moveChildrenOnScore with the MoveParams of buildSystemObjectsMoveParams, which the page builds): the
//! system markings of the staff `source` (an index in the score) go to the staff `destination` when it is another
//! (MasterNotationParts::moveSystemObjects: "Move system markings", in the score and then in each part that has them),
//! and then, with `place` 1, below the bottom staff, or with 2, above it (each its own undoable change). With no
//! destination (-1), `place` 1 puts them below the bottom staff, and otherwise they are removed ("Remove system
//! markings"), as the desktop does. Returns 1, or 0 when nothing was asked.
int leve_system_move(int source, int destination, int place)
{
    Staff* sourceStaff = scoreStaff(source);
    if (!sourceStaff) {
        return 0;
    }
    if (destination < 0) {
        if (place == 1) {
            systemLayerBelow(true);
        } else {
            s_score->startCmd(TranslatableString("undoableAction", "Remove system markings"));
            EditPart::removeSystemObjects(s_score, { sourceStaff });
            s_score->endCmd();
        }
        return 1;
    }
    Staff* destinationStaff = scoreStaff(destination);
    if (!destinationStaff) {
        return 0;
    }
    if (sourceStaff != destinationStaff) {
        const ID sourceId = sourceStaff->id();
        const ID destinationId = destinationStaff->id();
        s_score->startCmd(TranslatableString("undoableAction", "Move system markings"));
        if (sourceStaff->isSystemObjectStaff()) {
            EditPart::moveSystemObjects(s_score, sourceStaff, destinationStaff);
        }
        //! Each part notation's NotationParts::moveSystemObjects: its staves with those ids, when its source staff has
        //! system markings there
        for (Excerpt* excerpt : s_notation) {
            Score* score = excerpt->excerptScore();
            Staff* from = score ? score->staffById(sourceId) : nullptr;
            Staff* to = score ? score->staffById(destinationId) : nullptr;
            if (from && to && from->isSystemObjectStaff()) {
                EditPart::moveSystemObjects(score, from, to);
            }
        }
        s_score->endCmd();
    }
    if (place == 1) {
        systemLayerBelow(true);
    } else if (place == 2) {
        systemLayerBelow(false);
    }
    return 1;
}

//! The system markings' settings (item L5l5, SystemObjectsLayerSettingsModel::setSystemObjectsGroupVisible): the group
//! `group` (in the order of leve_layout's "groups") of the score's staff `staff` shown or hidden, one undoable change
//! "Make system marking(s) visible" or "…invisible": the measure numbers by Staff::undoSetShowMeasureNumbers, another
//! kind each of its items. Returns 1, or 0 when there is no such group.
int leve_system_visible(int staff, int group, int visible)
{
    Staff* target = scoreStaff(staff);
    if (!target || group < 0) {
        return 0;
    }
    std::vector<SystemGroup> groups = systemGroups({ target })[target];
    if (group >= static_cast<int>(groups.size())) {
        return 0;
    }
    const SystemGroup& chosen = groups[static_cast<size_t>(group)];
    const bool show = visible != 0;
    s_score->startCmd(show ? TranslatableString("undoableAction", "Make system marking(s) visible")
                           : TranslatableString("undoableAction", "Make system marking(s) invisible"));
    if (chosen.type == ElementType::MEASURE_NUMBER) {
        chosen.staff->undoSetShowMeasureNumbers(show);
    } else {
        for (EngravingItem* item : chosen.items) {
            item->undoSetVisible(show);
        }
    }
    s_score->endCmd();
    return 1;
}

// --- The Instruments dialog (item L5l6): Add > New instrument (InstrumentsDialog, "Add or remove instruments") and an
// instrument's "Replace instrument" (the same dialog choosing one, "Select instrument").

//! A score order's sorting data as JSON, for the page's port of ScoreOrder::instrumentSortingIndex: "groups" (each
//! ScoreGroup's family and unsorted group), "map" (instrumentMap: an instrument id to the family it is sorted with);
//! and "title", its name in the app's language (item L5l11).
static std::string scoreOrderJson(const ScoreOrder& order)
{
    std::string groups;
    for (const ScoreGroup& group : order.groups) {
        groups += std::string(groups.empty() ? "" : ", ") + "[" + jsonText(group.family) + ", " + jsonText(group.unsorted) + "]";
    }
    std::string map;
    for (const auto& [id, overwrite] : order.instrumentMap) {
        map += std::string(map.empty() ? "" : ", ") + jsonText(id) + ": " + jsonText(overwrite.id);
    }
    return std::string("{\"id\": ") + jsonText(order.id) + ", \"name\": " + jsonText(order.name.str)
           + ", \"title\": " + jsonText(order.name.translated())
           + ", \"customized\": " + (order.customized ? "true" : "false")
           + ", \"groups\": [" + groups + "], \"map\": {" + map + "}}";
}

//! What ScoreOrder::instrumentSortingIndex reads of an instrument (searchTemplateIndexForId: the first template with
//! that id, in every group): [its family id, its group id, its sequence order], or null when there is none (index 0).
static std::string sortingJson(const String& instrumentId)
{
    const InstrumentTemplate* templ = searchTemplateIndexForId(instrumentId).instrTemplate;
    if (!templ) {
        return "null";
    }
    return "[" + jsonText(templ->familyId()) + ", " + jsonText(templ->groupId) + ", " + std::to_string(templ->sequenceOrder) + "]";
}

//! The Instruments dialog's data (item L5l6), as the desktop's models read it: InstrumentListModel (the repository's
//! genres, groups and templates: InstrumentsRepository::load keeps the templates with a track name and a long name) and
//! InstrumentsOnScoreListModel (the score's instruments and the score orders). As JSON: {"count": how many templates
//! every group has (InstrumentIndex::templateCount), "genres": [{"id", "name"}], "groups": [{"id", "name"}],
//! "templates": [{"id", "track" (trackName), "trait" (its name), "traitType" (0 unknown, 1 tuning, 2 transposition, 3
//! course), "isDefault", "group", "genres": [ids], "seq" (sequenceOrder), "title" (the name the UI gives it,
//! formatInstrumentTitle: "Horn in F"), "description", "family"}], "orders": each of
//! instrumentOrders as scoreOrderJson, "custom": customOrder(), "current": the scoreOrder() of the notation shown (its
//! "customized" whether the score's instruments are out of its order), "parts": the score's instruments, each {"part":
//! its index in the score, "instrument": its id, "name": partName, "soloist", "sort": sortingJson}}. In English, or in
//! the app's language once leve_instruments_translate gave its translations (item L5l11). The caller frees the result
//! with leve_free.
static String titleInUi(const String& name, const Trait& trait);
char* leve_instruments()
{
    loadInstruments();
    std::string genres;
    for (const InstrumentGenre* genre : instrumentGenres) {
        genres += std::string(genres.empty() ? "" : ", ") + "{\"id\": " + jsonText(genre->id) + ", \"name\": " + jsonText(genre->name) + "}";
    }
    std::string groups;
    std::string templates;
    size_t count = 0;
    for (const InstrumentGroup* group : instrumentGroups) {
        groups += std::string(groups.empty() ? "" : ", ") + "{\"id\": " + jsonText(group->id) + ", \"name\": " + jsonText(group->name) + "}";
        count += group->instrumentTemplates.size();
        for (const InstrumentTemplate* templ : group->instrumentTemplates) {
            if (templ->trackName.isEmpty() || templ->longNames.empty()) {
                continue;
            }
            std::string ofGenres;
            for (const InstrumentGenre* genre : templ->genres) {
                ofGenres += std::string(ofGenres.empty() ? "" : ", ") + jsonText(genre->id);
            }
            templates += std::string(templates.empty() ? "" : ",\n") + "{\"id\": " + jsonText(templ->id)
                         + ", \"track\": " + jsonText(templ->trackName)
                         + ", \"trait\": " + jsonText(templ->trait.name)
                         + ", \"traitType\": " + std::to_string(static_cast<int>(templ->trait.type))
                         + ", \"isDefault\": " + (templ->trait.isDefault ? "true" : "false")
                         + ", \"group\": " + jsonText(templ->groupId)
                         + ", \"genres\": [" + ofGenres + "]"
                         + ", \"seq\": " + std::to_string(templ->sequenceOrder)
                         + ", \"title\": " + jsonText(titleInUi(templ->trackName, templ->trait))
                         + ", \"description\": " + jsonText(templ->description)
                         + ", \"family\": " + jsonText(templ->familyId()) + "}";
        }
    }
    std::string orders;
    for (const ScoreOrder& order : instrumentOrders) {
        orders += std::string(orders.empty() ? "" : ", ") + scoreOrderJson(order);
    }
    //! customOrder() (notationtypes.h)
    ScoreOrder custom;
    custom.id = u"custom";
    custom.name = TranslatableString("engraving/scoreorder", "Custom");
    std::string parts;
    std::string current = "null";
    if (s_score) {
        const Score* shown = shownScore();
        current = scoreOrderJson(shown->scoreOrder());
        for (const Part* part : s_score->parts()) {
            parts += std::string(parts.empty() ? "" : ", ") + "{\"part\": " + std::to_string(muse::indexOf(s_score->parts(), part))
                     + ", \"instrument\": " + jsonText(part->instrument()->id())
                     + ", \"name\": " + jsonText(part->partName())
                     + ", \"soloist\": " + (part->soloist() ? "true" : "false")
                     + ", \"sort\": " + sortingJson(part->instrument()->id()) + "}";
        }
    }
    return copyText("{\"count\": " + std::to_string(count) + ", \"genres\": [" + genres + "], \"groups\": [" + groups
                    + "], \"templates\": [" + templates + "], \"orders\": [" + orders + "], \"custom\": " + scoreOrderJson(custom)
                    + ", \"current\": " + current + ", \"parts\": [" + parts + "]}");
}

//! The repository's template for an id (InstrumentsRepository::instrumentTemplate: only those with a track name and a
//! long name), or nullptr.
static const InstrumentTemplate* repositoryTemplate(const String& id)
{
    const InstrumentTemplate* found = nullptr;
    for (const InstrumentGroup* group : instrumentGroups) {
        for (const InstrumentTemplate* templ : group->instrumentTemplates) {
            //! The map's insert_or_assign: the last one with the id
            if (templ->id == id && !templ->trackName.isEmpty() && !templ->longNames.empty()) {
                found = templ;
            }
        }
    }
    return found;
}

extern "C++" {
const InstrumentTemplate* leve::instrumentTemplate(const std::string& id)
{
    loadInstruments();
    return repositoryTemplate(String::fromUtf8(id.c_str()));
}

//! Item L10h5
String leve::instrumentTitle(const String& name, const Trait& trait)
{
    return titleInUi(name, trait);
}
}

//! notationparts.cpp's formatInstrumentTitleOnScore: the name with its transposition ("Horn in F") unless the trait is
//! hidden on the score, and a number when the score has several ("Flute 2").
static String titleOnScore(const String& name, const Trait& trait, int number)
{
    const bool transposition = trait.type == TraitType::Transposition && !trait.isHiddenOnScore;
    if (number == 0) {
        return transposition ? muse::mtrc("notation", "%1 in %2", "Transposing instrument displayed in the score").arg(name, trait.name)
               : name;
    }
    const String n = String::number(number);
    if (transposition) {
        return muse::mtrc("notation", "%1 in %2 %3", "One of several transposing instruments displayed in the score").arg(name, trait.name, n);
    }
    return muse::mtrc("notation", "%1 %2", "One of several instruments displayed in the score").arg(name, n);
}

//! notationtypes.h's formatInstrumentTitle, the UI's: "D Tin Whistle", "Horn in C alto", "Tenor Lute (7-course)".
static String titleInUi(const String& name, const Trait& trait)
{
    switch (trait.type) {
    case TraitType::Tuning:
        return muse::mtrc("notation", "%1 %2", "Tuned instrument displayed in the UI").arg(trait.name, name);
    case TraitType::Transposition:
        return muse::mtrc("notation", "%1 in %2", "Transposing instrument displayed in the UI").arg(name, trait.name);
    case TraitType::Course:
        return muse::mtrc("notation", "%1 (%2)", "String instrument displayed in the UI").arg(name, trait.name);
    case TraitType::Unknown:
        break;
    }
    return name;
}

//! One row of the dialog's "Your score" (PartInstrument): an instrument of the score (`existing`, its part) or a new one
//! from the template `templ` (nullptr for an id the repository has not: InstrumentsRepository's dummy).
struct DialogInstrument {
    bool existing = false;
    Part* part = nullptr;
    bool soloist = false;
    const InstrumentTemplate* templ = nullptr;
};

//! NotationParts::appendStaves and initStaff: the template's staves in the new part, each with the template's staff
//! type (or the standard one), lines, bracket, bar line span and clef, with rests, and the key signatures of `keyList`.
static void appendTemplateStaves(Score* score, Part* part, const InstrumentTemplate& templ, const KeyList& keyList)
{
    for (staff_idx_t staffIndex = 0; staffIndex < templ.staffCount; ++staffIndex) {
        Staff* staff = Factory::createStaff(part);
        const StaffType* staffType = templ.staffTypePreset ? templ.staffTypePreset : StaffType::preset(StaffTypes::STANDARD);
        StaffType* stt = staff->setStaffType(Fraction(0, 1), *staffType);
        if (staffIndex >= MAX_STAVES) {
            stt->setSmall(false);
        } else {
            stt->setSmall(templ.smallStaff[staffIndex]);
            stt->setLines(templ.staffLines[staffIndex]);
            staff->setBracketType(0, templ.bracket[staffIndex]);
            staff->setBracketSpan(0, templ.bracketSpan[staffIndex]);
            staff->setBarLineSpan(templ.barlineSpan[staffIndex]);
        }
        staff->setDefaultClefType(templ.clefType(staffIndex));
        score->undoInsertStaff(staff, staffIndex, true);
    }
    if (!part->nstaves()) {
        return;
    }
    const staff_idx_t first = part->staff(0)->idx();
    score->adjustKeySigs(first, first + part->nstaves(), keyList);
}

//! NotationParts::sortParts: the score's staves in the order of `list` (an existing instrument's part, or the new one
//! at that row's index in the score), one SortStaves.
static void sortDialogParts(Score* score, const std::vector<DialogInstrument>& list)
{
    std::vector<staff_idx_t> staffMapping;
    size_t partIndex = 0;
    for (const DialogInstrument& row : list) {
        Part* part = row.existing ? row.part : (partIndex < score->parts().size() ? score->parts()[partIndex] : nullptr);
        if (part) {
            for (Staff* staff : part->staves()) {
                staffMapping.push_back(muse::indexOf(score->staves(), staff));
            }
        }
        ++partIndex;
    }
    score->undo(new SortStaves(score, staffMapping));
}

//! The dialog's OK (item L5l6, InstrumentsActionsController::selectInstruments and MasterNotationParts::setParts), on
//! the score whichever notation is shown, one undoable change "Add/remove instruments". `json` is what the dialog
//! gives (InstrumentsOnScoreListModel::instruments and currentOrder): {"instruments": [{"part": the index in the score
//! of an instrument the score has, or -1 for a new one, "instrument": its id (the template's for a new one), "soloist"}],
//! "order": the score order's id, "customized"}. As the desktop: the score order set (EditPart::setScoreOrder: the
//! repository's order with that id, or an empty one), the instruments not in the list removed (a part made from one
//! deleted, MasterNotationParts::onPartsRemoved), the new ones inserted (NotationParts::insertNewParts: the template's
//! instrument, named "<name> <n>" when the score has several, its staves with the key signatures the score had), the
//! soloists set, the staves sorted, the brackets and bar lines; then in each part, the instruments gone removed and the
//! staves sorted. Then the parts left (MasterNotation::updateExcerpts) and each removed instrument's tracks leave the
//! mixer. Returns 1, or 0 when the list could not be read.
static void insertDialogParts(std::vector<DialogInstrument>& list, const KeyList& keyList);
int leve_parts_set(const char* json)
{
    if (!s_score || !json) {
        return 0;
    }
    endInteractionWithScore();
    loadInstruments();
    const JsonObject root = JsonDocument::fromJson(ByteArray(json)).rootObject();
    const JsonArray rows = root.value("instruments").toArray();
    if (!rows.size()) {
        return 0;
    }
    std::vector<DialogInstrument> list;
    for (size_t i = 0; i < rows.size(); ++i) {
        const JsonObject row = rows.at(i).toObject();
        DialogInstrument item;
        const int index = row.value("part").toInt();
        item.existing = index >= 0;
        if (item.existing) {
            if (index >= static_cast<int>(s_score->parts().size())) {
                return 0;
            }
            item.part = s_score->parts()[static_cast<size_t>(index)];
        }
        item.soloist = row.value("soloist").toBool();
        item.templ = repositoryTemplate(String::fromStdString(row.value("instrument").toStdString()));
        if (!item.existing && !item.templ) {
            return 0;
        }
        list.push_back(item);
    }
    //! SelectInstrumentsScenario: the repository's order with that id (a dummy for another), and its "customized"
    ScoreOrder order;
    const String orderId = String::fromStdString(root.value("order").toStdString());
    for (const ScoreOrder& known : instrumentOrders) {
        if (known.id == orderId) {
            order = known;
        }
    }
    order.customized = root.value("customized").toBool();

    const KeyList keyList = s_score->keyList();
    s_score->startCmd(TranslatableString("undoableAction", "Add/remove instruments"));
    EditPart::setScoreOrder(s_score, order);

    //! removeMissingParts and MasterNotationParts::onPartsRemoved
    std::vector<Part*> removed;
    for (Part* part : s_score->parts()) {
        if (std::none_of(list.begin(), list.end(), [part](const DialogInstrument& row) { return row.existing && row.part == part; })) {
            removed.push_back(part);
        }
    }
    std::vector<ID> removedIds;
    for (const Part* part : removed) {
        removedIds.push_back(part->id());
    }
    if (!removed.empty()) {
        EditPart::removeParts(s_score, removed);
        const std::vector<Excerpt*> excerpts = s_score->excerpts();
        for (Excerpt* excerpt : excerpts) {
            if (excerpt->initialPartId().isValid() && muse::contains(removedIds, excerpt->initialPartId())) {
                s_score->deleteExcerpt(excerpt);
            }
        }
    }

    insertDialogParts(list, keyList);

    //! updateSoloist, sortParts, setBracketsAndBarlines
    for (const DialogInstrument& row : list) {
        if (row.existing && row.soloist != row.part->soloist()) {
            s_score->undo(new SetSoloist(row.part, row.soloist));
        }
    }
    sortDialogParts(s_score, list);
    s_score->setBracketsAndBarlines();

    //! Each part notation the master notation had: the instruments gone, its staves sorted as its parts are
    for (Excerpt* excerpt : s_notation) {
        Score* score = excerpt->excerptScore();
        if (!score) {
            continue;
        }
        std::vector<Part*> gone;
        for (Part* part : score->parts()) {
            if (muse::contains(removedIds, part->id())) {
                gone.push_back(part);
            }
        }
        if (!gone.empty()) {
            EditPart::removeParts(score, gone);
        }
        sortPartsAsTheyAre(score);
        score->setBracketsAndBarlines();
    }
    s_score->endCmd();
    updateExcerpts();
    syncTracks();
    loadRows();
    if (s_viewPart && !muse::contains(s_notation, s_viewPart)) {
        showPart(nullptr);
    }
    return 1;
}

//! NotationParts::insertNewParts, for leve_parts_set and leve_new_score: each new row of `list` (its `templ`) becomes a
//! part of s_score at its row's index, made from a copy of the template, named "<name> <n>" when the score has several,
//! with its staves and the key signatures of `keyList`.
static void insertDialogParts(std::vector<DialogInstrument>& list, const KeyList& keyList)
{
    size_t partIdx = 0;
    for (DialogInstrument& row : list) {
        if (row.existing) {
            ++partIdx;
            continue;
        }
        //! A copy, as the dialog's PartInstrument holds one (InstrumentTemplate::init leaves the MIDI articulations out)
        const InstrumentTemplate templ(*row.templ);
        Instrument instrument = Instrument::fromTemplate(&templ);
        Part* part = new Part(s_score);
        part->setSoloist(row.soloist);
        part->setInstrument(instrument);
        //! resolveNewInstrumentNumber: the score's instruments with this id (the new ones put in already counting), or
        //! when none, 1 when the list has several
        int number = 0;
        for (const Part* other : s_score->parts()) {
            if (other->instrument()->id() == templ.id) {
                ++number;
            }
        }
        if (number > 0) {
            ++number;
        } else {
            for (const DialogInstrument& other : list) {
                const String id = other.templ ? other.templ->id : String();
                if (id == templ.id) {
                    ++number;
                }
            }
            number = number > 1 ? 1 : 0;
        }
        const StaffNameList& longNames = instrument.longNames();
        const StaffNameList& shortNames = instrument.shortNames();
        const String longName = titleOnScore(!longNames.empty() ? longNames.front().name() : String(), instrument.trait(), number);
        const String shortName = titleOnScore(!shortNames.empty() ? shortNames.front().name() : String(), instrument.trait(), number);
        part->setPartName(longName);
        part->setLongName(longName);
        part->setShortName(shortName);
        s_score->undoInsertPart(part, partIdx);
        appendTemplateStaves(s_score, part, templ, keyList);
        row.part = part;
        ++partIdx;
    }
}

//! MasterNotation::applyOptions's tempo marking (item L10a): its text and its quarter notes per minute, for the New
//! score dialog's beat (0 whole, 1 half, 2 quarter, 3 eighth, 4 16th) and dot.
static void newScoreTempo(MasterScore* score, int beat, bool withDot, double bpm)
{
    String text { u"<sym>metNoteQuarterUp</sym> = %1" };
    double qpm = bpm;
    switch (beat) {
    case 0:
        text = u"<sym>metNoteWhole</sym> = %1";
        qpm *= 4.0;
        break;
    case 1:
        text = withDot ? u"<sym>metNoteHalfUp</sym><sym>space</sym><sym>metAugmentationDot</sym> = %1" : u"<sym>metNoteHalfUp</sym> = %1";
        qpm *= withDot ? 3.0 : 2.0;
        break;
    case 2:
        if (withDot) {
            text = u"<sym>metNoteQuarterUp</sym><sym>space</sym><sym>metAugmentationDot</sym> = %1";
            qpm *= 1.5;
        }
        break;
    case 3:
        text = withDot ? u"<sym>metNote8thUp</sym><sym>space</sym><sym>metAugmentationDot</sym> = %1" : u"<sym>metNote8thUp</sym> = %1";
        qpm *= withDot ? 0.75 : 0.5;
        break;
    case 4:
        text = withDot ? u"<sym>metNote16thUp</sym><sym>space</sym><sym>metAugmentationDot</sym> = %1" : u"<sym>metNote16thUp</sym> = %1";
        qpm *= withDot ? 0.375 : 0.25;
        break;
    default:
        break;
    }
    Segment* seg = score->firstMeasure()->first(SegmentType::ChordRest);
    TempoText* tt = new TempoText(seg);
    tt->setXmlText(text.arg(bpm));
    tt->setTempo(qpm / 60.0);
    tt->setFollowText(true);
    tt->setTrack(0);
    seg->add(tt);
    for (Staff* staff : score->systemObjectStaves()) {
        TempoText* linkedTt = toTempoText(tt->linkedClone());
        linkedTt->setScore(score);
        linkedTt->setTrack(staff->idx() * VOICES);
        seg->add(linkedTt);
    }
}

//! File > New (item L10a): a new score made as the desktop makes one from the New score dialog's first tab
//! (NewScoreModel::createScore, NotationProject::createNew and MasterNotation::setupNewScore and applyOptions, without
//! a template), which becomes the score open, as leve_open's. `json` is what the dialog gives: {"title", "subtitle",
//! "composer", "lyricist", "copyright", "instruments": [{"instrument": the template's id, "soloist"}], "order": the
//! score order's id, "customized", "key": the concert key (-7 to 7), "atonal", "timesig": [numerator, denominator],
//! "timesigType" (TimeSigType: 0 a fraction, 1 common time, 2 cut time), "measures", "pickup": [numerator, denominator]
//! or null, "tempo": {"bpm", "beat" (newScoreTempo), "dot"} or null}. With the undo stack locked, as the desktop's, so
//! nothing of it can be undone. Returns 1, or 0 when the options could not be read.
int leve_new_score(const char* json)
{
    if (!json) {
        return 0;
    }
    forgetOpenScore();
    const JsonObject root = JsonDocument::fromJson(ByteArray(json)).rootObject();
    const JsonArray rows = root.value("instruments").toArray();
    std::vector<DialogInstrument> list;
    for (size_t i = 0; i < rows.size(); ++i) {
        const JsonObject row = rows.at(i).toObject();
        DialogInstrument item;
        item.soloist = row.value("soloist").toBool();
        item.templ = repositoryTemplate(row.value("instrument").toString());
        if (!item.templ) {
            return 0;
        }
        list.push_back(item);
    }
    ScoreOrder order;
    const String orderId = root.value("order").toString();
    for (const ScoreOrder& known : instrumentOrders) {
        if (known.id == orderId) {
            order = known;
        }
    }
    order.customized = root.value("customized").toBool();
    const JsonArray timesigPair = root.value("timesig").toArray();
    const Fraction timesig(timesigPair.size() == 2 ? timesigPair.at(0).toInt() : 4, timesigPair.size() == 2 ? timesigPair.at(1).toInt() : 4);
    const JsonArray pickupPair = root.value("pickup").toArray();
    const bool withPickup = pickupPair.size() == 2;
    const Fraction pickup = withPickup ? Fraction(pickupPair.at(0).toInt(), pickupPair.at(1).toInt()) : Fraction(1, 4);
    const int measures = std::clamp(root.value("measures").toInt(), 1, 9999);
    if (!timesig.isValid() || timesig.numerator() <= 0 || (withPickup && (!pickup.isValid() || pickup.numerator() <= 0))) {
        return 0;
    }

    //! NotationProject::createNew: the path is the title, or "Untitled score"; then the meta tags (setupScoreMetaTags).
    //! Item L10a2: with "template" (the path of a template's .mscx, NotationProject::loadTemplate), the template is read
    //! as a file is opened (NotationProject::load), and only then its path is the title.
    const String title = root.value("title").toString();
    const String templatePath = root.value("template").toString();
    const bool fromTemplate = !templatePath.isEmpty();
    const auto titlePath = std::make_shared<LocalFileInfoProvider>(io::path_t(title.isEmpty() ? String(u"Untitled score") : title));
    MasterScore* score = nullptr;
    if (fromTemplate) {
        if (readMuseScoreFile(io::path_t(templatePath), false) != 1) {
            return 0;
        }
        s_project->setFileInfoProvider(titlePath);
        //! Saved as a new score: the template's thumbnail is not the score's (the desktop makes one when it saves), and
        //! its view settings are the default ones
        s_openedFile = io::path_t();
        score = s_score;
    } else {
        std::shared_ptr<EngravingProject> project = EngravingProject::create(nullptr);
        project->setFileInfoProvider(titlePath);
        s_project = project;
        s_score = project->masterScore();
        score = s_score;
    }
    static const std::pair<const char*, const char16_t*> tags[] = {
        { "title", u"workTitle" }, { "subtitle", u"subtitle" }, { "composer", u"composer" }, { "lyricist", u"lyricist" },
        { "copyright", u"copyright" },
    };
    for (const auto& [key, tag] : tags) {
        const String value = root.value(key).toString();
        if (!value.isEmpty()) {
            score->setMetaTag(String(tag), value);
        }
    }
    if (fromTemplate) {
        score->setMetaTag(u"creationDate", muse::Date::currentDate().toString(muse::DateFormat::ISODate));
    }

    score->undoStack()->setLocked(true);
    if (!fromTemplate) {
        //! MasterNotation::setupNewScore, with the undo stack locked
        EditPart::setScoreOrder(score, order);
        insertDialogParts(list, score->keyList());
        sortDialogParts(score, list);
        score->setBracketsAndBarlines();
        score->checkChordList();
        score->updateSwing();
        score->updateCapo();
    }

    //! MasterNotation::applyOptions. From a template (createdFromTemplate): a title frame like the template's first
    //! frame, the template's measures cleared (clearMeasures), and its page the default style's when it has the base
    //! style's size
    VBox* nvb = nullptr;
    if (fromTemplate) {
        MeasureBase* mb = score->first();
        if (mb && mb->isVBox()) {
            const VBox* tvb = toVBox(mb);
            nvb = Factory::createTitleVBox(score->dummy()->system());
            nvb->setBoxHeight(tvb->boxHeight());
            nvb->setBoxWidth(tvb->boxWidth());
            nvb->setTopGap(tvb->topGap());
            nvb->setBottomGap(tvb->bottomGap());
            nvb->setTopMargin(tvb->topMargin());
            nvb->setBottomMargin(tvb->bottomMargin());
            nvb->setLeftMargin(tvb->leftMargin());
            nvb->setRightMargin(tvb->rightMargin());
            nvb->setAutoSizeEnabled(tvb->isAutoSizeEnabled());
        }
        score->clearSystemLocks();
        //! clearMeasures
        for (Score* s : score->scoreList()) {
            for (Part* part : s->parts()) {
                part->removeNonPrimaryInstruments();
            }
            MeasureBaseList* measuresList = s->measures();
            for (MeasureBase* measure = measuresList->first(); measure; measure = measure->next()) {
                measure->deleteLater();
            }
            auto spanners = s->spanner();
            for (auto spanner = spanners.begin(); spanner != spanners.end(); spanner = ++spanner) {
                s->removeSpanner(spanner->second);
            }
            measuresList->clear();
        }
        score->setPlaylistDirty();
        score->updateRepeatList();
        const bool isBaseWidth = std::abs(score->style().styleD(Sid::pageWidth) - DefaultStyle::baseStyle().styleD(Sid::pageWidth)) < 0.1;
        const bool isBaseHeight = std::abs(score->style().styleD(Sid::pageHeight) - DefaultStyle::baseStyle().styleD(Sid::pageHeight)) < 0.1;
        if (isBaseWidth && isBaseHeight) {
            for (Sid st : pageStyles()) {
                score->style().set(st, DefaultStyle::defaultStyle().value(st));
            }
        }
    }

    //! createMeasures
    score->checkChordList();
    score->sigmap()->add(0, timesig);
    KeySigEvent keySigEvent;
    if (root.value("atonal").toBool()) {
        keySigEvent.setCustom(true);
        keySigEvent.setMode(KeyMode::NONE);
    } else {
        keySigEvent.setConcertKey(Key(std::clamp(root.value("key").toInt(), int(Key::MIN), int(Key::MAX))));
    }
    for (Staff* staff : score->staves()) {
        staff->keyList()->clear();
    }
    const TimeSigType timesigType = TimeSigType(std::clamp(root.value("timesigType").toInt(), 0, int(TimeSigType::CUT_TRIPLE)));
    for (int i = 0; i < (withPickup ? measures + 1 : measures); ++i) {
        MeasureBase* measureBase = score->insertMeasure();
        Measure* measure = measureBase && measureBase->isMeasure() ? toMeasure(measureBase) : nullptr;
        if (!measure) {
            break;
        }
        measure->setTimesig(timesig);
        if (i > 0) {
            measure->setTicks(timesig);
            continue;
        }
        measure->setIrregular(withPickup);
        measure->adjustToLen(withPickup ? pickup : timesig);
        TimeSig* ts = Factory::createTimeSig(score->dummy()->segment());
        ts->setSig(timesig, timesigType);
        score->cmdAddTimeSig(measure, 0, ts, false);
        for (Staff* staff : score->staves()) {
            score->undoChangeKeySig(staff, measure->tick(), keySigEvent);
        }
    }

    //! The title frame, with the texts given (the meta tags: a template's own, when the dialog gave none)
    const String workTitle = score->metaTag(u"workTitle");
    const String subtitle = score->metaTag(u"subtitle");
    const String composer = score->metaTag(u"composer");
    const String lyricist = score->metaTag(u"lyricist");
    if (!workTitle.isEmpty() || !subtitle.isEmpty() || !composer.isEmpty() || !lyricist.isEmpty()) {
        MeasureBase* first = score->measures()->first();
        if (!first->isVBox()) {
            if (!nvb) {
                nvb = Factory::createTitleVBox(score->dummy()->system());
            }
            nvb->setTick(Fraction(0, 1));
            nvb->setNext(first);
            score->measures()->add(nvb);
        } else if (nvb) {
            delete nvb;
            nvb = nullptr;
        }
        auto setText = [score](TextStyleType type, const String& text) {
            TextBase* item = score->getText(type);
            if (!item) {
                item = score->addText(type);
            }
            if (item) {
                item->setPlainText(text);
            }
        };
        if (!workTitle.isEmpty()) {
            setText(TextStyleType::TITLE, workTitle);
        }
        if (!subtitle.isEmpty()) {
            setText(TextStyleType::SUBTITLE, subtitle);
        }
        if (!composer.isEmpty()) {
            setText(TextStyleType::COMPOSER, composer);
        }
        if (!lyricist.isEmpty()) {
            setText(TextStyleType::LYRICIST, lyricist);
        }
    } else if (nvb) {
        delete nvb;
        nvb = nullptr;
    }
    if (nvb) {
        nvb->manageExclusionFromParts(false);
    }

    const JsonObject tempo = root.value("tempo").toObject();
    if (tempo.contains("bpm")) {
        newScoreTempo(score, tempo.value("beat").toInt(), tempo.value("dot").toBool(), std::clamp(tempo.value("bpm").toInt(), 20, 400));
    }
    score->setUpTempoMap();
    score->autoUpdateSpatium();
    {
        ScoreLoad sl;
        for (Score* s : score->scoreList()) {
            s->doLayout();
        }
    }
    score->undoStack()->setLocked(false);

    s_newScore = true;
    if (fromTemplate) {
        //! (read already: its parts, its mixer and marked open, by readMuseScoreFile)
        return 1;
    }
    startParts();
    s_openMixerChanged = syncTracks(true);
    showScoreFirst();
    return 1;
}

//! The size of the page leve_template_preview drew last, in the units of its draw commands
static double s_templatePreviewSize[2] = { 0.0, 0.0 };

//! Item L10a2: the New score dialog's template preview (TemplatePaintView: the template read as a file, NotationProject::
//! load, without the options of the dialog), its first page drawn as leve_page_json draws one for an export. The score
//! open is not touched. Null when the template does not read. Freed with leve_free; the page's size is
//! leve_template_preview_size(0) and (1).
char* leve_template_preview(const char* path)
{
    if (!path) {
        return nullptr;
    }
    const io::path_t filePath(path);
    std::shared_ptr<EngravingProject> project = EngravingProject::create(nullptr);
    project->setFileInfoProvider(std::make_shared<LocalFileInfoProvider>(filePath));
    MscReader::Params params;
    params.filePath = filePath;
    params.mode = mscIoModeBySuffix(io::suffix(filePath));
    MscReader reader(params);
    if (!reader.open()) {
        return nullptr;
    }
    rw::ReadInOutData inOutData;
    if (!project->loadMscz(reader, &inOutData, true)) {
        return nullptr;
    }
    MasterScore* score = project->masterScore();
    score->lockUpdates(true);
    project->setupMasterScore(true);
    score->lockUpdates(false);
    score->setLayoutAll();
    score->update();
    if (score->pages().empty()) {
        return nullptr;
    }
    const Page* page = score->pages().front();
    s_templatePreviewSize[0] = page->width() * DrawData::CANVAS_DPI / mu::engraving::DPI;
    s_templatePreviewSize[1] = page->height() * DrawData::CANVAS_DPI / mu::engraving::DPI;

    std::shared_ptr<rendering::IScoreRenderer> renderer = modularity::globalIoc()->resolve<rendering::IScoreRenderer>(MODULE);
    std::shared_ptr<BufferedPaintProvider> provider = std::make_shared<BufferedPaintProvider>();
    {
        Painter painter(provider, "leve");
        rendering::IScoreRenderer::ScorePaintOptions opt;
        opt.fromPage = 0;
        opt.toPage = 0;
        opt.deviceDpi = DrawData::CANVAS_DPI;
        opt.printPageBackground = false;
        opt.isSetViewport = true;
        opt.isMultiPage = false;
        opt.isPrinting = true;
        renderer->paintScore(&painter, score, opt);
    }
    textsDrawn(*provider->drawData(), provider->drawData()->item);
    ByteArray json = withTextRuns(DrawDataJson::toJson(provider->drawData(), false), *provider->drawData());
    char* out = static_cast<char*>(std::malloc(json.size() + 1));
    std::memcpy(out, json.constData(), json.size());
    out[json.size()] = 0;
    return out;
}

double leve_template_preview_size(int which)
{
    return s_templatePreviewSize[which == 1 ? 1 : 0];
}

//! The Layout panel's "More options" > "Instrument ordering" (item L5l9, LayoutPanelContextMenuModel::
//! loadInstrumentOrders), as JSON: {"orders": the repository's score orders, each as scoreOrderJson, "custom":
//! customOrder(), "current": the score's scoreOrder() (its "customized" whether the instruments are out of it)}. In
//! English, or in the app's language once leve_instruments_translate gave its translations. The caller frees the
//! result with leve_free.
char* leve_score_orders()
{
    if (!s_score) {
        return copyText("{\"orders\": [], \"custom\": null, \"current\": null}");
    }
    loadInstruments();
    std::string orders;
    for (const ScoreOrder& order : instrumentOrders) {
        orders += std::string(orders.empty() ? "" : ", ") + scoreOrderJson(order);
    }
    ScoreOrder custom;
    custom.id = u"custom";
    custom.name = TranslatableString("engraving/scoreorder", "Custom");
    return copyText("{\"orders\": [" + orders + "], \"custom\": " + scoreOrderJson(custom) + ", \"current\": "
                    + scoreOrderJson(s_score->scoreOrder()) + "}");
}

//! An order chosen in "Instrument ordering" (item L5l9, LayoutPanelContextMenuModel::setInstrumentsOrder and
//! NotationParts::setScoreOrder): the repository's order `id`, or customOrder() for "custom", set on the score, one
//! undoable change "Set score order": the order only (ChangeScoreOrder; the instruments are not sorted), then its
//! brackets and bar lines (EditPart::setScoreOrder, then Score::setBracketsAndBarlines, with the score's order now).
//! Nothing when the score has that order already (ScoreOrder's == compares the ids). Returns 1 when it changed, else 0.
int leve_score_order_set(const char* id)
{
    if (!s_score || !id) {
        return 0;
    }
    loadInstruments();
    const String orderId = String::fromUtf8(id);
    //! The menu's orders (m_orders): the repository's, then customOrder() when the repository has none with its id
    ScoreOrder order;
    bool found = false;
    for (const ScoreOrder& known : instrumentOrders) {
        if (!found && known.id == orderId) {
            order = known;
            found = true;
        }
    }
    if (!found && orderId == u"custom") {
        order.id = u"custom";
        order.name = TranslatableString("engraving/scoreorder", "Custom");
        found = true;
    }
    if (!found || s_score->scoreOrder() == order) {
        return 0;
    }
    s_score->startCmd(TranslatableString("undoableAction", "Set score order"));
    EditPart::setScoreOrder(s_score, order);
    s_score->setBracketsAndBarlines();
    s_score->endCmd();
    return 1;
}

//! An instrument's "Replace instrument" (item L5l6, PartTreeItem::replaceInstrument and MasterNotationParts::
//! replaceInstrument): the instrument `part` (its index in the score) becomes the template `id`'s, one undoable change
//! "Replace instrument" of the score whichever notation is shown: in the score and in each part that has it
//! (EditPart::replacePartInstrument, named as the UI names the template, with the template's staff type or its staff
//! group's), the notes transposed for the new transposition, and the part made from it renamed after it. Returns 1, or
//! 0 when there is no such instrument or template.
//! Item L10i6: with `tick` 0 or more, Select instrument of the instrument change at that tick (InstrumentsActionsController::
//! changeInstrument, leve_instrument_change): its InstrumentKey is not the part's main instrument, so EditPart::
//! replaceInstrumentAtTick in the score and each part that has it, the notes transposed, and no part renamed.
static int instrumentReplace(int part, const char* id, int tick)
{
    if (!s_score || !id || part < 0 || part >= static_cast<int>(s_score->parts().size())) {
        return 0;
    }
    loadInstruments();
    const InstrumentTemplate* found = repositoryTemplate(String::fromUtf8(id));
    if (!found) {
        return 0;
    }
    //! A copy, as SelectInstrumentsScenario gives one (InstrumentTemplate::init leaves the MIDI articulations out)
    const InstrumentTemplate copy(*found);
    const InstrumentTemplate* templ = &copy;
    const Instrument newInstrument = Instrument::fromTemplate(templ);
    const StaffType* staffType = templ->staffTypePreset ? templ->staffTypePreset : StaffType::getDefaultPreset(templ->staffGroup);
    Part* target = s_score->parts()[static_cast<size_t>(part)];
    const String instrumentId = target->instrumentId();
    const ID partId = target->id();
    const Interval oldTranspose = target->instrument()->transpose();
    const String newName = titleInUi(newInstrument.trackName(), newInstrument.trait());

    s_score->startCmd(TranslatableString("undoableAction", "Replace instrument"));
    auto replaceIn = [&](Score* score, Part* p) {
        //! isMainInstrumentForPart: the key's instrument is the part's, at MAIN_INSTRUMENT_TICK
        if (tick < 0 && instrumentId == p->instrumentId()) {
            EditPart::replacePartInstrument(score, p, newInstrument, staffType, newName);
        } else {
            EditPart::replaceInstrumentAtTick(score, p, tick < 0 ? Part::MAIN_INSTRUMENT_TICK : Fraction::fromTicks(tick), newInstrument);
        }
    };
    replaceIn(s_score, target);
    for (Excerpt* excerpt : s_notation) {
        Score* score = excerpt->excerptScore();
        Part* excerptPart = score ? score->partById(partId) : nullptr;
        if (excerptPart) {
            replaceIn(score, excerptPart);
        }
    }
    Transpose::transpositionChanged(s_score, target, Part::MAIN_INSTRUMENT_TICK, oldTranspose);
    for (Excerpt* excerpt : s_score->masterScore()->excerpts()) {
        if (tick < 0 && excerpt->initialPartId() == partId) {
            StringList names;
            for (const Excerpt* other : s_score->masterScore()->excerpts()) {
                names.push_back(other->name().toLower());
            }
            const String title = formatUniqueExcerptName(target->partName(), names);
            if (excerpt->excerptScore()) {
                excerpt->excerptScore()->undo(new ChangeExcerptTitle(excerpt, title));
            }
            break;
        }
    }
    s_score->endCmd();
    updateExcerpts();
    syncTracks();
    loadRows();
    return 1;
}

int leve_instrument_replace(int part, const char* id)
{
    return instrumentReplace(part, id, -1);
}

//! Item L10i6: the context menu's Select instrument on an instrument change (InstrumentsActionsController::changeInstrument):
//! the instrument change of the instrument `part` (its index in the score) at `tick` gets the template `id`'s instrument
//! (instrumentReplace). Returns 1, or 0 as leve_instrument_replace.
int leve_instrument_change(int part, const char* id, int tick)
{
    return tick < 0 ? 0 : instrumentReplace(part, id, tick);
}

//! PlaybackController::onPartChanged for the instrument `part` (its index in the score) whose eye leve_part_visible
//! changed (item L5l): playing pauses when the notation shown has no instrument shown left, and with `muteHidden`
//! (Preferences > Audio & MIDI, "Toggle track mute by showing/hiding instruments in the Layout panel") the part's
//! tracks are muted when it is hidden and unmuted when it is shown, in that notation's mute and solo. Playback code:
//! its own function, so that hiding calls into the playback part only when it is needed. Returns 1 when it muted or
//! unmuted.
int leve_play_part_changed(int part, int muteHidden)
{
    const Score* shown = s_viewPart && s_viewPart->excerptScore() ? s_viewPart->excerptScore() : s_score;
    if (!s_score || !shown || part < 0 || part >= static_cast<int>(s_score->parts().size())) {
        return 0;
    }
    const Part* target = shown->partById(s_score->parts()[static_cast<size_t>(part)]->id());
    return target && leve::playbackPartChanged(s_score, shown, target, muteHidden != 0) ? 1 : 0;
}

//! After the score is opened again from the file just saved: the tabs' order as it was (`list`: for each part, in
//! that order, its index in the file), which a reset part leaves different from the file's. Returns 1.
int leve_parts_order(const char* list)
{
    if (!s_score) {
        return 0;
    }
    const std::vector<Excerpt*>& file = s_score->excerpts();
    std::vector<Excerpt*> order;
    for (const int index : numbers(list)) {
        if (index < 0 || index >= static_cast<int>(file.size()) || muse::contains(order, file[static_cast<size_t>(index)])) {
            return 0;
        }
        order.push_back(file[static_cast<size_t>(index)]);
    }
    if (order.size() != file.size()) {
        return 0;
    }
    s_notation = order;
    return 1;
}

//! After the score is opened again: the names given to parts not made yet, as "<instrument index>\t<name>" lines (the
//! "potential" of leve_parts), which the desktop keeps with the score. Returns 1.
int leve_parts_names(const char* lines)
{
    if (!s_score || !lines) {
        return 0;
    }
    updatePotential();
    const std::string all = lines;
    size_t start = 0;
    while (start < all.size()) {
        size_t end = all.find('\n', start);
        if (end == std::string::npos) {
            end = all.size();
        }
        const std::string line = all.substr(start, end - start);
        const size_t tab = line.find('\t');
        if (tab != std::string::npos) {
            const int index = std::atoi(line.substr(0, tab).c_str());
            if (index >= 0 && index < static_cast<int>(s_score->parts().size())) {
                const ID& id = s_score->parts()[static_cast<size_t>(index)]->id();
                for (Excerpt* excerpt : s_potential) {
                    if (excerpt->initialPartId() == id) {
                        excerpt->setName(String::fromUtf8(line.substr(tab + 1).c_str()));
                    }
                }
            }
        }
        start = end + 1;
    }
    return 1;
}

//! A part's tab closed (NotationSwitchListModel::closeNotation): the part is no longer open, and when it was shown
//! the tab before it is (the score's, or another part's). Returns 1.
int leve_part_close(int excerpt)
{
    if (!s_score || excerpt < 0 || excerpt >= static_cast<int>(s_notation.size())) {
        return 0;
    }
    Excerpt* part = s_notation[static_cast<size_t>(excerpt)];
    if (!isPartOpen(part)) {
        return 0;
    }
    if (part == s_viewPart) {
        Excerpt* before = nullptr;
        for (Excerpt* e : s_notation) {
            if (e == part) {
                break;
            }
            if (isPartOpen(e)) {
                before = e;
            }
        }
        showPart(before);
    }
    part->excerptScore()->setIsOpen(false);
    return 1;
}

//! Item L10m2: the pages of a notation in the page view (ExportProjectScenario::guessIsCreatingOnlyOneFile: one in another
//! view mode is laid out in the page view, counted, and laid out in its own mode again)
static size_t pageViewCount(Score* score)
{
    if (!score) {
        return 0;
    }
    if (score->layoutMode() == LayoutMode::PAGE) {
        return score->npages();
    }
    const LayoutMode mode = score->layoutMode();
    score->setLayoutMode(LayoutMode::PAGE);
    score->doLayout();
    const size_t pages = score->npages();
    score->setLayoutMode(mode);
    score->doLayout();
    return pages;
}

//! Item L10m2: the score's own pages in the page view, as File > Export counts them (pageViewCount)
int leve_export_main_pages()
{
    return s_score ? static_cast<int>(pageViewCount(s_score)) : 0;
}

//! The notations of File > Export's "Select parts to export" (ExportDialogModel::init), as JSON: [{"name", "notation",
//! "made", "pages"}] for the score's parts and the ones not made yet, sorted by MasterNotation::sortExcerpts (the
//! score itself, first in the dialog, is not in it). "notation" is what leve_export_notation takes: the part's index in
//! leve_parts' "excerpts", or, for one not made yet, the number of those plus its index among them; "made": not one of
//! those; "pages": its pages as they are now (ExportProjectScenario::guessIsCreatingOnlyOneFile counts them before the
//! export lays a closed part out). The caller frees the result with leve_free.
char* leve_export_rows()
{
    if (!s_score) {
        return copyText("[]");
    }
    updatePotential();
    std::vector<Excerpt*> rows = s_notation;
    rows.insert(rows.end(), s_potential.begin(), s_potential.end());
    sortRows(rows);
    std::string json = "[";
    for (size_t i = 0; i < rows.size(); ++i) {
        const auto made = std::find(s_notation.begin(), s_notation.end(), rows[i]);
        const size_t notation = made != s_notation.end() ? static_cast<size_t>(made - s_notation.begin())
                                : s_notation.size() + muse::indexOf(s_potential, rows[i]);
        Score* score = rows[i]->excerptScore();
        //! (item L10m2: in the page view)
        const size_t pages = made != s_notation.end() ? pageViewCount(score) : score ? score->npages() : 0;
        json += std::string(i ? ", " : "") + "{\"name\": " + jsonText(rows[i]->name()) + ", \"notation\": "
                + std::to_string(notation) + ", \"made\": " + (made != s_notation.end() ? "true" : "false")
                + ", \"pages\": " + std::to_string(pages) + "}";
    }
    return copyText(json + "]");
}

static void exportInPageView(Score* score)
{
    if (score && score->layoutMode() != LayoutMode::PAGE && !s_exportViewModes.count(score)) {
        s_exportViewModes[score] = score->layoutMode();
        //! (a part not open too, which the export lays out)
        score->setLayoutMode(LayoutMode::PAGE);
        score->doLayout();
    }
}

//! The notation File > Export writes from now on (item L7b): -1 the score itself, a "notation" of leve_export_rows, or
//! -2 none (the pages are the notation shown's again, and the writers write the score). With prepare (1), as
//! ExportProjectScenario::exportScores does before writing: a part not made yet is made for the export only
//! (MasterNotation::initExcerpts: MasterScore::initExcerpt, not added to the score, with its mute and solo,
//! initNotationSoloMuteState), and a closed one, never laid out, is laid out. Returns 1, or 0 for no such notation.
int leve_export_notation(int notation, int prepare)
{
    s_exportScore = nullptr;
    s_exportPart = nullptr;
    if (notation == -2) {
        return 1;
    }
    if (!s_score || notation < -1) {
        return 0;
    }
    if (notation == -1) {
        if (prepare) {
            exportInPageView(s_score);
        }
        s_exportScore = s_score;
        return 1;
    }
    const size_t index = static_cast<size_t>(notation);
    const bool made = index < s_notation.size();
    if (!made && index - s_notation.size() >= s_potential.size()) {
        return 0;
    }
    Excerpt* excerpt = made ? s_notation[index] : s_potential[index - s_notation.size()];
    if (prepare) {
        if (!made) {
            s_score->initExcerpt(excerpt);
            initPartSoloMute(s_score, excerpt);
        }
        //! "Scores that are closed may have never been laid out, so we lay them out now"
        if (excerpt->excerptScore() && !excerpt->excerptScore()->autoLayoutEnabled()) {
            excerpt->excerptScore()->doLayout();
        }
        exportInPageView(excerpt->excerptScore());
    }
    if (!excerpt->excerptScore()) {
        return 0;
    }
    s_exportScore = excerpt->excerptScore();
    s_exportPart = excerpt;
    return 1;
}

//! Item L10m2: File > Export is done (ExportProjectScenario::exportScores' DEFER, "Restore view modes"): each notation
//! it laid out in the page view is laid out again in its own view mode. Returns 1 when one was (its pages changed back),
//! else 0.
int leve_export_end()
{
    const bool any = !s_exportViewModes.empty();
    for (const auto& [score, mode] : s_exportViewModes) {
        setViewMode(score, mode);
        if (score == drawnScore()) {
            mu::engraving::levePagesLaidOut(score, 0, 0, true);
        }
    }
    s_exportViewModes.clear();
    return any ? 1 : 0;
}

//! A part's own mute and solo as its file would be saved (Excerpts/<name>/audiosettings.json), for the page to keep
//! when the engine opens another score. The caller frees the result with leve_free.
char* leve_part_mixer(int excerpt)
{
    if (!s_score || excerpt < 0 || excerpt >= static_cast<int>(s_notation.size())) {
        return copyText(std::string());
    }
    const ByteArray json = leve::playbackAudioSettings().writePart(s_notation[static_cast<size_t>(excerpt)]);
    return copyText(std::string(json.constChar(), json.size()));
}

//! The part's mute and solo the page kept, in place of the file's, after the score is opened again.
void leve_part_mixer_restore(int excerpt, const char* json)
{
    if (!s_score || !json || excerpt < 0 || excerpt >= static_cast<int>(s_notation.size())) {
        return;
    }
    const Excerpt* part = s_notation[static_cast<size_t>(excerpt)];
    leve::playbackAudioSettings().clearPart(part);
    leve::playbackAudioSettings().readPart(part, ByteArray(json, std::strlen(json)));
}

//! The open score as MusicXML (UTF-8), written by MuseScore's own exporter with the desktop app's default settings.
//! The caller frees the result with leve_free.
char* leve_export_musicxml()
{
    if (!s_score) {
        return nullptr;
    }

    ByteArray xml;
    io::Buffer buffer(&xml);
    buffer.open(io::IODevice::WriteOnly);
    if (!mu::iex::musicxml::saveXml(s_score, &buffer)) {
        return nullptr;
    }
    buffer.close();

    char* out = static_cast<char*>(std::malloc(xml.size() + 1));
    std::memcpy(out, xml.constData(), xml.size());
    out[xml.size()] = 0;
    return out;
}

//! The MusicXML import's "Infer text type" (Preferences > Import), for the scores opened after it. Off by default,
//! as in the desktop app; MuseScore's importer tests turn it on (tools/leve/check-imports.mjs --test-options).
void leve_set_musicxml_infer_text_type(int on)
{
    if (s_musicXmlConfiguration) {
        s_musicXmlConfiguration->setInferTextType(on != 0);
    }
}

//! Preferences > Import (item L4e), for the files imported after it: one setting by the desktop app's key
//! (src/importexport/*/internal/*configuration.cpp, notationconfiguration.cpp), "1" or "0" for a check box, the
//! ticks for "Shortest note", a file in the engine's files ("" for "Built-in style") for the import style, and a
//! codec's name for the Overture character set (item L4b4), and MNX's "Require exact schema validation" (item L4c).
//! Returns 1, or 0 for a key it does not know. The page gives every setting before each import.
int leve_set_import_option(const char* key, const char* value)
{
    const std::string name = key ? key : "";
    const std::string text = value ? value : "";
    const bool on = text == "1" || text == "true";
    if (name == "import/style/styleFile") {
        s_importStylePath = io::path_t(text);
    } else if (name == "import/musicXml/importLayout") {
        s_musicXmlConfiguration->setImportLayout(on);
    } else if (name == "import/musicXml/importBreaks") {
        s_musicXmlConfiguration->setImportBreaks(on);
    } else if (name == "import/compatibility/apply_edwin_for_xml") {
        s_musicXmlConfiguration->setNeedUseDefaultFont(on);
    } else if (name == "import/musicXml/importInferTextType") {
        s_musicXmlConfiguration->setInferTextType(on);
    } else if (name == "io/midi/shortestNote") {
        s_midiConfiguration->setMidiShortestNote(std::atoi(text.c_str()));
    } else if (name == "io/midi/roundTempo") {
        s_midiConfiguration->setRoundTempo(on);
    } else if (name == "import/mei/importMeiLayout") {
        s_meiConfiguration->setMeiImportLayout(on);
    } else if (name == "import/overture/charset") {
        s_oveConfiguration->setImportOvertureCharset(text);
    } else if (name == "import/mnx/requireExactSchemaValidation") {
        s_mnxConfiguration->setMnxRequireExactSchemaValidation(on);
    } else {
        return 0;
    }
    return 1;
}

//! Preferences > Score's "Style for full score" and "Style for parts" (engraving/style/defaultStyleFile and
//! partStyleFile, item L3h): style files in the engine's files, "" for none. The desktop app reads them only when
//! it starts (EngravingModule::onInit, DefaultStyle::init), so the page gives them once, right after leve_init and
//! before any score: a part made after it (MasterScore::initExcerpt, Score(MasterScore*): created, reset, or made
//! for an export) starts from the style for parts instead of the score's. Returns 1.
int leve_set_default_styles(const char* scoreStyle, const char* partStyle)
{
    s_configuration->setDefaultStyleFilePath(io::path_t(scoreStyle ? scoreStyle : ""));
    s_configuration->setPartStyleFilePath(io::path_t(partStyle ? partStyle : ""));
    DefaultStyle::instance()->init(s_configuration->defaultStyleFilePath(),
                                   s_configuration->partStyleFilePath(),
                                   s_configuration->defaultPageSize());
    return 1;
}

//! Item L9r13: Preferences > Note input's settings the engine uses, as the page keeps them, given when the engine starts
//! and each time OK keeps them. `flags`, added up: 1 "Apply accidentals, augmentation dots, and articulations" to the
//! next note entered (else to the previous), 2 dynamics and hairpins affect all voices in the instrument
//! (EngravingConfiguration::dynamicsApplyToAllVoices), 4 fretboard diagrams autofilled (autoUpdateFretboardDiagrams,
//! the opposite of "Never autofill"), 8 notes outside of the usable pitch range colored (MScore::warnPitchRange), 16
//! guitar bends and hammer-ons/pull-offs outside of the playable range colored (MScore::warnGuitarBends), 32 "Play chord
//! when editing", 64 "Play chord symbols and Nashville numbers", 128 "Play preview notes with score dynamics";
//! `playDurationMs` the "Playback duration". Returns 1 when the score is drawn otherwise (one of the colors changed:
//! the page asks for its pages again, as the desktop's view repaints), else 0.
int leve_note_input_prefs(int flags, int playDurationMs)
{
    leve::NoteInputSettings& settings = leve::noteInputSettings;
    settings.addAccidentalDotsArticulationsToNextNoteEntered = flags & 1;
    s_configuration->setDynamicsApplyToAllVoices(flags & 2);
    s_configuration->setAutoUpdateFretboardDiagrams(flags & 4);
    const bool warnPitchRange = flags & 8;
    const bool warnGuitarBends = flags & 16;
    const bool redraw = warnPitchRange != MScore::warnPitchRange || warnGuitarBends != MScore::warnGuitarBends;
    MScore::warnPitchRange = warnPitchRange;
    MScore::warnGuitarBends = warnGuitarBends;
    settings.playChordWhenEditing = flags & 32;
    settings.playHarmonyWhenEditing = flags & 64;
    settings.playPreviewNotesWithScoreDynamics = flags & 128;
    settings.notePlayDurationMilliseconds = std::max(0, playDurationMs);
    return redraw ? 1 : 0;
}

//! Item L9r19: the Inspector's "Configure grid" > Edit grid (NotationConfiguration::setGridSize): the grid of the
//! elements and grips is 1 / `horizontal` and 1 / `vertical` of a space (1 to 20; 2 at first, NotationConfiguration::init)
void leve_set_grid(int horizontal, int vertical)
{
    MScore::setHRaster(std::clamp(horizontal, 1, 20));
    MScore::setVRaster(std::clamp(vertical, 1, 20));
}

//! Test only (tools/leve/check-imports.mjs --test-options): the MIDI import operations MuseScore's tests set for a
//! file, for the MIDI files opened after it (LeveMidiReader::applyTestOperations); empty for none, as in the app.
void leve_set_midi_test_operations(const char* operations)
{
    s_midiTestOperations = operations ? operations : "";
}

static bool writeFile(const char* path, const ByteArray& data)
{
    FILE* file = std::fopen(path, "wb");
    if (!file) {
        return false;
    }
    size_t written = std::fwrite(data.constData(), 1, data.size(), file);
    return std::fclose(file) == 0 && written == data.size();
}

//! Item L10u2: the thumbnail the next save of a MuseScore file writes, the page's PNG of page 1 (leve_thumbnail)
static ByteArray s_thumbnail;

//! Item L10u2: the thumbnail of the next .mscz or .mscx written (leve_export): the PNG file at `path`, which the page
//! drew of the score's page 1 as the desktop's Score::createThumbnail does (512 pixels on its longer side, white,
//! printed); an empty path, none. Read once: a save without one (the tools in tools/leve) writes the opened file's.
void leve_thumbnail(const char* path)
{
    s_thumbnail = ByteArray();
    if (!path || !*path) {
        return;
    }
    FILE* file = std::fopen(path, "rb");
    if (!file) {
        return;
    }
    std::vector<uint8_t> bytes;
    uint8_t chunk[65536];
    size_t n = 0;
    while ((n = std::fread(chunk, 1, sizeof(chunk), file)) > 0) {
        bytes.insert(bytes.end(), chunk, chunk + n);
    }
    std::fclose(file);
    s_thumbnail = ByteArray(bytes.data(), bytes.size());
}

//! The thumbnail a save writes (item L10u2): the page's (leve_thumbnail), else the opened file's own; empty for none.
static ByteArray thumbnailToWrite()
{
    ByteArray thumbnail = s_thumbnail;
    s_thumbnail = ByteArray();
    if (thumbnail.empty() && !s_openedFile.empty()) {
        MscReader::Params params;
        params.filePath = s_openedFile;
        params.mode = mscIoModeBySuffix(io::suffix(s_openedFile));
        MscReader reader(params);
        if (reader.open()) {
            thumbnail = reader.readThumbnailFile();
        }
    }
    return thumbnail;
}

//! The rest of a project the desktop app writes (NotationProject::writeProject, after MscSaver): the audio settings
//! (mixer, solo and mute) and the view settings, of the score and of each part. The score's audio
//! settings are the mixer's (ProjectAudioSettings::write, leveaudiosettings.cpp), and each part's its own mute and
//! solo (NotationSoloMuteState::write, item L7). The thumbnail is MscSaver's (item L10u2: leve_thumbnail);
//! the view settings are the file's while they say the view mode each notation is in (item L10m2), written back
//! as they were (a part's from its folder in that file: the save may have numbered the parts anew). A score imported
//! from another format has none of those. Item L10o: `range`, of File > Save selection, only the score's (the desktop's
//! writeProject returns before the parts' with a range).
static void writeProjectExtras(MscWriter& writer, bool range = false)
{
    ByteArray audio = leve::playbackAudioSettingsToWrite();
    if (!audio.empty()) {
        writer.writeAudioSettingsJsonFile(audio);
    }
    std::unique_ptr<MscReader> reader;
    if (!s_openedFile.empty()) {
        MscReader::Params params;
        params.filePath = s_openedFile;
        params.mode = mscIoModeBySuffix(io::suffix(s_openedFile));
        reader = std::make_unique<MscReader>(params);
        if (!reader->open()) {
            reader = nullptr;
        }
    }
    //! A part without view settings in the file opened (one made here, item L7a), and a new score (item L10a:
    //! NotationProject::createNew, viewState()->makeDefault), have the desktop's first ones (NotationViewState::write
    //! of a notation in page view).
    static const ByteArray defaultView("{\n    \"notation\": {\n        \"viewMode\": \"page\"\n    }\n}\n");
    //! Item L10m2: each notation's view mode (the status bar's): the file's view settings as they were while it is
    //! theirs, else the desktop's for it (NotationViewState::write). A score imported keeps none until a mode other
    //! than the page view is chosen. A MuseScore file opened without them gets the desktop's (writeProject writes them
    //! always; item L10u, as the prototype).
    const ByteArray view = reader ? reader->readViewSettingsJsonFile() : ByteArray();
    if (!view.empty() && viewModeOf(view) == s_score->layoutMode()) {
        writer.writeViewSettingsJsonFile(view);
    } else if (reader || s_newScore || s_score->layoutMode() != LayoutMode::PAGE) {
        writer.writeViewSettingsJsonFile(viewSettingsJson(s_score->layoutMode()));
    }
    if (range) {
        return;
    }
    //! Each part's view settings, then its mute and solo, in the order of the desktop's notations
    //! (NotationProject::writeProject).
    for (const Excerpt* excerpt : s_notation) {
        const io::path_t prefix = u"Excerpts/" + excerpt->fileName() + u"/";
        auto folder = s_partFolders.find(excerpt);
        ByteArray partView;
        if (reader && folder != s_partFolders.end() && !folder->second.empty()) {
            partView = reader->readViewSettingsJsonFile(u"Excerpts/" + folder->second + u"/");
        }
        const LayoutMode partMode = excerpt->excerptScore() ? excerpt->excerptScore()->layoutMode() : LayoutMode::PAGE;
        if (partView.empty()) {
            partView = defaultView;
        }
        writer.writeViewSettingsJsonFile(viewModeOf(partView) == partMode ? partView : viewSettingsJson(partMode), prefix);
        ByteArray partAudio = leve::playbackAudioSettings().writePart(excerpt);
        if (!partAudio.empty()) {
            writer.writeAudioSettingsJsonFile(partAudio, prefix);
        }
    }
}

//! Writes the open score at `path`, as the desktop app's writer for the format does (File > Save, Save as and
//! Export; the writers each module registers, and NotationProject::saveScore for MuseScore's own files):
//!   "mscz": a MuseScore file.
//!   "mscx": an uncompressed MuseScore folder; `path` is <folder>/<name>.mscx, and the folder is made anew.
//!       Item L10o: with `option` 1, of either, File > Save selection's: only the selection's range, of the score
//!       (NotationProject::saveSelectionOnScore, with the selection filter), and -1 when the score's selection is empty
//!       (Score::selectionEmpty: also a list of elements), which the desktop says with "The selection is empty".
//!   "musicxml" (or "xml") and "mxl": MusicXML, uncompressed or compressed. `option` and `option2` are the export
//!       dialog's "Layout" choice as the desktop stores it: export the layout (1 or 0), and which breaks
//!       (0 all, 1 manually added only, 2 none) when the layout is not exported.
//!   "mid": a MIDI file. `option` is "Expand repeats" and `option2` "Export RPNs" (1 or 0).
//!   "mei": MEI (MeiWriter::write). `option` is "Include page and system breaks" and `option2` "Use MuseScore
//!       element IDs" (1 or 0).
//!   "lrc": the lyrics with their times (LRCWriter::write). `option` is "LRC enhanced format" (1 or 0).
//!   "brf": Braille (BrailleWriter::write).
//!   "mnx": MNX's JSON (NotationMnxWriter::write). `option` is "JSON indent" (-1 for no line breaks), and
//!       `option2` "Export beams" (bit 0) and "Export rest positions" (bit 1).
//! Returns 1 when the file was written.
int leve_export(const char* path, const char* format, int option, int option2)
{
    if (!s_score) {
        return 0;
    }
    const std::string kind = format;

    if (kind == "mscz" || kind == "mscx") {
        const bool selection = option == 1;
        std::optional<write::WriteContext> ctx;
        if (selection) {
            const Selection& chosen = s_score->selection();
            if (s_score->selectionEmpty() || !chosen.startSegment()) {
                return -1;
            }
            write::WriteRange range;
            range.startStaffIdx = chosen.staffStart();
            range.endStaffIdx = chosen.staffEnd();
            range.startMeasure = chosen.startSegment()->measure();
            if (range.startMeasure && range.startMeasure->isMeasure() && toMeasure(range.startMeasure)->isMMRest()) {
                range.startMeasure = toMeasure(range.startMeasure)->mmRestFirst();
            }
            const Segment* endSegment = chosen.endSegment();
            range.endMeasure = endSegment ? endSegment->measure()->next() : nullptr;
            ctx.emplace(s_score);
            ctx->setRange(range);
            ctx->setFilter(s_score->selectionFilter());
        }
        ByteArray data;
        io::Buffer buffer(&data);
        MscWriter::Params params;
        params.filePath = io::path_t(path);
        params.mode = kind == "mscz" ? MscIoMode::Zip : MscIoMode::Dir;
        if (params.mode == MscIoMode::Zip) {
            buffer.open(io::IODevice::WriteOnly);
            params.device = &buffer;
        }
        MscWriter writer(params);
        if (!writer.open()) {
            return 0;
        }
        //! Item L10u2: the thumbnail where MscSaver writes it (after the score, its parts and images, before the
        //! automation), as the desktop's save does (NotationProject::doSave, createThumbnail): Score::createThumbnail's
        //! pixmap is the page's PNG (LeveImageProvider::setThumbnail).
        const ByteArray thumbnail = thumbnailToWrite();
        leve::LeveImageProvider::setThumbnail(thumbnail);
        bool ok = s_project->writeMscz(writer, !thumbnail.empty(), ctx ? &*ctx : nullptr);
        leve::LeveImageProvider::setThumbnail(ByteArray());
        if (ok) {
            writeProjectExtras(writer, selection);
        }
        writer.close();
        if (!ok || writer.hasError()) {
            return 0;
        }
        return params.mode == MscIoMode::Zip ? (writeFile(path, data) ? 1 : 0) : 1;
    }

    auto writer = s_writers.find(kind);
    if (writer == s_writers.end()) {
        return 0;
    }
    ByteArray data;
    io::Buffer buffer(&data);
    buffer.open(io::IODevice::WriteOnly);
    const bool ok = writer->second(exportedScore(), kind, &buffer, option, option2);
    buffer.close();
    return ok && writeFile(path, data) ? 1 : 0;
}

//! Saves the open score as .mscz at `path` (leve_export with "mscz"). Returns 1 on success.
//! The tools use it to save an imported score and open it again, as the desktop app's own "import, save,
//! export" does (compare-musicxml.mjs --imports).
int leve_save_mscz(const char* path)
{
    return leve_export(path, "mscz", 0, 0);
}

//! Which font file the engine measures a family and style with, as JSON: {"file": "fonts/edwin/Edwin-Bold.otf",
//! "bold": true, "italic": false, "substituted": false}. "bold" and "italic" say what the file itself is, and
//! "substituted" that the family doesn't exist and this is the default font. `type` is the font's "type" in
//! the draw commands. The page draws with the same file: item L2f, the copy cut to the Latin, Greek and Cyrillic scripts
//! ("fonts/cut/FreeSerif.ttf") until the engine reads the whole font.
//! The caller frees the result with leve_free.
char* leve_font_file(const char* family, int bold, int italic, int type)
{
    if (!s_fontProvider) {
        return nullptr;
    }

    leve::LeveFontProvider::Resolved r;
    bool fileBold = false;
    bool fileItalic = false;
    if (std::string(family).rfind("fonts/", 0) == 0 && s_fontProvider->fallbackFileStyle(family, fileBold, fileItalic)) {
        //! Item L2d: a piece of a text drawn with a font it falls back to ("runs" of leve_page_json) names its file
        r.path = io::path_t(std::string(":/") + family);
        r.bold = fileBold;
        r.italic = fileItalic;
    } else {
        r = s_fontProvider->resolve(String::fromUtf8(family), bold != 0, italic != 0, static_cast<Font::Type>(type));
    }
    std::string file = s_fontProvider->fileToOpen(r.path.toStdString());
    if (file.rfind(":/", 0) == 0) {
        file = file.substr(2);
    }
    std::string json = "{\"file\": \"" + file + "\", \"bold\": " + (r.bold ? "true" : "false")
                       + ", \"italic\": " + (r.italic ? "true" : "false")
                       + ", \"substituted\": " + (r.substituted ? "true" : "false") + "}";
    char* out = static_cast<char*>(std::malloc(json.size() + 1));
    std::memcpy(out, json.c_str(), json.size() + 1);
    return out;
}

//! The bytes of a font file the engine has read, by its name in res/ ("fonts/FreeSerif.ttf"): where they are in the
//! engine's memory, or 0 when the engine has not read that file. leve_font_data_size gives their length. They stay
//! there for good (LeveFontProvider keeps every file it read), so the worker lets go of its own copy (item L3n).
int leve_font_data(const char* file)
{
    const muse::ByteArray* data = s_fontProvider ? s_fontProvider->fileData(std::string(":/") + file) : nullptr;
    return data ? static_cast<int>(reinterpret_cast<uintptr_t>(data->constData())) : 0;
}

int leve_font_data_size(const char* file)
{
    const muse::ByteArray* data = s_fontProvider ? s_fontProvider->fileData(std::string(":/") + file) : nullptr;
    return data ? static_cast<int>(data->size()) : 0;
}

//! Item L4t2: the SVG images read since the last call that have no viewBox, width or height, whose size is the bounds
//! of their drawing (QSvgTinyDocument::size), which only the page measures (svgImage.ts's qtBounds, with the fonts of
//! the texts): a JSON array of their texts. The page gives each one's bounds to leve_svg_measured, by its place in
//! the array, and opens the score again, which then has them. The caller frees the result with leve_free.
char* leve_svg_unmeasured()
{
    return copyText(leve::svgUnmeasuredJson());
}

//! Item L4t2: the bounds of the drawing of the file at `index` of the last leve_svg_unmeasured (0 by 0 for a drawing
//! the page could not read: the image stays without a size, as before).
void leve_svg_measured(int index, double x, double y, double width, double height)
{
    leve::svgMeasured(index, x, y, width, height);
}

//! Item L2m: writes at `path` the table of the fallback music font's symbol codes, made from the font itself, which
//! it opens (leveengravingfonts.h). tools/leve/sym-codes.mjs puts it in res/ after each build. Returns 1 when written.
int leve_sym_codes_write(const char* path)
{
    return s_engravingFonts && s_engravingFonts->writeSymCodes(path) ? 1 : 0;
}

static char* copyString(const std::string& text)
{
    char* out = static_cast<char*>(std::malloc(text.size() + 1));
    std::memcpy(out, text.c_str(), text.size() + 1);
    return out;
}

//! Item L2m: what the table answers against what the font answers, for every symbol (its code and its text) and
//! every code (its symbol), as JSON: {"table": true, "lines": 140, "symbols": 3059, "symbolsDiffering": 0, "codes":
//! 1114115, "codesDiffering": 0}. Opens the font. The caller frees the result with leve_free.
char* leve_sym_codes_check()
{
    return copyString(s_engravingFonts ? s_engravingFonts->checkSymCodes() : std::string("{}"));
}

//! Item L2o: writes at `path` the table of the symbols each music font but Bravura has not got, made from the fonts
//! themselves, which it opens (leveengravingfonts.h); tools/leve/sym-codes.mjs puts it in res/. Returns 1 when written.
int leve_fallback_syms_write(const char* path)
{
    return s_engravingFonts && s_engravingFonts->writeFallbackSyms(path) ? 1 : 0;
}

//! Item L2o: what that table answers against what each font answers, for every symbol, as JSON: {"table": true,
//! "fonts": 14, "fontsMissing": 0, "fontsInTable": 14, "symbols": 3059, "lacking": ..., "differing": 0} (item L2p: the 7
//! music fonts and the 7 music text fonts). Opens every music font. The caller frees the result with leve_free.
char* leve_fallback_syms_check()
{
    return copyString(s_engravingFonts ? s_engravingFonts->checkFallbackSyms() : std::string("{}"));
}

//! Item L2f: the copy of a font cut to the Latin, Greek and Cyrillic scripts (`cutPath`, "/res/fonts/cut/FreeSerif.ttf")
//! against the whole font (`wholePath`), measured as the layout measures, as JSON: {"cut": true, "characters": ...,
//! "pairs": ..., "measures": ..., "differing": 0, "differences": ""}. tools/leve/text-subsets.mjs runs it after each build.
//! The caller frees the result with leve_free.
char* leve_text_subset_check(const char* cutPath, const char* wholePath)
{
    return copyString(leve::LeveFontProvider::checkCut(cutPath, wholePath));
}

//! Playback (leveplayback.h). The page loads the audio engine (the web prototype's MuseAudio.js, in an
//! AudioWorklet) at the first "play", and links it to this engine with a MessagePort: Module.main_worker_rpcSend
//! posts to it, and what comes from it goes to Module.main_worker_rpcListen, then leve_play_pump.
//! Returns 1 when this side is ready to talk to the audio engine.
int leve_play_init()
{
    leve::playbackInit();
    return 1;
}

//! The page's audio output is open, with this sample rate and block size, and the sound font is in the audio engine.
void leve_play_start(double sampleRate, int samplesPerChannel)
{
    leve::playbackStart(sampleRate, samplesPerChannel);
    leve::playbackPump();
}

//! "play" (play, pause or resume, as MuseScore's Space), "stop", "rewind", "seek" (seconds), "tempo" (1 is 100%),
//! and the settings and the loop (leveplayback.h).
void leve_play_command(const char* command, double value)
{
    leve::playbackCommand(s_score, command, value);
    leve::playbackPump();
}

//! Item L5r: a MIDI keyboard's messages, one batch (leveplayback.h, playbackMidiInput): the packed messages in
//! decimal, separated by commas.
//! Item L5j: the selection changed (leve_select, leve_select_clear, leve_selection): the score's sequence hears of it
//! (leveplayback.h, playbackSelectionChanged). The page calls it once the playback code is downloaded; before, the
//! sequence hears of it when it is made.
void leve_play_selection()
{
    leve::playbackSelectionChanged(s_score);
}

//! Item L5j2: the element the last click or selection action chose, heard while it is still selected
//! (leveplayback.h, playbackPlayElement). The page asks only with "Hear playback when editing" on.
void leve_play_element()
{
    leve::playbackPlayElement(s_score, leve::selectionToPlay(drawnScore()));
    leve::playbackPump();
}

//! Item L9r8: the input state's notes of the notation shown heard (leveplayback.h, playbackPlayInputNotes), as the note
//! input by duration hears the pitch chosen (leve_action's "playInput"). The page asks only with "Hear playback when
//! editing" and "Play when setting pitch" on.
void leve_play_input_notes()
{
    leve::playbackPlayInputNotes(s_score, drawnScore());
    leve::playbackPump();
}

//! Item L9r17: the drum of `pitch` heard, as a pad of the Percussion panel's Preview mode plays it (leveplayback.h,
//! playbackPlayDrum). The page asks only with "Hear playback when editing" on (PlaybackController::playElements).
void leve_play_drum(int pitch)
{
    leve::playbackPlayDrum(s_score, drawnScore(), pitch);
    leve::playbackPump();
}

//! Item L9r8: the metronome's click at the raw tick `tick` (leveplayback.h, playbackPlayMetronome; leve_action's
//! "metronome")
void leve_play_metronome(int tick)
{
    leve::playbackPlayMetronome(s_score, tick);
    leve::playbackPump();
}

//! Item L5r2: `flags`, leveplayback.h's MidiPlayFlag added up; in note input the notes are those the action
//! "midi-input" entered (leve::midiNotesEntered, in the part "edit", which that action loaded)
void leve_play_midi_input(const char* messages, int flags)
{
    std::vector<uint32_t> list;
    for (const char* p = messages; p && *p;) {
        char* end = nullptr;
        const unsigned long value = std::strtoul(p, &end, 10);
        if (end == p) {
            break;
        }
        list.push_back(static_cast<uint32_t>(value));
        p = *end == ',' ? end + 1 : end;
    }
    static const std::vector<std::pair<Note*, int> > none;
    leve::playbackMidiInput(s_score, list, flags, (flags & leve::MIDI_PLAY_NOTE_INPUT) ? leve::midiNotesEntered() : none);
    leve::playbackPump();
}

//! File > Export of an audio format (leveplayback.h, playbackExportAudio). Returns the export's id, or 0. The video
//! export (item L6g) asks for its AAC with seconds of silence before and after.
int leve_play_export(const char* path, int type, int sampleRate, int sampleFormat, int bitRate, int block, double leadingSec,
                     double trailingSec)
{
    //! AbstractAudioWriter::doWriteAndWait: the notation written plays, with its mute and solo (item L7b)
    const int id = leve::playbackExportAudio(s_score, s_exportScore ? s_exportPart : nullptr, path, type, sampleRate,
                                             sampleFormat, bitRate, block, leadingSec, trailingSec);
    leve::playbackPump();
    return id;
}

//! File > Export > MP4 video (item L6g, leveplayback.h): the open score laid out as the video shows it, and what its
//! frames show, as JSON; null when it cannot. flexible: "Reflow to fit video resolution". The caller frees the
//! result with leve_free.
char* leve_video_begin(int flexible, int width, int height, int fps, double leadingSec, double trailingSec)
{
    const std::string json = leve::videoBegin(exportedScore(), flexible != 0, width, height, fps, leadingSec, trailingSec);
    return json.empty() ? nullptr : copyString(json);
}

//! The open score as it was before leve_video_begin.
void leve_video_end()
{
    leve::videoEnd();
}

//! Cancel in the audio export's progress.
void leve_play_export_abort()
{
    leve::playbackAbortExport();
    leve::playbackPump();
}

//! The score that plays is closed, with no other opened in its place.
void leve_play_reset()
{
    leve::playbackScoreClosing();
}

//! Item L5v: the page lets the audio engine go while nothing plays (leveplayback.h, playbackRelease); the next "play"
//! comes after leve_play_init and leve_play_start with a new one.
void leve_play_release()
{
    leve::playbackRelease();
}

void leve_play_pump()
{
    leve::playbackPump();
}

//! The playback state as JSON: {"started", "loaded", "status": "stopped" | "paused" | "running", "secs", "total",
//! "tick", "measure", "beat", "bpm", "multiplier", "cursor": {"page", "x", "y", "w", "h"}, "loop", "metronome",
//! "countIn", "repeats", "chordSymbols", "loopIn" and "loopOut": {"page", "x", "y", "h", "size", "line"}}. The cursor
//! is there while it plays, the loop markers while the loop is on, in the units of the draw commands, inside their
//! page. The caller frees the result with leve_free.
char* leve_play_state()
{
    return copyString(leve::playbackState(s_score));
}

//! The notes the open score plays (what the audio engine is sent) and the articulation profiles as they were read,
//! as JSON, for tools/leve/check-playback.mjs. Needs no audio. The caller frees the result with leve_free.
char* leve_play_dump()
{
    return copyString(leve::playbackDump(s_score));
}

//! Item L9j: what the playback sends the audio engine while the open score is edited, with no audio engine
//! (leveplayback.h, playbackProbe), for tools/leve/check-playback.mjs: `step` "start", "play", "stop" or "dump". Returns
//! JSON, or null for a step it cannot do. The caller frees the result with leve_free.
char* leve_play_probe(const char* step)
{
    const std::string json = leve::playbackProbe(s_score, step ? step : "");
    leve::playbackPump();
    return json.empty() ? nullptr : copyString(json);
}

//! The SoundFont programs the open score's tracks may ask for (leveplayback.h), so the page downloads only those
//! parts of the sound font. Needs no audio. The caller frees the result with leve_free.
char* leve_play_sounds()
{
    return copyString(leve::playbackSounds(s_score));
}

//! Where the playback cursor is when the open score plays the tick `tick` (a tick of the score, not of the
//! playback with its repeats): {"cursor": {"page", "x", "y", "w", "h"}}, for the tools. Needs no audio.
//! The caller frees the result with leve_free.
char* leve_play_cursor(int tick)
{
    return copyString(leve::playbackCursor(s_score, tick));
}

//! The mixer panel's channels (leveplayback.h, playbackMixer), as JSON. Needs no audio. The caller frees the result
//! with leve_free.
char* leve_mixer()
{
    return copyString(leve::playbackMixer(s_score));
}

//! A change made in the mixer panel (leveplayback.h, playbackMixerSet). Returns 1 when the channel is the score's.
int leve_mixer_set(const char* channel, const char* field, double value)
{
    const bool ok = leve::playbackMixerSet(s_score, channel, field, value);
    leve::playbackPump();
    return ok ? 1 : 0;
}

//! A track's new sound chosen in the mixer panel (leveplayback.h, playbackMixerSound). Returns 1 when the channel is
//! one of the score's tracks.
int leve_mixer_sound(const char* channel, const char* font, int bank, int program, const char* presetName)
{
    const bool ok = leve::playbackMixerSound(s_score, channel, font, bank, program, presetName);
    leve::playbackPump();
    return ok ? 1 : 0;
}

//! Whether changing the sound of a track in the mixer panel takes sound flags away (leveplayback.h,
//! playbackMixerSoundFlags): 1 or 0.
int leve_mixer_sound_flags(const char* channel)
{
    return leve::playbackMixerSoundFlags(s_score, channel) ? 1 : 0;
}

//! An effect slot changed in the mixer panel (leveplayback.h, playbackMixerFx). Returns 1 when it could be made.
int leve_mixer_fx(const char* channel, const char* slots, int order, const char* effect, int active)
{
    const bool ok = leve::playbackMixerFx(s_score, channel, slots, order, effect, active);
    leve::playbackPump();
    return ok ? 1 : 0;
}

//! The page shows the mixer's meters (1) or not (0) (leveplayback.h, playbackMeters).
void leve_mixer_meters(int on)
{
    leve::playbackMeters(on != 0);
    leve::playbackPump();
}

//! The open score's audiosettings.json as it would be saved, or an empty text when none would be. The page keeps it
//! for a score whose mixer changed, to give it back with leve_mixer_restore when it opens the score again. The
//! caller frees the result with leve_free.
char* leve_mixer_settings()
{
    const ByteArray json = leve::playbackAudioSettingsToWrite();
    return copyString(std::string(json.constChar(), json.size()));
}

//! After leve_open: 1 when opening changed the mixer of a file that had one (item L5q: a sound the web's audio engine
//! has not, such as a Muse Sounds one, became MS Basic; a track or an aux channel the file had not was added), which
//! marks the desktop's score not saved (ProjectAudioSettings's settingsChanged); else 0.
int leve_open_mixer_changed()
{
    return s_openMixerChanged ? 1 : 0;
}

//! After leve_open: 1 when opening marked the score open, which it was not in the file (no <open>1</open>: an imported
//! file, one from before version 4, a 4.x file saved so), and which marks the desktop's score not saved (item L5l13:
//! Notation::openChanged, listenIfNeedSaveChanges); else 0.
int leve_open_marked_open()
{
    return s_openMarkedOpen ? 1 : 0;
}

//! After leve_open and the parts' changes done again (the page's partOps): the mixer kept by the page for this score,
//! in place of the file's.
void leve_mixer_restore(const char* json)
{
    leve::playbackRestoreAudioSettings(ByteArray(json, std::strlen(json)));
}

//! The data files playing reads, as a JSON array of paths under /res. The caller frees the result with leve_free.
char* leve_play_files()
{
    return copyString(leve::playbackFiles());
}

void leve_free(char* p)
{
    std::free(p);
}
}

int main()
{
    return 0;
}
