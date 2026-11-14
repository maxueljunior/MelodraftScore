const fs = require('fs');

console.log("install js api step")

var args = process.argv.slice(2);
console.log("args:", args)
console.log("__dirname:", __dirname);

const HERE=__dirname
// parity overlay: upstream had "/../..", which points at src/, so the sound font was never copied
const ROOT=HERE+"/../../.."
const OUTPUT_DIR = args.length > 0 ? args[0] : "./out"
const MUSE_MODULE_AUDIO_WORKER = "OFF"

function copyFile(src, dst) {
    try {
      fs.copyFileSync(src, dst);
      console.info("success: coped " + src + " => " + dst)
    } catch (err) {
      console.error("error: failed coped " + src + " => " + dst)
    }
}

function replaceAll(str, find, replace) {
  return String(str).replace(new RegExp(find, 'g'), replace);
}

function configure(file, out) {
  var content = fs.readFileSync(file)
  content = replaceAll(content, "{{MUSE_MODULE_AUDIO_WORKER}}", MUSE_MODULE_AUDIO_WORKER);
  fs.writeFileSync(out, content);
}

// Remove Unnecessary Qt files
fs.rmSync(OUTPUT_DIR+"/MuseScoreStudio.html", {force: true})
fs.rmSync(OUTPUT_DIR+"/qtloader.js", {force: true})
fs.rmSync(OUTPUT_DIR+"/qtlogo.svg", {force: true})

// Configure and copy config
fs.mkdirSync(OUTPUT_DIR+"/distr", { recursive: true });
configure(HERE+"/distr/config.js.in", OUTPUT_DIR+"/distr/config.js")

// Copy api 
copyFile(HERE+"/distr/muapi.js", OUTPUT_DIR+"/distr/muapi.js");
copyFile(HERE+"/distr/muimpl.js", OUTPUT_DIR+"/distr/muimpl.js");
copyFile(HERE+"/distr/keptfiles.js", OUTPUT_DIR+"/distr/keptfiles.js"); // parity overlay
copyFile(HERE+"/distr/usersoundfonts.js", OUTPUT_DIR+"/distr/usersoundfonts.js"); // parity overlay
copyFile(HERE+"/distr/keptscores.js", OUTPUT_DIR+"/distr/keptscores.js"); // parity overlay: File > Open recent
copyFile(HERE+"/distr/exportfiles.js", OUTPUT_DIR+"/distr/exportfiles.js"); // parity overlay: File > Export
copyFile(HERE+"/distr/printscore.js", OUTPUT_DIR+"/distr/printscore.js"); // parity overlay: File > Print
copyFile(HERE+"/distr/keybase.js", OUTPUT_DIR+"/distr/keybase.js"); // parity overlay: Shift+<symbol> shortcuts
copyFile(HERE+"/distr/localefiles.js", OUTPUT_DIR+"/distr/localefiles.js"); // parity overlay: translations
copyFile(HERE+"/distr/qtlocale.js", OUTPUT_DIR+"/distr/qtlocale.js"); // parity overlay (item 7f): Qt's uiLanguages() for localefiles.js
copyFile(HERE+"/distr/qtlocaledata.js", OUTPUT_DIR+"/distr/qtlocaledata.js"); // parity overlay (item 7f): Qt's locale tables
copyFile(HERE+"/distr/fullscreen.js", OUTPUT_DIR+"/distr/fullscreen.js"); // parity overlay: View > Full screen
copyFile(HERE+"/distr/touchinput.js", OUTPUT_DIR+"/distr/touchinput.js"); // parity overlay: touch screens (item 2f4)
copyFile(HERE+"/distr/glcontexts.js", OUTPUT_DIR+"/distr/glcontexts.js"); // parity overlay: lost WebGL contexts (item 4d)
copyFile(HERE+"/distr/keptautosave.js", OUTPUT_DIR+"/distr/keptautosave.js"); // parity overlay: autosave kept between visits (item 2e3)
copyFile(HERE+"/distr/keptpicks.js", OUTPUT_DIR+"/distr/keptpicks.js"); // parity overlay: files picked for a field, kept between visits (item 2e2b2)
copyFile(HERE+"/distr/brailletables.js", OUTPUT_DIR+"/distr/brailletables.js"); // parity overlay: braille tables downloaded when needed (item 2e3e)
copyFile(HERE+"/distr/apptemplates.js", OUTPUT_DIR+"/distr/apptemplates.js"); // parity overlay: the app's score templates, downloaded when needed (item 2j)
copyFile(HERE+"/distr/learnplaylists.js", OUTPUT_DIR+"/distr/learnplaylists.js"); // parity overlay: the Learn page's playlists, through the site (item 2i3)
copyFile(HERE+"/distr/appsharefiles.js", OUTPUT_DIR+"/distr/appsharefiles.js"); // parity overlay: the plugins' pictures, from the site when shown (item 2i4)
copyFile(HERE+"/distr/webmidi.js", OUTPUT_DIR+"/distr/webmidi.js"); // parity overlay: MIDI input from the browser (item 2e4a)
copyFile(HERE+"/distr/audiooutputs.js", OUTPUT_DIR+"/distr/audiooutputs.js"); // parity overlay: the browser's audio outputs (item 2e4d)
copyFile(HERE+"/distr/scorefolders.js", OUTPUT_DIR+"/distr/scorefolders.js"); // parity overlay: uncompressed score folders, .mscx (item 2g)
copyFile(HERE+"/distr/firstlaunch.js", OUTPUT_DIR+"/distr/firstlaunch.js"); // parity overlay: "Getting started" at the first visit (item 7d)
copyFile(HERE+"/distr/pagetexts.js", OUTPUT_DIR+"/distr/pagetexts.js"); // parity overlay: the page's own texts in the app's language (item 7f2)
copyFile(HERE+"/distr/languageupdates.js", OUTPUT_DIR+"/distr/languageupdates.js"); // parity overlay: "Check for language updates", through the site (item 7f3)
copyFile(HERE+"/distr/computerfolders.js", OUTPUT_DIR+"/distr/computerfolders.js"); // parity overlay: the folders of Preferences > Folders (item 2e5b1)
copyFile(HERE+"/distr/qtloader.js", OUTPUT_DIR+"/distr/qtloader.js");
copyFile(HERE+"/distr/audioworker.js", OUTPUT_DIR+"/distr/audioworker.js");
copyFile(HERE+"/distr/audiodriver.js", OUTPUT_DIR+"/distr/audiodriver.js"); 
copyFile(HERE+"/distr/audio_worklet_processor.js", OUTPUT_DIR+"/distr/audio_worklet_processor.js");

// Copy viewer
copyFile(HERE+"/viewer/viewer.html", OUTPUT_DIR+"/viewer.html");
copyFile(HERE+"/viewer/index.html", OUTPUT_DIR+"/index.html");
copyFile(HERE+"/viewer/index.html", OUTPUT_DIR+"/MuseScoreStudio.html"); 

// Copy tools
copyFile(HERE+"/viewer/run_server.sh", OUTPUT_DIR+"/run_server.sh");

// Copy SF if need
const SF_SRC=ROOT+"/share/sound/MS Basic.sf3"
const SF_DST=OUTPUT_DIR+"/sound/MS Basic.sf3";
if (!fs.existsSync(SF_DST)) {
  fs.mkdirSync(OUTPUT_DIR+"/sound", { recursive: true });
  copyFile(SF_SRC, SF_DST);
}

