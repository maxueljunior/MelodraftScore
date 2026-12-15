// A user's plugin written for the light version's tests (item L10q20 of docs/LEVE.md): the delegates of a window while
// its script runs, and what stays between its runs. The items of a Repeater and a ListView right after their model
// changes (a number, a JavaScript list, a ListModel), the order of what runs when the window opens and when items are
// made and go, a function, a function with local variables, an element of the score and a cursor kept in a property var,
// a Qt.binding with local variables, and a value given to a property that does not exist.
// Apply writes what the script read as a staff text at the selection's start.
import QtQuick 2.15
import QtQuick.Controls 2.15
import QtQuick.Layouts 1.15
import MuseScore 3.0

MuseScore {
    id: plugin
    title: "My Live Delegates"
    description: "Reads its delegates while its script runs."
    version: "1.0"
    categoryCode: "composing-arranging-tools"
    pluginType: "dialog"
    width: 420
    height: 640

    property var logs: ({ text: "" })
    property int n: 0
    property var counter
    property var helper
    property var tools
    property var kept
    property var keptSegment
    property var keptCursor
    property var keptScore
    property var keptNew
    property var gone
    property var keptItem
    property string seen: ""
    property string again: ""
    property string last: ""

    onNChanged: log("onN " + n)
    Component.onCompleted: log("root done")
    onRun: log("run")

    function log(text) { logs.text += text + "," }
    function taken() {
        var text = logs.text
        logs.text = ""
        return "[" + text + "]"
    }
    function tried(f) {
        try {
            var v = f()
            return v === undefined || v === null ? String(v) : typeof v + " " + v
        } catch (e) {
            return "error " + e
        }
    }
    function texts(view) {
        var out = []
        for (var i = 0; i < view.count; i++) {
            var item = view.itemAt(i)
            out.push(item ? item.text : "none")
        }
        return view.count + "(" + out.join() + ")"
    }
    function makeCounter(start) {
        var count = start
        return function () { count += n + 1; return count }
    }

    ListModel {
        id: people
        ListElement { name: "Ana"; age: 1 }
        ListElement { name: "Bia"; age: 2 }
    }

    ColumnLayout {
        anchors.fill: parent
        anchors.margins: 10
        spacing: 2

        Button {
            text: "Run"
            onClicked: {
                var out = []
                out.push("open", taken(), texts(numbers), texts(words), texts(persons))
                numbers.model = 3
                out.push("number", texts(numbers), numbersLabel.text, taken())
                numbers.model = 3
                out.push("same", taken())
                numbers.itemAt(1).text = "mine"
                numbers.itemAt(1).mark = 5
                n = 1
                out.push("changed", texts(numbers), numbers.itemAt(1).mark, numbers.itemAt(7), numbers.itemAt(-1), taken())
                numbers.model = 1
                out.push("fewer", texts(numbers), numbers.itemAt(1), taken())
                words.model = ["x", "y", "z"]
                out.push("list", texts(words), wordsLabel.text, taken())
                words.model = ["x", "y", "z"]
                out.push("equal", taken())
                words.model = [{ name: "o" }, { name: "p" }]
                out.push("objects", words.count, taken())
                words.model = []
                out.push("empty", texts(words), taken())
                persons.itemAt(0).mark = 10
                persons.itemAt(1).mark = 20
                people.append({ name: "Cid", age: 3 })
                out.push("append", texts(persons), personsLabel.text, taken())
                people.insert(0, [{ name: "Dan", age: 4 }, { name: "Eva", age: 5 }])
                out.push("insert", texts(persons), persons.itemAt(2).mark, taken())
                people.setProperty(1, "name", "Edu")
                out.push("set", texts(persons), taken())
                people.set(1, { name: "Edu", age: 6 })
                out.push("set", texts(persons), taken())
                people.get(1).age = 7
                out.push("get", texts(persons), taken())
                people.move(0, 3, 1)
                out.push("move", texts(persons), persons.itemAt(1).mark, persons.itemAt(2).mark, taken())
                people.remove(1, 2)
                out.push("remove", texts(persons), taken())
                people.clear()
                out.push("clear", texts(persons), personsLabel.text, taken())
                people.append({ name: "Fia", age: 8 })
                people.append({ name: "Gil", age: 9 })
                out.push("again", texts(persons), taken())
                persons.itemAt(1).mark = 30
                seen = out.join(";")
            }
        }

        Button {
            text: "Keep"
            onClicked: {
                var out = []
                taken()
                out.push("marks", persons.itemAt(1).mark, texts(numbers), texts(persons))
                nested.model = 2
                out.push("nested", nested.count, taken())
                nested.model = 0
                out.push("nested", taken())
                list.model = ["a", "b"]
                out.push("view", list.count, list.currentIndex, list.currentItem ? list.currentItem.text : "none", list.itemAtIndex(1) ? list.itemAtIndex(1).text : "none", taken())
                list.currentIndex = 1
                out.push("current", list.currentItem.text, taken())
                // what does not exist
                out.push(tried(function () { label.nothing = 1; return label.nothing }), tried(function () { plugin.nothing = 1; return plugin.nothing }),
                         tried(function () { persons.itemAt(0).nothing = 1 }), tried(function () { undeclared = 1; return undeclared }),
                         tried(function () { return label.nothing }), tried(function () { return undeclared }), tried(function () { return typeof undeclared }),
                         tried(function () { numbers.count = 4; return numbers.count }), tried(function () { combo.currentText = "q"; return combo.currentText }),
                         tried(function () { label.font.bold = true; return label.font.bold }), tried(function () { label.color = "red"; return label.visible }),
                         tried(function () { label.font.nothing = 1 }), tried(function () { people.nothing = 1; return people.nothing }))
                // kept between the runs
                var local = "local"
                var times = 0
                counter = makeCounter(10)
                helper = taken
                tools = { name: "tools", add: function (a) { times += a; return local + times }, list: [function () { return this === undefined }] }
                out.push("functions", counter(), counter(), helper === taken, tools.add(2), typeof tools.list[0])
                label.text = Qt.binding(function () { return local + " " + n + " " + times })
                out.push("binding", label.text)
                keptItem = persons.itemAt(0)
                var cursor = curScore.newCursor()
                cursor.rewind(Cursor.SELECTION_START)
                kept = cursor.element
                keptSegment = cursor.segment
                keptCursor = cursor
                keptScore = curScore
                out.push("element", kept.type === Element.CHORD, kept.notes.length, kept.notes[0].pitch, keptSegment.tick, keptCursor.tick, keptScore === curScore)
                gone = kept.notes[0]
                out.push(tried(function () { gone.nothing = 1; return gone.nothing }), tried(function () { curScore.nothing = 1 }))
                keptNew = newElement(Element.STAFF_TEXT)
                keptNew.text = "kept new"
                local = "later"
                again = out.join(";")
            }
        }

        Button {
            text: "Change"
            onClicked: {
                curScore.startCmd()
                gone.pitch = gone.pitch + 2
                keptCursor.next()
                keptCursor.add(keptNew)
                curScore.endCmd()
                n = 5
            }
        }

        Button {
            text: "Stop"
            onClicked: {
                last = "before"
                label.nothing = 2
                last = "after"
            }
        }

        Button {
            text: "Apply"
            onClicked: {
                var out = [last, taken()]
                out.push("functions", counter(), counter(), helper === taken, tools.add(3), typeof tools.list[0], tools.name)
                out.push("binding", label.text)
                n = 7
                out.push(label.text)
                out.push("item", keptItem.text, keptItem === persons.itemAt(0), persons.itemAt(1).mark)
                out.push("element", gone.pitch, kept.notes.length, keptSegment.tick, keptCursor.tick, keptScore === curScore, kept.notes[0] === gone, kept.notes[0].is(gone), keptNew.text)
                curScore.startCmd()
                removeElement(kept)
                out.push("removed", gone.pitch, kept.notes.length, kept.type, keptSegment.tick)
                curScore.endCmd()
                out.push("removed", gone.pitch, kept.notes.length)
                curScore.startCmd()
                var cursor = curScore.newCursor()
                cursor.rewind(Cursor.SELECTION_START)
                var t = newElement(Element.STAFF_TEXT)
                t.text = seen + " | " + again + " | " + out.join(";")
                cursor.add(t)
                curScore.endCmd()
                quit()
            }
        }

        Label {
            id: label
            text: "label"
            Component.onCompleted: log("label done")
        }
        Label {
            id: numbersLabel
            text: "Numbers: " + numbers.count
            onTextChanged: log("numbersLabel " + text)
        }
        Repeater {
            id: numbers
            model: 2
            onItemAdded: function (index, item) { log("+n" + index + " " + item.text + " " + count) }
            onItemRemoved: function (index, item) { log("-n" + index + " " + item.text + " " + count) }
            onCountChanged: log("count n " + count)
            onModelChanged: log("model n " + model)
            Component.onCompleted: log("numbers done")
            Label {
                property int mark: 0
                text: index + ":" + modelData + ":" + n
                onTextChanged: log("text n" + index)
                Component.onCompleted: log("n" + index + " done")
            }
        }
        Label {
            id: wordsLabel
            text: "Words: " + words.count
        }
        Repeater {
            id: words
            model: ["a", "b"]
            onItemAdded: function (index, item) { log("+w" + index + " " + item.text) }
            onItemRemoved: function (index, item) { log("-w" + index + " " + item.text) }
            onCountChanged: log("count w " + count)
            onModelChanged: log("model w " + model.length)
            Label {
                text: (modelData.name || modelData) + index
                Component.onCompleted: log("w" + index + " done")
            }
        }
        Label {
            id: personsLabel
            text: "Persons: " + persons.count + " " + people.count
            onTextChanged: log("personsLabel " + text)
        }
        Repeater {
            id: persons
            model: people
            onItemAdded: function (index, item) { log("+p" + index + " " + item.text + " " + count) }
            onItemRemoved: function (index, item) { log("-p" + index + " " + item.text + " " + count) }
            onCountChanged: log("count p " + count)
            Label {
                property int mark: 0
                text: index + name + age
                onTextChanged: log("text p" + text)
                Component.onCompleted: log("p" + index + " done")
                Component.onDestruction: log("p" + index + " gone")
            }
        }
        RowLayout {
            Repeater {
                id: nested
                model: 0
                onItemAdded: function (index) { log("+o" + index) }
                onItemRemoved: function (index) { log("-o" + index) }
                RowLayout {
                    property int outer: index
                    Component.onCompleted: log("o" + index + " done")
                    Label { text: "in"; Component.onCompleted: log("first done") }
                    Repeater {
                        model: 2
                        onItemAdded: function (index, item) { log("+i" + index + " " + item.text) }
                        onItemRemoved: function (index) { log("-i" + index) }
                        Label {
                            text: outer + "/" + index
                            Component.onCompleted: log("i" + text + " done")
                        }
                    }
                    Label { text: "out"; Component.onCompleted: log("last done") }
                }
            }
        }
        ListView {
            id: list
            Layout.preferredHeight: 60
            Layout.preferredWidth: 200
            model: 2
            onCountChanged: log("count l " + count)
            onCurrentIndexChanged: log("current l " + currentIndex)
            onCurrentItemChanged: log("currentItem l " + (currentItem ? currentItem.text : "none"))
            onModelChanged: log("model l")
            delegate: Label {
                text: "l" + modelData + " " + ListView.isCurrentItem
                onTextChanged: log("text " + text)
                Component.onCompleted: log("l" + index + " done")
            }
        }
        ComboBox {
            id: combo
            model: ["one", "two"]
            onCurrentIndexChanged: log("combo " + currentIndex + " " + currentText)
            onCurrentTextChanged: log("comboText " + currentText)
            onCountChanged: log("comboCount " + count)
            Component.onCompleted: log("combo done")
        }
        ComboBox {
            id: second
            model: ["one", "two"]
            currentIndex: 1
            onCurrentIndexChanged: log("second " + currentIndex + " " + currentText)
            onCurrentTextChanged: log("secondText " + currentText)
        }
        Label {
            id: comboLabel
            text: combo.currentText + " " + combo.count + " " + second.currentText
            onTextChanged: log("comboLabel " + text)
        }
        TextArea {
            id: area
            Layout.preferredHeight: 40
            text: "some " + n
            onTextChanged: log("area " + text + " " + length)
        }
        TextField {
            id: field
            text: "field " + n
            onTextChanged: log("field " + text)
        }
    }
}
