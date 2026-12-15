// A user's plugin written for the light version's tests (item L10q18 of docs/LEVE.md): the rest of Qt.locale(): numbers
// and money written and read in a language, its properties (firstDayOfWeek, uiLanguages and the others), and dates read
// from a text (Date.fromLocaleString and the other two), in the script and in the window's bindings. Each button writes
// its texts, one after the other with "~", as a staff text at the selection's start.
import QtQuick 2.15
import QtQuick.Controls 2.15
import QtQuick.Layouts 1.15
import MuseScore 3.0

MuseScore {
    id: plugin
    title: "My Locale Numbers"
    description: "Writes and reads numbers and dates in the language as a staff text."
    version: "1.0"
    categoryCode: "composing-arranging-tools"
    pluginType: "dialog"
    width: 360
    height: 300

    property var out: []
    property var kept: Qt.locale("fr")
    function put(key, f) { var v; try { v = f() } catch (e) { v = "ERR:" + e.message.split("\n")[0].split("<")[0] } out.push(key + "=" + v) }
    // (a date as its fields, which do not depend on the language)
    function day(d) { return isNaN(d.getTime()) ? "NaN" : d.toISOString() }

    ColumnLayout {
        anchors.fill: parent
        anchors.margins: 10
        Label {
            id: shown
            text: Number(1234567.891).toLocaleString(Qt.locale("de"), "f", 2) + " | " + (9.5).toLocaleCurrencyString(Qt.locale("pt_BR"))
        }
        Label {
            id: formed
            text: Qt.locale().toString(1234567) + " | " + Qt.locale().firstDayOfWeek + " | " + Qt.locale().uiLanguages.join(" ")
        }
        Label {
            id: again
            text: Date.fromLocaleDateString(Qt.locale("fr"), "15/12/2026", "dd/MM/yyyy").toISOString() + " | " + plugin.kept.toString(0.5, "f", 1)
        }
        Button {
            text: "Numbers"
            onClicked: {
                out = []
                put("labels", function () { return [shown.text, formed.text, again.text].join("|") })
                var numbers = [0, -0, 5, -7, 999, 1000, -1234, 12345, 1234567, 2147483647, 2147483648, -4294967296, 1e15, 1e21, 1.5e300, 0.1, -0.5, 1234.5, 1234567.891, -98765.4321, 0.00001234, 0.005, 1.005, 2.5, 1e-7, 5e-324, 123456789012345680, NaN, Infinity, -Infinity]
                var l = Qt.locale()
                numbers.forEach(function (n) {
                    var k = "n" + n
                    put(k, function () { return [n.toLocaleString(), n.toLocaleString(l), n.toLocaleString(l, "f", 0), n.toLocaleString(l, "e"), n.toLocaleString(l, "E", 3), n.toLocaleString(l, "g"), n.toLocaleString(l, "G", 8), l.toString(n), l.toString(n, "f"), l.toString(n, "e", 1), n.toLocaleCurrencyString(l), n.toLocaleCurrencyString(l, "X$")].join("|") })
                })
                ;["en_US", "pt_BR", "es", "fr", "de", "ja", "zh_CN", "C", "it", "hi", "ar", "ar_EG", "fa", "bn", "sv", "ff_Adlm", "de_CH", "de_AT", "es_MX", "pt_PT", "uk", "pl", "nqo", "he", "ckb", "en_IN", "sr_Latn", "my", "ne", "th", "ru", "lt", "bg"].forEach(function (name) {
                    var q = Qt.locale(name)
                    put("t." + name, function () { return [q.toString(1234567), q.toString(-12345), q.toString(1234), q.toString(1234567.891, "f", 3), q.toString(-0.000012345), q.toString(1e15), q.toString(6.02e23, "E", 2), q.toString(123456789012, "f", 0), q.toString(NaN), q.toString(-Infinity)].join("|") })
                    put("c." + name, function () { return [(1234.5).toLocaleCurrencyString(q), (-1234.5).toLocaleCurrencyString(q), (1234567).toLocaleCurrencyString(q, "EUR"), (0).toLocaleCurrencyString(q), q.currencySymbol(), q.currencySymbol(Locale.CurrencyIsoCode), q.currencySymbol(Locale.CurrencySymbol), q.currencySymbol(Locale.CurrencyDisplayName)].join("|") })
                })
                var a = 1234.5678
                put("x.prec", function () { return [a.toLocaleString(l, "f", -1), a.toLocaleString(l, "f", 20), a.toLocaleString(l, "g", -128), a.toLocaleString(l, "f", -128), a.toLocaleString(l, "e", -128), (0.1).toLocaleString(l, "f", 60), (0.1).toLocaleString(l, "e", 120), (1e22).toLocaleString(l, "f", 1), a.toLocaleString(l, "g", 0), a.toLocaleString(l, "g", 4), (123456).toLocaleString(l, "g", 6), (1234567).toLocaleString(l, "g", 6)].join("|") })
                put("x.short", function () { return [100000, 1000000, 1e7, 1e8, 1e-4, 1e-5, 1e-6, 12345678, 0.00012, 1e10, 1e11, 1.5e10, 0].map(function (n) { return l.toString(n + 0.0, "g", -128) }).join("|") })
                put("x.fmt", function () { return [a.toLocaleString(l, "x"), a.toLocaleString(l, "X", 1), a.toLocaleString(l, ""), a.toLocaleString(l, "font", 1), a.toLocaleString(l, "é", 1), a.toLocaleString(l, "Ŧ", 1), l.toString(a, ""), l.toString(a, "gg"), l.toString(5, "g"), l.toString(5, "f", 1)].join("|") })
                put("x.plain", function () { return [a.toLocaleString("de"), a.toLocaleString(undefined), a.toLocaleString(5), (1e21).toLocaleString("x")].join("|") })
                put("x.e1", function () { return a.toLocaleString(l, 5) })
                put("x.e2", function () { return a.toLocaleString(l, "f", "2") })
                put("x.e3", function () { return a.toLocaleString(l, "f", 2, 1) })
                put("x.e4", function () { return a.toLocaleString(l, undefined) })
                put("x.e5", function () { return a.toLocaleString(l, "f", 2.7) })
                put("x.c0", function () { return [a.toLocaleCurrencyString(), a.toLocaleCurrencyString(l, "")].join("|") })
                put("x.c1", function () { return a.toLocaleCurrencyString("de") })
                put("x.c2", function () { return a.toLocaleCurrencyString(l, 5) })
                put("x.c3", function () { return a.toLocaleCurrencyString(l, "a", 1) })
                put("x.this", function () { return [Number.prototype.toLocaleString.call("12.5", l), Number.prototype.toLocaleString.call({}), new Number(3.25).toLocaleString(l)].join("|") })
                put("x.that", function () { return Number.prototype.toLocaleString.call({}, 1) })
                put("s.bool", function () { return l.toString(true) })
                put("s.null", function () { return l.toString(null) })
                put("s.undef", function () { return l.toString(undefined) })
                put("s.text", function () { return l.toString("5") })
                put("s.obj", function () { return l.toString({}) })
                put("s.num2", function () { return l.toString(5, 6) })
                put("s.num2u", function () { return l.toString(5, undefined) })
                put("s.num3", function () { return l.toString(5.25, "f", "1") })
                put("s.num3f", function () { return l.toString(5.25, "f", 1.6) })
                put("s.num3u", function () { return l.toString(5.25, "f", undefined) })
                put("s.num4", function () { return l.toString(5, "f", 1, 2) })
                put("s.box", function () { return l.toString(new Number(5.5)) })
                write()
            }
        }
        Button {
            text: "Locales"
            onClicked: {
                out = []
                ;["", "en_US", "pt_BR", "es", "fr", "de", "ja", "zh_CN", "C", "it", "hi", "ar", "ar_EG", "fa", "bn", "sv", "ff_Adlm", "ff", "de_CH", "es_MX", "es_US", "en_GB", "pt_PT", "uk", "pl", "nqo", "he", "ckb", "en_IN", "sr_Latn", "sr_RS", "zh_Hant", "zh_HK", "uz_Arab", "dv", "nb", "no", "haw", "xx", "en_150", "az_Cyrl"].forEach(function (name) {
                    var q = name ? Qt.locale(name) : Qt.locale()
                    put("p." + name, function () { return [q.name, q.firstDayOfWeek, q.measurementSystem, q.textDirection, q.weekDays.join(","), q.uiLanguages.join(","), q.nativeLanguageName, q.nativeCountryName, q.nativeTerritoryName, q.decimalPoint, q.groupSeparator, q.percent, q.zeroDigit, q.negativeSign, q.positiveSign, q.exponential, q.numberOptions].join("|") })
                    put("l." + name, function () { return [q.createSeparatedList(["a", "b"]), q.createSeparatedList(["a", "b", "c", "d"]), q.formattedDataSize(1234567), q.formattedDataSize(999), q.formattedDataSize(1234567, 1, Locale.DataSizeSIFormat), q.formattedDataSize(-5000000000, 3, Locale.DataSizeTraditionalFormat)].join("|") })
                })
                var l = Qt.locale("de"), m
                put("e.enum", function () { return [Locale.MetricSystem, Locale.ImperialUSSystem, Locale.ImperialUKSystem, Locale.ImperialSystem, Locale.DefaultNumberOptions, Locale.OmitGroupSeparator, Locale.RejectGroupSeparator, Locale.OmitLeadingZeroInExponent, Locale.RejectLeadingZeroInExponent, Locale.IncludeTrailingZeroesAfterDot, Locale.RejectTrailingZeroesAfterDot, Locale.CurrencyIsoCode, Locale.CurrencySymbol, Locale.CurrencyDisplayName, Locale.DataSizeIecFormat, Locale.DataSizeTraditionalFormat, Locale.DataSizeSIFormat, Locale.DataSizeBase1000, Locale.DataSizeSIQuantifiers, Locale.StandardQuotation, Locale.AlternateQuotation, Qt.LeftToRight, Qt.RightToLeft].join("|") })
                put("e.list", function () { return [l.createSeparatedList([]), l.createSeparatedList(["x"]), l.createSeparatedList(["%2", "%1", "%1"]), l.createSeparatedList([1, 2.5]), l.createSeparatedList("ab")].join("|") })
                put("e.list0", function () { return l.createSeparatedList() })
                put("e.weekdays", function () { return [l.weekDays.length, l.uiLanguages.length, l.uiLanguages[0], String(l.uiLanguages), typeof l.uiLanguages].join("|") })
                put("e.size", function () { return [l.formattedDataSize(0), l.formattedDataSize(1000), l.formattedDataSize(1023), l.formattedDataSize(1024), l.formattedDataSize(1000, 2, Locale.DataSizeSIFormat), l.formattedDataSize(1e15), l.formattedDataSize(1e18, 8), l.formattedDataSize(5e18, 2, 1), l.formattedDataSize(1234.9), l.formattedDataSize(2e6, -1), l.formattedDataSize(NaN)].join("|") })
                put("e.size1", function () { return l.formattedDataSize("2048") })
                put("e.size2", function () { return l.formattedDataSize("2048", 1) })
                put("e.size3", function () { return l.formattedDataSize("2048", 1, 2) })
                put("e.size4", function () { return l.formattedDataSize(2048, "x") })
                put("e.size5", function () { return l.formattedDataSize(2048, 1, "x") })
                put("e.size6", function () { return l.formattedDataSize() })
                put("e.size7", function () { return l.formattedDataSize(1, 2, 3, 4) })
                put("e.size8", function () { return l.formattedDataSize(2048000, 1.5) })
                put("e.money", function () { return [l.currencySymbol(7), l.currencySymbol(undefined)].join("|") })
                put("e.money2", function () { return l.currencySymbol("x") })
                put("o.set", function () { l.numberOptions = Locale.OmitGroupSeparator; m = Qt.locale("de"); return [l.numberOptions, m.numberOptions, Qt.locale("de").numberOptions, l.toString(1234567), (1234567.5).toLocaleString(l), m.toString(1234567), l == m, l == Qt.locale("de")].join("|") })
                put("o.exp", function () { m.numberOptions = Locale.OmitLeadingZeroInExponent; return [m.toString(1e10, "e", 2), l.toString(1e10, "e", 2), m.toString(1e120, "g")].join("|") })
                put("o.zero", function () { m.numberOptions = Locale.IncludeTrailingZeroesAfterDot; return [m.toString(1.5, "g", 6), m.toString(1e10, "g", 4), m.toString(1, "g", 3), m.toString(0.001, "g", 3)].join("|") })
                put("o.read", function () { m.numberOptions = Locale.RejectGroupSeparator; return Number.fromLocaleString(m, "1.234") })
                put("o.read2", function () { m.numberOptions = Locale.RejectTrailingZeroesAfterDot; return Number.fromLocaleString(m, "1,50") })
                put("o.read3", function () { m.numberOptions = Locale.RejectLeadingZeroInExponent; return Number.fromLocaleString(m, "1e05") })
                put("o.kept", function () { return [kept.name, kept.toString(1234.5), kept.firstDayOfWeek].join("|") })
                write()
            }
        }
        Button {
            text: "Read"
            onClicked: {
                out = []
                var l = Qt.locale(), c = Qt.locale("C")
                var read = function (key, q, text) { put("r." + key + "." + text, function () { return q ? Number.fromLocaleString(q, text) : Number.fromLocaleString(text) }) }
                ;["1,234.5", "1.234,5", "1234.5", "1234,5", "1,234,567", "12,34", "1,2345", "-5", "+5", "−5", " 42 ", "1e3", "1E-3", "1e", "e5", ".5", "5.", ".", "", " ", "-", "--5", "inf", "-Inf", "nan", "-nan", "infinity", "abc", "0x10", "1e400", "5%", "1 234", "1..2", "1e5.5", "00012"].forEach(function (s) {
                    read("app", null, s)
                    read("c", c, s)
                    read("de", Qt.locale("de"), s)
                })
                ;["1 234,5", "1 234,5", "1 234,5"].forEach(function (s) { read("fr", Qt.locale("fr"), s); read("uk", Qt.locale("uk"), s) })
                ;["12,34,567.5", "1,234,567", "१,२३४"].forEach(function (s) { read("hi", Qt.locale("hi"), s) })
                ;["١٬٢٣٤٫٥", "؜-٥", "5"].forEach(function (s) { read("ar_EG", Qt.locale("ar_EG"), s) })
                ;["1234", "1 234", "12 345"].forEach(function (s) { read("pl", Qt.locale("pl"), s) })
                read("uk", Qt.locale("uk"), "1,5Е" + "3")
                read("sv", Qt.locale("sv"), "−1,5×10^3")
                put("r.none", function () { return Number.fromLocaleString() })
                put("r.three", function () { return Number.fromLocaleString(l, "5", 1) })
                put("r.text", function () { return Number.fromLocaleString("de", "5") })
                put("r.num", function () { return [Number.fromLocaleString(5.5), Number.fromLocaleString(l, 5.5)].join("|") })
                ;["en_US", "pt_BR", "es", "fr", "de", "ja", "zh_CN", "C", "it", "hi", "ar", "ar_EG", "fa", "sv", "ff_Adlm", "ru", "he", "my", "ne", "bg", "zh_Hant"].forEach(function (name) {
                    var q = Qt.locale(name), a = new Date(2026, 11, 15, 21, 30, 7), b = new Date(1957, 4, 3, 9, 5, 0)
                    ;[a, b].forEach(function (d, i) {
                        put("d." + name + i, function () { return [day(Date.fromLocaleString(q, d.toLocaleString(q))), day(Date.fromLocaleString(q, d.toLocaleString(q, Locale.ShortFormat), Locale.ShortFormat)), day(Date.fromLocaleDateString(q, d.toLocaleDateString(q))), day(Date.fromLocaleDateString(q, d.toLocaleDateString(q, Locale.ShortFormat), Locale.ShortFormat)), Date.fromLocaleTimeString(q, d.toLocaleTimeString(q)).toLocaleTimeString(c, "HH:mm:ss.zzz"), Date.fromLocaleTimeString(q, d.toLocaleTimeString(q, Locale.ShortFormat), Locale.ShortFormat).toLocaleTimeString(c, "HH:mm:ss.zzz")].join("|") })
                    })
                })
                var dates = function (format, texts, q) {
                    texts.forEach(function (s) {
                        put("f." + format + "." + s, function () { return [day(Date.fromLocaleString(q || l, s, format)), day(Date.fromLocaleDateString(q || l, s, format)), Date.fromLocaleTimeString(q || l, s, format).toLocaleTimeString(c, "HH:mm:ss.zzz")].join("|") })
                    })
                }
                dates("yyyy-MM-dd", ["2026-12-15", "2026-2-5", "2026-02-30", "2026-02-29", "2024-02-29", "2026-13-01", "0000-01-01", "0001-01-01", "0050-06-07", "-0044-03-15", "9999-12-31", "12026-01-01", "2026-12-15x", "x2026-12-15", "2026/12/15", " 2026-12-15", "", "2026-12-00", "26-12-15", "٢٠٢٦-12-15"], null)
                dates("yyyy-MM-dd HH:mm:ss", ["2026-12-15 09:30:00", "2026-12-15 24:00:00", "2026-12-15 9:30:00", "2026-12-15 23:59:60", "2018-11-04 00:30:00", "2019-02-16 23:30:00", "2026-03-08 02:30:00", "2026-11-01 01:30:00", "1900-01-01 12:00:00", "0099-01-01 12:00:00"], null)
                dates("d/M/yy", ["15/12/26", "5/2/99", "05/02/00", "31/4/26", "29/2/00", "29/2/01", "1/1/2026"], null)
                dates("d/M/yy h:m AP", ["15/12/26 9:30 PM", "15/12/26 12:05 am", "15/12/26 12:05 PM", "15/12/26 13:05 PM", "15/12/26 0:05 AM", "15/12/26 9:30"], c)
                dates("dddd d MMMM yyyy", ["Tuesday 15 December 2026", "tuesday 15 december 2026", "Monday 15 December 2026", "Tuesday 15 Dec 2026", "Tuesday 15 Decembe 2026"], c)
                dates("ddd MMM yyyy", ["Tue Dec 2026", "Sun Feb 2026", "Mon May 2026"], c)
                dates("ddd d", ["Tue 15", "Mon 1", "Tue 31"], c)
                dates("ddd d/M", ["Tue 15/12", "Mon 1/1", "Sat 29/2"], c)
                dates("ddd d/M/yy", ["Tue 15/12/26", "Mon 15/12/26", "Wed 15/12/26", "Sat 15/12/26"], c)
                dates("d/M", ["29/2", "30/2", "31/12"], c)
                dates("MMMM", ["March", "Mar", "MAY"], c)
                dates("dddd", ["Friday", "Sunday"], c)
                dates("yyyy", ["2026", "-2026"], c)
                dates("yyyy yy", ["2026 26", "2026 27", "0000 00"], c)
                dates("d d", ["5 5", "5 6"], c)
                dates("H:m:s.z", ["9:5:7.2", "9:5:7.25", "9:5:7.250", "23:59:59.999", "9:5:7.2500"], c)
                dates("HH:mm:ss.zzz", ["09:05:07.250", "09:05:07.2"], c)
                dates("hh:mm", ["09:30", "13:30", "12:00"], c)
                dates("hh:mm ap", ["09:30 pm", "09:30 PM", "13:30 pm", "12:00 am"], c)
                dates("HH:mm ap", ["21:30 pm", "09:30 pm"], c)
                dates("HH hh ap", ["21 09 pm", "21 08 pm", "21 09 am"], c)
                dates("HH hh", ["21 09", "09 09"], c)
                dates("ap", ["am", "pm", "xm"], c)
                dates("a", ["PM"], c)
                dates("Ap h", ["PM 5", "pm 5"], c)
                dates("yyyy-MM-dd HH:mm t", ["2026-12-15 09:30 Z", "2026-12-15 09:30 UTC", "2026-12-15 09:30 +05:30", "2026-12-15 09:30 +0530", "2026-12-15 09:30 -03", "2026-12-15 09:30 UTC+2", "2026-12-15 09:30 UTC-0300", "2026-12-15 09:30 UTC-03:00", "2026-12-15 09:30 +15:00", "2026-12-15 09:30 +14:30", "2026-12-15 09:30 Europe/Paris", "2026-12-15 09:30 EST", "2026-12-15 09:30 GMT", "2026-12-15 09:30 +5:30", "2026-12-15 09:30 +5", "2026-12-15 09:30"], c)
                dates("yyyy-MM-dd HH:mm tt", ["2026-12-15 09:30 +0530", "2026-12-15 09:30 +05:30", "2026-12-15 09:30 Z"], c)
                dates("yyyy-MM-dd HH:mm ttt", ["2026-12-15 09:30 +0530", "2026-12-15 09:30 +05:30"], c)
                dates("yyyy-MM-dd HH:mm tttt", ["2026-12-15 09:30 UTC-0300", "2026-07-15 09:30 UTC-0400", "2026-12-15 09:30 UTC", "2026-12-15 09:30 Europe/Paris", "2026-12-15 09:30 UTC+0530", "2026-12-15 09:30 UTC-03:00", "2026-12-15 09:30 UTC+05:30"], c)
                dates("'on' d 'de' MMM ''yy''", ["on 15 de Dec '26'", "on 15 de Dec 26"], c)
                dates("d'd'M", ["5d6"], c)
                dates("yyyyMMdd", ["20261215", "2026125"], c)
                dates("yyy", ["26y"], c)
                dates("y-M-d", ["y-5-6"], c)
                dates("ddMMMyyyy", ["15Dec2026", "15dec2026"], c)
                dates("", ["", "x"], c)
                dates("'abc'", ["abc", "abd"], c)
                put("b.app", function () { return [day(Date.fromLocaleString(new Date(2026, 11, 15, 9, 30).toLocaleString())), day(Date.fromLocaleDateString(new Date(2026, 11, 15).toLocaleDateString())), Date.fromLocaleTimeString(new Date(2026, 11, 15, 9, 30).toLocaleTimeString()).toLocaleTimeString(c)].join("|") })
                put("b.bad", function () { return [day(Date.fromLocaleString("x")), day(Date.fromLocaleDateString("x")), Date.fromLocaleTimeString("x").toLocaleTimeString(c)].join("|") })
                put("b.today", function () { var t = Date.fromLocaleTimeString(c, "10:00:00", "HH:mm:ss"), n = new Date(); return [t.getDate() === n.getDate(), t.getMonth() === n.getMonth(), t.getFullYear() === n.getFullYear(), t.getHours()].join("|") })
                put("b.narrow", function () { return [day(Date.fromLocaleDateString(c, "15 Dec 2026", Locale.NarrowFormat)), day(Date.fromLocaleDateString(c, "Tuesday, 15 December 2026", 0)), day(Date.fromLocaleDateString(c, "15 Dec 2026", 9))].join("|") })
                ;["fromLocaleString", "fromLocaleDateString", "fromLocaleTimeString"].forEach(function (name) {
                    put("b.e1." + name, function () { return Date[name]() })
                    put("b.e2." + name, function () { return Date[name](5) })
                    put("b.e3." + name, function () { return Date[name]("de", "x") })
                    put("b.e4." + name, function () { return Date[name](c, "x", {}) })
                    put("b.e5." + name, function () { return Date[name](c, "x", "y", 1) })
                    put("b.e6." + name, function () { return Date[name](c, "x", undefined) })
                    put("b.e7." + name, function () { return day(Date[name](c, 5, "d")) })
                })
                put("b.zone", function () { return Date.timeZoneUpdated() })
                put("b.zone1", function () { return Date.timeZoneUpdated(1) })
                put("z.cmp", function () { return ["a".localeCompare("B"), "B".localeCompare("a"), "a".localeCompare("a"), "é".localeCompare("f"), "ab".localeCompare("a"), "a".localeCompare("c"), "a".localeCompare("B", "en"), ["b", "A", "á", "a", "Z"].sort(function (x, y) { return x.localeCompare(y) }).join("")].join("|") })
                write()
            }
        }
    }
    function write() {
        curScore.startCmd()
        var cursor = curScore.newCursor()
        cursor.rewind(Cursor.SELECTION_START)
        var s = newElement(Element.STAFF_TEXT)
        s.text = out.join("~")
        cursor.add(s)
        curScore.endCmd()
        quit()
    }
}
