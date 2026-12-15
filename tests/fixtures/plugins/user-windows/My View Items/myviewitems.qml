// A user's plugin written for the light version's tests (item L10q20 of docs/LEVE.md): when a ListView lays out what its
// ListModel changed, the items in a Repeater's parent, delegates with functions that write their roles, the models of
// each kind, and a number given to a text.
// Apply writes what the script read as a staff text at the selection's start.
import QtQuick 2.15
import QtQuick.Controls 2.15
import QtQuick.Layouts 1.15
import MuseScore 3.0
MuseScore {
    id: plugin
    title: "My View Items"
    description: "probe"
    categoryCode: "composing-arranging-tools"
    version: "1.0"
    pluginType: "dialog"
    width: 420
    height: 640
    property var logs: ({ text: "" })
    property string s: ""
    property int n: 0
    property var held
    property string one: ""
    property string two: ""
    property var f
    onRun: log("run")
    function log(text) { logs.text += text + "," }
    function taken() { var text = logs.text; logs.text = ""; return "[" + text + "]" }
    function tried(f) {
        try { var v = f(); return v === undefined || v === null ? String(v) : typeof v + " " + v } catch (e) { return "error " + e }
    }
    function texts(view) {
        var out = []
        for (var i = 0; i < view.count; i++) { var item = view.itemAtIndex(i); out.push(item ? item.text : "none") }
        return view.count + "(" + out.join() + ")"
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
                out.push("open", taken(), texts(list))
                people.append({ name: "Cid", age: 3 })
                out.push("append", texts(list), listLabel.text, taken())
                people.insert(0, { name: "Dan", age: 4 })
                out.push("insert", texts(list), list.currentIndex, list.currentItem.text, taken())
                people.setProperty(0, "name", "Edu")
                out.push("set", texts(list), taken())
                list.forceLayout()
                out.push("force", texts(list), list.currentIndex, list.currentItem.text, taken())
                people.remove(1)
                out.push("remove", texts(list), list.currentIndex, taken())
                list.currentIndex = 1
                out.push("current", texts(list), list.currentIndex, taken())
                list.currentIndex = 9
                out.push("far", list.currentIndex, taken())
                list.currentIndex = 0
                people.append({ name: "Fia", age: 6 })
                out.push("late", taken())
                one = out.join(";")
            }
        }
        Button {
            text: "Keep"
            onClicked: {
                var out = [taken(), texts(list)]
                out.push(tried(function () { s = NaN; return s }), tried(function () { s = 1 / 0; return s }), tried(function () { s = 0.0000001; return s }), tried(function () { s = 1e21; return s }),
                         tried(function () { l.text = NaN; return l.text }), tried(function () { l.text = 0.0000001; return l.text }), tried(function () { s = 1e15; return s }), tried(function () { s = 123456789.125; return s }),
                         tried(function () { l.text = 1234567; return l.text }), tried(function () { s = -0; return s }), tried(function () { s = 1 / 3; return s }))
                taken()
                // a delegate that writes its roles
                roles.itemAt(0).write()
                out.push("write", people.get(0).name, roles.itemAt(0).text, taken())
                words.itemAt(1).write()
                out.push("data", words.itemAt(1).text, words.model[1], taken())
                var rows = [{ a: 1 }, { a: 2 }]
                objects.model = rows
                rows.push({ a: 3 })
                out.push("pushed", objects.count, objects.itemAt(1).text, objects.model.length, taken())
                objects.model = rows
                out.push("again", objects.count, taken())
                // items moved about
                out.push(tried(function () { return column.children.length }), tried(function () { return repeated.itemAt(0).parent === column }), tried(function () { return column.children[1].text }))
                repeated.model = 4
                out.push(tried(function () { return column.children.length }), tried(function () { return column.visibleChildren.length }), tried(function () { return column.children[2].text }), tried(function () { return repeated.itemAt(5) }), tried(function () { return repeated.itemAt("1").text }), tried(function () { return repeated.itemAt(1.7).text }), tried(function () { return repeated.itemAt() }))
                // a model by binding
                n = 3
                out.push("bound", bound.count, taken())
                bound.model = 1
                n = 4
                out.push("unbound", bound.count, taken())
                bound.model = Qt.binding(function () { return n - 2 })
                out.push("binding", bound.count, taken())
                bound.model = -2
                out.push(bound.count, taken(), bound.model)
                bound.model = null
                out.push(bound.count, taken(), bound.model)
                bound.model = undefined
                out.push(bound.count, taken(), bound.model)
                bound.model = "text"
                out.push(bound.count, taken(), bound.model)
                bound.model = 2.6
                out.push(bound.count, taken(), bound.model)
                bound.model = { a: 1, b: 2 }
                out.push(bound.count, taken())
                held = repeated.itemAt(3)
                repeated.model = 1
                out.push(tried(function () { return held.text }), tried(function () { held.text = "x"; return held.text }), tried(function () { return held === null }), tried(function () { return held }))
                two = out.join(";")
            }
        }
        Button {
            text: "Change"
            onClicked: { two += ";" + tried(function () { return held }) + ";" + tried(function () { return held.text }) }
        }
        Button { text: "Stop" }
        Button {
            text: "Apply"
            onClicked: {
                curScore.startCmd()
                var cursor = curScore.newCursor()
                cursor.rewind(Cursor.SELECTION_START)
                var t = newElement(Element.STAFF_TEXT)
                t.text = one + " | " + two
                cursor.add(t)
                curScore.endCmd()
                quit()
            }
        }
        Label { id: l; text: "l" }
        Label { id: listLabel; text: "List " + list.count }
        ListView {
            id: list
            Layout.preferredHeight: 100
            Layout.preferredWidth: 200
            model: people
            onCountChanged: log("count l " + count)
            onCurrentIndexChanged: log("current l " + currentIndex)
            onCurrentItemChanged: log("currentItem l " + (currentItem ? currentItem.text : "none"))
            delegate: Label {
                text: index + name + " " + ListView.isCurrentItem
                onTextChanged: log("text " + text)
                Component.onCompleted: log("l" + index + " done")
                Component.onDestruction: log("l" + index + " gone")
            }
        }
        RowLayout {
            Repeater {
                id: roles
                model: people
                Label {
                    text: index + name + model.age
                    function write() { name = "W" + name; model.age = 50 }
                    onTextChanged: log("role " + text)
                }
            }
        }
        RowLayout {
            Repeater {
                id: words
                model: ["a", "b"]
                Label {
                    text: modelData
                    function write() { modelData = "new" }
                    onTextChanged: log("word " + text)
                }
            }
            Repeater {
                id: objects
                model: 0
                onCountChanged: log("objects " + count)
                onItemAdded: log("+" + index)
                Label { text: "a" + modelData.a }
            }
        }
        RowLayout {
            id: column
            Label { text: "first" }
            Repeater { id: repeated; model: 2; Label { text: "r" + index } }
            Label { text: "end" }
        }
        RowLayout {
            Repeater {
                id: bound
                model: n
                onCountChanged: log("bound " + count)
                onItemAdded: function (i) { log("+" + i) }
                Label { text: "b" + index; Component.onDestruction: log("gone " + index) }
            }
        }
    }
}
