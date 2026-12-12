/*
 * SPDX-License-Identifier: GPL-3.0-only
 *
 * The engraving settings of the light version. The values are the desktop app's defaults
 * (src/engraving/internal/engravingconfiguration.cpp), without Qt's settings store.
 */
#pragma once

#include <cstdlib>
#include <cstring>

#include "engraving/iengravingconfiguration.h"

namespace leve {
class LeveConfiguration : public mu::engraving::IEngravingConfiguration
{
    using Color = muse::draw::Color;
    using voice_idx_t = mu::engraving::voice_idx_t;
    using path_t = muse::io::path_t;

public:
    path_t appDataPath() const override { return "/data"; }

    //! Preferences > Score's default styles (engraving/style/defaultStyleFile and partStyleFile), files in the
    //! engine's files; empty, the desktop's default, for none. Set by leve_set_default_styles (item L3h).
    path_t defaultStyleFilePath() const override { return m_defaultStylePath; }
    void setDefaultStyleFilePath(const path_t& path) override { m_defaultStylePath = path; }
    muse::async::Channel<path_t> defaultStyleFilePathChanged() const override { return m_pathChanged; }

    path_t partStyleFilePath() const override { return m_partStylePath; }
    void setPartStyleFilePath(const path_t& path) override { m_partStylePath = path; }
    muse::async::Channel<path_t> partStyleFilePathChanged() const override { return m_pathChanged; }

    //! A4 or Letter in inches, as QPageSize gives them. The desktop app picks Letter when the PAPERSIZE environment
    //! variable is "letter", or else by the system's country (EngravingConfiguration::defaultPageSize); here the
    //! page sets PAPERSIZE from the browser's language before the engine starts (engine.worker.ts).
    mu::engraving::SizeF defaultPageSize() const override
    {
        const char* papersize = std::getenv("PAPERSIZE");
        bool letter = papersize && std::strcmp(papersize, "letter") == 0;
        return letter ? mu::engraving::SizeF(8.5, 11) : mu::engraving::SizeF(8.27, 11.69);
    }

    //! Item L10i11: as the desktop's score view (EngravingConfiguration: a UiConfiguration there), the icons the screen
    //! shows and printing leaves out are laid out, in the desktop's icon font: the staff visibility indicator (whose
    //! popup the page shows) and the system locks' (patch 0051 draws them on the canvas; the layout breaks stay without a
    //! shape there until item L10m, so that their icon font is not downloaded for them)
    bool canLayoutIcons() const override { return true; }
    muse::String iconsFontFamily() const override { return u"MusescoreIcon"; }

    Color defaultColor() const override { return Color::BLACK; }
    Color scoreInversionColor() const override { return Color(220, 220, 220); }
    Color lassoColor() const override { return "#00323200"; }
    Color warningColor() const override { return "#808000"; }
    Color warningSelectedColor() const override { return "#565600"; }
    Color criticalColor() const override { return Color::RED; }
    Color criticalBackgroundColor() const override { return Color::RED; }
    Color criticalSelectedColor() const override { return "#8B0000"; }
    Color thumbnailBackgroundColor() const override { return Color::WHITE; }
    Color noteBackgroundColor() const override { return Color::WHITE; }
    Color fontPrimaryColor() const override { return Color::BLACK; }
    Color voiceColor(voice_idx_t voiceIdx) const override { return voice(voiceIdx); }

    double guiScaling() const override { return 1.0; }

    Color selectionColor(voice_idx_t voiceIndex = 0, bool itemVisible = true, bool itemIsUnlinkedFromScore = false) const override
    {
        (void)itemVisible;
        return itemIsUnlinkedFromScore ? unlinkedColor() : voice(voiceIndex);
    }

    void setSelectionColor(voice_idx_t, Color) override {}
    muse::async::Channel<voice_idx_t, Color> selectionColorChanged() const override { return m_voiceColorChanged; }

    //! Item L9r13: Preferences > Note input's "Dynamics and hairpins affect" and "Never autofill fretboard diagrams"
    //! (on by default), set by leve_note_input_prefs
    bool dynamicsApplyToAllVoices() const override { return m_dynamicsApplyToAllVoices; }
    void setDynamicsApplyToAllVoices(bool v) override { m_dynamicsApplyToAllVoices = v; }
    muse::async::Channel<bool> dynamicsApplyToAllVoicesChanged() const override { return m_boolChanged; }

    bool autoUpdateFretboardDiagrams() const override { return m_autoUpdateFretboardDiagrams; }
    void setAutoUpdateFretboardDiagrams(bool v) override { m_autoUpdateFretboardDiagrams = v; }
    muse::async::Channel<bool> autoUpdateFretboardDiagramsChanged() const override { return m_boolChanged; }

    Color formattingColor() const override { return "#C31989"; }
    muse::async::Channel<Color> formattingColorChanged() const override { return m_colorChanged; }

    Color invisibleColor() const override { return "#808080"; }
    muse::async::Channel<Color> invisibleColorChanged() const override { return m_colorChanged; }

    Color unlinkedColor() const override { return "#EB5E00"; }
    muse::async::Channel<Color> unlinkedColorChanged() const override { return m_colorChanged; }

    Color frameColor() const override { return "#A0A0A4"; }
    muse::async::Channel<Color> frameColorChanged() const override { return m_colorChanged; }

    Color scoreGreyColor() const override { return "#A0A0A4"; }

    Color highlightSelectionColor(voice_idx_t voiceIndex = 0) const override { return voice(voiceIndex); }

    const DebuggingOptions& debuggingOptions() const override { return m_debuggingOptions; }
    void setDebuggingOptions(const DebuggingOptions& options) override { m_debuggingOptions = options; }
    muse::async::Notification debuggingOptionsChanged() const override { return m_debuggingOptionsChanged; }

    bool isAccessibleEnabled() const override { return false; }

    bool doNotSaveEIDsForBackCompat() const override { return false; }
    void setDoNotSaveEIDsForBackCompat(bool) override {}

    bool allowReadingImagesFromOutsideMscz() const override { return false; }

    bool guitarProImportExperimental() const override { return false; }
    bool negativeFretsAllowed() const override { return false; }
    void setGuitarProMultivoiceEnabled(bool multiVoice) override { m_multiVoice = multiVoice; }
    bool guitarProMultivoiceEnabled() const override { return m_multiVoice; }
    bool minDistanceForPartialSkylineCalculated() const override { return false; }
    bool specificSlursLayoutWorkaround() const override { return false; }
    bool preferSameStringForTranspose() const override { return false; }
    void setPreferSameStringForTranspose(bool) override {}

    int maxScaledImageDim() const override { return m_maxScaledImageDim; }
    void setMaxScaledImageDim(int maxDim) override { m_maxScaledImageDim = maxDim; }

private:
    static Color voice(voice_idx_t idx)
    {
        static const Color colors[] = { "#0065BF", "#007F00", "#C53F00", "#C31989", "#6038FC" };
        return colors[idx < 5 ? idx : 4];
    }

    path_t m_defaultStylePath;
    path_t m_partStylePath;
    muse::async::Channel<path_t> m_pathChanged;
    muse::async::Channel<voice_idx_t, Color> m_voiceColorChanged;
    muse::async::Channel<bool> m_boolChanged;
    muse::async::Channel<Color> m_colorChanged;
    muse::async::Notification m_debuggingOptionsChanged;
    DebuggingOptions m_debuggingOptions;
    bool m_multiVoice = false;
    int m_maxScaledImageDim = 4096;
    bool m_dynamicsApplyToAllVoices = true;
    bool m_autoUpdateFretboardDiagrams = true;
};

//! Item L9r13: the settings of Preferences > Note input that NotationConfiguration and PlaybackConfiguration keep, with
//! the desktop's defaults (notationconfiguration.cpp, playbackconfiguration.cpp). The page sets them
//! (leve_note_input_prefs) when the engine starts and when OK keeps them.
struct NoteInputSettings {
    //! score/addAccidentalDotsArticulationsToNextNoteEntered: "Apply accidentals, augmentation dots, and articulations"
    //! to the next note entered (true) or to the previous one (false)
    bool addAccidentalDotsArticulationsToNextNoteEntered = true;
    //! application/playback/playChordWhenEditing, playHarmonyWhenEditing (PlaybackController::playElements)
    bool playChordWhenEditing = true;
    bool playHarmonyWhenEditing = true;
    //! application/playback/playPreviewNotesWithScoreDynamics (PlaybackModel::setUseScoreDynamicsForOffstreamPlayback)
    bool playPreviewNotesWithScoreDynamics = true;
    //! "Playback duration" (NotationConfiguration::notePlayDurationMilliseconds)
    int notePlayDurationMilliseconds = 500;
};
inline NoteInputSettings noteInputSettings;
}
