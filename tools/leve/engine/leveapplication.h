/*
 * SPDX-License-Identifier: GPL-3.0-only
 *
 * What the engraving and export code asks the application: its name and version.
 */
#pragma once

#include "global/iapplication.h"

namespace leve {
class LeveApplication : public muse::IApplication
{
public:
    muse::String name() const override { return u"MuseScore Studio"; }
    muse::String title() const override { return u"MuseScore Studio"; }

    bool unstable() const override { return false; }
    muse::Version version() const override { return muse::Version(4, 7, 6); }
    muse::Version fullVersion() const override { return version(); }
    muse::String build() const override { return muse::String(); }
    //! The revision of MuseScore's v4.7.6 tag, as the desktop app writes it into each saved score (<programRevision>).
    muse::String revision() const override { return u"96480d5"; }

    RunMode runMode() const override { return RunMode::ConsoleApp; }
    bool noGui() const override { return true; }

    void setup() override {}
    void finish() override {}
    void restart() override {}

    muse::modularity::ContextPtr setupNewContext() override { return nullptr; }
    int contextCount() const override { return 0; }
    std::vector<muse::modularity::ContextPtr> contexts() const override { return {}; }

    const muse::modularity::ContextPtr iocContext() const override { return nullptr; }
    muse::modularity::ModulesIoC* ioc() const override { return muse::modularity::globalIoc(); }

    void processEvents() override {}
};
}
