import { describe, expect, it } from 'vitest';
import { COMPONENTS, buildNotices, licenseIds, noticeFromSource, qtLicenseIds, qtRows } from '../../tools/engine-probe/make-notices.mjs';

// THIRD-PARTY-NOTICES.txt for the WebAssembly build (item 3): every library with its license text.

const QT = 'LicenseRef-Qt-Commercial OR LGPL-3.0-only OR GPL-2.0-only OR GPL-3.0-only';
const sboms = [{
  name: 'qtbase-6.10.2',
  packages: [
    { name: 'Core', versionInfo: '6.10.2', licenseConcluded: QT },
    { name: 'Core_Attribution_tinycbor', versionInfo: '0.6.1', licenseConcluded: 'MIT', copyrightText: 'Copyright (C) Intel' },
    { name: 'BundledFreetype', versionInfo: '2.14.1', licenseConcluded: 'FTL OR GPL-2.0-only' },
    { name: 'QWasmIntegrationPlugin', versionInfo: '6.10.2', licenseConcluded: 'LicenseRef-Qt-Commercial OR GPL-3.0-only' },
    { name: 'Sql', versionInfo: '6.10.2', licenseConcluded: QT },
    { name: 'Sql_Attribution_sqlite', versionInfo: '3', licenseConcluded: 'blessing' },
  ],
}];

describe('make-notices', () => {
  it('splits an SPDX expression into ids', () => {
    expect(licenseIds('GPL-3.0-or-later WITH Bison-exception-2.2 AND (MIT OR BSD-3-Clause)'))
      .toEqual(['GPL-3.0-or-later', 'Bison-exception-2.2', 'MIT', 'BSD-3-Clause']);
  });

  it('lists only the linked Qt modules and their attributions', () => {
    const rows = qtRows(sboms);
    expect(rows.map((r) => r.name)).toEqual(['Core', 'Core_Attribution_tinycbor', 'BundledFreetype', 'QWasmIntegrationPlugin']);
    expect(rows[1].copyright).toBe('Copyright (C) Intel');
  });

  it('uses Qt under GPL-3.0 and FreeType under FTL', () => {
    expect(qtLicenseIds(qtRows(sboms))).toEqual(['FTL', 'GPL-3.0-only', 'MIT']);
  });

  it('takes the license comment of a source file', () => {
    const source = '/* helper */\n/*\n * Copyright 2011 Someone\n * Redistribution and use are permitted.\n */\nint x;';
    expect(noticeFromSource(source)).toBe('Copyright 2011 Someone\nRedistribution and use are permitted.');
    expect(noticeFromSource('code\n/*\nThis software is available under 2 licenses\nMIT\n*/\n', true)).toBe('This software is available under 2 licenses\nMIT');
  });

  const base = {
    components: [{ name: 'Lib', version: '1', license: 'MIT', where: 'app', files: ['lib/LICENSE'] }],
    emscripten: [{ name: 'Runtime', version: '4', license: 'MIT', file: 'LICENSE' }],
    sboms,
    readEmscripten: () => 'runtime license',
    headerNotice: () => null,
  };

  it('puts every license text in, once', () => {
    const text = buildNotices({ ...base, readTree: () => 'Copyright Lib authors', licenseText: (id: string) => `text of ${id}` });
    expect(text).toContain('Copyright Lib authors');
    expect(text).toContain('runtime license');
    for (const id of ['FTL', 'GPL-3.0-only', 'LGPL-3.0-only', 'OFL-1.1', 'MIT', 'BSD-3-Clause']) {
      expect(text.split(`License text: ${id}\n`).length).toBe(2);
    }
    expect(text).not.toContain('License text: GPL-2.0-only');
    expect(text).toContain('Copyright: Copyright (C) Intel');
  });

  it('lists FFmpeg and x264, linked for the MP4 video export, with their license texts', () => {
    const ffmpeg = COMPONENTS.find((c) => c.name.startsWith('FFmpeg'));
    const x264 = COMPONENTS.find((c) => c.name.startsWith('x264'));
    expect(ffmpeg?.license).toBe('GPL-2.0-or-later');
    expect(ffmpeg?.files).toContain('../ffmpeg-wasm/src/ffmpeg/COPYING.GPLv2');
    expect(x264?.files).toContain('../ffmpeg-wasm/src/x264/COPYING');
  });

  it('refuses to write the file when a text is missing', () => {
    expect(() => buildNotices({ ...base, readTree: () => null, licenseText: (id: string) => (id === 'FTL' ? null : 'x') }))
      .toThrow(/Lib: lib\/LICENSE[\s\S]*license text FTL/);
  });
});
