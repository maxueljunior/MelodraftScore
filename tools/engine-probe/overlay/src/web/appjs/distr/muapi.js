import MuImpl from "./muimpl.js"

const DEFAULT_SOUNDFONT = "sound/MS%20Basic.sf3"

const MuApi = {

    // Load score
    loadScoreFile: MuImpl.loadScoreFile,
    loadScoreData: MuImpl.loadScoreData,

    // Start audio
    startAudioProcessing: MuImpl.startAudioProcessing.bind(MuImpl),

    // parity overlay: a .sf2 or .sf3 file the user dropped or picked (usersoundfonts.js)
    addSoundFontFile: MuImpl.addSoundFontFile.bind(MuImpl),
}

async function createMuApi(config) {

    if (!config.soundFont) {
        const directoryUrl = new URL('./', window.location.href).toString();
        // parity overlay: directoryUrl already ends in "/", and "//sound/..." is read as another host
        config.soundFont = directoryUrl + DEFAULT_SOUNDFONT
    }

    MuApi.Module = await MuImpl.loadModule(config)

    MuApi.Module.onProjectSaved = function(data, path, mode) {
        console.log("[js muapi internal] onProjectSaved len: ", data.length, path, mode)
        if (config.onProjectSaved) {
            config.onProjectSaved(data, path, mode)
        }
    }

    return MuApi
}

export default createMuApi;

